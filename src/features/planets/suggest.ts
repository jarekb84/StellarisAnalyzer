/**
 * Which roles a planet suits, from what it has rather than what's built on it. A heuristic,
 * not the game's AI; the planet's current setup is what you check these against, so nothing
 * already built (zones, buildings, designation) counts.
 *
 * - Size: city roles (research, industry, unity, trade) need room for city districts.
 * - Rural room: deposits add districts of their type; minerals, energy and food follow it.
 * - Strategic resources: the deposit lets one rural district extract it (gases in
 *   agriculture, motes in generator, crystals in mining districts), and the city role whose
 *   zone's buildings consume it pairs with it: supply and demand on the same world. Both
 *   come from the install's zone definitions (`ZoneInfo.produces`, `.consumes`).
 * - Deposits that boost a resource (alien pets → unity), relic worlds (research).
 */
import type { ZoneInfo } from "@/gamedata/zones";
import { districtCap, type PlanetMetrics } from "./metrics";
import { CITY_ROLES, RESEARCH_FIELDS, ROLE_RESOURCE, ROLE_ZONE, type RoleId } from "./roles";
import type { PlanetRecord } from "./types";

export interface Suggestion {
  role: RoleId;
  score: number;
  fit: "strong" | "good" | "possible";
  reasons: string[];
}

export interface PlanContext {
  names: Record<string, string>;
  /** Zone definitions from the install; empty when the game data predates zones. */
  zones: ReadonlyMap<string, ZoneInfo>;
}

/** Each rural district family, the zone set its specialization slot takes, and its resource. */
export const RURAL: { family: "farming" | "generator" | "mining"; slot: string; key: string }[] = [
  { family: "farming", slot: "food", key: "food" },
  { family: "generator", slot: "energy", key: "energy" },
  { family: "mining", slot: "minerals", key: "minerals" },
];

const FAMILY_RE = { farming: /farming|food/, generator: /generator|energy/, mining: /mining/ };
export const FAMILY_NAME = {
  city: "city",
  farming: "agriculture",
  generator: "generator",
  mining: "mining",
};

/** Names of the deposits that yield a resource: "Fuming Bog", "Dust Desert ×2". */
export function depositNames(p: PlanetRecord, resource: string): string {
  return p.deposits
    .filter((d) => d.boosts.includes(resource))
    .map((d) => (d.count > 1 ? `${d.name} ×${d.count}` : d.name))
    .join(", ");
}

/** The rural zone that extracts a resource, and the district family it goes in. */
export function extractionZone(
  zones: ReadonlyMap<string, ZoneInfo>,
  resource: string,
  only?: (typeof RURAL)[number],
): { zone: string; rural: (typeof RURAL)[number] } | null {
  for (const r of only ? [only] : RURAL)
    for (const [key, z] of zones)
      if (z.sets.includes(r.slot) && z.produces.includes(resource)) return { zone: key, rural: r };
  return null;
}

export function suggestRoles(p: PlanetRecord, m: PlanetMetrics, ctx: PlanContext): Suggestion[] {
  const out = new Map<RoleId, { score: number; reasons: string[] }>();
  const add = (role: RoleId, points: number, reason: string) => {
    const s = out.get(role) ?? { score: 0, reasons: [] };
    s.score += points;
    s.reasons.push(reason);
    out.set(role, s);
  };
  const name = (key: string) => ctx.names[key] ?? key;
  const sizeText = `size ${p.size}`;

  for (const role of CITY_ROLES) {
    if (p.size >= 18) add(role, 20, `Large world (${sizeText}): room for city districts`);
    else if (p.size >= 12) add(role, 10, `Medium world (${sizeText})`);
    const zone = ctx.zones.get(ROLE_ZONE[role] ?? "");
    const fuel = zone?.consumes[0];
    if (fuel && m.srDeposits[fuel])
      add(
        role,
        30,
        `${depositNames(p, fuel)}: its ${name(fuel)} feeds this zone's buildings, on the same world`,
      );
    const res = ROLE_RESOURCE[role];
    if (res && m.boosts.includes(res)) add(role, 30, `A deposit boosts ${name(res)}`);
    if (/relic/.test(p.planetClass) && RESEARCH_FIELDS.includes(role as never))
      add(role, 20, "Relic world: research bonuses");
  }

  for (const r of RURAL) {
    const role = r.key as RoleId;
    const { cap, built } = districtCap(p, FAMILY_RE[r.family]);
    if (cap >= 3)
      add(
        role,
        Math.min(45, cap * 5),
        `Room for ${cap} ${FAMILY_NAME[r.family]} districts (${built} built)`,
      );
    if (m.boosts.includes(r.key)) add(role, 15, `A deposit boosts ${name(r.key)}`);
  }

  for (const sr of Object.keys(m.srDeposits)) {
    const ex = extractionZone(ctx.zones, sr);
    const room = ex ? districtCap(p, FAMILY_RE[ex.rural.family]).cap : 0;
    add(
      "strategic",
      15 + Math.min(20, room * 2),
      ex
        ? `${depositNames(p, sr)}: up to ${room} ${FAMILY_NAME[ex.rural.family]} districts can extract ${name(sr)}`
        : `${depositNames(p, sr)} (${name(sr)})`,
    );
  }

  return [...out]
    .map(([role, s]) => ({
      role,
      score: s.score,
      fit: s.score >= 50 ? "strong" : s.score >= 30 ? "good" : "possible",
      reasons: s.reasons,
    }))
    .filter((s) => s.score >= 20)
    .sort((a, b) => b.score - a.score) as Suggestion[];
}
