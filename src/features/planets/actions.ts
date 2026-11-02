/**
 * Cues to act on, from one snapshot: where to build, where pops are idle and where to
 * send them, what's about to stall. Counts are the game's units, where a building's
 * jobs come in hundreds, so 100 is "one building's worth".
 */
import type { PlanetMetrics } from "./metrics";
import { currentRole, isResearch, roleLabel } from "./roles";
import type { PlanetPlan, PlanetRecord } from "./types";

export type Severity = "warn" | "act" | "info";

export interface PlanetAction {
  planetId: string;
  planet: string;
  severity: Severity;
  text: string;
}

export const ONE_BUILDING = 100;

const fmt = (n: number) => Math.round(n).toLocaleString();

export interface PlanetRow {
  p: PlanetRecord;
  m: PlanetMetrics;
  plan?: PlanetPlan;
}

/** Where idle pops should go: the planet with the most open jobs and housing to spare. */
function bestDestination(rows: PlanetRow[], from: string): PlanetRow | null {
  let best: PlanetRow | null = null;
  for (const r of rows) {
    if (r.p.planetId === from || r.m.openJobs < ONE_BUILDING * 2) continue;
    if ((r.m.housingFill ?? 1) > 0.8) continue;
    if (!best || r.m.openJobs > best.m.openJobs) best = r;
  }
  return best;
}

export function planetActions(rows: PlanetRow[]): PlanetAction[] {
  const out: PlanetAction[] = [];
  // Only the few best destinations: after a war nearly every world has open jobs.
  const targets = new Set(
    rows
      .filter((r) => r.m.openJobs >= ONE_BUILDING * 5 && (r.m.housingFill ?? 1) < 0.5 && !r.m.idle)
      .sort((a, b) => b.m.openJobs - a.m.openJobs)
      .slice(0, 3)
      .map((r) => r.p.planetId),
  );
  for (const row of rows) {
    const { p, m, plan } = row;
    const push = (severity: Severity, text: string) =>
      out.push({ planetId: p.planetId, planet: p.name, severity, text });

    if (m.idle >= ONE_BUILDING) {
      const robots = m.idleRobots ? ` (${fmt(m.idleRobots)} robots)` : "";
      const dest = bestDestination(rows, p.planetId);
      push(
        "act",
        `${fmt(m.idle)} idle pops${robots}: build jobs here` +
          (dest ? `, or resettle to ${dest.p.name} (${fmt(dest.m.openJobs)} open jobs)` : ""),
      );
    }
    if (m.openJobs < ONE_BUILDING && m.idle < ONE_BUILDING && p.growth > 0)
      push(
        "act",
        `Jobs nearly full (${fmt(m.openJobs)} open) and still growing: build the next building or zone`,
      );
    if (m.housingFill !== null && m.housingFill >= 0.9)
      push(
        "warn",
        `Housing ${Math.round(m.housingFill * 100)}% full: growth stalls. Add a city district or housing`,
      );
    if (targets.has(p.planetId))
      push(
        "info",
        `${fmt(m.openJobs)} open jobs and housing to spare: a good migration or resettlement target`,
      );
    const freeRural = Object.values(m.ruralFree).reduce((a, b) => a + b, 0);
    if (m.freeDistricts > 0 && freeRural > 0)
      push(
        "info",
        `About ${m.freeDistricts} free district slot(s); deposits allow ${freeRural} more rural`,
      );
    if (p.stability < 50)
      push("warn", `Stability ${Math.round(p.stability)}: output penalties below 50`);
    if (p.crime >= 30) push("warn", `Crime ${Math.round(p.crime)}: add enforcers or precincts`);
    if (p.amenitiesUsed > p.amenities)
      push("warn", `Amenities short by ${fmt(p.amenitiesUsed - p.amenities)}`);
    if (p.sectorCapital && !p.governor) push("warn", `Sector ${p.sector ?? ""} has no governor`);
    if (plan?.role) {
      const now = currentRole(p);
      const matches = now === plan.role || (now === "research" && isResearch(plan.role));
      if (!matches)
        push("info", `Planned for ${roleLabel(plan.role)}, currently ${p.designationName}`);
    }
  }
  const order: Record<Severity, number> = { warn: 0, act: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
