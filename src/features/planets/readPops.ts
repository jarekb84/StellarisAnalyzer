// A colony's pops and jobs: species groups by stratum, who works and who's idle, each job's
// capacity, and what worked jobs make before modifiers.
import { localise, renderName } from "@/gamedata/loc";
import { categoryChain } from "@/gamedata/planets";
import { traitBonus } from "@/gamedata/workforce";
import type { PdxNode } from "@/parse/pdx";
import { type Context, ids, round } from "./readContext";
import type { JobBaseRow, JobRow, PlaceholderJobRow, PopGroupRow, SpeciesRow } from "./types";

function speciesKind(cls: string | undefined): PopGroupRow["kind"] {
  if (cls === "ROBOT") return "robot";
  if (cls === "MACHINE") return "machine";
  return "organic";
}

interface Occupation {
  employed: Map<string, number>;
  idle: Map<string, number>;
  placed: Map<string, number>;
}

export function readGroups(ctx: Context, colony: PdxNode, work: Occupation): PopGroupRow[] {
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
export function jobBase(ctx: Context, jobs: JobRow[]): JobBaseRow[] {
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

export function readJobs(
  ctx: Context,
  colony: PdxNode,
): { jobs: JobRow[]; placeholders: PlaceholderJobRow[]; work: Occupation } {
  const table = ctx.gs.table("pop_jobs");
  const placeholders = new Map<string, PlaceholderJobRow>();
  const groups = ctx.gs.table("pop_groups");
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
    const workers: Record<string, number> = {};
    for (const entry of job.node("pop_groups")?.nodes() ?? []) {
      const group = entry.str("pop_group") ?? "";
      const amount = entry.num("amount");
      add(work.placed, group, amount);
      if (into) add(into, group, amount);
      const species = groups.get(group)?.node("key")?.str("species");
      if (species && amount > 0) workers[species] = (workers[species] ?? 0) + Math.round(amount);
    }
    const name = localise(ctx.loc, `job_${type}`).replace(/^job_/, "");
    if (max < 0) {
      if (!Object.keys(workers).length) continue;
      const row = placeholders.get(type) ?? { type, name, workers: {} };
      for (const [sp, n] of Object.entries(workers)) row.workers[sp] = (row.workers[sp] ?? 0) + n;
      placeholders.set(type, row);
      continue;
    }
    if (max === 0 && job.num("workforce") <= 0) continue;
    jobs.push({
      type,
      name,
      stratum: ctx.data.jobs.get(type) ?? "",
      filled: Math.max(0, Math.round(job.num("workforce"))),
      max: Math.round(max),
      bonus: Math.max(0, Math.round(job.num("bonus_workforce"))),
      workers,
      automated: Math.max(0, Math.round(job.num("automated_workforce"))),
    });
  }
  jobs.sort((a, b) => b.max - a.max);
  return { jobs, placeholders: [...placeholders.values()], work };
}

/** What a species' traits add to each of some jobs (job type → stratum), where they add anything. */
function jobBonus(
  ctx: Context,
  traits: string[],
  jobs: ReadonlyMap<string, string>,
): Record<string, number> | undefined {
  const { traitWorkforce, workforceAliases } = ctx.data;
  if (!traitWorkforce || !workforceAliases) return undefined;
  const mods: Record<string, number> = {};
  for (const t of traits)
    for (const [k, v] of Object.entries(traitWorkforce.get(t) ?? {})) mods[k] = (mods[k] ?? 0) + v;
  const out: Record<string, number> = {};
  for (const [job, stratum] of jobs) {
    const bonus = round(traitBonus(mods, job, stratum, workforceAliases), 3);
    if (bonus) out[job] = bonus;
  }
  return out;
}

/** The species behind some pop groups, with their traits named and what they add to our jobs. */
export function readSpecies(
  ctx: Context,
  speciesIds: Iterable<string>,
  jobs: ReadonlyMap<string, string>,
): SpeciesRow[] {
  const out: SpeciesRow[] = [];
  for (const id of new Set(speciesIds)) {
    const sp = ctx.species.get(id);
    if (!sp) continue;
    const traits = (sp.node("traits")?.entries ?? [])
      .filter(([k, v]) => k === "trait" && typeof v === "string")
      .map(([, v]) => ({ key: v as string, name: localise(ctx.loc, v as string) }));
    out.push({
      id,
      name: renderName(ctx.loc, sp.get("name")),
      kind: speciesKind(sp.str("class")),
      portrait: sp.str("portrait") ?? "",
      traits,
      jobBonus: jobBonus(
        ctx,
        traits.map((t) => t.key),
        jobs,
      ),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
