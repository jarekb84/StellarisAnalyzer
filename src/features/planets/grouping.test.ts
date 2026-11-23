import { describe, expect, it } from "vitest";
import { planet, rowOf } from "./fixture";
import { type GroupOrder, groupRows, sumOf } from "./grouping";

const rows = [
  planet({ planetId: "1", pops: 100, designation: "col_farming", designationName: "Agri-World" }),
  planet({ planetId: "2", pops: 900, designation: "col_research", designationName: "Tech-World" }),
  planet({ planetId: "3", pops: 300, designation: "col_farming", designationName: "Agri-World" }),
  planet({ planetId: "4", pops: 50, sectorId: null, sector: null }),
].map(rowOf);

describe("groupRows", () => {
  it("groups by designation A–Z, or by most pops or planets", () => {
    const sizes = (order?: GroupOrder) =>
      groupRows(rows, "designation", order).map((g) => [
        g.label,
        g.rows.length,
        sumOf(g.rows, (r) => r.p.pops),
      ]);
    expect(sizes()).toEqual([
      ["Agri-World", 2, 400],
      ["Tech-World", 2, 950],
    ]);
    expect(sizes("pops").map(([label]) => label)).toEqual(["Tech-World", "Agri-World"]);
    // A tie on planets falls back to the name.
    expect(sizes("planets").map(([label]) => label)).toEqual(["Agri-World", "Tech-World"]);
  });

  it("lists a group's planets A–Z, worlds and habitats together, numbers in order", () => {
    const named = ["Ixi Habitat", "Ardent 10", "ardent 9", "Bree"].map((name, i) =>
      rowOf(planet({ planetId: `${i}`, name })),
    );
    expect(groupRows(named, "none")[0]?.rows.map((r) => r.p.name)).toEqual([
      "ardent 9",
      "Ardent 10",
      "Bree",
      "Ixi Habitat",
    ]);
  });

  it("puts the catch-all group last, whatever the order", () => {
    expect(groupRows(rows, "sector", "pops").map((g) => g.label)).toEqual([
      "Core",
      "Outside any sector",
    ]);
  });

  it("names planets outside a sector and those with no plan", () => {
    expect(groupRows(rows, "sector").map((g) => g.label)).toEqual(["Core", "Outside any sector"]);
    expect(groupRows(rows, "plan").map((g) => g.label)).toEqual(["No plan yet"]);
  });

  it("puts every planet in one group with no grouping", () => {
    const [all, ...rest] = groupRows(rows, "none");
    expect(all?.rows).toHaveLength(4);
    expect(rest).toHaveLength(0);
  });
});
