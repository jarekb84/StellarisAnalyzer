/**
 * The empire's monthly budget, as the game's Budget tab and top bar count it:
 *   country[player].budget.current_month.income   → category → resource → amount
 *   country[player].budget.current_month.expenses → category → resource → amount (positive)
 *   country[player].budget.current_month.trade_income / trade_expenses → monthly market trades
 * Income minus expenses over every category is the change a month the top bar shows. Planets
 * are only part of it: ships, starbases, edicts, armies, deposits in space and trades are the rest.
 *
 * Each category is also filed under the line the top bar's tooltip counts it in (Jobs,
 * Buildings, Starbases), by the install's economic categories: see `tooltipLine`.
 */
import { type Loc, localise } from "@/gamedata/loc";
import { type PlanetGameData, tooltipLine } from "@/gamedata/planets";
import type { Gamestate } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import type { BudgetRow } from "./types";

const round = (n: number) => Math.round(n * 100) / 100;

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

/**
 * This month's budget by category, names resolved, each with its tooltip line. Empty when the
 * save has none.
 */
export function extractBudget(gs: Gamestate, loc: Loc, data: PlanetGameData): BudgetRow[] {
  const player = gs.playerCountry();
  const country = player === null ? null : gs.table("country").get(player);
  const month = country?.node("budget")?.node("current_month");
  if (!month) return [];
  const rows = new Map<string, BudgetRow>();
  const parents = data.categoryParents ?? new Map<string, string>();
  const hidden = data.hiddenCategories ?? new Set<string>();
  const row = (category: string, line: string) => {
    let r = rows.get(category);
    if (!r) {
      const name = localise(loc, category.replace(/^trade:/, ""));
      r = { category, name, line, lineName: localise(loc, line), income: {}, expenses: {} };
      rows.set(category, r);
    }
    return r;
  };
  const line = (category: string) => tooltipLine(category, parents, hidden);
  for (const [c, by] of amounts(month.node("income"))) row(c, line(c)).income = by;
  for (const [c, by] of amounts(month.node("expenses"))) row(c, line(c)).expenses = by;
  // Market trades: one line of their own (monthly_trades, "Monthly Trades").
  for (const [c, by] of amounts(month.node("trade_income"))) row(`trade:${c}`, c).income = by;
  for (const [c, by] of amounts(month.node("trade_expenses"))) row(`trade:${c}`, c).expenses = by;
  return [...rows.values()];
}
