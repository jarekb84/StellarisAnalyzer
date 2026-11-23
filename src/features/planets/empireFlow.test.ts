import { describe, expect, it } from "vitest";
import { empireFlows } from "./empireFlow";
import type { BudgetRow } from "./types";

const row = (
  category: string,
  line: string | undefined,
  income: Record<string, number>,
  expenses: Record<string, number>,
): BudgetRow => ({
  category,
  name: category,
  line,
  lineName: line && line[0]?.toUpperCase() + line.slice(1),
  income,
  expenses,
});

describe("empireFlows", () => {
  it("adds up the tooltip's lines: produced, consumed, monthly trades and the net", () => {
    const energy = empireFlows([
      row("planet_technician", "jobs", { energy: 7000 }, {}),
      row("planet_farmers", "jobs", { energy: 431 }, {}),
      row("starbase_modules", "starbases", { energy: 144 }, { energy: 273 }),
      row("starbase_buildings", "starbases", {}, { energy: 329.15 }),
      row("ships", "ships", {}, { energy: 257.86 }),
      row("trade:monthly_trades", "monthly_trades", { energy: -50 }, { energy: 1 }),
    ]).get("energy");
    expect(energy?.produced).toBe(7575);
    expect(energy?.consumed).toBeCloseTo(860.01);
    expect(energy?.trades).toBe(-51);
    expect(energy?.net).toBeCloseTo(7575 - 860.01 - 51);
    expect(energy?.producedBy).toEqual([
      { line: "jobs", name: "Jobs", amount: 7431 },
      { line: "starbases", name: "Starbases", amount: 144 },
    ]);
    // A category that both makes and costs it shows on both sides, as the game's tooltip does.
    expect(energy?.consumedBy.map((l) => [l.name, Math.round(l.amount * 100) / 100])).toEqual([
      ["Starbases", 602.15],
      ["Ships", 257.86],
    ]);
  });

  it("names a row imported before tooltip lines by its own category", () => {
    const food = empireFlows([row("planet_farmers", undefined, { food: 800 }, {})]).get("food");
    expect(food?.producedBy).toEqual([
      { line: "planet_farmers", name: "planet_farmers", amount: 800 },
    ]);
  });
});
