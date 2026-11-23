import { describe, expect, it } from "vitest";
import { planet, rowOf } from "./fixture";
import { groupRows, sumOf } from "./grouping";

const rows = [
  planet({ planetId: "1", pops: 100, designation: "col_farming", designationName: "Agri-World" }),
  planet({ planetId: "2", pops: 900, designation: "col_research", designationName: "Tech-World" }),
  planet({ planetId: "3", pops: 300, designation: "col_farming", designationName: "Agri-World" }),
  planet({ planetId: "4", pops: 50, sectorId: null, sector: null }),
].map(rowOf);

describe("groupRows", () => {
  it("groups by designation, most pops first", () => {
    const groups = groupRows(rows, "designation");
    expect(groups.map((g) => [g.label, g.rows.length, sumOf(g.rows, (r) => r.p.pops)])).toEqual([
      ["Tech-World", 2, 950],
      ["Agri-World", 2, 400],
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
