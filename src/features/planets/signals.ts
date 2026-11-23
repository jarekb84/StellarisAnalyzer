/**
 * When a number deserves the eye. The list colours a cell only past these thresholds, so a
 * row reads as plain numbers until something calls for a decision. Pops and jobs are in the
 * planet view's units: one building's jobs come in hundreds.
 */
import type { PlanetMetrics } from "./metrics";

/** Fewer open jobs than this, and the planet needs the next building or zone. */
const LOW_OPEN_JOBS = 200;
/** More open jobs than this: hold off building; more than GLUT: far too many. */
const MANY_OPEN_JOBS = 600;
const GLUT_OPEN_JOBS = 1000;
/** Idle pops worth acting on (build, or resettle). */
const IDLE_ALERT = 200;

/** good/fair/act/bad tint the cell; warn/over/dim only colour the text. */
export type Level = "good" | "fair" | "act" | "warn" | "over" | "bad" | "dim";

/**
 * Fill (housing used ÷ housing). Logistic growth is fastest at half the cap: 40–60% is the
 * sweet spot, 30–70% close to it; growth slows at the ends, and near 100% housing runs out.
 */
export function fillLevel(u: number | null): Level | null {
  if (u === null) return null;
  if (u >= 0.9) return "bad";
  if (u >= 0.4 && u <= 0.6) return "good";
  if (u >= 0.3 && u <= 0.7) return "fair";
  if (u > 0.7) return "warn";
  return "dim";
}

export function openJobsLevel(n: number): Level | null {
  if (n < LOW_OPEN_JOBS) return "act";
  if (n >= GLUT_OPEN_JOBS) return "over";
  if (n >= MANY_OPEN_JOBS) return "warn";
  return null;
}

export function idleLevel(n: number): Level | null {
  if (n >= IDLE_ALERT) return "bad";
  return n > 0 ? "dim" : null;
}

/** A monthly surplus under this share of what's spent is thin: one more consumer and it's gone. */
const THIN_SURPLUS = 0.05;

/** short: the empire loses it every month; thin: a surplus under THIN_SURPLUS of upkeep. */
export type BalanceLevel = "short" | "thin";

/** The empire's monthly balance of a resource, against what it spends of it. */
export function balanceLevel(net: number, expenses: number): BalanceLevel | null {
  if (net < -0.05) return "short";
  if (expenses > 0 && net < expenses * THIN_SURPLUS) return "thin";
  return null;
}

/** Room to build (free districts or building slots) and few open jobs: ripe for development. */
export function isRipe(m: PlanetMetrics): boolean {
  return (m.freeDistricts > 0 || m.openSlots > 0) && m.openJobs < LOW_OPEN_JOBS;
}
