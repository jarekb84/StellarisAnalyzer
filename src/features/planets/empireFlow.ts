/**
 * The empire's monthly balance of each resource from the save's budget, in the terms of the
 * top bar's tooltip: Produced and Consumed, each by line (Jobs, Buildings, Starbases, …), then
 * Monthly Trades, and the net they add up to.
 *
 * A save from a few days into a month matches the tooltip line for line. One made on the 1st
 * (every autosave) can hold a budget the game hasn't recounted yet: lines missing or off by
 * hundreds (docs/FINDINGS.md → The empire's budget).
 */
import type { BudgetRow } from "./types";

/** One line of the tooltip: what it's called and how much of the resource it moves a month. */
interface FlowLine {
  line: string;
  name: string;
  amount: number;
}

export interface EmpireFlow {
  produced: number;
  consumed: number;
  /** Bought minus sold on the market; negative when it sells (or pays) more. */
  trades: number;
  /** Produced − consumed + trades: the change a month the top bar shows. */
  net: number;
  /** Biggest first. */
  producedBy: FlowLine[];
  consumedBy: FlowLine[];
}

export const noFlow = (): EmpireFlow => ({
  produced: 0,
  consumed: 0,
  trades: 0,
  net: 0,
  producedBy: [],
  consumedBy: [],
});

const NOISE = 0.005;

/** Resource → the empire's monthly balance, over every budget category. */
export function empireFlows(budget: readonly BudgetRow[]): Map<string, EmpireFlow> {
  const out = new Map<string, EmpireFlow>();
  const produced = new Map<string, Map<string, FlowLine>>();
  const consumed = new Map<string, Map<string, FlowLine>>();
  const add = (into: Map<string, Map<string, FlowLine>>, res: string, b: BudgetRow, n: number) => {
    const line = b.line ?? b.category;
    let lines = into.get(res);
    if (!lines) {
      lines = new Map();
      into.set(res, lines);
    }
    const l = lines.get(line) ?? { line, name: b.lineName ?? b.name, amount: 0 };
    l.amount += n;
    lines.set(line, l);
  };
  for (const b of budget) {
    const trade = b.category.startsWith("trade:");
    for (const res of new Set([...Object.keys(b.income), ...Object.keys(b.expenses)])) {
      let f = out.get(res);
      if (!f) {
        f = noFlow();
        out.set(res, f);
      }
      const inc = b.income[res] ?? 0;
      const exp = b.expenses[res] ?? 0;
      if (trade) f.trades += inc - exp;
      else {
        f.produced += inc;
        f.consumed += exp;
        if (inc) add(produced, res, b, inc);
        if (exp) add(consumed, res, b, exp);
      }
      f.net += inc - exp;
    }
  }
  const biggest = (lines: Map<string, FlowLine> | undefined) =>
    [...(lines?.values() ?? [])]
      .filter((l) => Math.abs(l.amount) >= NOISE)
      .sort((a, b) => b.amount - a.amount);
  for (const [res, f] of out) {
    f.producedBy = biggest(produced.get(res));
    f.consumedBy = biggest(consumed.get(res));
  }
  return out;
}
