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
import { categoryChain, isStrategic, type PlanetGameData } from "@/gamedata/planets";
import type { Gamestate, Table } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import { extractBudget } from "./budget";
import type {
  BudgetRow,
  CountRow,
  DepositRow,
  DistrictRow,
  JobBaseRow,
  JobRow,
  PlanetRecord,
  PopGroupRow,
  ZoneSlotRow,
} from "./types";

export interface PlanetExtract {
  planets: PlanetRecord[];
  resourceNames: Record<string, string>;
  strategic: string[];
  budget: BudgetRow[];
}

export interface PlanetOptions {
  loc: Loc;
  planets: PlanetGameData;
}

const ids = (node: PdxNode | undefined) =>
  (node?.values() ?? []).filter((v): v is string => typeof v === "string");

const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;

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

function counts(types: string[], loc: Loc): CountRow[] {
  const by = new Map<string, number>();
  for (const t of types) by.set(t, (by.get(t) ?? 0) + 1);
  return [...by]
    .map(([type, count]) => ({ type, name: localise(loc, type), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function speciesKind(cls: string | undefined): PopGroupRow["kind"] {
  if (cls === "ROBOT") return "robot";
  if (cls === "MACHINE") return "machine";
  return "organic";
}

interface Context {
  gs: Gamestate;
  loc: Loc;
  data: PlanetGameData;
  planets: Table;
  leaders: Table;
  species: Table;
  sectorBySystem: Map<string, { id: string; name: string; capital: string }>;
}

function leaderName(ctx: Context, id: string | undefined): string | null {
  const leader = ctx.leaders.get(id);
  if (!leader) return null;
  const name = leader.node("name");
  return renderName(ctx.loc, name?.get("full_names") ?? name);
}

interface Occupation {
  employed: Map<string, number>;
  idle: Map<string, number>;
  placed: Map<string, number>;
}

function readGroups(ctx: Context, colony: PdxNode, work: Occupation): PopGroupRow[] {
  const table = ctx.gs.table("pop_groups");
  const rows: PopGroupRow[] = [];
  for (const id of ids(colony.node("pop_groups"))) {
    const g = table.get(id);
    if (!g) continue;
    const key = g.node("key");
    const speciesId = key?.str("species") ?? "";
    const stratum = key?.str("category") ?? "";
    const sp = ctx.species.get(speciesId);
    const pops = Math.round(g.num("size"));
    const unplaced = Math.max(0, pops - (work.placed.get(id) ?? 0));
    rows.push({
      speciesId,
      species: sp ? renderName(ctx.loc, sp.get("name")) : `Species #${speciesId}`,
      kind: speciesKind(sp?.str("class")),
      stratum,
      stratumName: localise(ctx.loc, `pop_cat_${stratum}`).replace(/^pop_cat_/, ""),
      pops,
      employed: work.employed.get(id) ?? 0,
      idle: (work.idle.get(id) ?? 0) + unplaced,
      habitability: round(g.num("habitability"), 2),
    });
  }
  return rows.sort((a, b) => b.pops - a.pops);
}

/** Placeholder jobs that mean "nothing to do": civilian, slave_unemployment, … */
const IDLE_JOB = /^civilian$|unemployment/;

/** Worked jobs' output before modifiers, per economic category. */
function jobBase(ctx: Context, jobs: JobRow[]): JobBaseRow[] {
  const by = new Map<string, JobBaseRow>();
  const parents = ctx.data.categoryParents ?? new Map<string, string>();
  for (const j of jobs) {
    const info = ctx.data.jobOutput?.get(j.type);
    if (!info?.category || !j.filled) continue;
    let row = by.get(info.category);
    if (!row) {
      row = { categories: categoryChain(info.category, parents), jobs: 0, produces: {} };
      by.set(info.category, row);
    }
    row.jobs = round(row.jobs + j.filled / 100, 2);
    for (const [r, n] of Object.entries(info.produces))
      row.produces[r] = round((row.produces[r] ?? 0) + (n * j.filled) / 100, 2);
  }
  return [...by.values()];
}

function readJobs(ctx: Context, colony: PdxNode): { jobs: JobRow[]; work: Occupation } {
  const table = ctx.gs.table("pop_jobs");
  const jobs: JobRow[] = [];
  const work: Occupation = { employed: new Map(), idle: new Map(), placed: new Map() };
  const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const id of ids(colony.node("pop_jobs"))) {
    const job = table.get(id);
    if (!job) continue;
    const type = job.str("type") ?? "";
    // Placeholder jobs (civilian, unemployment, assimilation, purge…) have no capacity.
    const max = job.num("max_workforce");
    const into = max >= 0 ? work.employed : IDLE_JOB.test(type) ? work.idle : null;
    for (const entry of job.node("pop_groups")?.nodes() ?? []) {
      const group = entry.str("pop_group") ?? "";
      add(work.placed, group, entry.num("amount"));
      if (into) add(into, group, entry.num("amount"));
    }
    if (max < 0 || (max === 0 && job.num("workforce") <= 0)) continue;
    jobs.push({
      type,
      name: localise(ctx.loc, `job_${type}`).replace(/^job_/, ""),
      stratum: ctx.data.jobs.get(type) ?? "",
      filled: Math.max(0, Math.round(job.num("workforce"))),
      max: Math.round(max),
    });
  }
  jobs.sort((a, b) => b.max - a.max);
  return { jobs, work };
}

/** A zone slot with nothing chosen in it (or not unlocked yet). */
const NO_ZONE = "4294967295";

function readDistricts(ctx: Context, colony: PdxNode, caps: Map<string, number>) {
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

function readDeposits(ctx: Context, planet: PdxNode) {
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
  const { jobs, work } = readJobs(ctx, colony);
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
  if (player === null) return { planets: [], resourceNames: {}, strategic: [], budget: [] };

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
  return { planets, resourceNames, strategic, budget };
}
