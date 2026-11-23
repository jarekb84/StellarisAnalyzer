import { describe, expect, it } from "vitest";
import { empireFlows, linked, makersOf, resourceLines, slices } from "./allocation";
import { planet, rowOf } from "./fixture";
import { groupColours, OTHER_COLOUR } from "./groupColours";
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
const colours = groupColours(groups, null);

describe("slices", () => {
  it("splits a measure by group in the groups' order, each in its group's colour", () => {
    const planets = slices(groups, colours, () => 1);
    expect(planets.map((s) => [s.label, s.value, Math.round(s.share * 100)])).toEqual([
      ["Agri-World", 2, 67],
      ["Factory World", 1, 33],
    ]);
    // Food: only the farms make it, so the factory has no slice, and the farms keep their colour.
    const food = slices(groups, colours, (r) => r.p.produces.food ?? 0);
    expect(food.map((s) => [s.label, s.value, s.colour])).toEqual([
      ["Agri-World", 800, colours.get("col_farming")?.colour],
    ]);
  });

  it("folds groups without a colour into one Other slice", () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      rowOf(
        planet({ planetId: `${i}`, pops: 100 - i, designation: `d${i}`, designationName: `D${i}` }),
      ),
    );
    const g = groupRows(many, "designation");
    const s = slices(g, groupColours(g, null), () => 1);
    expect(s).toHaveLength(9);
    expect(s.at(-1)).toMatchObject({ label: "Other (2 groups)", value: 2, colour: OTHER_COLOUR });
  });
});

describe("makersOf", () => {
  it("is the top maker, and any other making a quarter or more", () => {
    const g = groupRows(
      [
        rowOf(
          planet({
            planetId: "1",
            designation: "a",
            designationName: "A",
            produces: { energy: 50 },
          }),
        ),
        rowOf(
          planet({
            planetId: "2",
            designation: "b",
            designationName: "B",
            produces: { energy: 30 },
          }),
        ),
        rowOf(
          planet({
            planetId: "3",
            designation: "c",
            designationName: "C",
            produces: { energy: 20 },
          }),
        ),
      ],
      "designation",
    );
    expect(makersOf(g, (r) => r.p.produces.energy ?? 0)).toEqual([
      { key: "a", share: 0.5 },
      { key: "b", share: 0.3 },
    ]);
    expect(makersOf(g, () => 0)).toEqual([]);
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
    const lines = resourceLines(groups, colours, budget, []);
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

  it("links a group to the resources it makes most of, and a resource to its makers", () => {
    const lines = resourceLines(groups, colours, budget, []);
    expect(linked(lines, { kind: "group", key: "col_farming" })).toEqual({
      groups: new Set(["col_farming"]),
      resources: new Set(["food"]),
    });
    expect(linked(lines, { kind: "resource", key: "consumer_goods" }).groups).toEqual(
      new Set(["col_factory"]),
    );
    // Nobody makes energy on a planet here: nothing to light up.
    expect(linked(lines, { kind: "resource", key: "energy" }).groups.size).toBe(0);
  });

  it("has no empire balance without a budget", () => {
    const [first] = resourceLines(groups, colours, undefined, []);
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
