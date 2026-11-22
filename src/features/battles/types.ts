/**
 * What gets stored per battle. Names are resolved at import time so a record
 * stays readable after the save it came from has been deleted or rotated out.
 */

export const LAYERS = ["hitpoints", "armor", "shields"] as const;
export type Layer = (typeof LAYERS)[number];
export type Layered = Record<Layer, number>;

export interface DamageRow {
  weapon: string; // component template key
  fleet: number; // index into the battle's `theirs`
  dealt: Layered;
  base: Layered;
}

export interface ShotRow {
  weapon: string;
  /** The TARGET's design id: one of their designs (outgoing) or ours (incoming). */
  design: string;
  /** The enemy fleet; -1 for a support weapon's shot at one of our own ships. */
  fleet: number;
  hits: number;
  misses: number;
  evades: number;
}

/** Point-defense kills per enemy fleet (`missile`, `strike_craft`, …). */
export interface KillRow {
  fleet: number;
  counts: Record<string, number>;
}

export interface FleetRecord {
  id: string;
  name: string;
  countryId: string;
  countryName: string;
  sizes: { name: string; count: number; lost: number }[];
  leader: string | null;
  traits: string[];
  /** Military power in the save this battle was first imported from (after the fight). */
  powerAfter: number | null;
  /** False when the fleet no longer existed in that save (destroyed or merged away). */
  alive: boolean;
  /**
   * Ships per design in the fleet at import (after the battle; ships lost in it are gone).
   * `stage` is the bio-ship growth stage, missing in records imported before extract version 5.
   */
  designsAfter: { design: string; count: number; stage?: number }[];
}

export interface WeaponInfo {
  name: string;
  kind: string; // instant, missile, point_defence, …
  damageType: string; // kinetic, energy, explosive, …
  icon: string | null; // sprite key into the icons table
  /** The slot it fits (small … titanic, torpedo); missing in records before extract version 6. */
  slot?: string;
}

export interface DesignInfo {
  name: string;
  size: string;
}

export interface EnemyRef {
  countryId: string;
  countryName: string;
  countryType: string;
  species: string | null;
  speciesClass: string | null;
  war: string | null;
  ships: number;
}

export interface BattleRecord {
  id: string;
  playthroughId: string;
  systemId: string;
  system: string;
  startDate: string;
  endDate: string;
  reason: string;
  ours: FleetRecord[];
  theirs: FleetRecord[];
  enemies: EnemyRef[];
  dmgOut: DamageRow[];
  dmgIn: DamageRow[];
  shotsOut: ShotRow[];
  shotsIn: ShotRow[];
  pdOut: KillRow[];
  pdIn: KillRow[];
  designs: Record<string, DesignInfo>;
  weapons: Record<string, WeaponInfo>;
  /** Save the record was built from, and its in-game date. */
  sourceSave: string;
  sourceDate: string;
  importedAt: number;
}

/**
 * One of the player's own designs: its components per growth stage, so a weapon's damage can
 * be split across the ships that carry it. Kept apart from battles so battles imported before
 * loadouts were read get them from any later save. Only the player's designs are read: enemy
 * loadouts stay behind intel.
 */
export interface DesignLoadout {
  id: string; // `${playthroughId}|${designId}`
  playthroughId: string;
  designId: string;
  name: string;
  /** Per growth stage (one for hulls that don't grow): ship size and component → count. */
  stages: { size: string; components: Record<string, number> }[];
  /** Save the loadout was read from; a later save replaces it. */
  gameDate: string;
}

/** Military power of every armed fleet at one save, for "power before the battle". */
export interface PowerSnapshot {
  id: string; // `${playthroughId}|${gameDate}`
  playthroughId: string;
  gameDate: string;
  saveName: string;
  fleets: Record<string, number>;
}
