import { type ComponentInfo, parseComponentTemplates } from "./components";
import { decodeDds, type Rgba } from "./dds";
import { parseLocFile } from "./loc";
import {
  collectVariables,
  type DepositInfo,
  type PlanetGameData,
  parseDeposits,
  parseJobs,
  parseResources,
} from "./planets";
import type { FileSource } from "./source";
import { parseSprites, type SpriteInfo } from "./sprites";

/** Header icons used by the weapon tables, from the game's own combat stats window. */
export const STAT_ICONS = [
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
}

export interface GameDataWithIcons extends GameData {
  icons: Map<string, Rgba>;
}

export class NotGameFolderError extends Error {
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

  progress("Reading deposits and jobs…");
  const planets = await readPlanetData(source);

  progress("Reading icons…");
  const sprites = new Map<string, SpriteInfo>();
  for (const path of await source.list("interface")) {
    if (path.endsWith(".gfx")) parseSprites(await text(await source.read(path)), sprites);
  }
  const wanted = new Set<string>(STAT_ICONS);
  for (const [key, c] of components) if (c.icon && isCombatComponent(key, c)) wanted.add(c.icon);
  const icons = new Map<string, Rgba>();
  for (const name of wanted) {
    const sprite = sprites.get(name);
    const blob = sprite ? await source.read(sprite.texture) : null;
    if (!sprite || !blob) continue;
    const image = decodeDds(new Uint8Array(await blob.arrayBuffer()), 1, sprite.frames);
    if (image) icons.set(name, image);
  }

  return { version, loc, components, planets, icons };
}

async function readTexts(source: FileSource, dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const path of await source.list(dir)) {
    if (path.endsWith(".txt")) out.push(await text(await source.read(path)));
  }
  return out;
}

async function readPlanetData(source: FileSource): Promise<PlanetGameData> {
  const vars = new Map<string, number>();
  for (const t of await readTexts(source, "common/scripted_variables")) collectVariables(t, vars);
  const resources = (await readTexts(source, "common/strategic_resources")).flatMap(parseResources);
  const keys = resources.map((r) => r.key);
  const deposits = new Map<string, DepositInfo>();
  for (const t of await readTexts(source, "common/deposits"))
    parseDeposits(t, vars, keys, deposits);
  const jobs = new Map<string, string>();
  for (const t of await readTexts(source, "common/pop_jobs")) parseJobs(t, jobs);
  return { deposits, jobs, resources };
}
