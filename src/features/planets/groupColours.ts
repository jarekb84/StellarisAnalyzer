/**
 * The colour each planet group wears on the Allocation tab, set once for the grouping so a
 * group keeps its colour whatever is measured.
 *
 * By designation or plan, a group that specialises wears its resource's colour from the
 * game's icons (generator worlds gold like energy, agri-worlds green like food). A group
 * specialises in a resource when its share of the planets' output of it is at least twice
 * its share of everything the planets make: a generator station makes little, but what it
 * makes is energy. Of those, the one it's most over by; basic resources come before
 * strategic ones (a mining world makes all the motes, but it's there for the minerals), and
 * near-ties go to the resource the app lists first. The three kinds of research count as one
 * purpose (a tech world makes all three), shown as physics.
 *
 * When two groups specialise in the same resource, the bigger maker keeps the colour and the
 * others get lighter or darker shades of it. Groups that don't specialise, and every sector
 * (sectors aren't about one resource), take the categorical palette: the groups that matter
 * most first (by their biggest share of the planets, the pops or anything the planets make,
 * then by pops). Past the palette they fold into Other.
 */
import { orderResources, purposeOf } from "@/domain/resources";
import { shade } from "@/gamedata/colour";
import type { PlanetRow } from "./actions";
import { type PlanetGroup, sumOf } from "./grouping";

/** The validated dark categorical palette (lightness band, CVD and contrast against --panel). */
const PALETTE = [
  "#3987e5",
  "#d95926",
  "#199e70",
  "#c98500",
  "#d55181",
  "#0ca30c",
  "#9085e9",
  "#e66767",
] as const;

/** Groups past the palette, folded into one slice. */
export const OTHER_COLOUR = "#5b6b79";

/** A specialist's share of a resource is at least this many times its share of all output. */
const SPECIALIST_RATIO = 2;
/** Within this fraction of the best ratio counts as a tie. */
const NEAR_TIE = 0.1;

export interface GroupColour {
  colour: string;
  /** The resource (or purpose: research is physics) whose colour it wears; null for the palette. */
  resource: string | null;
  /** The group's share of the planets' output of `resource`, and of all they make (0–1). */
  share: number;
  outputShare: number;
}

/** A group's colour, or null when it's folded into Other. */
export type GroupColours = Map<string, GroupColour | null>;

const made = (r: PlanetRow, k: string) => Math.max(0, r.p.produces[k] ?? 0);

/** What a group makes a month, by purpose (the three research kinds as one). */
function output(rows: readonly PlanetRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows)
    for (const k of Object.keys(r.p.produces)) {
      const p = purposeOf(k);
      out.set(p, (out.get(p) ?? 0) + made(r, k));
    }
  return out;
}

interface Specialty {
  resource: string;
  share: number;
  outputShare: number;
}

/** The purpose a group specialises in, if any. `keys` are in the app's order. */
function specialty(
  mine: ReadonlyMap<string, number>,
  all: ReadonlyMap<string, number>,
  keys: readonly string[],
  strategic: ReadonlySet<string>,
): Specialty | null {
  const sum = (m: ReadonlyMap<string, number>) => [...m.values()].reduce((n, v) => n + v, 0);
  const outputShare = sum(mine) / (sum(all) || 1);
  if (!outputShare) return null;
  const found: (Specialty & { ratio: number })[] = [];
  for (const k of keys) {
    const share = (mine.get(k) ?? 0) / (all.get(k) || 1);
    const ratio = share / outputShare;
    if (ratio >= SPECIALIST_RATIO) found.push({ resource: k, share, outputShare, ratio });
  }
  const basic = found.filter((f) => !strategic.has(f.resource));
  const pool = basic.length ? basic : found;
  const best = Math.max(...pool.map((f) => f.ratio));
  const pick = pool.find((f) => f.ratio >= best * (1 - NEAR_TIE));
  return pick ? { resource: pick.resource, share: pick.share, outputShare } : null;
}

/** Groups ranked for the palette: biggest share of anything first, then by pops. */
function ranked(groups: readonly PlanetGroup[]): PlanetGroup[] {
  const rows = groups.flatMap((g) => g.rows);
  const measures: ((r: PlanetRow) => number)[] = [() => 1, (r) => r.p.pops];
  const keys = new Set(rows.flatMap((r) => Object.keys(r.p.produces)));
  for (const k of keys) measures.push((r) => made(r, k));
  const totals = measures.map((f) => sumOf(rows, f));
  const weight = (g: PlanetGroup) =>
    Math.max(...measures.map((f, i) => sumOf(g.rows, f) / (totals[i] || 1)));
  const pops = (g: PlanetGroup) => sumOf(g.rows, (r) => r.p.pops);
  return groups
    .map((g) => ({ g, w: weight(g), pops: pops(g) }))
    .sort((a, b) => b.w - a.w || b.pops - a.pops)
    .map(({ g }) => g);
}

/**
 * Each group's colour. `resourceColour` gives a resource's colour from the game (undefined
 * when the game data has none); pass null to colour by palette only (sectors).
 */
export function groupColours(
  groups: readonly PlanetGroup[],
  resourceColour: ((key: string) => string | undefined) | null,
  strategic: readonly string[] = [],
): GroupColours {
  const out: GroupColours = new Map();
  if (resourceColour) {
    const all = output(groups.flatMap((g) => g.rows));
    const keys = orderResources(all.keys(), strategic).filter(
      (k) => resourceColour(k) !== undefined,
    );
    const strategicSet = new Set(strategic);
    const specialists = groups
      .map((g) => ({ g, s: specialty(output(g.rows), all, keys, strategicSet) }))
      .filter((x): x is { g: PlanetGroup; s: Specialty } => x.s !== null)
      .sort((a, b) => b.s.share - a.s.share);
    const taken = new Map<string, number>();
    for (const { g, s } of specialists) {
      const step = taken.get(s.resource) ?? 0;
      taken.set(s.resource, step + 1);
      out.set(g.key, { colour: shade(resourceColour(s.resource) ?? OTHER_COLOUR, step), ...s });
    }
  }
  let slot = 0;
  for (const g of ranked(groups)) {
    if (out.has(g.key)) continue;
    const colour = PALETTE[slot++];
    out.set(g.key, colour ? { colour, resource: null, share: 0, outputShare: 0 } : null);
  }
  return out;
}
