/**
 * Which zone to put in each district's specialization slot, from the planet's resources:
 *
 * - Rural districts: the extraction zone when a deposit yields its strategic resource
 *   (agriculture → gas extraction with exotic gases), otherwise the district's own resource.
 * - City districts: the zone of the planned role, or of the best city role the planet suits
 *   (which already pairs strategic resources with the zones that consume them).
 *
 * Habitats and other special worlds keep their own district rules and get city advice only.
 */
import { districtFamily, type PlanetMetrics } from "./metrics";
import { CITY_ROLES, ROLE_ZONE, type RoleId, roleLabel } from "./roles";
import { depositNames, extractionZone, type PlanContext, RURAL, type Suggestion } from "./suggest";
import type { PlanetRecord } from "./types";

export interface ZoneAdvice {
  family: "city" | "farming" | "generator" | "mining";
  zone: string;
  name: string;
  /** Slots it should fill. */
  count: number;
  reason: string;
  /** Every one of those slots has it already. */
  done: boolean;
  /** What the slots hold now (zone names; "empty" for none). */
  now: string[];
}

const zoneName = (key: string, ctx: PlanContext) =>
  ctx.zones.get(key)?.name || key.replace(/^zone_/, "").replaceAll("_", " ");

export function adviseZones(
  p: PlanetRecord,
  m: PlanetMetrics,
  planned: string | undefined,
  suggestions: Suggestion[],
  ctx: PlanContext,
): ZoneAdvice[] {
  const slots = p.zoneSlots ?? [];
  const inFamily = (f: ZoneAdvice["family"]) =>
    slots.filter((s) => districtFamily(s.district) === f && s.zone !== "zone_default");
  const advise = (family: ZoneAdvice["family"], zone: string, reason: string, min: number) => {
    const held = inFamily(family);
    const count = Math.max(held.length, min);
    return {
      family,
      zone,
      name: zoneName(zone, ctx),
      count,
      reason,
      done: held.length > 0 && held.every((s) => s.zone === zone),
      now: held.map((s) => (s.zone ? s.name || zoneName(s.zone, ctx) : "empty")),
    };
  };
  const out: ZoneAdvice[] = [];

  const plannedCity = CITY_ROLES.includes(planned as RoleId) ? (planned as RoleId) : null;
  const best = suggestions.find((s) => CITY_ROLES.includes(s.role));
  const role = plannedCity ?? best?.role ?? null;
  const cityZone = role ? ROLE_ZONE[role] : undefined;
  if (role && cityZone && (m.families.city.built > 0 || p.size >= 8)) {
    const why = plannedCity
      ? `Planned for ${roleLabel(role)}`
      : `Suits ${roleLabel(role)}: ${best?.reasons.join("; ")}`;
    out.push(advise("city", cityZone, why, 2));
  }

  if (p.districts.some((d) => /^district_hab_/.test(d.type))) return out;
  for (const r of RURAL) {
    if (!m.families[r.family].built) continue;
    const extract = Object.keys(m.srDeposits)
      .map((sr) => ({ sr, key: extractionZone(ctx.zones, sr, r)?.zone }))
      .find((x) => x.key);
    if (extract?.key)
      out.push(
        advise(
          r.family,
          extract.key,
          `${depositNames(p, extract.sr)}: these districts can extract ${ctx.names[extract.sr] ?? extract.sr} instead of ${ctx.names[r.key] ?? r.key}`,
          1,
        ),
      );
    else if (ctx.zones.has(`zone_${r.slot}`))
      out.push(
        advise(
          r.family,
          `zone_${r.slot}`,
          `No strategic deposit for these districts: specialize in ${ctx.names[r.key] ?? r.key}`,
          1,
        ),
      );
  }
  return out;
}
