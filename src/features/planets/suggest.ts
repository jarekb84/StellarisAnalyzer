/**
 * Which roles a planet suits, with the reasons. A heuristic, not the game's AI:
 *
 * - Size matters most for alloys and consumer goods (more city districts and zones),
 *   a lot for research, less for unity.
 * - Minerals, energy and food depend on the rural district capacity the deposits give.
 * - A strategic resource deposit pairs with the research field whose labs consume it:
 *   physics labs run on volatile motes, biolabs (society) on exotic gases, engineering
 *   facilities on rare crystals (common/buildings/05_research_buildings.txt).
 * - Deposits that boost a resource, relic worlds, matching buildings and zones, and
 *   good habitability (unity) add to the score.
 * - What the planet is already set up as gets a bonus: rebuilding a world costs a lot.
 */
import { districtCap, type PlanetMetrics } from "./metrics";
import { currentRole, RESEARCH_FIELDS, type ResearchField, type RoleId } from "./roles";
import type { PlanetRecord } from "./types";

export interface Suggestion {
  role: RoleId;
  score: number;
  fit: "strong" | "good" | "possible";
  reasons: string[];
}

/** The strategic resource each research field's labs consume. */
export const LAB_RESOURCE: Record<ResearchField, string> = {
  physics: "volatile_motes",
  society: "exotic_gases",
  engineering: "rare_crystals",
};

const LAB_BUILDING: Record<ResearchField, RegExp> = {
  physics: /physics_lab/,
  society: /biolab/,
  engineering: /engineering_facility/,
};

const has = (rows: { type: string; count: number }[], re: RegExp) =>
  rows.filter((r) => re.test(r.type)).reduce((n, r) => n + r.count, 0);

export function suggestRoles(
  p: PlanetRecord,
  m: PlanetMetrics,
  names: Record<string, string>,
): Suggestion[] {
  const out = new Map<RoleId, { score: number; reasons: string[] }>();
  const add = (role: RoleId, points: number, reason: string) => {
    const s = out.get(role) ?? { score: 0, reasons: [] };
    s.score += points;
    s.reasons.push(reason);
    out.set(role, s);
  };
  const name = (key: string) => names[key] ?? key;
  const large = p.size >= 18;
  const medium = p.size >= 12;
  const sizeText = `size ${p.size}`;

  // Industry: wants room for city districts and their zones.
  for (const [role, key, building, zone] of [
    ["alloys", "alloys", /building_foundry/, /zone_foundry|zone_industrial/],
    ["consumer_goods", "consumer_goods", /building_factory/, /zone_factory|zone_industrial/],
  ] as const) {
    if (large) add(role, 30, `Large world (${sizeText})`);
    else if (medium) add(role, 12, `Medium world (${sizeText})`);
    if (m.boosts.includes(key)) add(role, 25, `A deposit boosts ${name(key)}`);
    const b = has(p.buildings, building);
    if (b) add(role, Math.min(20, b * 4), `${b} ${name(key)} building(s) already`);
    if (has(p.zones, zone)) add(role, 10, "Has a matching zone");
  }

  // Research, per field.
  for (const f of RESEARCH_FIELDS) {
    const role = f;
    if (large) add(role, 18, `Large world (${sizeText})`);
    else if (medium) add(role, 10, `Medium world (${sizeText})`);
    if (m.boosts.includes(`${f}_research`))
      add(role, 30, `A deposit boosts ${name(`${f}_research`)}`);
    const sr = LAB_RESOURCE[f];
    if (m.strategic.includes(sr))
      add(role, 25, `Has ${name(sr)}: ${f} labs run on it, so supply and demand sit together`);
    if (/relic/.test(p.planetClass)) add(role, 20, "Relic world: research bonuses");
    const labs = has(p.buildings, LAB_BUILDING[f]);
    if (labs) add(role, Math.min(20, labs * 8), `${labs} ${f} lab(s) already`);
    if (has(p.zones, new RegExp(`zone_research_${f}`))) add(role, 10, `Has a ${f} research zone`);
  }

  // Unity: habitability and unity boosts.
  if (m.habitability >= 0.9)
    add("unity", 20, `High habitability (${Math.round(m.habitability * 100)}%)`);
  if (medium) add("unity", 10, `Room to grow (${sizeText})`);
  if (m.boosts.includes("unity")) add("unity", 30, `A deposit boosts ${name("unity")}`);
  if (has(p.zones, /zone_unity/)) add("unity", 10, "Has a unity zone");

  if (m.boosts.includes("trade")) add("trade", 30, `A deposit boosts ${name("trade")}`);
  if (has(p.zones, /zone_trade/)) add("trade", 10, "Has a trade zone");

  // Rural: district capacity from deposits.
  for (const [role, family, key] of [
    ["minerals", /mining/, "minerals"],
    ["energy", /generator|energy/, "energy"],
    ["food", /farming|food|agri/, "food"],
  ] as const) {
    const { cap, built } = districtCap(p, family);
    if (cap >= 3)
      add(role, Math.min(45, cap * 5), `Room for ${cap} ${name(key)} districts (${built} built)`);
    if (m.boosts.includes(key)) add(role, 15, `A deposit boosts ${name(key)}`);
  }

  if (m.strategic.length >= 2)
    add("strategic", 20 + 10 * m.strategic.length, `${m.strategic.map(name).join(", ")} deposits`);
  else if (m.strategic.length === 1)
    add("strategic", 15, `${name(m.strategic[0] as string)} deposit`);

  const current = currentRole(p);
  const existing = out.get(current);
  if (existing) {
    existing.score += 15;
    existing.reasons.push(`Already set up as ${p.designationName}`);
  }

  return [...out]
    .map(([role, s]) => ({
      role,
      score: s.score,
      fit: s.score >= 60 ? "strong" : s.score >= 35 ? "good" : "possible",
      reasons: s.reasons,
    }))
    .filter((s) => s.score >= 20)
    .sort((a, b) => b.score - a.score) as Suggestion[];
}
