/**
 * Groupings of a battle's fire slices: a tree by any order of fleet, design and weapon (the
 * Damage and Defenses sections), and the force summary (side → fleet → design).
 */
import { Damage, Shots } from "./analysis";
import type { Carrier } from "./designs";
import { type Part, type Parts, Sources } from "./parts";
import type { DesignInfo, FleetRecord } from "./types";

export type Level = "fleet" | "design" | "weapon";
export type Side = "ours" | "theirs";

export interface BreakdownNode {
  /** Unique within the tree: the path of group keys. */
  key: string;
  /** "group": a row naming the list below it (weaponTree.ts). */
  level: Level | "group";
  /** A fleet index, design id or weapon key from the group; "-1" / "": not matched. */
  id: string;
  damage: Damage;
  shots: Shots;
  /** Whether its damage, and its shots, hold whole recorded rows (else they're split off one). */
  dmgExact: boolean;
  shotsExact: boolean;
  /** Fleet indices and design ids the group covers. */
  fleets: Set<number>;
  designs: Set<string>;
  children: BreakdownNode[];
  /** Whose fleet or design the row is, when not the table's side. */
  side?: Side;
  /** One of our designs listed from its loadout: what it carries, and how many fought. */
  carry?: Carrier;
}

export interface ViewNames {
  ours: FleetRecord[];
  theirs: FleetRecord[];
  designs: Record<string, DesignInfo>;
}

/** How slices group at each level. */
export type GroupKey = (level: Level, part: Part) => string;

const UNMATCHED = "?";

/**
 * Fleets by fleet id (one fleet across merged battles is one group); designs by name and
 * hull, since an upgraded design gets a new id but keeps its name; weapons by template.
 */
export function groupKeys(view: ViewNames, side: Side): GroupKey {
  const fleets = side === "ours" ? view.ours : view.theirs;
  return (level, p) => {
    if (level === "fleet") return fleets[p.fleet]?.id ?? UNMATCHED;
    if (level === "design") {
      if (!p.design) return UNMATCHED;
      const d = view.designs[p.design];
      return d ? `${d.name}|${d.size}` : `#${p.design}`;
    }
    return p.weapon;
  };
}

const idOf = (level: Level, p: Part) =>
  level === "fleet" ? String(p.fleet) : level === "design" ? p.design : p.weapon;

const unmatched = (n: { level: Level | "group"; id: string }) =>
  (n.level === "fleet" && n.id === "-1") || (n.level === "design" && !n.id);

/** Biggest damage first, then most shots; groups that couldn't be matched last. */
function byWeight(a: BreakdownNode, b: BreakdownNode) {
  return (
    Number(unmatched(a)) - Number(unmatched(b)) ||
    b.damage.total - a.damage.total ||
    b.shots.total - a.shots.total
  );
}

export function sumParts(parts: Part[]) {
  const damage = new Damage();
  const shots = new Shots();
  const dmgFrom = new Sources();
  const shotsFrom = new Sources();
  for (const p of parts) {
    damage.add(p.damage);
    shots.add(p.shots);
    dmgFrom.merge(p.dmgFrom);
    shotsFrom.merge(p.shotsFrom);
  }
  return { damage, shots, dmgExact: dmgFrom.exact, shotsExact: shotsFrom.exact };
}

/** Group slices by the first level, each group by the next, and so on. */
export function breakdown(
  parts: Part[],
  levels: Level[],
  keyOf: GroupKey,
  prefix = "",
): BreakdownNode[] {
  const [level, ...rest] = levels;
  if (!level) return [];
  const groups = new Map<string, Part[]>();
  for (const p of parts) {
    const k = keyOf(level, p);
    const list = groups.get(k);
    if (list) list.push(p);
    else groups.set(k, [p]);
  }
  const nodes = [...groups].map(([k, list]): BreakdownNode => {
    const key = `${prefix}/${level}:${k}`;
    const first = list[0] as Part;
    return {
      key,
      level,
      id: idOf(level, first),
      ...sumParts(list),
      fleets: new Set(list.map((p) => p.fleet)),
      designs: new Set(list.map((p) => p.design).filter(Boolean)),
      children: breakdown(list, rest, keyOf, key),
    };
  });
  return nodes.sort(byWeight);
}

/** Every key in a tree, for "expand all". */
export function allKeys(nodes: { key: string; children: { key: string }[] }[]): string[] {
  return nodes.flatMap((n) => [n.key, ...allKeys(n.children as typeof nodes)]);
}

export interface ForceNode {
  key: string;
  level: "side" | "fleet" | "design";
  side: Side;
  /** Fleet index or design id ("-1" / "": not matched); the side for side rows. */
  id: string;
  /** What it dealt: recorded per enemy fleet; estimated per one of our fleets or designs. */
  dealt: Damage;
  /** What it took: recorded per enemy fleet; estimated per class or one of ours. */
  taken: Damage;
  /** Shots aimed at it, recorded per design. */
  shotsAt: Shots;
  /** The recorded rows each value draws on: exact when it holds all of each. */
  dealtFrom: Sources;
  takenFrom: Sources;
  shotsFrom: Sources;
  fleets: Set<number>;
  designs: Set<string>;
  children: ForceNode[];
}

function forceNode(key: string, level: ForceNode["level"], side: Side, id: string): ForceNode {
  const n: ForceNode = {
    key,
    level,
    side,
    id,
    dealt: new Damage(),
    taken: new Damage(),
    shotsAt: new Shots(),
    dealtFrom: new Sources(),
    takenFrom: new Sources(),
    shotsFrom: new Sources(),
    fleets: new Set(),
    designs: new Set(),
    children: [],
  };
  if (level === "fleet") n.fleets.add(Number(id));
  if (level === "design" && id) n.designs.add(id);
  return n;
}

function sideSummary(view: ViewNames, side: Side, fire: Part[], hits: Part[]): ForceNode {
  const fleets = side === "ours" ? view.ours : view.theirs;
  const keyOf = groupKeys(view, side);
  const top = forceNode(side, "side", side, side);
  const byFleet = new Map<string, ForceNode>();
  const fleetAt = (i: number) => {
    const k = fleets[i]?.id ?? UNMATCHED;
    let n = byFleet.get(k);
    if (!n) {
      n = forceNode(`${side}/${k}`, "fleet", side, fleets[i] ? String(i) : "-1");
      byFleet.set(k, n);
    }
    n.fleets.add(i);
    return n;
  };
  const designAt = (fleet: ForceNode, p: Part) => {
    const k = `${fleet.key}/${keyOf("design", p)}`;
    let n = fleet.children.find((c) => c.key === k);
    if (!n) {
      n = forceNode(k, "design", side, p.design);
      fleet.children.push(n);
    }
    if (p.design) n.designs.add(p.design);
    n.fleets.add(p.fleet);
    return n;
  };
  // Every fleet shows, and every design our fleets fly, even ones that never fired.
  fleets.forEach((f, i) => {
    const node = fleetAt(i);
    for (const d of side === "ours" ? f.designsAfter : [])
      designAt(node, { fleet: i, design: d.design, weapon: "" } as Part);
  });
  // Their fire is never split by class (that would need their loadouts), so it stays on the
  // fleet; anything else unmatched gets its own child, so children add up to the fleet.
  const dealt = (n: ForceNode, p: Part) => {
    n.dealt.add(p.damage);
    n.dealtFrom.merge(p.dmgFrom);
  };
  const took = (n: ForceNode, p: Part) => {
    n.taken.add(p.damage);
    n.takenFrom.merge(p.dmgFrom);
    n.shotsAt.add(p.shots);
    n.shotsFrom.merge(p.shotsFrom);
  };
  for (const p of fire) {
    const f = fleetAt(p.fleet);
    dealt(f, p);
    if (side === "ours") dealt(designAt(f, p), p);
  }
  for (const p of hits) {
    const f = fleetAt(p.fleet);
    took(f, p);
    took(designAt(f, p), p);
  }
  const weight = (n: ForceNode) => n.dealt.total + n.taken.total;
  for (const f of byFleet.values()) {
    f.children.sort(
      (a, b) =>
        Number(!a.id) - Number(!b.id) || weight(b) - weight(a) || b.shotsAt.total - a.shotsAt.total,
    );
    top.dealt.add(f.dealt);
    top.taken.add(f.taken);
    top.shotsAt.add(f.shotsAt);
    top.dealtFrom.merge(f.dealtFrom);
    top.takenFrom.merge(f.takenFrom);
    top.shotsFrom.merge(f.shotsFrom);
    for (const i of f.fleets) top.fleets.add(i);
  }
  top.children = [...byFleet.values()].sort(
    (a, b) => Number(a.id === "-1") - Number(b.id === "-1") || weight(b) - weight(a),
  );
  return top;
}

/** Our forces and theirs: what each side, fleet and design dealt and took. */
export function forceSummary(view: ViewNames, parts: Parts): ForceNode[] {
  return [
    sideSummary(view, "ours", parts.ourFire, parts.onUs),
    sideSummary(view, "theirs", parts.theirFire, parts.onThem),
  ];
}
