import { iconColour } from "./colour";
import { type ComponentInfo, parseComponentTemplates } from "./components";
import { decodeDds, type Rgba } from "./dds";
import { parseLeaderTraits, type TraitInfo } from "./leaders";
import { localise, parseLocFile } from "./loc";
import {
  collectVariables,
  type DepositInfo,
  isStrategic,
  type JobOutput,
  type PlanetGameData,
  parseDeposits,
  parseEconomicCategories,
  parseJobOutput,
  parseJobs,
  parseResources,
} from "./planets";
import type { FileSource } from "./source";
import { parseSprites, type SpriteInfo } from "./sprites";
import { parseTraitWorkforce, parseWorkforceAliases } from "./workforce";
import {
  type BuildingInfo,
  linkZoneUpkeep,
  parseBuildings,
  parseZones,
  type ZoneInfo,
} from "./zones";

/** Header icons used by the weapon tables, from the game's own combat stats window. */
const STAT_ICONS = [
  "GFX_combat_stat_damage_hitpoints",
  "GFX_combat_stat_damage_armor",
  "GFX_combat_stat_damage_shields",
  "GFX_combat_stat_damage_total",
  "GFX_combat_stat_projectiles_hit",
  "GFX_combat_stat_projectiles_evaded",
  "GFX_combat_stat_point_defence",
] as const;

export interface GameData {
  version: string;
  loc: Map<string, string>;
  components: Map<string, ComponentInfo>;
  planets: PlanetGameData;
  /** Leader trait key → what it does for a governed planet and sector. */
  traits: Map<string, TraitInfo>;
}

/** Planet stat icons, from the game's text icons. */
const PLANET_ICONS = [
  "GFX_text_pops",
  "GFX_text_job",
  "GFX_text_housing",
  "GFX_text_stability",
  "GFX_text_crime",
  "GFX_text_amenities",
  "GFX_text_building",
  "GFX_text_district",
  "GFX_text_districtadd",
  "GFX_text_job_unemployment",
  "GFX_text_job_enforcer",
  "GFX_resource_strategic",
] as const;

export interface GameDataWithIcons extends GameData {
  icons: Map<string, Rgba>;
  /** Icon id → its colour (`res:minerals` → red), for charts in the game's colours. */
  colours: Map<string, string>;
}

class NotGameFolderError extends Error {
  constructor() {
    super(
      "That folder doesn't look like the Stellaris install folder (no localisation/english inside). " +
        "In Steam: right-click Stellaris → Manage → Browse local files, and use that folder.",
    );
  }
}

const text = async (blob: Blob | null) => (blob ? (await blob.text()).replace(/^﻿/, "") : "");

function isCombatComponent(key: string, c: ComponentInfo): boolean {
  return c.kind !== "" || c.damageType !== "" || /HANGAR|STRIKE_CRAFT/i.test(key);
}

export async function readGameData(
  source: FileSource,
  progress: (message: string) => void = () => {},
): Promise<GameDataWithIcons> {
  const locFiles = (await source.list("localisation/english", true)).filter((p) =>
    p.endsWith(".yml"),
  );
  if (!locFiles.length) throw new NotGameFolderError();

  let version = "unknown";
  try {
    const settings = JSON.parse(await text(await source.read("launcher-settings.json")));
    version = String(settings.rawVersion ?? settings.version ?? version);
  } catch {
    // Older installs have no launcher-settings.json; the version is informational only.
  }

  progress(`Reading ${locFiles.length} localisation files…`);
  const loc = new Map<string, string>();
  for (const path of locFiles) parseLocFile(await text(await source.read(path)), loc);

  progress("Reading weapon templates…");
  const components = new Map<string, ComponentInfo>();
  for (const path of await source.list("common/component_templates")) {
    if (path.endsWith(".txt"))
      parseComponentTemplates(await text(await source.read(path)), components);
  }

  progress("Reading deposits, jobs and zones…");
  const planets = await readPlanetData(source);
  for (const [key, z] of planets.zones ?? []) z.name = localise(loc, key);

  progress("Reading leader traits…");
  const vars = await scriptedVariables(source);
  const traits = new Map<string, TraitInfo>();
  for (const t of await readTexts(source, "common/traits")) parseLeaderTraits(t, vars, traits);
  for (const [key, trait] of traits) trait.name = localise(loc, key);

  progress("Reading icons…");
  const sprites = new Map<string, SpriteInfo>();
  for (const path of await source.list("interface")) {
    if (path.endsWith(".gfx")) parseSprites(await text(await source.read(path)), sprites);
  }
  const wanted = new Set<string>([...STAT_ICONS, ...PLANET_ICONS]);
  for (const [key, c] of components) if (c.icon && isCombatComponent(key, c)) wanted.add(c.icon);
  for (const z of planets.zones?.values() ?? []) if (z.icon) wanted.add(z.icon);
  const icons = new Map<string, Rgba>();
  const decode = async (path: string, frames = 1) => {
    const blob = await source.read(path);
    return blob ? decodeDds(new Uint8Array(await blob.arrayBuffer()), 1, frames) : null;
  };
  for (const name of wanted) {
    const sprite = sprites.get(name);
    const image = sprite ? await decode(sprite.texture, sprite.frames) : null;
    if (image) icons.set(name, image);
  }
  // Resource and district icons go by file name: resources/exotic_gases.dds, districts/district_city.dds.
  const colours = new Map<string, string>();
  for (const { key } of planets.resources) {
    const base = "gfx/interface/icons/resources/";
    for (const file of [key, `${key}_large`, `${key.replace(/^sr_/, "")}_large`]) {
      const image = await decode(`${base}${file}.dds`);
      if (image) {
        icons.set(`res:${key}`, image);
        const colour = iconColour(image);
        if (colour) colours.set(`res:${key}`, colour);
        break;
      }
    }
  }
  for (const path of await source.list("gfx/interface/icons/districts")) {
    const m = /\/(district_\w+)\.dds$/i.exec(path);
    const image = m ? await decode(path) : null;
    if (m && image) icons.set(`district:${(m[1] as string).toLowerCase()}`, image);
  }

  // Job icons go by their icon name: jobs/job_telepath.dds, as `job:<job type>`.
  const byIcon = new Map<string, Rgba | null>();
  for (const [job, icon] of planets.jobIcons ?? []) {
    if (!byIcon.has(icon))
      byIcon.set(icon, await decode(`gfx/interface/icons/jobs/job_${icon}.dds`));
    const image = byIcon.get(icon);
    if (image) icons.set(`job:${job}`, image);
  }

  return { version, loc, components, planets, traits, icons, colours };
}

/** Every .txt file in a folder, in file-name order (the game's load order). */
async function readTexts(source: FileSource, dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const path of (await source.list(dir)).sort()) {
    if (path.endsWith(".txt")) out.push(await text(await source.read(path)));
  }
  return out;
}

async function scriptedVariables(source: FileSource): Promise<Map<string, number>> {
  const vars = new Map<string, number>();
  for (const t of await readTexts(source, "common/scripted_variables")) collectVariables(t, vars);
  return vars;
}

/** Inline scripts in one folder, keyed the way scripts name them (`output/foundry_output`). */
async function inlineScripts(source: FileSource, dir: string, into: Map<string, string>) {
  for (const path of await source.list(`common/inline_scripts/${dir}`)) {
    const file = /([^/]+)\.txt$/i.exec(path)?.[1];
    if (file) into.set(`${dir}/${file}`.toLowerCase(), await text(await source.read(path)));
  }
}

async function readPlanetData(source: FileSource): Promise<PlanetGameData> {
  const vars = await scriptedVariables(source);
  const resources = (await readTexts(source, "common/strategic_resources")).flatMap(parseResources);
  const keys = resources.map((r) => r.key);
  const deposits = new Map<string, DepositInfo>();
  for (const t of await readTexts(source, "common/deposits"))
    parseDeposits(t, vars, keys, deposits);

  const scripts = new Map<string, string>();
  await inlineScripts(source, "zones", scripts);
  await inlineScripts(source, "output", scripts);
  const jobs = new Map<string, string>();
  const jobIcons = new Map<string, string>();
  const jobOutput = new Map<string, JobOutput>();
  for (const t of await readTexts(source, "common/pop_jobs")) {
    parseJobs(t, jobs, jobIcons);
    parseJobOutput(t, scripts, vars, jobOutput);
  }
  const categoryParents = new Map<string, string>();
  const hiddenCategories = new Set<string>();
  for (const t of await readTexts(source, "common/economic_categories"))
    parseEconomicCategories(t, categoryParents, hiddenCategories);
  const zones = new Map<string, ZoneInfo>();
  for (const t of await readTexts(source, "common/zones")) parseZones(t, scripts, keys, zones);
  const buildings = new Map<string, BuildingInfo>();
  for (const t of await readTexts(source, "common/buildings")) parseBuildings(t, buildings);
  linkZoneUpkeep(zones, buildings, new Set(resources.filter(isStrategic).map((r) => r.key)));
  const traitWorkforce = new Map<string, Record<string, number>>();
  for (const t of await readTexts(source, "common/traits"))
    parseTraitWorkforce(t, vars, traitWorkforce);
  const workforceAliases = new Map<string, string[]>();
  for (const t of await readTexts(source, "common/static_modifiers"))
    parseWorkforceAliases(t, workforceAliases);
  return {
    deposits,
    jobs,
    jobIcons,
    resources,
    zones,
    jobOutput,
    categoryParents,
    hiddenCategories,
    traitWorkforce,
    workforceAliases,
  };
}
