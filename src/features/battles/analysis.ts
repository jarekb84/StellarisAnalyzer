import {
  type BattleRecord,
  type DamageRow,
  type DesignInfo,
  type FleetRecord,
  type KillRow,
  LAYERS,
  type Layer,
  type Layered,
  type ShotRow,
  type WeaponInfo,
} from "./types";

/** The combat data a report renders: one battle, or several merged into one view. */
export interface CombatView {
  dmgOut: DamageRow[];
  dmgIn: DamageRow[];
  shotsOut: ShotRow[];
  shotsIn: ShotRow[];
  pdOut: KillRow[];
  pdIn: KillRow[];
  theirs: FleetRecord[];
  ours: FleetRecord[];
  weapons: Record<string, WeaponInfo>;
  designs: Record<string, DesignInfo>;
}

/** Concatenate battles; enemy fleet indices are offset so per-fleet rows stay distinct. */
export function mergeBattles(battles: BattleRecord[]): CombatView {
  const view: CombatView = {
    dmgOut: [],
    dmgIn: [],
    shotsOut: [],
    shotsIn: [],
    pdOut: [],
    pdIn: [],
    theirs: [],
    ours: [],
    weapons: {},
    designs: {},
  };
  for (const b of battles) {
    const off = view.theirs.length;
    const shift = <T extends { fleet: number }>(rows: T[]) =>
      rows.map((r) => ({ ...r, fleet: r.fleet + off }));
    view.dmgOut.push(...shift(b.dmgOut));
    view.dmgIn.push(...shift(b.dmgIn));
    view.shotsOut.push(...shift(b.shotsOut));
    view.shotsIn.push(...shift(b.shotsIn));
    view.pdOut.push(...shift(b.pdOut));
    view.pdIn.push(...shift(b.pdIn));
    view.theirs.push(...b.theirs);
    view.ours.push(...b.ours);
    Object.assign(view.weapons, b.weapons);
    Object.assign(view.designs, b.designs);
  }
  return view;
}

export class Damage {
  readonly dealt: Layered = { hitpoints: 0, armor: 0, shields: 0 };
  readonly base: Layered = { hitpoints: 0, armor: 0, shields: 0 };

  /** Add a row, or a `share` of it (a weapon's damage split across the ships carrying it). */
  add(row: { dealt: Layered; base: Layered }, share = 1): this {
    for (const l of LAYERS) {
      this.dealt[l] += row.dealt[l] * share;
      this.base[l] += row.base[l] * share;
    }
    return this;
  }

  get total(): number {
    return this.dealt.hitpoints + this.dealt.armor + this.dealt.shields;
  }

  /** Damage ÷ the weapon's base damage on that layer. Over 1 = strong against it. */
  efficiency(layer?: Layer): number | null {
    const dealt = layer ? this.dealt[layer] : this.total;
    const base = layer
      ? this.base[layer]
      : this.base.hitpoints + this.base.armor + this.base.shields;
    return base ? dealt / base : null;
  }
}

export class Shots {
  hits = 0;
  misses = 0;
  evades = 0;

  add(s: { hits: number; misses: number; evades: number }, share = 1): this {
    this.hits += s.hits * share;
    this.misses += s.misses * share;
    this.evades += s.evades * share;
    return this;
  }

  get total(): number {
    return this.hits + this.misses + this.evades;
  }

  ratio(attr: "hits" | "misses" | "evades"): number | null {
    return this.total ? this[attr] / this.total : null;
  }
}

function groupBy<R, K, A extends { add(r: R): unknown }>(
  rows: R[],
  key: (r: R) => K,
  make: () => A,
) {
  const out = new Map<K, A>();
  for (const r of rows) {
    const k = key(r);
    let acc = out.get(k);
    if (!acc) {
      acc = make();
      out.set(k, acc);
    }
    acc.add(r);
  }
  return out;
}

export const damageByWeapon = (rows: DamageRow[]) =>
  groupBy(
    rows,
    (r) => r.weapon,
    () => new Damage(),
  );
export const damageByFleet = (rows: DamageRow[]) =>
  groupBy(
    rows,
    (r) => r.fleet,
    () => new Damage(),
  );
export const shotsByWeapon = (rows: ShotRow[]) =>
  groupBy(
    rows,
    (r) => r.weapon,
    () => new Shots(),
  );

export function totalDamage(rows: DamageRow[]): Damage {
  const d = new Damage();
  for (const r of rows) d.add(r);
  return d;
}

export function totalShots(rows: ShotRow[]): Shots {
  const s = new Shots();
  for (const r of rows) s.add(r);
  return s;
}

export function layerShares(rows: DamageRow[]): { shares: Layered; total: Damage } {
  const total = totalDamage(rows);
  const t = total.total || 1;
  return {
    total,
    shares: {
      hitpoints: total.dealt.hitpoints / t,
      armor: total.dealt.armor / t,
      shields: total.dealt.shields / t,
    },
  };
}

export function profileWord(d: Damage): "anti-shield" | "anti-armor" | null {
  const eff = (l: Layer) => (d.dealt[l] >= 1 ? d.efficiency(l) : null);
  const s = eff("shields");
  const a = eff("armor");
  if (s && s >= 1.2 && (!a || a < 1)) return "anti-shield";
  if (a && a >= 1.2 && (!s || s < 1)) return "anti-armor";
  return null;
}

export interface MissileDefense {
  /** Missiles/torpedoes shot down by point defense. */
  killed: number;
  /** Missile shots that reached a target and resolved as hit / miss / evade. */
  resolved: number;
  hits: number;
  craftKilled: number;
}

/** `incoming`: how our PD did against their missiles. Otherwise: how theirs did against ours. */
export function missileDefense(view: CombatView, incoming: boolean): MissileDefense {
  const kills = incoming ? view.pdOut : view.pdIn;
  let killed = 0;
  let craftKilled = 0;
  for (const k of kills) {
    killed += k.counts.missile ?? 0;
    craftKilled += (k.counts.strike_craft ?? 0) + (k.counts.strike_crafts ?? 0);
  }
  let resolved = 0;
  let hits = 0;
  for (const s of incoming ? view.shotsIn : view.shotsOut) {
    if (view.weapons[s.weapon]?.kind === "missile") {
      resolved += s.hits + s.misses + s.evades;
      hits += s.hits;
    }
  }
  return { killed, resolved, hits, craftKilled };
}

export interface DesignGroup {
  key: string;
  name: string;
  size: string;
  shots: Shots;
  byWeapon: Map<string, number>;
  fleets: Set<number>;
  designIds: Set<string>;
}

/**
 * Shots grouped by the design that was shot at, by name + hull: an upgraded
 * design gets a new id but keeps its name, and that's what the player sees.
 */
export function shotsByDesign(view: CombatView, rows: ShotRow[]): DesignGroup[] {
  const out = new Map<string, DesignGroup>();
  for (const r of rows) {
    const info = view.designs[r.design] ?? { name: `Design #${r.design}`, size: "" };
    const key = `${info.name}|${info.size}`;
    let g = out.get(key);
    if (!g) {
      g = {
        key,
        name: info.name,
        size: info.size,
        shots: new Shots(),
        byWeapon: new Map(),
        fleets: new Set(),
        designIds: new Set(),
      };
      out.set(key, g);
    }
    g.shots.add(r);
    g.byWeapon.set(r.weapon, (g.byWeapon.get(r.weapon) ?? 0) + r.hits + r.misses + r.evades);
    g.fleets.add(r.fleet);
    g.designIds.add(r.design);
  }
  return [...out.values()].sort((a, b) => b.shots.total - a.shots.total);
}

export const shipsIn = (f: FleetRecord) => f.sizes.reduce((n, s) => n + s.count, 0);
export const lostIn = (f: FleetRecord) => f.sizes.reduce((n, s) => n + s.lost, 0);
