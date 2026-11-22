// Numbers derived from one planet record: open jobs, idle pops, fill, free districts
// and building slots, strategic deposits.
import type { DistrictRow, PlanetRecord } from "./types";

/** The four standard districts; everything else (habitat science, polytechnic…) is "other". */
export type DistrictFamily = "city" | "generator" | "mining" | "farming";
export const DISTRICT_FAMILIES: DistrictFamily[] = ["city", "generator", "mining", "farming"];

const FAMILY_RE: [DistrictFamily, RegExp][] = [
  ["city", /_city$|_housing$|_hive$|_nexus$/],
  ["generator", /generator|_energy$/],
  ["mining", /mining/],
  ["farming", /farming|_food$/],
];

export function districtFamily(type: string): DistrictFamily | null {
  return FAMILY_RE.find(([, re]) => re.test(type))?.[0] ?? null;
}

export interface PlanetMetrics {
  jobs: number;
  filled: number;
  openJobs: number;
  /** Open jobs by stratum (specialist, worker, ruler, …). */
  openByStratum: Record<string, number>;
  employed: number;
  idle: number;
  idleRobots: number;
  /** Pops by kind: organic, robot, machine. */
  byKind: Record<string, number>;
  /**
   * Fill: housing used ÷ housing, 0-1; null without housing. Not pops ÷ housing:
   * specialists and robots need half a housing each and assimilating pops none, so pops can
   * pass housing with room left. Growth stops once what pops need passes 115% of housing.
   */
  housingFill: number | null;
  /**
   * Estimated max colony size: the pops at which housing runs out, if new pops need housing
   * like the ones there now (pops × housing ÷ housing used). null without housing in use.
   */
  maxPops: number | null;
  builtDistricts: number;
  /**
   * Estimated free district slots: planet size plus deposits, minus what's built, never
   * below 0. When more is built than that explains, a bonus the save doesn't record
   * (capital, habitat, tech) is filling the gap, and in game the planet shows 0 free.
   */
  freeDistricts: number;
  /** Rural capacity left: district type → cap − built. */
  ruralFree: Record<string, number>;
  /** Built and deposit cap per standard district family (cap null: deposits don't cap it). */
  families: Record<DistrictFamily, { built: number; cap: number | null }>;
  /** Districts outside the standard four. */
  otherDistricts: DistrictRow[];
  /** Empty building slots in the zones built (city specializations, government). */
  openSlots: number;
  /** Strategic resource → how many deposits of it the planet has. */
  srDeposits: Record<string, number>;
  /** Strategic resources the planet's deposits yield. */
  strategic: string[];
  /** Every resource a deposit boosts. */
  boosts: string[];
  /** Pop-weighted habitability, 0-1. */
  habitability: number;
}

export function planetMetrics(p: PlanetRecord, strategicKeys: ReadonlySet<string>): PlanetMetrics {
  let jobs = 0;
  let filled = 0;
  const openByStratum: Record<string, number> = {};
  for (const j of p.jobs) {
    jobs += j.max;
    filled += Math.min(j.filled, j.max);
    const open = Math.max(0, j.max - j.filled);
    if (open)
      openByStratum[j.stratum || "other"] = (openByStratum[j.stratum || "other"] ?? 0) + open;
  }
  let employed = 0;
  let idle = 0;
  let idleRobots = 0;
  let habSum = 0;
  let habPops = 0;
  const byKind: Record<string, number> = {};
  for (const g of p.groups) {
    employed += g.employed;
    idle += g.idle;
    if (g.kind !== "organic") idleRobots += g.idle;
    byKind[g.kind] = (byKind[g.kind] ?? 0) + g.pops;
    habSum += g.habitability * g.pops;
    habPops += g.pops;
  }
  const builtDistricts = p.districts.reduce((n, d) => n + d.built, 0);
  const ruralFree: Record<string, number> = {};
  for (const d of p.districts)
    if (d.cap !== null && d.cap > d.built) ruralFree[d.type] = d.cap - d.built;
  const boosts = [...new Set(p.deposits.flatMap((d) => d.boosts))];
  const families = Object.fromEntries(
    DISTRICT_FAMILIES.map((f) => [f, { built: 0, cap: null as number | null }]),
  ) as PlanetMetrics["families"];
  const otherDistricts: DistrictRow[] = [];
  for (const d of p.districts) {
    const f = districtFamily(d.type);
    if (!f) {
      otherDistricts.push(d);
      continue;
    }
    families[f].built += d.built;
    if (d.cap !== null) families[f].cap = (families[f].cap ?? 0) + d.cap;
  }
  let openSlots = 0;
  for (const z of p.zoneSlots ?? []) if (z.zone) openSlots += Math.max(0, z.slots - z.buildings);
  const srDeposits: Record<string, number> = {};
  for (const d of p.deposits)
    for (const b of d.boosts)
      if (strategicKeys.has(b)) srDeposits[b] = (srDeposits[b] ?? 0) + d.count;
  return {
    jobs,
    filled,
    openJobs: jobs - filled,
    openByStratum,
    employed,
    idle,
    idleRobots,
    byKind,
    housingFill: p.housing > 0 ? p.housingUsed / p.housing : null,
    maxPops: p.housingUsed > 0 ? Math.round((p.pops * p.housing) / p.housingUsed) : null,
    builtDistricts,
    freeDistricts: Math.max(0, p.maxDistricts - builtDistricts),
    ruralFree,
    families,
    otherDistricts,
    openSlots,
    srDeposits,
    strategic: boosts.filter((b) => strategicKeys.has(b)),
    boosts,
    habitability: habPops ? habSum / habPops : 0,
  };
}

/** Sum of a district-cap family: "mining" matches district_mining and district_hab_mining. */
export function districtCap(p: PlanetRecord, family: RegExp): { cap: number; built: number } {
  let cap = 0;
  let built = 0;
  for (const d of p.districts) {
    if (!family.test(d.type)) continue;
    cap += d.cap ?? 0;
    built += d.built;
  }
  return { cap, built };
}

/** How the Output tab reads a resource: made (gross), used (upkeep), or net of the two. */
export type OutputView = "made" | "used" | "net";

/** A resource's monthly flow. The save keeps gross output and net; upkeep is their difference. */
export function resourceFlow(p: PlanetRecord, key: string, view: OutputView): number {
  const made = p.produces[key] ?? 0;
  const net = p.net[key] ?? made;
  if (view === "made") return made;
  if (view === "net") return net;
  return Math.max(0, made - net);
}
