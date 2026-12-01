/**
 * Every colony the player owns, from a save.
 *
 * Since 4.0 a planet's economy lives in the top-level `colony` table, not on the planet:
 *   colony.carrier.reference      → planets.planet[id]   (name, class, size, deposits, owner)
 *   colony.pop_groups             → pop_groups[id]       (species × stratum, size, habitability)
 *   colony.pop_jobs               → pop_jobs[id]         (type, workforce / max, pop_groups + amount)
 *   colony.districts              → districts[id]        (type, level, zones → zones[id])
 *   zones[id]                     → type, buildings      (4294967295 = an empty zone slot)
 *   colony.buildings_cache        → buildings[id].type
 *   planet.deposits               → deposit[id].type
 *   planet.coordinate.origin      → galactic_object (system) → sectors[id].systems
 * `planet=` inside pop groups and jobs is the colony id.
 */
import { type Loc, localise, renderName } from "@/gamedata/loc";
import { isStrategic, type PlanetGameData } from "@/gamedata/planets";
import type { Gamestate } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import { extractBudget } from "./budget";
import { type Context, counts, ids, round } from "./readContext";
import { readDeposits, readDistricts } from "./readLand";
import { jobBase, readGroups, readJobs, readSpecies } from "./readPops";
import type { BudgetRow, PlanetRecord, SpeciesRow } from "./types";

export interface PlanetExtract {
  planets: PlanetRecord[];
  resourceNames: Record<string, string>;
  strategic: string[];
  budget: BudgetRow[];
  species: SpeciesRow[];
}

export interface PlanetOptions {
  loc: Loc;
  planets: PlanetGameData;
}

function numbers(node: PdxNode | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of node?.items() ?? []) if (typeof v === "string") out[k] = round(Number(v));
  return out;
}

/** Repeated `key=… value=…` pairs, as in growth details. */
function pairs(node: PdxNode | undefined): [string, PdxNode | string][] {
  const out: [string, PdxNode | string][] = [];
  let key: string | null = null;
  for (const [k, v] of node?.entries ?? []) {
    if (k === "key" && typeof v === "string") key = v;
    else if (k === "value" && key !== null) {
      out.push([key, v]);
      key = null;
    }
  }
  return out;
}

function leaderName(ctx: Context, id: string | undefined): string | null {
  const leader = ctx.leaders.get(id);
  if (!leader) return null;
  const name = leader.node("name");
  return renderName(ctx.loc, name?.get("full_names") ?? name);
}

function readColony(
  ctx: Context,
  colonyId: string,
  colony: PdxNode,
  planetId: string,
  planet: PdxNode,
): PlanetRecord {
  const { loc } = ctx;
  const systemId = planet.node("coordinate")?.str("origin") ?? "";
  const system = ctx.gs.table("galactic_object").get(systemId);
  const sector = ctx.sectorBySystem.get(systemId) ?? null;
  const capitalColony = sector ? ctx.gs.table("colony").get(sector.capital) : null;
  const { jobs, placeholders, work } = readJobs(ctx, colony);
  const { deposits, caps, maxDistricts } = readDeposits(ctx, planet);
  const { districts, zones, zoneSlots } = readDistricts(ctx, colony, caps);
  const designation = colony.str("designation") ?? colony.str("final_designation") ?? "";
  const growthData = colony.node("last_month_growth_data");
  const growthBy: Record<string, number> = {};
  for (const [k, v] of pairs(growthData?.node("current_month_growth_details")))
    if (typeof v === "string" && Number(v)) growthBy[localise(loc, k)] = Number(v);
  const planetClass = planet.str("planet_class") ?? "";
  const buildingTable = ctx.gs.table("buildings");
  const buildings = ids(colony.node("buildings_cache"))
    .map((id) => buildingTable.get(id)?.str("type"))
    .filter((t): t is string => !!t);

  return {
    planetId,
    colonyId,
    name: renderName(loc, planet.get("name")),
    systemId,
    system: system ? renderName(loc, system.get("name")) : "",
    planetClass,
    className: localise(loc, planetClass),
    size: planet.num("planet_size"),
    designation,
    designationName: designation ? localise(loc, designation) : "No designation",
    sectorId: sector?.id ?? null,
    sector: sector?.name ?? null,
    sectorCapital: sector?.capital === colonyId,
    sectorGovernor: leaderName(ctx, capitalColony?.str("governor")),
    governor: leaderName(ctx, colony.str("governor")),
    governorId: ctx.leaders.get(colony.str("governor")) ? (colony.str("governor") ?? null) : null,
    colonizedOn: planet.str("colonize_date") ?? "",
    automation: colony.node("automation")?.str("enabled") === "yes",
    pops: Math.round(colony.num("num_sapient_pops")),
    housing: Math.round(colony.num("total_housing")),
    housingUsed: Math.round(colony.num("housing_usage")),
    stability: round(colony.num("stability")),
    crime: round(colony.num("crime")),
    amenities: Math.round(colony.num("amenities")),
    amenitiesUsed: Math.round(colony.num("amenities_usage")),
    growth: Math.round(growthData?.node("growth_and_size")?.num("growth") ?? 0),
    growthBy,
    groups: readGroups(ctx, colony, work),
    jobs,
    placeholders,
    districts,
    maxDistricts: Math.round(planet.num("planet_size") + maxDistricts),
    zones,
    zoneSlots,
    buildings: counts(buildings, loc),
    deposits,
    jobBase: jobBase(ctx, jobs),
    produces: numbers(colony.node("produces")),
    net: numbers(colony.node("profits")),
  };
}

export function extractPlanets(gs: Gamestate, opts: PlanetOptions): PlanetExtract {
  const player = gs.playerCountry();
  const colonies = gs.table("colony");
  if (player === null)
    return { planets: [], resourceNames: {}, strategic: [], budget: [], species: [] };

  const sectorBySystem: Context["sectorBySystem"] = new Map();
  const sectors = gs.table("sectors");
  for (const id of sectors.ids()) {
    const s = sectors.get(id);
    if (s?.str("owner") !== player) continue;
    const entry = {
      id,
      name: renderName(opts.loc, s.get("name")),
      capital: s.str("local_capital") ?? "",
    };
    for (const sys of ids(s.node("systems"))) sectorBySystem.set(sys, entry);
  }

  const ctx: Context = {
    gs,
    loc: opts.loc,
    data: opts.planets,
    planets: gs.table("planets", "planet"),
    leaders: gs.table("leaders"),
    species: gs.table("species_db"),
    sectorBySystem,
  };

  const planets: PlanetRecord[] = [];
  for (const colonyId of colonies.ids()) {
    const colony = colonies.get(colonyId);
    const carrier = colony?.node("carrier");
    if (!colony || carrier?.str("type") !== "planet") continue;
    const planetId = carrier.str("reference") ?? "";
    const planet = ctx.planets.get(planetId);
    if (!planet || planet.str("owner") !== player) continue;
    planets.push(readColony(ctx, colonyId, colony, planetId, planet));
  }
  planets.sort((a, b) => b.pops - a.pops);

  const resourceNames: Record<string, string> = {};
  const name = (key: string) => {
    resourceNames[key] ??= localise(opts.loc, key);
  };
  for (const p of planets) {
    for (const k of [...Object.keys(p.produces), ...Object.keys(p.net)]) name(k);
    for (const d of p.deposits) for (const k of d.boosts) name(k);
  }
  const budget = extractBudget(gs, opts.loc, opts.planets);
  for (const b of budget)
    for (const k of [...Object.keys(b.income), ...Object.keys(b.expenses)]) name(k);
  for (const r of opts.planets.resources) name(r.key);
  const strategic = opts.planets.resources.filter(isStrategic).map((r) => r.key);
  const jobs = new Map(planets.flatMap((p) => p.jobs.map((j) => [j.type, j.stratum] as const)));
  const species = readSpecies(
    ctx,
    planets.flatMap((p) => p.groups.map((g) => g.speciesId)),
    jobs,
  );
  return { planets, resourceNames, strategic, budget, species };
}
