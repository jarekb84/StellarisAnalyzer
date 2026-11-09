/**
 * What gets stored per leader at each imported save: who they are, what their traits do for
 * a governed planet or sector (resolved from the install at import time), and where they
 * serve now. Only the player's own leaders, and the ones for hire in the recruitment pool.
 */

/** Where a leader serves. `pool`: not hired yet; `free`: hired, with no post. */
export type Post = "governor" | "ruler" | "council" | "fleet" | "army" | "envoy" | "free" | "pool";

export interface LeaderTrait {
  key: string;
  name: string;
  /** Modifiers on the colony the leader governs (`planet_jobs_alloys_produces_mult`: 0.1). */
  planet: Record<string, number>;
  /** Modifiers on the sector's planets without a governor, when governing the sector capital. */
  sector: Record<string, number>;
}

export interface LeaderRecord {
  leaderId: string;
  name: string;
  /** official, commander, scientist, envoy, … */
  class: string;
  level: number;
  age: number;
  traits: LeaderTrait[];
  post: Post;
  /** Sits on the council, as well as holding `post`. */
  councilor: boolean;
  /** The colony governed, for a governor. */
  colonyId: string | null;
}

/** The player's leaders at one save. One row per playthrough and game date. */
export interface LeaderSnapshot {
  id: string; // `${playthroughId}|${gameDate}`
  playthroughId: string;
  gameDate: string;
  saveName: string;
  leaders: LeaderRecord[];
}
