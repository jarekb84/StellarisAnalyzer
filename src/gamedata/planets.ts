/**
 * What the planet tool needs from the install folder: what each deposit does, which
 * stratum each job belongs to and what it makes, and which resources exist (and which
 * are strategic).
 *
 * A deposit's effects are modifier keys (`district_mining_max_add = 2`,
 * `planet_farmers_exotic_gases_produces_add = @SR_LARGE`), read generically so new
 * deposits from game updates are understood without code changes.
 */
import { PdxNode, type PdxValue, parse } from "@/parse/pdx";
import { expandInlineScripts, type ZoneInfo } from "./zones";

export interface DepositInfo {
  /** deposit_cat_minerals, deposit_cat_blockers, deposit_cat_rare_resource, … */
  category: string;
  /** District type → how many more of it the planet can build (`district_mining`: 2). */
  districts: Record<string, number>;
  /** Change to the planet's total district slots (blockers: -1). */
  maxDistricts: number;
  /** Resources it yields or boosts: volatile_motes, unity, physics_research, … */
  boosts: string[];
  /** Jobs it adds. */
  jobs: string[];
}

/**
 * What one job makes before modifiers, per job (a building's jobs come in hundreds of
 * workforce, so a job is 100). `category` is the modifier family it answers to:
 * `planet_miners` takes `planet_miners_minerals_produces_mult`.
 */
export interface JobOutput {
  category: string;
  produces: Record<string, number>;
}

/** A resource from common/strategic_resources, with the game's category for it. */
export interface ResourceInfo {
  key: string;
  /** basic, advanced, strategic, rare, other */
  category: string;
}

export interface PlanetGameData {
  deposits: Map<string, DepositInfo>;
  /** Job type → stratum (`foundry` → `specialist`). */
  jobs: Map<string, string>;
  resources: ResourceInfo[];
  /** Zone key → what it takes, hosts, extracts and consumes. Missing in data loaded before zones. */
  zones?: Map<string, ZoneInfo>;
  /** Job type → its icon's name in gfx/interface/icons/jobs (`job_<name>.dds`). Since 1.4.0. */
  jobIcons?: Map<string, string>;
  /** Job type → its output. Missing in data loaded before governors. */
  jobOutput?: Map<string, JobOutput>;
  /**
   * Economic category → its parent (`planet_miners` → `planet_jobs_worker` → … → `planet_jobs`).
   * A modifier on a category reaches every job under it. Missing before governors.
   */
  categoryParents?: Map<string, string>;
  /**
   * Categories marked `hidden = yes` (country, planets, planet_structures, …): the game's
   * resource tooltip skips them and names the first visible ancestor instead. Missing before 1.3.0.
   */
  hiddenCategories?: Set<string>;
  /** Species trait → its job efficiency modifiers (`miner_jobs_bonus_workforce_mult`). Since 1.4.0. */
  traitWorkforce?: Map<string, Record<string, number>>;
  /** Static modifiers standing for several workforce modifiers. Since 1.4.0. */
  workforceAliases?: Map<string, string[]>;
}

export const emptyPlanetGameData = (): PlanetGameData => ({
  deposits: new Map(),
  jobs: new Map(),
  jobIcons: new Map(),
  resources: [],
  zones: new Map(),
  jobOutput: new Map(),
  categoryParents: new Map(),
  hiddenCategories: new Set(),
  traitWorkforce: new Map(),
  workforceAliases: new Map(),
});

export const isStrategic = (r: ResourceInfo) => r.category === "strategic" || r.category === "rare";

/** `@NAME = value` lines from common/scripted_variables or a file's own header. */
export function collectVariables(text: string, into: Map<string, number>): void {
  for (const [k, v] of parse(text).items()) {
    if (k.startsWith("@") && typeof v === "string" && Number.isFinite(Number(v)))
      into.set(k, Number(v));
  }
}

const value = (v: string, vars: ReadonlyMap<string, number>) =>
  v.startsWith("@") ? (vars.get(v) ?? 0) : Number(v) || 0;

/** Every `key = scalar` anywhere inside a node, depth first. */
function* scalars(node: PdxNode): Generator<[string, string]> {
  for (const [k, v] of node.entries) {
    if (v instanceof PdxNode) yield* scalars(v);
    else if (k !== null) yield [k, v];
  }
}

const DISTRICT_MAX = /^district_(\w+)_max_add$/;
const JOB_ADD = /^job_(\w+)_add$/;

function readDeposit(
  block: PdxNode,
  vars: ReadonlyMap<string, number>,
  resources: readonly string[],
): DepositInfo {
  const info: DepositInfo = {
    category: block.str("category") ?? "",
    districts: {},
    maxDistricts: 0,
    boosts: [],
    jobs: [],
  };
  const add = (list: string[], item: string) => {
    if (!list.includes(item)) list.push(item);
  };
  const effects: PdxValue[] = [
    ...block.all("planet_modifier"),
    ...block.all("triggered_planet_modifier"),
    ...block.all("station_modifier"),
  ];
  // Orbital deposits produce directly: `resources = { produces = { exotic_gases = 1 } }`.
  for (const k of block.node("resources")?.node("produces")?.items() ?? [])
    if (resources.includes(k[0])) add(info.boosts, k[0]);
  for (const effect of effects) {
    if (!(effect instanceof PdxNode)) continue;
    for (const [k, v] of scalars(effect)) {
      const district = DISTRICT_MAX.exec(k);
      if (district) {
        const type = `district_${district[1]}`;
        info.districts[type] = (info.districts[type] ?? 0) + value(v, vars);
      } else if (k === "planet_max_districts_add") {
        info.maxDistricts += value(v, vars);
      }
      const job = JOB_ADD.exec(k);
      if (job) add(info.jobs, job[1] as string);
      // `planet_jobs_unity_produces_mult`, `planet_miners_rare_crystals_produces_add`, …
      if (k.includes("_produces_"))
        for (const r of resources) if (k.includes(`_${r}_produces_`)) add(info.boosts, r);
    }
  }
  return info;
}

/** Collect every deposit from one common/deposits/*.txt file. */
export function parseDeposits(
  text: string,
  globals: ReadonlyMap<string, number>,
  resources: readonly string[],
  into: Map<string, DepositInfo>,
): void {
  const vars = new Map(globals);
  collectVariables(text, vars);
  for (const [key, block] of parse(text).items()) {
    if (block instanceof PdxNode && !key.startsWith("@"))
      into.set(key, readDeposit(block, vars, resources));
  }
}

/**
 * Collect `job → category` from one common/pop_jobs/*.txt file, and `job → icon name`: the
 * default swap's `icon` (`dystopian_telepath` → `telepath`), else the job's own key.
 */
export function parseJobs(text: string, into: Map<string, string>, icons?: Map<string, string>) {
  for (const [key, block] of parse(text).items()) {
    if (!(block instanceof PdxNode)) continue;
    into.set(key, block.str("category") ?? "");
    icons?.set(key, block.node("swappable_data")?.node("default")?.str("icon") ?? key);
  }
}

/**
 * Collect `job → output` from one common/pop_jobs/*.txt file. Only the untriggered
 * `produces` blocks count: triggered ones are job swaps and civic variants.
 */
export function parseJobOutput(
  text: string,
  scripts: ReadonlyMap<string, string>,
  globals: ReadonlyMap<string, number>,
  into: Map<string, JobOutput>,
): void {
  const vars = new Map(globals);
  collectVariables(text, vars);
  for (const [key, block] of parse(text).items()) {
    const res = block instanceof PdxNode ? block.node("resources") : undefined;
    if (!res) continue;
    const produces: Record<string, number> = {};
    for (const [k, v] of expandInlineScripts(res, scripts).entries) {
      if (k !== "produces" || !(v instanceof PdxNode) || v.get("trigger") !== undefined) continue;
      for (const [r, n] of v.items())
        if (typeof n === "string") produces[r] = (produces[r] ?? 0) + value(n, vars);
    }
    into.set(key, { category: res.str("category") ?? "", produces });
  }
}

/** Collect `category → parent` from one common/economic_categories/*.txt file. */
export function parseEconomicCategories(
  text: string,
  into: Map<string, string>,
  hidden?: Set<string>,
): void {
  for (const [key, block] of parse(text).items()) {
    if (!(block instanceof PdxNode)) continue;
    const parent = block.str("parent");
    if (parent) into.set(key, parent);
    if (block.str("hidden") === "yes") hidden?.add(key);
  }
}

/** A category and its ancestors, nearest first. */
export function categoryChain(category: string, parents: ReadonlyMap<string, string>): string[] {
  const chain = [category];
  for (let c = parents.get(category); c && !chain.includes(c); c = parents.get(c)) chain.push(c);
  return chain;
}

/**
 * The line of the game's resource tooltip (the top bar's Produced and Consumed) a budget
 * category is counted under: the outermost ancestor that isn't hidden. `planet_technician` →
 * `planet_jobs` ("Jobs"), `orbital_mining_deposits` → `stations`, `planet_pops_traits` (hidden)
 * → `planet_pops`. A category with no visible ancestor is its own line.
 */
export function tooltipLine(
  category: string,
  parents: ReadonlyMap<string, string>,
  hidden: ReadonlySet<string>,
): string {
  const visible = categoryChain(category, parents).filter((c) => !hidden.has(c));
  return visible.at(-1) ?? category;
}

/** Every resource in common/strategic_resources (energy, alloys, volatile_motes, sr_zro, …). */
export function parseResources(text: string): ResourceInfo[] {
  return parse(text)
    .items()
    .filter((e): e is [string, PdxNode] => e[1] instanceof PdxNode)
    .map(([key, b]) => ({ key, category: b.str("category") ?? "" }));
}
