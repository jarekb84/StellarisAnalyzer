// Pops and jobs sliced any way: by planet, job and species, in any order. One snapshot's facts
// are indexed by every combination of the three, so any row of the Jobs & species tab (a job,
// a species on a planet, a species in a job on a planet) reads its numbers, its split along
// another dimension and its history the same way.
//
// Three facts, from what the save records:
//   pops of a species on a planet, and how many are idle      (pop groups)
//   jobs of a type on a planet: capacity, filled, bonus       (jobs)
//   workers of a species in a job on a planet                 (a job's workers; since version 9)
// A slice reads the fact that answers it: one with both job and species uses workers, one with a
// job uses job capacity (workers = filled), any other uses pop groups. Capacity, open jobs and
// bonus workforce don't split by species, so they're blank in a slice that names one.
import type { PlanetRecord, PlanetSnapshot, PopGroupRow, SpeciesRow } from "./types";

export type Dim = "planet" | "job" | "species";
export type Filter = Partial<Record<Dim, string>>;

const DIMS: Dim[] = ["planet", "job", "species"];

/** The species id for workforce that automation fills, with no pops behind it. */
export const AUTOMATED = "@automated";

export interface Slice {
  /** Pops: everyone in the slice, or the ones in it when it names a job (placeholder jobs too). */
  pops: number;
  /** Pops with no real job; null when the slice names a job. */
  idle: number | null;
  /** Job capacity, filled and bonus workforce; null when the slice names a species. */
  jobs: number | null;
  filled: number | null;
  bonus: number | null;
}

interface JobInfo {
  name: string;
  stratum: string;
  /** Not a real job: it holds pops without one (civilian, unemployed, being assimilated…). */
  placeholder: boolean;
}

interface SpeciesInfo {
  name: string;
  kind: PopGroupRow["kind"] | "automated";
}

export interface WorkIndex {
  /** The numbers for a slice; undefined when nothing's there (or this save predates workers). */
  get(f: Filter): Slice | undefined;
  /** The values of `dim` within a slice and their pops, most first. Jobs with no workers yet keep a place. */
  split(f: Filter, dim: Dim): [string, number][];
  /** False for snapshots imported before the save's workers were read. */
  hasWorkers: boolean;
  planets: Map<string, PlanetRecord>;
  jobs: Map<string, JobInfo>;
  species: Map<string, SpeciesInfo>;
}

type Source = "groups" | "capacity" | "workers";

/** Which fact answers a slice over these dimensions. */
function source(dims: ReadonlySet<Dim>): Source {
  if (dims.has("job") && dims.has("species")) return "workers";
  return dims.has("job") ? "capacity" : "groups";
}

const keyOf = (f: Filter) => DIMS.map((d) => f[d] ?? "*").join("|");

/** One combination of dimensions a slice can name, with what answers it and its splits. */
interface Subset {
  named: ReadonlySet<Dim>;
  source: Source;
  /** What answers a split of this slice along each dimension it doesn't name. */
  splitSource: Partial<Record<Dim, Source>>;
}

/** All eight combinations, worked out once. */
const SUBSETS: Subset[] = Array.from({ length: 1 << DIMS.length }, (_, bits) =>
  DIMS.filter((_, i) => bits & (1 << i)),
).map((dims) => {
  const named = new Set(dims);
  const splitSource: Partial<Record<Dim, Source>> = {};
  for (const d of DIMS) if (!named.has(d)) splitSource[d] = source(new Set([...dims, d]));
  return { named, source: source(named), splitSource };
});

interface Fact {
  at: Filter;
  type: Source;
  pops: number;
  idle?: number;
  jobs?: number;
  /** Workforce in real jobs (a placeholder job's pops aren't). */
  filled?: number;
  bonus?: number;
}

function* facts(planets: PlanetRecord[]): Generator<Fact> {
  for (const p of planets) {
    const planet = p.planetId;
    for (const g of p.groups)
      yield { at: { planet, species: g.speciesId }, type: "groups", pops: g.pops, idle: g.idle };
    for (const j of p.jobs) {
      const at = { planet, job: j.type };
      yield {
        at,
        type: "capacity",
        pops: j.filled,
        jobs: j.max,
        filled: j.filled,
        bonus: j.bonus ?? 0,
      };
      for (const [species, n] of Object.entries(j.workers ?? {}))
        yield { at: { ...at, species }, type: "workers", pops: n };
      if (j.automated)
        yield { at: { ...at, species: AUTOMATED }, type: "workers", pops: j.automated };
    }
    for (const j of p.placeholders ?? []) {
      const at = { planet, job: j.type };
      const pops = Object.values(j.workers).reduce((a, b) => a + b, 0);
      yield { at, type: "capacity", pops };
      for (const [species, n] of Object.entries(j.workers))
        yield { at: { ...at, species }, type: "workers", pops: n };
    }
  }
}

/** Every slice of some planets. Without `splits`, `split` answers nothing (enough for trends). */
export function workIndex(planets: PlanetRecord[], splits = true): WorkIndex {
  const slices = new Map<string, Slice>();
  const parts = new Map<string, Map<string, number>>();
  const slice = (key: string, named: ReadonlySet<Dim>) => {
    let s = slices.get(key);
    if (!s) {
      s = {
        pops: 0,
        idle: named.has("job") ? null : 0,
        jobs: named.has("species") ? null : 0,
        filled: named.has("species") ? null : 0,
        bonus: named.has("species") ? null : 0,
      };
      slices.set(key, s);
    }
    return s;
  };
  for (const fact of facts(planets)) {
    for (const { named, source: answers, splitSource } of SUBSETS) {
      if (DIMS.some((d) => named.has(d) && fact.at[d] === undefined)) continue;
      const key = DIMS.map((d) => (named.has(d) ? fact.at[d] : "*")).join("|");
      const own = answers === fact.type;
      // Capacity counts toward any slice without a species, whoever answers its pops.
      const capacity = fact.type === "capacity" && !named.has("species");
      if (own || capacity) {
        const s = slice(key, named);
        if (own) s.pops += fact.pops;
        if (own && s.idle !== null) s.idle += fact.idle ?? 0;
        if (capacity && s.jobs !== null) {
          s.jobs += fact.jobs ?? 0;
          s.filled = (s.filled ?? 0) + (fact.filled ?? 0);
          s.bonus = (s.bonus ?? 0) + (fact.bonus ?? 0);
        }
      }
      // A job with nothing filled still has a place in a split (its capacity is open).
      if (!splits || (!fact.pops && !fact.jobs)) continue;
      for (const d of DIMS) {
        const v = fact.at[d];
        if (v === undefined || splitSource[d] !== fact.type) continue;
        const k = `${key}>${d}`;
        let m = parts.get(k);
        if (!m) {
          m = new Map();
          parts.set(k, m);
        }
        m.set(v, (m.get(v) ?? 0) + fact.pops);
      }
    }
  }

  const jobs = new Map<string, JobInfo>();
  const species = new Map<string, SpeciesInfo>([
    [AUTOMATED, { name: "Automated", kind: "automated" }],
  ]);
  for (const p of planets) {
    for (const j of p.jobs)
      jobs.set(j.type, { name: j.name, stratum: j.stratum, placeholder: false });
    for (const j of p.placeholders ?? [])
      jobs.set(j.type, { name: j.name, stratum: "", placeholder: true });
    for (const g of p.groups) species.set(g.speciesId, { name: g.species, kind: g.kind });
  }
  const hasWorkers = planets.some((p) => p.jobs.some((j) => j.workers));
  return {
    get: (f) => {
      if (!hasWorkers && f.job && f.species) return undefined;
      return slices.get(keyOf(f));
    },
    split: (f, dim) => [...(parts.get(`${keyOf(f)}>${dim}`) ?? [])].sort((a, b) => b[1] - a[1]),
    hasWorkers,
    planets: new Map(planets.map((p) => [p.planetId, p])),
    jobs,
    species,
  };
}

const indexes = new WeakMap<PlanetSnapshot, WorkIndex>();
const trendIndexes = new WeakMap<PlanetSnapshot, WorkIndex>();

/** A snapshot's index, built once. */
export function indexOf(snap: PlanetSnapshot): WorkIndex {
  let ix = indexes.get(snap);
  if (!ix) {
    ix = workIndex(snap.planets);
    indexes.set(snap, ix);
  }
  return ix;
}

/** A snapshot's slices without splits, for trends: the full index if it's built, else a lighter one. */
function trendIndexOf(snap: PlanetSnapshot): WorkIndex {
  let ix = indexes.get(snap) ?? trendIndexes.get(snap);
  if (!ix) {
    ix = workIndex(snap.planets, false);
    trendIndexes.set(snap, ix);
  }
  return ix;
}

/** A slice's pops in every snapshot that can answer it, oldest first. */
export function popsSeries(snaps: PlanetSnapshot[], f: Filter) {
  const out: { date: string; value: number }[] = [];
  for (const s of snaps) {
    const ix = trendIndexOf(s);
    if (f.job && f.species && !ix.hasWorkers) continue;
    if (f.planet && !ix.planets.has(f.planet)) continue;
    out.push({ date: s.gameDate, value: ix.get(f)?.pops ?? 0 });
  }
  return out;
}

/** The biggest part of a slice along a dimension, and its share of the slice. */
export function mainOf(ix: WorkIndex, f: Filter, dim: Dim): { id: string; share: number } | null {
  const [top] = ix.split(f, dim);
  const pops = ix.get(f)?.pops ?? 0;
  if (!top?.[1] || !pops) return null;
  return { id: top[0], share: top[1] / pops };
}

/** A level of the tree: one dimension, or several side by side under a row naming each. */
export type Level = Dim[];

export interface PivotNode {
  key: string;
  /** A value of a dimension, or a row naming the list below it ("Jobs", "Species"). */
  kind: "value" | "list";
  dim: Dim;
  /** The value's id; "" for a list row. */
  id: string;
  filter: Filter;
  children: PivotNode[];
}

/** The rows: the first level's values, each opening onto the next level within it. */
export function pivotTree(ix: WorkIndex, levels: Level[], within: Filter = {}): PivotNode[] {
  const [level, ...rest] = levels;
  if (!level?.length) return [];
  const values = (dim: Dim, prefix: string): PivotNode[] =>
    ix.split(within, dim).map(([id]) => {
      const filter = { ...within, [dim]: id };
      return {
        key: `${prefix}${dim}:${id}`,
        kind: "value",
        dim,
        id,
        filter,
        children: pivotTree(ix, rest, filter),
      };
    });
  const prefix = `${keyOf(within)}/`;
  if (level.length === 1) return values(level[0] as Dim, prefix);
  return level.map((dim) => ({
    key: `${prefix}list:${dim}`,
    kind: "list",
    dim,
    id: "",
    filter: within,
    children: values(dim, `${prefix}${dim}/`),
  }));
}

/** The best trait bonus among some species for a job, or among some jobs for a species. */
function best(entries: [string, number][]): [string, number] | undefined {
  return entries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
}

/**
 * What traits add to job efficiency, for the sort and the cell: a species in a job, its bonus
 * there; a species, the job its traits suit best; a job, its best-suited species working it.
 */
export function traitFit(
  ix: WorkIndex,
  species: ReadonlyMap<string, SpeciesRow>,
  f: Filter,
): { id: string; dim: Dim; bonus: number; all: [string, number][] } | null {
  if (f.species && f.job) {
    const bonus = species.get(f.species)?.jobBonus?.[f.job] ?? 0;
    return bonus ? { id: f.job, dim: "job", bonus, all: [] } : null;
  }
  if (f.species) {
    const all = Object.entries(species.get(f.species)?.jobBonus ?? {})
      .filter(([job]) => ix.jobs.has(job))
      .sort((a, b) => b[1] - a[1]);
    const top = best(all);
    return top ? { id: top[0], dim: "job", bonus: top[1], all } : null;
  }
  if (f.job) {
    const job = f.job;
    const all = ix
      .split(f, "species")
      .map(([id]): [string, number] => [id, species.get(id)?.jobBonus?.[job] ?? 0])
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    const top = best(all);
    return top ? { id: top[0], dim: "species", bonus: top[1], all } : null;
  }
  return null;
}
