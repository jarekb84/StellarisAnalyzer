import Dexie, { type EntityTable, type Table } from "dexie";
import type { BattleRecord, Playthrough, PowerSnapshot, SaveRecord } from "@/domain/types";
import type { ComponentInfo } from "@/gamedata/components";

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
  | { id: "components"; entries: Map<string, ComponentInfo> };

export interface SettingRow {
  key: string;
  value: unknown;
}

export class DebriefDb extends Dexie {
  battles!: EntityTable<BattleRecord, "id">;
  playthroughs!: EntityTable<Playthrough, "id">;
  saves!: EntityTable<SaveRecord, "id">;
  power!: EntityTable<PowerSnapshot, "id">;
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
  }
}

export const db = new DebriefDb();
