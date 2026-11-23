import { describe, expect, it } from "vitest";
import { shade } from "@/gamedata/colour";
import { planet, rowOf } from "./fixture";
import { groupColours } from "./groupColours";
import { groupRows } from "./grouping";

const GAME: Record<string, string> = { food: "#77d058", energy: "#c8aa60", minerals: "#e04a48" };
const fromGame = (key: string) => GAME[key];

const world = (id: string, designation: string, pops: number, produces: Record<string, number>) =>
  rowOf(planet({ planetId: id, pops, designation, designationName: designation, produces }));

describe("groupColours", () => {
  it("colours a group that specialises like its resource, and says why", () => {
    const groups = groupRows(
      [
        world("1", "Agri", 100, { food: 900, energy: 50 }),
        world("2", "Generator", 100, { energy: 600 }),
        world("3", "Tech", 800, { food: 100, energy: 200, physics_research: 900 }),
      ],
      "designation",
    );
    const c = groupColours(groups, fromGame);
    expect(c.get("Agri")).toMatchObject({ colour: "#77d058", resource: "food", share: 0.9 });
    expect(c.get("Agri")?.popShare).toBeCloseTo(0.1);
    expect(c.get("Generator")?.resource).toBe("energy");
    // Physics has no game colour here, so the tech group takes the palette.
    expect(c.get("Tech")?.resource).toBeNull();
  });

  it("prefers basic resources over strategic ones, and near-ties go to the first listed", () => {
    const colours = {
      ...GAME,
      volatile_motes: "#d46e54",
      physics_research: "#44c1e4",
      engineering_research: "#e49244",
    };
    const groups = groupRows(
      [
        world("1", "Mining", 100, { minerals: 600, volatile_motes: 50 }),
        world("2", "Tech", 100, { physics_research: 300, engineering_research: 310 }),
        world("3", "Other", 800, {
          minerals: 400,
          physics_research: 100,
          engineering_research: 100,
        }),
      ],
      "designation",
    );
    const c = groupColours(groups, (k) => colours[k as keyof typeof colours], ["volatile_motes"]);
    expect(c.get("Mining")?.resource).toBe("minerals");
    expect(c.get("Tech")?.resource).toBe("physics_research");
  });

  it("shades the smaller of two groups that specialise in the same resource", () => {
    const groups = groupRows(
      [
        world("1", "Generator World", 100, { energy: 600 }),
        world("2", "Generator Station", 10, { energy: 100 }),
        world("3", "Tech", 900, { energy: 100 }),
      ],
      "designation",
    );
    const c = groupColours(groups, fromGame);
    expect(c.get("Generator World")?.colour).toBe("#c8aa60");
    expect(c.get("Generator Station")?.colour).toBe(shade("#c8aa60", 1));
  });

  it("needs twice the group's share of the pops to count as a specialist", () => {
    const groups = groupRows(
      [world("1", "A", 500, { minerals: 600 }), world("2", "B", 500, { minerals: 400 })],
      "designation",
    );
    const c = groupColours(groups, fromGame);
    expect(c.get("A")?.resource).toBeNull();
    expect(c.get("B")?.resource).toBeNull();
  });

  it("gives the palette to the groups that matter most first, then folds the rest", () => {
    const idle = Array.from({ length: 8 }, (_, i) => world(`b${i}`, `D${i}`, 1000, {}));
    const forge = world("f", "Forge", 10, { alloys: 100 });
    const c = groupColours(groupRows([...idle, forge], "sector"), null);
    expect(c.get("s1")?.resource).toBeNull();
    const byDesignation = groupColours(groupRows([...idle, forge], "designation"), null);
    // The forge makes all the alloys, so it gets the first colour despite its 10 pops.
    expect(byDesignation.get("Forge")?.colour).toBe("#3987e5");
    expect([...byDesignation.values()].filter((v) => v === null)).toHaveLength(1);
  });
});
