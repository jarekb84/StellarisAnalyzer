// Test planets: a plain research world, overridden per test. Used by the planet tool's tests only.
import { planetMetrics } from "./metrics";
import type { PlanetRecord } from "./types";

export const STRATEGIC = new Set(["volatile_motes", "exotic_gases", "rare_crystals"]);

export function planet(over: Partial<PlanetRecord> & { planetId: string }): PlanetRecord {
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

export const rowOf = (p: PlanetRecord) => ({ p, m: planetMetrics(p, STRATEGIC) });
