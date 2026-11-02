/**
 * Zones (the game's district specializations) and what they mean for planning: which
 * district slots take them, how many building slots they open, which strategic resources
 * their jobs extract, and which their buildings consume.
 *
 * Most zones are inline scripts (`inline_script = { script = zones/shared_x AMOUNT = … }`),
 * expanded here before reading. A zone hosts the buildings of its `included_building_sets`;
 * a building's `upkeep` says what it consumes. A building belongs to several sets (a physics
 * lab is in `research` and `physics`), so it counts toward the zones of its narrowest set.
 */
import { PdxNode, parse } from "@/parse/pdx";

export interface ZoneInfo {
  /** Display name, localised once game text is read; "" until then. */
  name: string;
  /** zone_sets: which district slots take it (urban, food, energy, minerals, habitat_…). */
  sets: string[];
  /** Building sets it hosts. */
  buildingSets: string[];
  /** Building slots it opens. */
  slots: number;
  /** Resources its jobs extract (zone_exotic_gases → exotic_gases). */
  produces: string[];
  /** Strategic resources its buildings use as upkeep, most used first. */
  consumes: string[];
  /** Sprite name of its icon. */
  icon: string;
}

export interface BuildingInfo {
  sets: string[];
  /** Resource keys in its upkeep. */
  upkeep: string[];
}

const strings = (node: PdxNode | undefined) =>
  (node?.values() ?? []).filter((v): v is string => typeof v === "string");

/** Replace each `inline_script` entry by the script's entries, with `$PARAM$`s filled in. */
export function expandInlineScripts(
  node: PdxNode,
  scripts: ReadonlyMap<string, string>,
  depth = 0,
): PdxNode {
  const out = new PdxNode();
  for (const [k, v] of node.entries) {
    if (k === "inline_script" && depth < 4) {
      const name = (v instanceof PdxNode ? v.str("script") : v)?.toLowerCase() ?? "";
      let text = scripts.get(name);
      if (text !== undefined) {
        if (v instanceof PdxNode)
          for (const [pk, pv] of v.items())
            if (typeof pv === "string") text = text.replaceAll(`$${pk}$`, pv);
        out.entries.push(...expandInlineScripts(parse(text), scripts, depth + 1).entries);
        continue;
      }
    }
    out.entries.push([k, v instanceof PdxNode ? expandInlineScripts(v, scripts, depth) : v]);
  }
  return out;
}

/** Every `key = scalar` anywhere inside a node. */
function* scalars(node: PdxNode): Generator<[string, string]> {
  for (const [k, v] of node.entries) {
    if (v instanceof PdxNode) yield* scalars(v);
    else if (k !== null) yield [k, v];
  }
}

const PRODUCES = /^planet_\w+?_(\w+)_produces_add$/;

function readZone(block: PdxNode, resources: readonly string[]): ZoneInfo {
  let slots = block.num("max_buildings");
  const produces: string[] = [];
  for (const key of ["planet_modifier", "triggered_planet_modifier"]) {
    for (const mod of block.all(key)) {
      if (!(mod instanceof PdxNode)) continue;
      for (const [k, v] of scalars(mod)) {
        if (k === "zone_building_slots_add" && !block.get("max_buildings")) slots += Number(v) || 0;
        const m = PRODUCES.exec(k);
        const r = m && resources.find((res) => (m[1] as string).endsWith(res));
        if (r && Number(v) > 0 && !produces.includes(r)) produces.push(r);
      }
    }
  }
  return {
    name: "",
    sets: strings(block.node("zone_sets")),
    buildingSets: strings(block.node("included_building_sets")),
    slots,
    produces,
    consumes: [],
    icon: block.str("icon") ?? "",
  };
}

/** Collect every zone from one common/zones/*.txt file. */
export function parseZones(
  text: string,
  scripts: ReadonlyMap<string, string>,
  resources: readonly string[],
  into: Map<string, ZoneInfo>,
): void {
  for (const [key, block] of parse(text).items()) {
    if (block instanceof PdxNode && !key.startsWith("@"))
      into.set(key, readZone(expandInlineScripts(block, scripts), resources));
  }
}

/** Collect every building's sets and upkeep from one common/buildings/*.txt file. */
export function parseBuildings(text: string, into: Map<string, BuildingInfo>): void {
  for (const [key, block] of parse(text).items()) {
    if (!(block instanceof PdxNode) || key.startsWith("@")) continue;
    const upkeep: string[] = [];
    for (const u of block.node("resources")?.all("upkeep") ?? [])
      if (u instanceof PdxNode) for (const [k] of u.items()) upkeep.push(k);
    into.set(key, { sets: strings(block.node("building_sets")), upkeep });
  }
}

/**
 * Fill each zone's `consumes`: the strategic upkeep of the buildings that make it what it is.
 * A zone's own set is the building set it hosts that the fewest zones share (`physics`, not
 * `research`); a building counts under its narrowest set.
 */
export function linkZoneUpkeep(
  zones: Map<string, ZoneInfo>,
  buildings: ReadonlyMap<string, BuildingInfo>,
  strategic: ReadonlySet<string>,
): void {
  const narrowest = (sets: string[], count: ReadonlyMap<string, number>) =>
    [...sets].sort((x, y) => (count.get(x) ?? 0) - (count.get(y) ?? 0))[0];
  const inBuildings = new Map<string, number>();
  for (const b of buildings.values())
    for (const s of b.sets) inBuildings.set(s, (inBuildings.get(s) ?? 0) + 1);
  const inZones = new Map<string, number>();
  for (const z of zones.values())
    for (const s of z.buildingSets) inZones.set(s, (inZones.get(s) ?? 0) + 1);
  // set → resource → [buildings, first seen]. The resource seen first leads: the core game's
  // files (05_research_buildings) come before DLC and event ones (cosmic storms), which can
  // outnumber the core chain.
  const used = new Map<string, Map<string, [number, number]>>();
  let seen = 0;
  for (const b of buildings.values()) {
    seen++;
    const home = narrowest(b.sets, inBuildings);
    if (!home) continue;
    for (const r of b.upkeep) {
      if (!strategic.has(r)) continue;
      const m = used.get(home) ?? new Map<string, [number, number]>();
      const [n, first] = m.get(r) ?? [0, seen];
      m.set(r, [n + 1, first]);
      used.set(home, m);
    }
  }
  for (const zone of zones.values()) {
    const own = narrowest(zone.buildingSets, inZones);
    zone.consumes = [...(used.get(own ?? "") ?? [])]
      .sort(([, a], [, b]) => a[1] - b[1] || b[0] - a[0])
      .map(([r]) => r);
  }
}
