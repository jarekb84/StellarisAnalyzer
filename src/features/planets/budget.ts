/**
 * The empire's monthly budget, as the game's Budget tab and top bar count it:
 *   country[player].budget.current_month.income   → category → resource → amount
 *   country[player].budget.current_month.expenses → category → resource → amount (positive)
 *   country[player].budget.current_month.trade_income / trade_expenses → monthly market trades
 * Income minus expenses over every category is the change a month the top bar shows. Planets
 * are only part of it: ships, starbases, edicts, armies, deposits in space and trades are the rest.
 */
import { type Loc, localise } from "@/gamedata/loc";
import type { Gamestate } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import type { BudgetRow } from "./types";

const round = (n: number) => Math.round(n * 100) / 100;

/** The market's monthly trades have no name of their own in the game's text. */
const MARKET = "Market trades";

function amounts(node: PdxNode | undefined): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  for (const [category, block] of node?.items() ?? []) {
    if (typeof block === "string") continue;
    const by: Record<string, number> = {};
    for (const [res, v] of block.items())
      if (typeof v === "string" && Number(v)) by[res] = round(Number(v));
    if (Object.keys(by).length) out.set(category, by);
  }
  return out;
}

/** This month's budget by category, names resolved. Empty when the save has none. */
export function extractBudget(gs: Gamestate, loc: Loc): BudgetRow[] {
  const player = gs.playerCountry();
  const country = player === null ? null : gs.table("country").get(player);
  const month = country?.node("budget")?.node("current_month");
  if (!month) return [];
  const rows = new Map<string, BudgetRow>();
  const row = (category: string, name: string) => {
    let r = rows.get(category);
    if (!r) {
      r = { category, name, income: {}, expenses: {} };
      rows.set(category, r);
    }
    return r;
  };
  const name = (category: string) => localise(loc, category);
  for (const [c, by] of amounts(month.node("income"))) row(c, name(c)).income = by;
  for (const [c, by] of amounts(month.node("expenses"))) row(c, name(c)).expenses = by;
  for (const [c, by] of amounts(month.node("trade_income"))) row(`trade:${c}`, MARKET).income = by;
  for (const [c, by] of amounts(month.node("trade_expenses")))
    row(`trade:${c}`, MARKET).expenses = by;
  return [...rows.values()];
}
