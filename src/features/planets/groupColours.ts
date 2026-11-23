/**
 * The colour each planet group wears on the Allocation tab, set once for the grouping so a
 * group keeps its colour whatever is measured.
 *
 * By designation or plan, a group that specialises wears its resource's colour from the
 * game's icons (generator worlds gold like energy, agri-worlds green like food). A group
 * specialises in a resource it makes at least twice its share of the pops of, and at least
 * 2 points over that share; of those, the one it's most over by. Basic resources come before
 * strategic ones (a mining world makes all the motes, but it's there for the minerals), and
 * near-ties go to the resource the app lists first (a tech world's three research kinds run
 * even: physics). When two groups specialise in the same resource, the bigger maker keeps
 * the colour and the others get lighter or darker shades of it.
 *
 * Groups that don't specialise, and every sector (sectors aren't about one resource), take
 * the categorical palette instead: the groups that matter most first (by their biggest share
 * of the planets, the pops or anything the planets make, then by pops). Past the palette they
 * fold into Other.
 */
import { orderResources } from "@/domain/resources";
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

/** A specialist makes at least this many times its share of the pops… */
const SPECIALIST_RATIO = 2;
/** …and at least this much more of it than that share (0–1). */
const SPECIALIST_MARGIN = 0.02;
/** Resources within this much of the best margin count as a tie (0–1). */
const NEAR_TIE = 0.05;

export interface GroupColour {
  colour: string;
  /** The resource whose colour it wears; null for a palette colour. */
  resource: string | null;
  /** The group's share of the planets' output of `resource`, and of the pops (0–1). */
  share: number;
  popShare: number;
}

/** A group's colour, or null when it's folded into Other. */
export type GroupColours = Map<string, GroupColour | null>;

const made = (r: PlanetRow, k: string) => Math.max(0, r.p.produces[k] ?? 0);

interface Specialty {
  resource: string;
  share: number;
  popShare: number;
}

/**
 * The resource a group specialises in, if any, with its share of it and of the pops. `keys`
 * are in the app's order.
 */
function specialty(
  g: PlanetGroup,
  rows: readonly PlanetRow[],
  keys: readonly string[],
  strategic: ReadonlySet<string>,
): Specialty | null {
  const pops = sumOf(rows, (r) => r.p.pops);
  const popShare = pops ? sumOf(g.rows, (r) => r.p.pops) / pops : g.rows.length / rows.length;
  const found: Specialty[] = [];
  for (const k of keys) {
    const total = sumOf(rows, (r) => made(r, k));
    if (!total) continue;
    const share = sumOf(g.rows, (r) => made(r, k)) / total;
    if (share >= popShare * SPECIALIST_RATIO && share - popShare >= SPECIALIST_MARGIN)
      found.push({ resource: k, share, popShare });
  }
  const basic = found.filter((f) => !strategic.has(f.resource));
  const pool = basic.length ? basic : found;
  const best = Math.max(...pool.map((f) => f.share - f.popShare));
  return pool.find((f) => f.share - f.popShare >= best - NEAR_TIE) ?? null;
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
  const rows = groups.flatMap((g) => g.rows);
  if (resourceColour) {
    const keys = orderResources(
      rows.flatMap((r) => Object.keys(r.p.produces)),
      strategic,
    ).filter((k) => resourceColour(k) !== undefined);
    const strategicSet = new Set(strategic);
    const specialists = groups
      .map((g) => ({ g, s: specialty(g, rows, keys, strategicSet) }))
      .filter((x): x is { g: PlanetGroup; s: NonNullable<typeof x.s> } => x.s !== null)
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
    out.set(g.key, colour ? { colour, resource: null, share: 0, popShare: 0 } : null);
  }
  return out;
}
