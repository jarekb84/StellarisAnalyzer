/**
 * How the empire's planets are spent: each group's share of the planets, the pops and a
 * resource's output and use, and per resource the empire's monthly balance beside who makes
 * and who uses it. The Allocation tab draws these; the numbers live here so they're tested.
 */
import { orderResources } from "@/domain/resources";
import type { PlanetRow } from "./actions";
import { type PlanetGroup, sumOf } from "./grouping";
import { resourceFlow } from "./metrics";
import { type BalanceLevel, balanceLevel } from "./signals";
import type { BudgetRow } from "./types";

/** Groups that get their own colour (the validated categorical palette); the rest share "Other". */
export const COLOUR_SLOTS = 8;
/** The slot of the groups folded into Other. */
export const OTHER = -1;

export interface Slice {
  key: string;
  label: string;
  value: number;
  /** Of the whole, 0–1. */
  share: number;
  /** Colour slot, or OTHER. */
  slot: number;
}

/**
 * Each group's colour slot, set once for the grouping so a group keeps its colour whatever is
 * measured. Groups that matter most get colours: by their biggest share of the planets, the
 * pops or any resource the planets make (two generator worlds that make most of the energy
 * outrank a bigger group that makes nothing), then by pops. Past COLOUR_SLOTS, groups fold
 * into OTHER.
 */
export function colourSlots(groups: readonly PlanetGroup[]): Map<string, number> {
  const rows = groups.flatMap((g) => g.rows);
  const measures: ((r: PlanetRow) => number)[] = [() => 1, (r) => r.p.pops];
  const keys = new Set(rows.flatMap((r) => Object.keys(r.p.produces)));
  for (const k of keys) measures.push((r) => Math.max(0, r.p.produces[k] ?? 0));
  const totals = measures.map((f) => sumOf(rows, f));
  const weight = (g: PlanetGroup) =>
    Math.max(...measures.map((f, i) => sumOf(g.rows, f) / (totals[i] || 1)));
  const pops = (g: PlanetGroup) => sumOf(g.rows, (r) => r.p.pops);
  const ranked = groups
    .map((g) => ({ g, w: weight(g), pops: pops(g) }))
    .sort((a, b) => b.w - a.w || b.pops - a.pops);
  return new Map(ranked.map(({ g }, i) => [g.key, i < COLOUR_SLOTS ? i : OTHER]));
}

/** One measure split by group, in slot order, the folded groups last as one "Other" slice. */
export function slices(
  groups: readonly PlanetGroup[],
  slots: ReadonlyMap<string, number>,
  measure: (r: PlanetRow) => number,
): Slice[] {
  const own: Slice[] = [];
  let other = 0;
  let otherGroups = 0;
  for (const g of groups) {
    const value = Math.max(0, sumOf(g.rows, measure));
    const slot = slots.get(g.key) ?? OTHER;
    if (slot === OTHER) {
      other += value;
      if (value > 0) otherGroups++;
    } else if (value > 0) own.push({ key: g.key, label: g.label, value, share: 0, slot });
  }
  own.sort((a, b) => a.slot - b.slot);
  if (other > 0)
    own.push({
      key: "other",
      label: `Other (${otherGroups} group${otherGroups === 1 ? "" : "s"})`,
      value: other,
      share: 0,
      slot: OTHER,
    });
  const total = own.reduce((n, s) => n + s.value, 0);
  for (const s of own) s.share = total ? s.value / total : 0;
  return own;
}

/** A budget category's part of a resource's balance. */
interface BudgetPart {
  name: string;
  amount: number;
}

/** The empire's monthly balance of one resource, from the save's budget. */
export interface EmpireFlow {
  income: number;
  expenses: number;
  net: number;
  /** The categories that move it most, biggest first (income positive, expenses negative). */
  parts: BudgetPart[];
}

export interface ResourceLine {
  key: string;
  /** From the budget; null for a snapshot imported before the budget was read. */
  empire: EmpireFlow | null;
  /** What planets make and use a month, by each colony's own tally. */
  made: number;
  used: number;
  madeBy: Slice[];
  usedBy: Slice[];
  level: BalanceLevel | null;
}

/** Resource → the empire's monthly income, expenses and net, over every budget category. */
export function empireFlows(budget: readonly BudgetRow[]): Map<string, EmpireFlow> {
  const out = new Map<string, EmpireFlow>();
  const flow = (res: string) => {
    let f = out.get(res);
    if (!f) {
      f = { income: 0, expenses: 0, net: 0, parts: [] };
      out.set(res, f);
    }
    return f;
  };
  for (const b of budget) {
    for (const res of new Set([...Object.keys(b.income), ...Object.keys(b.expenses)])) {
      const f = flow(res);
      const inc = b.income[res] ?? 0;
      const exp = b.expenses[res] ?? 0;
      f.income += inc;
      f.expenses += exp;
      f.net += inc - exp;
      if (inc - exp) f.parts.push({ name: b.name, amount: inc - exp });
    }
  }
  for (const f of out.values()) f.parts.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return out;
}

const NOISE = 0.05;

/**
 * Every resource the empire or its planets move, in the app's order: the empire's balance,
 * and how the planets' making and using of it splits by group.
 */
export function resourceLines(
  groups: readonly PlanetGroup[],
  slots: ReadonlyMap<string, number>,
  budget: readonly BudgetRow[] | undefined,
  strategic: readonly string[],
): ResourceLine[] {
  const flows = budget ? empireFlows(budget) : null;
  const rows = groups.flatMap((g) => g.rows);
  const keys = new Set<string>();
  for (const r of rows)
    for (const k of [...Object.keys(r.p.produces), ...Object.keys(r.p.net)])
      if (Math.abs(r.p.net[k] ?? 0) >= NOISE || (r.p.produces[k] ?? 0) >= NOISE) keys.add(k);
  for (const [k, f] of flows ?? []) if (f.income >= NOISE || f.expenses >= NOISE) keys.add(k);
  return orderResources(keys, strategic).map((key) => {
    const made = (r: PlanetRow) => resourceFlow(r.p, key, "made");
    const used = (r: PlanetRow) => resourceFlow(r.p, key, "used");
    const empire = flows ? (flows.get(key) ?? { income: 0, expenses: 0, net: 0, parts: [] }) : null;
    return {
      key,
      empire,
      made: sumOf(rows, made),
      used: sumOf(rows, used),
      madeBy: slices(groups, slots, made),
      usedBy: slices(groups, slots, used),
      level: empire ? balanceLevel(empire.net, empire.expenses) : null,
    };
  });
}
