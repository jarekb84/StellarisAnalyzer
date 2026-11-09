/**
 * How much a leader would add as a colony's governor, in weighted output a month: their
 * traits' planet modifiers on that colony, plus, when it's the sector capital, their sector
 * modifiers on each planet of the sector that has no governor of its own (the game doesn't
 * apply sector bonuses to governed planets). Weighting is by the player's tiers (tiers.ts).
 *
 * Who could take a post: hired officials, commanders and scientists who aren't the ruler, an
 * envoy, or (unless asked) leading a fleet or army; and the recruitment pool, at a cost.
 */
import type { PlanetRecord } from "@/features/planets/types";
import { type Gain, traitGains } from "./effects";
import type { Weigh } from "./tiers";
import type { LeaderRecord } from "./types";

export interface Score {
  /** Weighted output a month. */
  value: number;
  gains: Gain[];
}

const NO_SCORE: Score = { value: 0, gains: [] };

export const weighed = (gains: readonly Gain[], weigh: Weigh) =>
  gains.reduce((n, g) => n + g.amount * weigh(g.resource), 0);

/** The planets a sector capital's governor reaches with sector bonuses: no governor of their own. */
export function sectorReach(
  capital: PlanetRecord,
  planets: readonly PlanetRecord[],
): PlanetRecord[] {
  if (!capital.sectorCapital || !capital.sectorId) return [];
  return planets.filter(
    (q) => q.sectorId === capital.sectorId && q.planetId !== capital.planetId && !q.governor,
  );
}

export function governorScore(
  leader: LeaderRecord | undefined,
  colony: PlanetRecord,
  planets: readonly PlanetRecord[],
  weigh: Weigh,
): Score {
  if (!leader) return NO_SCORE;
  const gains = [
    ...traitGains(leader.traits, colony, "planet"),
    ...sectorReach(colony, planets).flatMap((q) => traitGains(leader.traits, q, "sector")),
  ];
  return { value: weighed(gains, weigh), gains };
}

export const GOVERNING_CLASSES = ["official", "commander", "scientist"];

export interface CandidateOptions {
  /** Count admirals and generals too (they'd leave their fleet or army). */
  includeCommanders: boolean;
  /** Count the recruitment pool (they'd need hiring). */
  includePool: boolean;
}

/** Leaders who could govern, under the options. */
export function candidates(leaders: readonly LeaderRecord[], opts: CandidateOptions) {
  return leaders.filter((l) => {
    if (!GOVERNING_CLASSES.includes(l.class)) return false;
    if (l.post === "ruler" || l.post === "envoy") return false;
    if (l.post === "pool") return opts.includePool;
    if (l.post === "fleet" || l.post === "army") return opts.includeCommanders;
    return true;
  });
}

export interface Ranked {
  leader: LeaderRecord;
  score: Score;
}

/** Every candidate for one colony, best first. */
export function rankFor(
  colony: PlanetRecord,
  pool: readonly LeaderRecord[],
  planets: readonly PlanetRecord[],
  weigh: Weigh,
): Ranked[] {
  return pool
    .map((leader) => ({ leader, score: governorScore(leader, colony, planets, weigh) }))
    .sort((a, b) => b.score.value - a.score.value || b.leader.level - a.leader.level);
}

/** Where a leader serves now, in a few words. */
export function postLabel(l: LeaderRecord, planets: readonly PlanetRecord[]): string {
  const council = l.councilor ? " · councilor" : "";
  switch (l.post) {
    case "governor": {
      const p = planets.find((x) => x.colonyId === l.colonyId);
      return `${p?.sectorCapital ? "Sector governor" : "Governor"} of ${p?.name ?? "a colony"}${council}`;
    }
    case "pool":
      return "For hire";
    case "free":
      return `No post${council}`;
    case "fleet":
      return `Leads a fleet${council}`;
    case "army":
      return `Leads an army${council}`;
    case "council":
      return "Councilor";
    case "ruler":
      return "Ruler";
    case "envoy":
      return "Envoy";
  }
}
