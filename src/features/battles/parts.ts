/**
 * A battle's fire, cut into slices of (fleet, design, weapon), so any grouping (by weapon,
 * ship or fleet, for either side) is a sum of slices.
 *
 * What the game records, and what's estimated:
 *   their fire per enemy fleet and weapon       recorded (damage_incoming)
 *   our fire landing on each enemy fleet        recorded (damage_outgoing)
 *   shots, hits and dodges per target design    recorded (hit_ratio_*)
 *   our fire per firing ship or fleet           estimated: each weapon's damage and shots split
 *                                               across our ships by how many of it they carry
 *   damage taken per target design              estimated: each weapon × fleet's damage split
 *                                               by the hits each design took
 *   damage taken per one of our fleets          estimated: a design's share split across our
 *                                               fleets by how many of it each flies
 *
 * Each slice remembers which recorded rows it draws on and what share of each (`Sources`). A
 * group holding all of every row it draws on is as good as recorded: a weapon only one design in
 * one fleet carries, a design only one fleet flies. Anything less is a split, and the report shows
 * it only when estimates are on.
 */
import { Damage, Shots } from "./analysis";
import type { DamageRow, FleetRecord, ShotRow } from "./types";

/** A design's components at a growth stage (the last stage when unknown); null if never read. */
export type LoadoutLookup = (design: string, stage?: number) => Record<string, number> | null;

/** Which recorded rows a value draws on, and what share of each. */
export class Sources {
  private readonly shares = new Map<string, number>();

  add(key: string, share: number): this {
    this.shares.set(key, (this.shares.get(key) ?? 0) + share);
    return this;
  }

  merge(other: Sources): this {
    for (const [k, v] of other.shares) this.add(k, v);
    return this;
  }

  /** Holds all of every row it draws on: nothing in it was split off a bigger number. */
  get exact(): boolean {
    for (const v of this.shares.values()) if (v < 1 - 1e-6) return false;
    return true;
  }
}

/** One slice of fire. */
export interface Part {
  /** The fleet that fired (fire) or was hit (hits), indexing its side's fleets; -1: unknown. */
  fleet: number;
  /** The design that fired or was hit; "" when unknown. */
  design: string;
  weapon: string;
  damage: Damage;
  shots: Shots;
  /** The recorded rows its damage and its shots come from. */
  dmgFrom: Sources;
  shotsFrom: Sources;
}

type DamageLike = Parameters<Damage["add"]>[0];
type ShotsLike = Parameters<Shots["add"]>[0];

function addDamage(p: Part, row: DamageLike, source: string, share = 1) {
  p.damage.add(row, share);
  p.dmgFrom.add(source, share);
}

function addShots(p: Part, row: ShotsLike, source: string, share = 1) {
  p.shots.add(row, share);
  p.shotsFrom.add(source, share);
}

export interface Parts {
  /** Our weapons, split across the ships carrying them (estimated). Fleets index `ours`. */
  ourFire: Part[];
  /** Their weapons per firing enemy fleet (recorded; never per design). Fleets index `theirs`. */
  theirFire: Part[];
  /** Our fire landing on their fleets (recorded) and classes (split by hits). */
  onThem: Part[];
  /** Their fire landing on our designs (split by hits) and fleets (by ship count). */
  onUs: Part[];
}

export interface CombatSource {
  ours: FleetRecord[];
  theirs: FleetRecord[];
  dmgOut: DamageRow[];
  dmgIn: DamageRow[];
  shotsOut: ShotRow[];
  shotsIn: ShotRow[];
}

class Slices {
  private readonly map = new Map<string, Part>();

  at(fleet: number, design: string, weapon: string): Part {
    const key = `${fleet}|${design}|${weapon}`;
    let p = this.map.get(key);
    if (!p) {
      p = {
        fleet,
        design,
        weapon,
        damage: new Damage(),
        shots: new Shots(),
        dmgFrom: new Sources(),
        shotsFrom: new Sources(),
      };
      this.map.set(key, p);
    }
    return p;
  }

  get list(): Part[] {
    return [...this.map.values()];
  }
}

/** Normalise weights; the fallback alone when nothing carries any weight. */
function shares<T>(weights: Map<T, number>, fallback: T): [T, number][] {
  let total = 0;
  for (const w of weights.values()) total += w;
  if (!total) return [[fallback, 1]];
  return [...weights].filter(([, w]) => w > 0).map(([k, w]) => [k, w / total]);
}

function addTo<K>(m: Map<K, number>, k: K, n: number) {
  m.set(k, (m.get(k) ?? 0) + n);
}

function sumByWeapon<R extends { weapon: string }, A extends { add(r: R): unknown }>(
  rows: R[],
  make: () => A,
): Map<string, A> {
  const out = new Map<string, A>();
  for (const r of rows) {
    let acc = out.get(r.weapon);
    if (!acc) {
      acc = make();
      out.set(r.weapon, acc);
    }
    acc.add(r);
  }
  return out;
}

/** Hits per target design for one weapon × enemy fleet. */
function hitsByDesign(shots: ShotRow[], weapon: string, fleet: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of shots) if (s.weapon === weapon && s.fleet === fleet) addTo(out, s.design, s.hits);
  return out;
}

interface Carrier {
  fleet: number;
  design: string;
}

function battleParts(
  b: CombatSource,
  lookup: LoadoutLookup,
  oursAt: number,
  theirsAt: number,
  bi: number,
) {
  const ourFire = new Slices();
  const theirFire = new Slices();
  const onThem = new Slices();
  const onUs = new Slices();
  const unknown: Carrier = { fleet: -1, design: "" };

  // One Carrier object per (fleet, design), so maps can key on identity.
  const carriers = new Map<string, Carrier>();
  const carrier = (i: number, design: string) => {
    const key = `${i}|${design}`;
    let c = carriers.get(key);
    if (!c) {
      c = { fleet: i + oursAt, design };
      carriers.set(key, c);
    }
    return c;
  };

  // Our fire: each weapon split across the (fleet, design) pairs carrying it, by count.
  const dealt = sumByWeapon(b.dmgOut, () => new Damage());
  const fired = sumByWeapon(b.shotsOut, () => new Shots());
  for (const weapon of new Set([...dealt.keys(), ...fired.keys()])) {
    const holders = new Map<Carrier, number>();
    b.ours.forEach((f, i) => {
      for (const d of f.designsAfter) {
        const n = (lookup(d.design, d.stage)?.[weapon] ?? 0) * d.count;
        if (n) addTo(holders, carrier(i, d.design), n);
      }
    });
    for (const [c, share] of shares(holders, unknown)) {
      const part = ourFire.at(c.fleet, c.design, weapon);
      const d = dealt.get(weapon);
      if (d) addDamage(part, d, `${bi}:out:${weapon}`, share);
      const s = fired.get(weapon);
      if (s) addShots(part, s, `${bi}:out:${weapon}`, share);
    }
  }

  // Their fire: recorded per firing fleet and weapon.
  b.dmgIn.forEach((r, i) => {
    addDamage(theirFire.at(r.fleet + theirsAt, "", r.weapon), r, `${bi}:in:${i}`);
  });
  b.shotsIn.forEach((s, i) => {
    if (s.fleet >= 0) addShots(theirFire.at(s.fleet + theirsAt, "", s.weapon), s, `${bi}:in:${i}`);
  });

  // Our fire on them: recorded per enemy fleet; per class, split by the hits each took.
  b.dmgOut.forEach((r, i) => {
    for (const [design, share] of shares(hitsByDesign(b.shotsOut, r.weapon, r.fleet), ""))
      addDamage(onThem.at(r.fleet + theirsAt, design, r.weapon), r, `${bi}:out:${i}`, share);
  });
  b.shotsOut.forEach((s, i) => {
    if (s.fleet >= 0)
      addShots(onThem.at(s.fleet + theirsAt, s.design, s.weapon), s, `${bi}:out:${i}`);
  });

  // Their fire on us: per design by hits, then per fleet by how many of the design it flies.
  const flying = new Map<string, Map<Carrier, number>>();
  b.ours.forEach((f, i) => {
    for (const d of f.designsAfter) {
      const m = flying.get(d.design) ?? new Map<Carrier, number>();
      addTo(m, carrier(i, d.design), d.count);
      flying.set(d.design, m);
    }
  });
  const fleetsFlying = (design: string): [Carrier, number][] =>
    shares(flying.get(design) ?? new Map(), { fleet: -1, design });
  b.dmgIn.forEach((r, i) => {
    for (const [design, byHits] of shares(hitsByDesign(b.shotsIn, r.weapon, r.fleet), ""))
      for (const [c, byShips] of fleetsFlying(design))
        addDamage(onUs.at(c.fleet, c.design, r.weapon), r, `${bi}:in:${i}`, byHits * byShips);
  });
  b.shotsIn.forEach((s, i) => {
    if (s.fleet < 0) return;
    for (const [c, byShips] of fleetsFlying(s.design))
      addShots(onUs.at(c.fleet, c.design, s.weapon), s, `${bi}:in:${i}`, byShips);
  });

  return [ourFire.list, theirFire.list, onThem.list, onUs.list] as const;
}

/**
 * Slices for one battle or several merged. Fleet indices are offset in battle order, as
 * `mergeBattles` does, so they index the merged view's `ours` and `theirs`.
 */
export function combatParts(battles: CombatSource[], lookup: LoadoutLookup): Parts {
  const out: Parts = { ourFire: [], theirFire: [], onThem: [], onUs: [] };
  let oursAt = 0;
  let theirsAt = 0;
  for (const [bi, b] of battles.entries()) {
    const [ourFire, theirFire, onThem, onUs] = battleParts(b, lookup, oursAt, theirsAt, bi);
    out.ourFire.push(...ourFire);
    out.theirFire.push(...theirFire);
    out.onThem.push(...onThem);
    out.onUs.push(...onUs);
    oursAt += b.ours.length;
    theirsAt += b.theirs.length;
  }
  return out;
}
