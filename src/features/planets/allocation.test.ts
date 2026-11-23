import { describe, expect, it } from "vitest";
import { COLOUR_SLOTS, colourSlots, empireFlows, OTHER, resourceLines, slices } from "./allocation";
import { planet, rowOf } from "./fixture";
import { groupRows } from "./grouping";
import { balanceLevel } from "./signals";
import type { BudgetRow } from "./types";

const farm = (id: string, pops: number, food: number) =>
  planet({
    planetId: id,
    pops,
    designation: "col_farming",
    designationName: "Agri-World",
    produces: { food },
    net: { food: food - 10, minerals: -5 },
  });
const factory = (id: string, pops: number) =>
  planet({
    planetId: id,
    pops,
    designation: "col_factory",
    designationName: "Factory World",
    produces: { consumer_goods: 300 },
    net: { consumer_goods: 280, minerals: -400, food: -50 },
  });

const rows = [farm("1", 100, 500), farm("2", 200, 300), factory("3", 1000)].map(rowOf);
const groups = groupRows(rows, "designation");
const slots = colourSlots(groups);

describe("slices", () => {
  it("splits a measure by group in the groups' order, colour following the group", () => {
    expect(slots.get("col_factory")).toBe(0);
    expect(slots.get("col_farming")).toBe(1);
    const planets = slices(groups, slots, () => 1);
    expect(planets.map((s) => [s.label, s.value, Math.round(s.share * 100)])).toEqual([
      ["Agri-World", 2, 67],
      ["Factory World", 1, 33],
    ]);
    // Food: only the farms make it, so the factory has no slice, and the farms keep their colour.
    const food = slices(groups, slots, (r) => r.p.produces.food ?? 0);
    expect(food.map((s) => [s.label, s.value, s.slot])).toEqual([["Agri-World", 800, 1]]);
  });

  it("gives colours first to groups that make most of something, however few their pops", () => {
    const forge = (id: string) =>
      rowOf(
        planet({
          planetId: id,
          pops: 10,
          designation: "col_foundry",
          designationName: "Forge World",
          produces: { alloys: 100 },
        }),
      );
    const bigIdle = Array.from({ length: COLOUR_SLOTS }, (_, i) =>
      rowOf(
        planet({ planetId: `b${i}`, pops: 1000, designation: `d${i}`, designationName: `D${i}` }),
      ),
    );
    const s = colourSlots(groupRows([...bigIdle, forge("f")], "designation"));
    expect(s.get("col_foundry")).toBe(0);
    expect([...s.values()].filter((v) => v === OTHER)).toHaveLength(1);
  });

  it("folds groups past the colour slots into one Other slice", () => {
    const many = Array.from({ length: COLOUR_SLOTS + 2 }, (_, i) =>
      rowOf(
        planet({ planetId: `${i}`, pops: 100 - i, designation: `d${i}`, designationName: `D${i}` }),
      ),
    );
    const g = groupRows(many, "designation");
    const s = slices(g, colourSlots(g), () => 1);
    expect(s).toHaveLength(COLOUR_SLOTS + 1);
    expect(s.at(-1)).toMatchObject({ label: "Other (2 groups)", value: 2, slot: OTHER });
  });
});

const budget: BudgetRow[] = [
  { category: "planet_farmers", name: "Farming Jobs", income: { food: 800 }, expenses: {} },
  { category: "ships", name: "Ships", income: {}, expenses: { food: 100, energy: 50 } },
  {
    category: "trade:monthly_trades",
    name: "Market trades",
    income: {},
    expenses: { food: 690 },
  },
  { category: "planet_artisans", name: "Artisan Jobs", income: {}, expenses: { minerals: 405 } },
  { category: "planet_miners", name: "Mining Jobs", income: { minerals: 400 }, expenses: {} },
];

describe("empireFlows", () => {
  it("nets every category, the market too, biggest parts first", () => {
    const food = empireFlows(budget).get("food");
    expect(food).toMatchObject({ income: 800, expenses: 790, net: 10 });
    expect(food?.parts.map((p) => p.name)).toEqual(["Farming Jobs", "Market trades", "Ships"]);
  });
});

describe("resourceLines", () => {
  it("puts the empire's balance beside who makes and uses each resource", () => {
    const lines = resourceLines(groups, slots, budget, []);
    const minerals = lines.find((l) => l.key === "minerals");
    expect(minerals?.empire?.net).toBe(-5);
    expect(minerals?.level).toBe("short");
    expect(minerals?.used).toBe(410);
    expect(minerals?.usedBy.map((s) => [s.label, s.value])).toEqual([
      ["Agri-World", 10],
      ["Factory World", 400],
    ]);
    // Food: a surplus of 10 on 790 spent is thin.
    expect(lines.find((l) => l.key === "food")?.level).toBe("thin");
    // Energy only appears in the budget (ships), and leads the list in the app's order.
    expect(lines.map((l) => l.key)).toEqual(["energy", "minerals", "food", "consumer_goods"]);
  });

  it("has no empire balance without a budget", () => {
    const [first] = resourceLines(groups, slots, undefined, []);
    expect(first?.empire).toBeNull();
    expect(first?.level).toBeNull();
  });
});

describe("balanceLevel", () => {
  it("flags a deficit, and a surplus under 5% of upkeep", () => {
    expect(balanceLevel(-10, 100)).toBe("short");
    expect(balanceLevel(4, 100)).toBe("thin");
    expect(balanceLevel(6, 100)).toBeNull();
    expect(balanceLevel(50, 0)).toBeNull();
  });
});
