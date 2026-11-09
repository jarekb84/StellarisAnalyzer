// The rows behind the governor views: per planet, who governs it and who'd do best there;
// per leader, what they'd add where they are and where they'd add the most.
import type { PlanetRecord } from "@/features/planets/types";
import { type Boost, traitBoosts } from "./effects";
import { candidates, governorScore, type Ranked, rankFor, type Score } from "./score";
import type { Weigh } from "./tiers";
import type { LeaderRecord } from "./types";

/** Below this a pick adds nothing worth naming. */
const NOTHING = 0.5;

export interface PickRow {
  p: PlanetRecord;
  current: LeaderRecord | undefined;
  now: Score;
  /** The leader who adds the most here (may be the current governor). */
  best: Ranked | undefined;
  /** The next two, not counting the current governor. */
  others: Ranked[];
  /** Highest-level leader free to take an empty planet where no trait adds anything. */
  anyone: LeaderRecord | undefined;
  /** How much more the best pick adds than the governor now. */
  gain: number;
}

export function pickRows(
  planets: readonly PlanetRecord[],
  leaders: readonly LeaderRecord[],
  pool: readonly LeaderRecord[],
  weigh: Weigh,
): PickRow[] {
  const free = pool
    .filter((l) => l.post === "free" || l.post === "pool")
    .sort((a, b) => b.level - a.level || Number(a.post === "pool") - Number(b.post === "pool"));
  return planets.map((p) => {
    const current = leaders.find((l) => l.colonyId === p.colonyId);
    const now = governorScore(current, p, planets, weigh);
    const ranked = rankFor(p, pool, planets, weigh);
    const top = ranked[0];
    const best = top && top.score.value > NOTHING ? top : undefined;
    return {
      p,
      current,
      now,
      best,
      others: ranked
        .filter((r) => r !== best && r.leader !== current && r.score.value > NOTHING)
        .slice(0, 2),
      anyone: !best && !current ? free[0] : undefined,
      gain: best && best.leader !== current ? best.score.value - now.value : 0,
    };
  });
}

export interface LeaderRow {
  l: LeaderRecord;
  boosts: Boost[];
  /** What they add where they govern now. */
  now: Score | null;
  /** The colonies they'd add the most to, best first. */
  top: { p: PlanetRecord; score: Score }[];
}

/** Every leader who could govern, with where they'd do best. `resources`: keys to recognise. */
export function leaderRows(
  planets: readonly PlanetRecord[],
  leaders: readonly LeaderRecord[],
  resources: readonly string[],
  weigh: Weigh,
): LeaderRow[] {
  return candidates(leaders, { includeCommanders: true, includePool: true }).map((l) => {
    const here = planets.find((p) => p.colonyId === l.colonyId);
    const top = planets
      .map((p) => ({ p, score: governorScore(l, p, planets, weigh) }))
      .filter((x) => x.score.value > NOTHING)
      .sort((a, b) => b.score.value - a.score.value)
      .slice(0, 3);
    return {
      l,
      boosts: traitBoosts(l.traits, resources),
      now: here ? governorScore(l, here, planets, weigh) : null,
      top,
    };
  });
}
