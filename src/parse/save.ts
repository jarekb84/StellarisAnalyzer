/**
 * Turn a Stellaris save into battle records.
 *
 * Each COMBAT_STATS message (the one behind the "Fleet Combat Stats" popup) holds:
 *   fleets / enemy                our side's fleets / the other side's fleets
 *   date, reason                  battle start date, why it ended (e.g. no_more_enemies)
 *   damage_outgoing/_incoming     per weapon template × enemy fleet: damage + base damage per layer
 *   hit_ratio_outgoing/_incoming  per weapon template × TARGET design × enemy fleet: hits/misses/evades
 *   targetables_killed_*          point-defense kills per enemy fleet
 *
 * `fleet_index` always indexes the *enemy* side's fleets. Which of our own fleets or
 * ships fired is not recorded. The message lives about two game-months.
 */
import { unzipSync } from "fflate";
import {
  type BattleRecord,
  type DamageRow,
  type DesignInfo,
  type EnemyRef,
  type FleetRecord,
  type KillRow,
  LAYERS,
  type Layered,
  type ShotRow,
  type WeaponInfo,
} from "@/domain/types";
import type { ComponentInfo } from "@/gamedata/components";
import { type Loc, localise, renderName } from "@/gamedata/loc";
import { indexChildren, PdxNode, parse, parseBlock, type Range, topLevelSections } from "./pdx";

export interface SaveMeta {
  name: string;
  date: string;
  version: string;
}

export interface SaveExtract {
  meta: SaveMeta;
  battles: BattleRecord[];
  /** fleet id -> military power, for every armed fleet in the save. */
  power: Record<string, number>;
}

export interface ExtractOptions {
  playthroughId: string;
  saveName: string;
  loc: Loc;
  components: ReadonlyMap<string, ComponentInfo>;
}

const SECTIONS = new Set([
  "name",
  "date",
  "version",
  "player",
  "message",
  "fleet",
  "ships",
  "ship_design",
  "galactic_object",
  "country",
  "species_db",
  "war",
]);

/** Unzip a .sav (or accept a bare gamestate) into text. */
export function readSaveText(bytes: Uint8Array): string {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const raw = isZip ? unzipSync(bytes, { filter: (f) => f.name === "gamestate" }).gamestate : bytes;
  if (!raw) throw new Error("This .sav has no gamestate inside. Is it a Stellaris save?");
  return new TextDecoder("utf-8").decode(raw);
}

const emptyLayered = (): Layered => ({ hitpoints: 0, armor: 0, shields: 0 });

const intOf = (node: PdxNode, key: string) => Math.trunc(node.num(key));

/** A lazily parsed top-level `id={...}` table such as `fleet` or `ship_design`. */
class Table {
  private readonly index: Map<string, Range>;
  private readonly cache = new Map<string, PdxNode | null>();

  constructor(
    private readonly text: string,
    range: Range | undefined,
  ) {
    this.index = range ? indexChildren(text, range) : new Map();
  }

  get(id: string | undefined): PdxNode | null {
    if (id === undefined) return null;
    let hit = this.cache.get(id);
    if (hit === undefined) {
      const r = this.index.get(id);
      hit = r ? parseBlock(this.text, r) : null;
      this.cache.set(id, hit);
    }
    return hit;
  }

  entries(): IterableIterator<[string, Range]> {
    return this.index.entries();
  }
}

function scalarAt(text: string, range: Range, key: string): string | undefined {
  // Fleet bodies are tab-indented two levels deep; only accept the fleet's own field.
  const needle = `\n\t\t${key}=`;
  const i = text.indexOf(needle, range[0]);
  if (i < 0 || i >= range[1]) return undefined;
  const s = i + needle.length;
  let e = s;
  while (e < range[1] && text.charCodeAt(e) > 32) e++;
  return text.slice(s, e);
}

function list(node: PdxNode | undefined): string[] {
  return (node?.values() ?? []).filter((v): v is string => typeof v === "string");
}

function readDamage(block: PdxNode | undefined): DamageRow[] {
  return (block?.nodes() ?? []).map((row) => {
    const dealt = emptyLayered();
    const base = emptyLayered();
    for (const layer of LAYERS) {
      dealt[layer] = row.num(`damage_${layer}`);
      base[layer] = row.num(`base_damage_${layer}`);
    }
    return { weapon: row.str("template") ?? "?", fleet: intOf(row, "fleet_index"), dealt, base };
  });
}

function readShots(block: PdxNode | undefined): ShotRow[] {
  return (block?.nodes() ?? []).map((row) => ({
    weapon: row.str("template") ?? "?",
    design: row.node("ship_design_implementation")?.str("design") ?? "",
    fleet: intOf(row, "fleet_index"),
    hits: intOf(row, "hits"),
    misses: intOf(row, "misses"),
    evades: intOf(row, "evades"),
  }));
}

function readKills(block: PdxNode | undefined): KillRow[] {
  return (block?.nodes() ?? []).map((row) => {
    const counts: Record<string, number> = {};
    for (const [k, v] of row.items())
      if (k !== "fleet_index" && typeof v === "string") counts[k] = Number(v) || 0;
    return { fleet: intOf(row, "fleet_index"), counts };
  });
}

export function extractSave(text: string, opts: ExtractOptions): SaveExtract {
  const { loc } = opts;
  const sections = topLevelSections(text, SECTIONS);
  const first = (key: string) => sections.get(key)?.[0];
  const scalar = (key: string) => {
    const r = first(key);
    return r ? (parse(text, r[0], r[1]).str(key) ?? "") : "";
  };
  const meta: SaveMeta = { name: scalar("name"), date: scalar("date"), version: scalar("version") };

  const fleets = new Table(text, first("fleet"));
  const power: Record<string, number> = {};
  for (const [id, range] of fleets.entries()) {
    const p = Number(scalarAt(text, range, "military_power"));
    if (p > 0) power[id] = Math.round(p);
  }

  const messages: PdxNode[] = [];
  for (const [s, e] of sections.get("message") ?? []) {
    const hit = text.indexOf('"COMBAT_STATS"', s);
    if (hit < 0 || hit > e) continue;
    const m = parse(text, s, e).node("message");
    if (m?.node("combat_stats")) messages.push(m);
  }
  if (!messages.length) return { meta, battles: [], power };

  const ships = new Table(text, first("ships"));
  const designs = new Table(text, first("ship_design"));
  const systems = new Table(text, first("galactic_object"));
  const countries = new Table(text, first("country"));
  const species = new Table(text, first("species_db"));
  const warRange = first("war");
  const wars = warRange ? (parse(text, warRange[0], warRange[1]).node("war")?.items() ?? []) : [];

  const designInfo = (id: string): DesignInfo => {
    const node = designs.get(id);
    if (!node) return { name: `Design #${id} (retired)`, size: "" };
    let size = "";
    for (const stage of node.node("growth_stages")?.nodes() ?? []) {
      const key = stage.str("ship_size");
      if (key) {
        size = localise(loc, key);
        break;
      }
    }
    return { name: renderName(loc, node.get("name")), size };
  };

  const fleetRecord = (node: PdxNode): FleetRecord => {
    const keys = list(node.node("ship_size_key"));
    const counts = list(node.node("ship_size_count"));
    const lost = list(node.node("ship_size_count_lost"));
    const leader = node.node("leader");
    const id = node.str("fleet") ?? "";
    const live = fleets.get(id);
    const after = new Map<string, number>();
    for (const shipId of list(live?.node("ships"))) {
      const design = ships.get(shipId)?.node("ship_design_implementation")?.str("design");
      if (design) after.set(design, (after.get(design) ?? 0) + 1);
    }
    const leaderName = leader?.get("name");
    return {
      id,
      name: node.str("fleet_name") ?? "?",
      countryId: node.str("country") ?? "",
      countryName: node.str("country_name") ?? "?",
      sizes: keys.map((k, i) => ({
        name: localise(loc, k),
        count: Number(counts[i] ?? 0),
        lost: Number(lost[i] ?? 0),
      })),
      leader: leaderName === undefined ? null : renderName(loc, leaderName),
      traits: (leader?.all("trait") ?? [])
        .filter((t): t is string => typeof t === "string" && !t.startsWith("subclass"))
        .map((t) => localise(loc, t)),
      powerAfter: live ? Math.round(live.num("military_power")) : null,
      alive: live !== null,
      designsAfter: [...after]
        .map(([design, count]) => ({ design, count }))
        .sort((a, b) => b.count - a.count),
    };
  };

  const warName = (ourCountries: Set<string>, enemy: string): string | null => {
    let best: { name: string; start: string } | null = null;
    for (const [, w] of wars) {
      if (!(w instanceof PdxNode)) continue;
      const side = (k: string) =>
        new Set((w.node(k)?.nodes() ?? []).map((p) => p.str("country") ?? ""));
      const a = side("attackers");
      const d = side("defenders");
      const ours = [...ourCountries];
      const opposed =
        (ours.some((c) => a.has(c)) && d.has(enemy)) ||
        (ours.some((c) => d.has(c)) && a.has(enemy));
      const start = w.str("start_date") ?? "";
      if (opposed && (!best || start > best.start))
        best = { name: renderName(loc, w.get("name")), start };
    }
    return best?.name ?? null;
  };

  const battles = messages.map((m): BattleRecord => {
    const cs = m.node("combat_stats") as PdxNode;
    const ours = (cs.node("fleets")?.nodes() ?? []).map(fleetRecord);
    const theirs = (cs.node("enemy")?.nodes() ?? []).map(fleetRecord);
    const systemId = m.node("coordinate")?.str("origin") ?? "";
    const system = systems.get(systemId);
    const dmgOut = readDamage(cs.node("damage_outgoing"));
    const dmgIn = readDamage(cs.node("damage_incoming"));
    const shotsOut = readShots(cs.node("hit_ratio_outgoing"));
    const shotsIn = readShots(cs.node("hit_ratio_incoming"));

    const designMap: Record<string, DesignInfo> = {};
    const designIds = [
      ...shotsOut.map((s) => s.design),
      ...shotsIn.map((s) => s.design),
      ...ours.flatMap((f) => f.designsAfter.map((d) => d.design)),
    ];
    for (const id of designIds) if (id && !designMap[id]) designMap[id] = designInfo(id);

    const weapons: Record<string, WeaponInfo> = {};
    for (const row of [...dmgOut, ...dmgIn, ...shotsOut, ...shotsIn]) {
      if (weapons[row.weapon]) continue;
      const c = opts.components.get(row.weapon);
      weapons[row.weapon] = {
        name: localise(loc, row.weapon),
        kind: c?.kind ?? "",
        damageType: c?.damageType ?? "",
        icon: c?.icon ?? null,
      };
    }

    const ourCountries = new Set(ours.map((f) => f.countryId));
    const enemies = new Map<string, EnemyRef>();
    for (const f of theirs) {
      const existing = enemies.get(f.countryId);
      const shipsIn = f.sizes.reduce((n, s) => n + s.count, 0);
      if (existing) {
        existing.ships += shipsIn;
        continue;
      }
      const country = countries.get(f.countryId);
      const sp = species.get(country?.str("founder_species_ref"));
      enemies.set(f.countryId, {
        countryId: f.countryId,
        countryName: f.countryName,
        countryType: country?.str("type") ?? "",
        species: sp ? renderName(loc, sp.get("name")) : null,
        speciesClass: sp?.str("class") ? localise(loc, sp.str("class") as string) : null,
        war: warName(ourCountries, f.countryId),
        ships: shipsIn,
      });
    }

    const startDate = cs.str("date") ?? "";
    const endDate = m.str("date") ?? "";
    const ourIds = ours
      .map((f) => f.id)
      .sort()
      .join(",");
    return {
      id: `${opts.playthroughId}|${systemId}|${startDate}|${endDate}|${ourIds}`,
      playthroughId: opts.playthroughId,
      systemId,
      system: system ? renderName(loc, system.get("name")) : "Unknown system",
      startDate,
      endDate,
      reason: cs.str("reason") ?? "",
      ours,
      theirs,
      enemies: [...enemies.values()].sort((a, b) => b.ships - a.ships),
      dmgOut,
      dmgIn,
      shotsOut,
      shotsIn,
      pdOut: readKills(cs.node("targetables_killed_outgoing")),
      pdIn: readKills(cs.node("targetables_killed_incoming")),
      designs: designMap,
      weapons,
      sourceSave: opts.saveName,
      sourceDate: meta.date,
      importedAt: Date.now(),
    };
  });

  battles.sort((a, b) => b.endDate.localeCompare(a.endDate));
  return { meta, battles, power };
}
