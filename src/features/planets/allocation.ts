/**
 * How the empire's planets are spent: each group's share of the planets, the pops and a
 * resource's output and use, and per resource the empire's monthly balance beside who makes
 * and who uses it. The Allocation tab draws these; the numbers live here so they're tested.
 */
import { orderResources } from "@/domain/resources";
import type { PlanetRow } from "./actions";
import { type GroupColours, OTHER_COLOUR } from "./groupColours";
import { type PlanetGroup, sumOf } from "./grouping";
import { resourceFlow } from "./metrics";
import { type BalanceLevel, balanceLevel } from "./signals";
import type { BudgetRow } from "./types";

export interface Slice {
  key: string;
  label: string;
  value: number;
  /** Of the whole, 0–1. */
  share: number;
  colour: string;
}

/** One measure split by group, in the groups' order, the folded groups last as one "Other" slice. */
export function slices(
  groups: readonly PlanetGroup[],
  colours: GroupColours,
  measure: (r: PlanetRow) => number,
): Slice[] {
  const own: Slice[] = [];
  let other = 0;
  let otherGroups = 0;
  for (const g of groups) {
    const value = Math.max(0, sumOf(g.rows, measure));
    const colour = colours.get(g.key)?.colour;
    if (!colour) {
      other += value;
      if (value > 0) otherGroups++;
    } else if (value > 0) own.push({ key: g.key, label: g.label, value, share: 0, colour });
  }
  if (other > 0)
    own.push({
      key: "other",
      label: `Other (${otherGroups} group${otherGroups === 1 ? "" : "s"})`,
      value: other,
      share: 0,
      colour: OTHER_COLOUR,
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

/** A group that makes much of a resource, and its share of the planets' making of it (0–1). */
export interface Maker {
  key: string;
  share: number;
}

/** Besides the top maker, a group making at least this share of a resource goes with it. */
const MAKER_SHARE = 0.25;

/**
 * The groups that make most of a resource, biggest first: the top maker, and any other making
 * at least MAKER_SHARE of it. Hovering or picking either side of the Allocation tab lights up
 * the other through these.
 */
export function makersOf(
  groups: readonly PlanetGroup[],
  measure: (r: PlanetRow) => number,
): Maker[] {
  const values = groups.map((g) => ({ key: g.key, value: Math.max(0, sumOf(g.rows, measure)) }));
  const total = values.reduce((n, v) => n + v.value, 0);
  if (!total) return [];
  return values
    .sort((a, b) => b.value - a.value)
    .filter((v, i) => v.value > 0 && (i === 0 || v.value / total >= MAKER_SHARE))
    .map((v) => ({ key: v.key, share: v.value / total }));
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
  /** The groups that make most of it. */
  makers: Maker[];
  level: BalanceLevel | null;
}

/** What the player points at on the Allocation tab: a group, or a resource. */
export interface Focus {
  kind: "group" | "resource";
  key: string;
}

/**
 * What lights up with the focus: a group and the resources it's a maker of, or a resource and
 * the groups that make most of it.
 */
export function linked(
  lines: readonly ResourceLine[],
  focus: Focus,
): { groups: Set<string>; resources: Set<string> } {
  if (focus.kind === "group")
    return {
      groups: new Set([focus.key]),
      resources: new Set(
        lines.filter((l) => l.makers.some((m) => m.key === focus.key)).map((l) => l.key),
      ),
    };
  const line = lines.find((l) => l.key === focus.key);
  return {
    groups: new Set(line?.makers.map((m) => m.key)),
    resources: new Set([focus.key]),
  };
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
  colours: GroupColours,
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
      madeBy: slices(groups, colours, made),
      usedBy: slices(groups, colours, used),
      makers: makersOf(groups, made),
      level: empire ? balanceLevel(empire.net, empire.expenses) : null,
    };
  });
}
