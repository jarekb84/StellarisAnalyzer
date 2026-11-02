// Numbers derived from one planet record: open jobs, idle pops, housing fill, free districts.
import type { PlanetRecord } from "./types";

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
  /** Housing used ÷ housing, 0-1; null without housing. */
  housingFill: number | null;
  builtDistricts: number;
  /**
   * Estimated free district slots: planet size plus deposits, minus what's built, never
   * below 0. When more is built than that explains, a bonus the save doesn't record
   * (capital, habitat, tech) is filling the gap, and in game the planet shows 0 free.
   */
  freeDistricts: number;
  /** Rural capacity left: district type → cap − built. */
  ruralFree: Record<string, number>;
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
    builtDistricts,
    freeDistricts: Math.max(0, p.maxDistricts - builtDistricts),
    ruralFree,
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
