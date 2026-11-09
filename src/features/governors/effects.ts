/**
 * What a leader's traits make on a planet a month, from the trait modifiers and the planet's
 * worked jobs. Estimates, and the tooltips say so:
 *
 * - `<category>_<resource>_produces_mult = 0.1` adds 10% of the **base** output of every job
 *   under that economic category (the game adds percentages, then multiplies the base), so
 *   `planet_jobs_alloys_produces_mult` reaches every alloy job and `planet_miners_…` only miners.
 * - `<category>_produces_mult` adds that share of everything those jobs make.
 * - `<category>_<resource>_produces_add = 0.25` adds 0.25 per job worked (100 workforce).
 * - `pop_category_workers_unity_produces_add` adds that much per 100 pops of the stratum.
 * - `deposit_blockers_natural_<resource>_produces_add` counts the planet's blockers.
 *
 * Everything else a trait does (stability, upkeep, crime, build speed) makes nothing here.
 */
import type { LeaderTrait } from "@/features/governors/types";
import type { PlanetRecord } from "@/features/planets/types";

export interface Gain {
  resource: string;
  /** Per month. */
  amount: number;
  trait: string;
  /** How it was worked out: "+20% of 300 base". */
  how: string;
  /** For a sector bonus: the planet it lands on. */
  planet?: string;
}

const STRATA: Record<string, string> = {
  rulers: "ruler",
  specialists: "specialist",
  workers: "worker",
};

const num = (n: number) => (Math.abs(n) >= 10 ? String(Math.round(n)) : String(+n.toFixed(2)));
const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 1000) / 10}%`;

type Part = Omit<Gain, "trait" | "planet">;

/** One modifier's output on a planet. */
export function modifierGains(key: string, value: number, p: PlanetRecord): Part[] {
  const m = /^(.+)_produces_(mult|add)$/.exec(key);
  if (!m) return [];
  const prefix = m[1] as string;
  const add = m[2] === "add";

  const pop = /^pop_category_(rulers|specialists|workers)_(\w+)$/.exec(prefix);
  if (pop) {
    const pops = p.groups
      .filter((g) => g.stratum === STRATA[pop[1] as string])
      .reduce((n, g) => n + g.pops, 0);
    if (!add || !pops) return [];
    return [
      {
        resource: pop[2] as string,
        amount: (value * pops) / 100,
        how: `${num(value)} per 100 ${pop[1]} × ${num(pops / 100)}`,
      },
    ];
  }
  const blocker = /^deposit_blockers_natural_(\w+)$/.exec(prefix);
  if (blocker) {
    const n = p.deposits
      .filter((d) => d.category === "deposit_cat_blockers")
      .reduce((s, d) => s + d.count, 0);
    if (!add || !n) return [];
    return [
      { resource: blocker[1] as string, amount: value * n, how: `${num(value)} × ${n} blockers` },
    ];
  }

  const by = new Map<string, { amount: number; base: number; jobs: number }>();
  const put = (resource: string, amount: number, base: number, jobs: number) => {
    const e = by.get(resource) ?? { amount: 0, base: 0, jobs: 0 };
    by.set(resource, { amount: e.amount + amount, base: e.base + base, jobs: e.jobs + jobs });
  };
  for (const row of p.jobBase ?? []) {
    for (const c of row.categories) {
      if (prefix === c) {
        if (!add) for (const [r, b] of Object.entries(row.produces)) put(r, value * b, b, row.jobs);
        break;
      }
      const r = prefix.startsWith(`${c}_`) ? prefix.slice(c.length + 1) : null;
      if (r && row.produces[r] !== undefined) {
        const b = row.produces[r] ?? 0;
        put(r, add ? value * row.jobs : value * b, b, row.jobs);
        break;
      }
    }
  }
  return [...by]
    .filter(([, e]) => Math.abs(e.amount) >= 0.01)
    .map(([resource, e]) => ({
      resource,
      amount: e.amount,
      how: add ? `${num(value)} × ${num(e.jobs)} jobs` : `${pct(value)} of ${num(e.base)} base`,
    }));
}

/** What a set of traits' planet (or sector) modifiers make on one planet. */
export function traitGains(
  traits: readonly LeaderTrait[],
  p: PlanetRecord,
  scope: "planet" | "sector",
): Gain[] {
  const out: Gain[] = [];
  for (const t of traits)
    for (const [key, value] of Object.entries(t[scope]))
      for (const g of modifierGains(key, value, p))
        out.push({ ...g, trait: t.name, ...(scope === "sector" ? { planet: p.name } : {}) });
  return out;
}

/**
 * What a trait boosts, without a planet: resource → percentage (or per-job amount), for the
 * leader list. `resources` are the keys to recognise in modifier names.
 */
export interface Boost {
  /** "" when it boosts every resource of some jobs (`planet_researchers_produces_mult`). */
  resource: string;
  key: string;
  scope: "planet" | "sector";
  value: number;
  kind: "mult" | "add";
  trait: string;
}

export function traitBoosts(traits: readonly LeaderTrait[], resources: readonly string[]): Boost[] {
  const out: Boost[] = [];
  const longestFirst = [...resources].sort((a, b) => b.length - a.length);
  for (const t of traits)
    for (const scope of ["planet", "sector"] as const)
      for (const [key, value] of Object.entries(t[scope])) {
        const m = /_produces_(mult|add)$/.exec(key);
        if (!m) continue;
        const stem = key.slice(0, m.index);
        const resource = longestFirst.find((r) => stem.endsWith(`_${r}`)) ?? "";
        out.push({ resource, key, scope, value, kind: m[1] as "mult" | "add", trait: t.name });
      }
  return out;
}
