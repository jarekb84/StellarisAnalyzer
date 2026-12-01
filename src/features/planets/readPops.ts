// A colony's pops and jobs: species groups by stratum, who works and who's idle, each job's
// capacity, and what worked jobs make before modifiers.
import { localise, renderName } from "@/gamedata/loc";
import { categoryChain } from "@/gamedata/planets";
import type { PdxNode } from "@/parse/pdx";
import { type Context, ids, round } from "./readContext";
import type { JobBaseRow, JobRow, PopGroupRow } from "./types";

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

export function readJobs(ctx: Context, colony: PdxNode): { jobs: JobRow[]; work: Occupation } {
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
