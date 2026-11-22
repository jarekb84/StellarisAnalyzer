import { describe, expect, it } from "vitest";
import type { ZoneInfo } from "@/gamedata/zones";
import { planetActions } from "./actions";
import { adviseZones } from "./advice";
import { compareWith, gameYears, series } from "./history";
import { planetMetrics, resourceFlow } from "./metrics";
import { currentRole } from "./roles";
import { fillLevel, idleLevel, isRipe, openJobsLevel } from "./signals";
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
    expect(m.maxPops).toBe(4000);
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

const zone = (over: Partial<ZoneInfo>): ZoneInfo => ({
  name: "",
  sets: ["urban"],
  buildingSets: [],
  slots: 3,
  produces: [],
  consumes: [],
  icon: "",
  ...over,
});
const ZONES = new Map<string, ZoneInfo>([
  ["zone_research_physics", zone({ consumes: ["volatile_motes"] })],
  ["zone_research_society", zone({ consumes: ["exotic_gases"] })],
  ["zone_research_engineering", zone({ consumes: ["rare_crystals"] })],
  ["zone_foundry", zone({ consumes: ["volatile_motes"] })],
  ["zone_factory", zone({ consumes: ["rare_crystals"] })],
  ["zone_food", zone({ sets: ["food"] })],
  ["zone_exotic_gases", zone({ sets: ["food"], produces: ["exotic_gases"] })],
  ["zone_energy", zone({ sets: ["energy"] })],
  ["zone_minerals", zone({ sets: ["minerals"] })],
]);
const CTX = { names: NAMES, zones: ZONES };
const fumingBog = {
  type: "d_fuming_bog",
  name: "Fuming Bog",
  count: 1,
  category: "deposit_cat_rare_resource",
  boosts: ["exotic_gases"],
};

describe("suggestRoles", () => {
  it("pairs a strategic deposit with the city role whose zone consumes it", () => {
    const p = planet({ planetId: "1", designation: "col_mining", deposits: [fumingBog] });
    const top = suggestRoles(p, planetMetrics(p, STRATEGIC), CTX);
    const society = top.find((s) => s.role === "society");
    expect(society?.reasons.join(" ")).toMatch(/Fuming Bog.*Exotic Gases/);
    expect(top.find((s) => s.role === "physics")?.score ?? 0).toBeLessThan(society?.score ?? 0);
  });

  it("ignores what's already built: zones, buildings and the designation", () => {
    const bare = planet({ planetId: "1", size: 14 });
    const built = planet({
      planetId: "1",
      size: 14,
      designation: "col_research",
      zones: [{ type: "zone_research_physics", name: "Physics", count: 2 }],
      buildings: [{ type: "building_physics_lab_1", name: "Lab", count: 3 }],
    });
    const scores = (p: PlanetRecord) =>
      suggestRoles(p, planetMetrics(p, STRATEGIC), CTX).map((s) => [s.role, s.score]);
    expect(scores(built)).toEqual(scores(bare));
  });

  it("favours deposit-rich worlds for their rural district", () => {
    const mining = planet({
      planetId: "2",
      size: 10,
      districts: [{ type: "district_mining", name: "Mining", built: 1, cap: 9 }],
    });
    expect(suggestRoles(mining, planetMetrics(mining, STRATEGIC), CTX)[0]?.role).toBe("minerals");
  });
});

describe("adviseZones", () => {
  it("extracts gases in agriculture districts and builds the zone that uses them in the city", () => {
    const p = planet({
      planetId: "1",
      size: 18,
      deposits: [fumingBog],
      districts: [
        { type: "district_city", name: "City", built: 8, cap: null },
        { type: "district_farming", name: "Farming", built: 2, cap: 7 },
      ],
      zoneSlots: [
        { district: "district_city", zone: "zone_default", name: "Gov", buildings: 6, slots: 6 },
        {
          district: "district_city",
          zone: "zone_research_physics",
          name: "Physics",
          buildings: 1,
          slots: 3,
        },
        { district: "district_city", zone: "", name: "", buildings: 0, slots: 0 },
        { district: "district_farming", zone: "zone_food", name: "Food", buildings: 0, slots: 3 },
      ],
    });
    const m = planetMetrics(p, STRATEGIC);
    const advice = adviseZones(p, m, undefined, suggestRoles(p, m, CTX), CTX);
    const city = advice.find((a) => a.family === "city");
    expect(city).toMatchObject({ zone: "zone_research_society", count: 2, done: false });
    expect(city?.now).toEqual(["Physics", "empty"]);
    expect(advice.find((a) => a.family === "farming")).toMatchObject({
      zone: "zone_exotic_gases",
      done: false,
    });
  });

  it("follows the plan for the city and keeps plain zones without a strategic deposit", () => {
    const p = planet({
      planetId: "1",
      districts: [{ type: "district_generator", name: "Gen", built: 3, cap: 5 }],
    });
    const m = planetMetrics(p, STRATEGIC);
    const advice = adviseZones(p, m, "alloys", [], CTX);
    expect(advice.map((a) => [a.family, a.zone])).toEqual([
      ["city", "zone_foundry"],
      ["generator", "zone_energy"],
    ]);
  });
});

describe("signals", () => {
  it("colours fill around the growth sweet spot and open jobs by what to do", () => {
    expect([0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map(fillLevel)).toEqual([
      "dim",
      "fair",
      "good",
      "fair",
      "warn",
      "bad",
    ]);
    expect([150, 400, 700, 1200].map(openJobsLevel)).toEqual(["act", null, "warn", "over"]);
    expect([0, 50, 250].map(idleLevel)).toEqual([null, "dim", "bad"]);
  });

  it("fills by housing used, so pops needing half a housing don't read as overcrowded", () => {
    // The save's case: 8,724 pops in 7,000 housing, using 2,574 of it.
    const m = planetMetrics(
      planet({ planetId: "1", pops: 8724, housing: 7000, housingUsed: 2574 }),
      STRATEGIC,
    );
    expect(fillLevel(m.housingFill)).toBe("fair");
    expect(m.maxPops).toBe(23725);
  });

  it("finds worlds with room to build and few open jobs", () => {
    const p = planet({
      planetId: "1",
      pops: 2000,
      housing: 4000,
      housingUsed: 2000,
      zoneSlots: [
        { district: "district_city", zone: "zone_trade", name: "T", buildings: 1, slots: 3 },
      ],
    });
    const m = planetMetrics(p, STRATEGIC);
    expect(m.housingFill).toBe(0.5);
    expect(m.openSlots).toBe(2);
    expect(isRipe(m)).toBe(true);
  });
});

describe("resourceFlow", () => {
  it("reads production, consumption (production minus net) and net", () => {
    const p = planet({
      planetId: "1",
      produces: { energy: 40, unity: 100 },
      net: { energy: -60, unity: 100, consumer_goods: -25 },
    });
    expect(["made", "used", "net"].map((v) => resourceFlow(p, "energy", v as never))).toEqual([
      40, 100, -60,
    ]);
    expect(resourceFlow(p, "unity", "used")).toBe(0);
    expect(resourceFlow(p, "consumer_goods", "used")).toBe(25);
    expect(resourceFlow(p, "alloys", "net")).toBe(0);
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

describe("planetActions on jobs", () => {
  it("flags enforcers where crime is low, and soldiers", () => {
    const p = planet({
      planetId: "1",
      crime: 5,
      jobs: [
        { type: "enforcer", name: "Enforcer", stratum: "specialist", filled: 200, max: 200 },
        { type: "soldier", name: "Soldier", stratum: "worker", filled: 100, max: 100 },
      ],
    });
    const kinds = planetActions([rowOf(p)]).map((a) => a.kind);
    expect(kinds).toContain("enforcers");
    expect(kinds).toContain("soldiers");
    expect(planetActions([rowOf({ ...p, crime: 40 })]).map((a) => a.kind)).not.toContain(
      "enforcers",
    );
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
