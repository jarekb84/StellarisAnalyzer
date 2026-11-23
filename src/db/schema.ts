import Dexie, { type EntityTable, type Table } from "dexie";
import type { Playthrough, SaveRecord } from "@/domain/types";
import type { BattleRecord, DesignLoadout, PowerSnapshot } from "@/features/battles/types";
import type { LeaderSnapshot } from "@/features/governors/types";
import type { PlanetPlan, PlanetSnapshot } from "@/features/planets/types";
import type { ComponentInfo } from "@/gamedata/components";
import type { TraitInfo } from "@/gamedata/leaders";
import type { PlanetGameData } from "@/gamedata/planets";

export interface IconRow {
  sprite: string;
  dataUrl: string;
}

/** Game data extracted from the install folder; one row per kind. */
export type GameDataRow =
  | {
      id: "meta";
      version: string;
      loadedAt: number;
      locKeys: number;
      components: number;
      icons: number;
    }
  | { id: "loc"; entries: Map<string, string> }
  | { id: "components"; entries: Map<string, ComponentInfo> }
  | { id: "planets"; data: PlanetGameData }
  | { id: "traits"; entries: Map<string, TraitInfo> }
  /** Icon id (`res:minerals`) → its colour, `#rrggbb`. Missing before 1.3.0. */
  | { id: "colours"; entries: Map<string, string> };

export interface SettingRow {
  key: string;
  value: unknown;
}

export class DebriefDb extends Dexie {
  battles!: EntityTable<BattleRecord, "id">;
  playthroughs!: EntityTable<Playthrough, "id">;
  saves!: EntityTable<SaveRecord, "id">;
  power!: EntityTable<PowerSnapshot, "id">;
  planets!: EntityTable<PlanetSnapshot, "id">;
  plans!: EntityTable<PlanetPlan, "id">;
  leaders!: EntityTable<LeaderSnapshot, "id">;
  loadouts!: EntityTable<DesignLoadout, "id">;
  icons!: EntityTable<IconRow, "sprite">;
  gamedata!: Table<GameDataRow, GameDataRow["id"]>;
  settings!: EntityTable<SettingRow, "key">;

  // The app started as Battle Debrief; the database keeps that name so existing history survives.
  constructor(name = "battle-debrief") {
    super(name);
    this.version(1).stores({
      battles: "id, playthroughId, endDate",
      playthroughs: "id, lastImportAt",
      saves: "id, playthroughId",
      power: "id, playthroughId, gameDate",
      icons: "sprite",
      gamedata: "id",
      settings: "key",
    });
    // Versions are append-only: people have real history in here.
    this.version(2).stores({
      planets: "id, playthroughId, gameDate",
      plans: "id, playthroughId",
    });
    this.version(3).stores({
      leaders: "id, playthroughId, gameDate",
    });
    this.version(4).stores({
      loadouts: "id, playthroughId",
    });
  }
}

/**
 * Tables whose rows belong to one playthrough: `id` starts with the playthrough id and
 * `playthroughId` is indexed. Adopting a loose playthrough moves all of them.
 */
export function playthroughTables(database: DebriefDb) {
  return [
    database.battles,
    database.power,
    database.planets,
    database.plans,
    database.leaders,
    database.loadouts,
  ] as Table<{ id: string; playthroughId: string }, string>[];
}

export const db = new DebriefDb();
