// A colony's land: districts built and the zones in their slots, and the planet's deposits
// (which cap rural districts and change the district total).
import { localise } from "@/gamedata/loc";
import type { PdxNode } from "@/parse/pdx";
import { type Context, counts, ids } from "./readContext";
import type { DepositRow, DistrictRow, ZoneSlotRow } from "./types";

/** A zone slot with nothing chosen in it (or not unlocked yet). */
const NO_ZONE = "4294967295";

export function readDistricts(ctx: Context, colony: PdxNode, caps: Map<string, number>) {
  const table = ctx.gs.table("districts");
  const zoneTable = ctx.gs.table("zones");
  const built = new Map<string, number>();
  const zones: string[] = [];
  const zoneSlots: ZoneSlotRow[] = [];
  for (const id of ids(colony.node("districts"))) {
    const d = table.get(id);
    const type = d?.str("type");
    if (!d || !type) continue;
    built.set(type, (built.get(type) ?? 0) + Math.max(1, d.num("level")));
    for (const z of ids(d.node("zones"))) {
      const zone = z === NO_ZONE ? null : zoneTable.get(z);
      const zt = zone?.str("type") ?? "";
      if (z !== NO_ZONE && !zt) continue;
      if (zt && zt !== "zone_default") zones.push(zt);
      zoneSlots.push({
        district: type,
        zone: zt,
        name: zt ? localise(ctx.loc, zt) : "",
        buildings: ids(zone?.node("buildings")).length,
        slots: ctx.data.zones?.get(zt)?.slots ?? 0,
      });
    }
  }
  const districts: DistrictRow[] = [];
  for (const type of new Set([...built.keys(), ...caps.keys()])) {
    const cap = caps.get(type) ?? null;
    if (!built.get(type) && !cap) continue;
    districts.push({ type, name: localise(ctx.loc, type), built: built.get(type) ?? 0, cap });
  }
  districts.sort((a, b) => b.built - a.built || (b.cap ?? 0) - (a.cap ?? 0));
  return { districts, zones: counts(zones, ctx.loc), zoneSlots };
}

export function readDeposits(ctx: Context, planet: PdxNode) {
  const table = ctx.gs.table("deposit");
  const types: string[] = [];
  for (const id of ids(planet.node("deposits"))) {
    const t = table.get(id)?.str("type");
    if (t) types.push(t);
  }
  const caps = new Map<string, number>();
  let maxDistricts = 0;
  const deposits: DepositRow[] = counts(types, ctx.loc).map((row) => {
    const info = ctx.data.deposits.get(row.type);
    for (const [district, n] of Object.entries(info?.districts ?? {}))
      caps.set(district, (caps.get(district) ?? 0) + n * row.count);
    maxDistricts += (info?.maxDistricts ?? 0) * row.count;
    return { ...row, category: info?.category ?? "", boosts: info?.boosts ?? [] };
  });
  return { deposits, caps, maxDistricts };
}
