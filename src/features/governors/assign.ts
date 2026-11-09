/**
 * The best governor for every colony at once: one leader per colony, one colony per leader,
 * maximising the empire's weighted output (the Hungarian algorithm). A single leader may be
 * the best pick for five planets; this decides where they matter most and who fills the rest.
 *
 * Sector bonuses are scored against today's governors (who has one of their own), not the
 * reshuffled ones: moving a governor can change what a sector governor reaches.
 */
import type { PlanetRecord } from "@/features/planets/types";
import { type CandidateOptions, candidates, governorScore } from "./score";
import { HIRE_COST, STAY_BONUS } from "./signals";
import type { Weigh } from "./tiers";
import type { LeaderRecord } from "./types";

/**
 * Rows to columns, maximising the total. Needs rows ≤ columns; returns each row's column.
 * O(rows² × columns), fine for a few dozen leaders and colonies.
 */
export function bestAssignment(value: readonly (readonly number[])[]): number[] {
  const n = value.length;
  const m = value[0]?.length ?? 0;
  if (!n) return [];
  if (n > m) throw new Error("bestAssignment needs at least as many columns as rows");
  const cost = (i: number, j: number) => -(value[i - 1]?.[j - 1] ?? 0);
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const p = new Array<number>(m + 1).fill(0); // column → row (1-based), 0 = free
  const way = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(Number.POSITIVE_INFINITY);
    const used = new Array<boolean>(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0] as number;
      let delta = Number.POSITIVE_INFINITY;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost(i0, j) - (u[i0] as number) - (v[j] as number);
        if (cur < (minv[j] as number)) {
          minv[j] = cur;
          way[j] = j0;
        }
        if ((minv[j] as number) < delta) {
          delta = minv[j] as number;
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j] as number] = (u[p[j] as number] as number) + delta;
          v[j] = (v[j] as number) - delta;
        } else minv[j] = (minv[j] as number) - delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0] as number;
      p[j0] = p[j1] as number;
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) out[(p[j] as number) - 1] = j - 1;
  return out;
}

export interface Change {
  colony: PlanetRecord;
  /** Its governor now, and who the reshuffle puts there (null: nobody). */
  from: LeaderRecord | null;
  to: LeaderRecord | null;
  /** Weighted output a month from each. */
  before: number;
  after: number;
}

export interface Reshuffle {
  changes: Change[];
  /** Total weighted output a month gained. */
  gain: number;
}

export function reshuffle(
  planets: readonly PlanetRecord[],
  leaders: readonly LeaderRecord[],
  opts: CandidateOptions,
  weigh: Weigh,
): Reshuffle {
  const pool = candidates(leaders, opts);
  const score = (l: LeaderRecord | undefined, c: PlanetRecord) =>
    governorScore(l, c, planets, weigh).value;
  // Columns: each colony, then one "no post" column per leader (worth nothing).
  const matrix = pool.map((l) => [
    ...planets.map(
      (c) =>
        score(l, c) +
        (l.colonyId === c.colonyId ? STAY_BONUS : 0) -
        (l.post === "pool" ? HIRE_COST : 0),
    ),
    ...pool.map(() => 0),
  ]);
  const picked = bestAssignment(matrix);
  const placed = new Map<string, LeaderRecord>();
  picked.forEach((col, i) => {
    const c = planets[col];
    const l = pool[i];
    if (c && l) placed.set(c.colonyId, l);
  });

  const governorOf = new Map(leaders.filter((l) => l.colonyId).map((l) => [l.colonyId, l]));
  const changes: Change[] = [];
  for (const c of planets) {
    const from = governorOf.get(c.colonyId) ?? null;
    const to = placed.get(c.colonyId) ?? null;
    if (from?.leaderId === to?.leaderId) continue;
    const before = score(from ?? undefined, c);
    const after = score(to ?? undefined, c);
    // A leader whose traits do nothing here, onto an empty colony: a tie with "no post", not a
    // move worth making (their old colony's change still shows).
    if (!from && Math.abs(after) < 0.5) continue;
    changes.push({ colony: c, from, to, before, after });
  }
  changes.sort((a, b) => b.after - b.before - (a.after - a.before));
  return { changes, gain: changes.reduce((n, c) => n + c.after - c.before, 0) };
}
