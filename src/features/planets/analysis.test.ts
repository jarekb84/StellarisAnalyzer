import { describe, expect, it } from "vitest";
import { planetActions } from "./actions";
import { compareWith, gameYears, series } from "./history";
import { planetMetrics } from "./metrics";
import { currentRole } from "./roles";
import { suggestRoles } from "./suggest";
import type { PlanetRecord, PlanetSnapshot } from "./types";

const STRATEGIC = new Set(["volatile_motes", "exotic_gases", "rare_crystals"]);
const NAMES: Record<string, string> = {
  volatile_motes: "Volatile Motes",
  exotic_gases: "Exotic Gases",
  rare_crystals: "Rare Crystals",
};

function planet(over: Partial<PlanetRecord> & { planetId: string }): PlanetRecord {
  return {
    colonyId: over.planetId,
    name: `Planet ${over.planetId}`,
    systemId: "1",
    system: "Sol",
    planetClass: "pc_continental",
    className: "Continental World",
    size: 16,
    designation: "col_research",
    designationName: "Tech-World",
    sectorId: "s1",
    sector: "Core",
    sectorCapital: false,
    sectorGovernor: "Ada",
    governor: null,
    colonizedOn: "2210.01.01",
    automation: false,
    pops: 1000,
    housing: 4000,
    housingUsed: 1000,
    stability: 70,
    crime: 0,
    amenities: 500,
    amenitiesUsed: 300,
    growth: 5,
    growthBy: {},
    groups: [],
    jobs: [],
    districts: [],
    maxDistricts: 16,
    zones: [],
    buildings: [],
    deposits: [],
    produces: {},
    net: {},
    ...over,
  };
}

const group = (
  pops: number,
  employed: number,
  idle: number,
  kind: "organic" | "robot" = "organic",
) => ({
  speciesId: kind,
  species: kind === "robot" ? "Robots" : "Humans",
  kind,
  stratum: "worker",
  stratumName: "Worker",
  pops,
  employed,
  idle,
  habitability: 1,
});

const rowOf = (p: PlanetRecord) => ({ p, m: planetMetrics(p, STRATEGIC) });

describe("planetMetrics", () => {
  it("counts open jobs, idle pops (robots separately) and housing fill", () => {
    const m = planetMetrics(
      planet({
        planetId: "1",
        jobs: [
          { type: "miner", name: "Miner", stratum: "worker", filled: 150, max: 400 },
          { type: "researcher", name: "Researcher", stratum: "specialist", filled: 200, max: 200 },
        ],
        groups: [group(500, 350, 150), group(300, 0, 300, "robot")],
        districts: [{ type: "district_mining", name: "Mining", built: 2, cap: 6 }],
      }),
      STRATEGIC,
    );
    expect(m.openJobs).toBe(250);
    expect(m.openByStratum).toEqual({ worker: 250 });
    expect(m.idle).toBe(450);
    expect(m.idleRobots).toBe(300);
    expect(m.housingFill).toBe(0.25);
    expect(m.ruralFree).toEqual({ district_mining: 4 });
    expect(m.freeDistricts).toBe(14);
  });

  it("counts no free districts when more are built than the estimate explains", () => {
    const m = planetMetrics(
      planet({
        planetId: "1",
        maxDistricts: 6,
        districts: [{ type: "district_hab_energy", name: "x", built: 9, cap: null }],
      }),
      STRATEGIC,
    );
    expect(m.freeDistricts).toBe(0);
  });
});

describe("suggestRoles", () => {
  it("pairs a strategic resource with the research field whose labs use it", () => {
    const p = planet({
      planetId: "1",
      designation: "col_mining",
      deposits: [
        {
          type: "d_dust_desert",
          name: "Dust Desert",
          count: 1,
          category: "deposit_cat_rare_resource",
          boosts: ["volatile_motes"],
        },
      ],
    });
    const top = suggestRoles(p, planetMetrics(p, STRATEGIC), NAMES);
    const physics = top.find((s) => s.role === "physics");
    expect(physics?.reasons.join(" ")).toMatch(/Volatile Motes/);
    expect(top.find((s) => s.role === "society")?.score ?? 0).toBeLessThan(physics?.score ?? 0);
  });

  it("favours big worlds for industry and deposit-rich ones for their rural district", () => {
    const big = planet({ planetId: "1", size: 22, designation: "col_foundry" });
    expect(suggestRoles(big, planetMetrics(big, STRATEGIC), NAMES)[0]?.role).toBe("alloys");
    const mining = planet({
      planetId: "2",
      size: 10,
      designation: "col_mining",
      districts: [{ type: "district_mining", name: "Mining", built: 1, cap: 9 }],
    });
    expect(suggestRoles(mining, planetMetrics(mining, STRATEGIC), NAMES)[0]?.role).toBe("minerals");
  });
});

describe("currentRole", () => {
  it("narrows a research world to the field it produces most", () => {
    const p = planet({ planetId: "1", produces: { physics_research: 10, society_research: 40 } });
    expect(currentRole(p)).toBe("society");
    expect(currentRole(planet({ planetId: "2", designation: "col_habitat_energy" }))).toBe(
      "energy",
    );
  });
});

describe("planetActions", () => {
  it("sends idle pops to the planet with the most open jobs and spare housing", () => {
    const crowded = planet({ planetId: "1", groups: [group(800, 500, 300)] });
    const roomy = planet({
      planetId: "2",
      name: "Roomy",
      jobs: [{ type: "x", name: "X", stratum: "worker", filled: 0, max: 900 }],
    });
    const acts = planetActions([rowOf(crowded), rowOf(roomy)]);
    const idle = acts.find((a) => a.planetId === "1" && a.severity === "act");
    expect(idle?.text).toMatch(/300 idle pops.*resettle to Roomy/);
  });

  it("flags full jobs, full housing, a governorless sector capital and a plan mismatch", () => {
    const p = planet({
      planetId: "1",
      housingUsed: 3900,
      growth: 10,
      sectorCapital: true,
      governor: null,
      jobs: [{ type: "x", name: "X", stratum: "worker", filled: 450, max: 500 }],
    });
    const plan = {
      id: "x",
      playthroughId: "pt",
      planetId: "1",
      role: "alloys",
      notes: "",
      updatedAt: 0,
    };
    const texts = planetActions([{ ...rowOf(p), plan }]).map((a) => a.text);
    expect(texts.some((t) => t.startsWith("Jobs nearly full"))).toBe(true);
    expect(texts.some((t) => t.startsWith("Housing 98% full"))).toBe(true);
    expect(texts.some((t) => t.includes("has no governor"))).toBe(true);
    expect(texts.some((t) => t.startsWith("Planned for Alloys"))).toBe(true);
  });
});

describe("history", () => {
  const snap = (date: string, pops: number): PlanetSnapshot => ({
    id: date,
    playthroughId: "pt",
    gameDate: date,
    saveName: "s",
    planets: [planet({ planetId: "1", pops })],
    resourceNames: {},
    strategic: [],
  });
  const snaps = [
    snap("2300.01.01", 100),
    snap("2304.06.01", 200),
    snap("2305.01.01", 300),
    snap("2305.07.01", 400),
  ];
  const current = snaps[3] as PlanetSnapshot;

  it("picks the snapshot to compare with", () => {
    expect(gameYears("2300.07.01")).toBeCloseTo(2300.5);
    expect(compareWith(snaps, current, "previous")?.gameDate).toBe("2305.01.01");
    expect(compareWith(snaps, current, "1y")?.gameDate).toBe("2304.06.01");
    expect(compareWith(snaps, current, "5y")?.gameDate).toBe("2300.01.01");
    expect(compareWith(snaps, current, "first")?.gameDate).toBe("2300.01.01");
    expect(compareWith([current], current, "1y")).toBeNull();
  });

  it("builds a planet's series oldest first", () => {
    expect(series([...snaps].reverse(), "1", (p) => p.pops).map((x) => x.value)).toEqual([
      100, 200, 300, 400,
    ]);
  });
});
