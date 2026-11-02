import type { Playthrough, SaveRecord } from "@/domain/types";
import type { BattleRecord, PowerSnapshot } from "@/features/battles/types";
import { type DebriefDb, db as defaultDb } from "./schema";

/** Battle history as a portable file: to move browsers, keep a copy, or share a war with someone. */
export interface Backup {
  app: "battle-debrief";
  version: 1;
  exportedAt: string;
  playthroughs: Playthrough[];
  battles: BattleRecord[];
  saves: SaveRecord[];
  power: PowerSnapshot[];
}

export async function exportBackup(database: DebriefDb = defaultDb): Promise<Backup> {
  return {
    app: "battle-debrief",
    version: 1,
    exportedAt: new Date().toISOString(),
    playthroughs: await database.playthroughs.toArray(),
    battles: await database.battles.toArray(),
    saves: await database.saves.toArray(),
    power: await database.power.toArray(),
  };
}

/** Merge a backup in; records with the same id are replaced. Returns how many battles it held. */
export async function importBackup(
  data: unknown,
  database: DebriefDb = defaultDb,
): Promise<number> {
  const b = data as Partial<Backup>;
  if (b?.app !== "battle-debrief" || !Array.isArray(b.battles)) {
    throw new Error("That file isn't a Battle Debrief backup.");
  }
  await database.transaction(
    "rw",
    [database.playthroughs, database.battles, database.saves, database.power],
    async () => {
      await database.playthroughs.bulkPut(b.playthroughs ?? []);
      await database.battles.bulkPut(b.battles ?? []);
      await database.saves.bulkPut(b.saves ?? []);
      await database.power.bulkPut(b.power ?? []);
    },
  );
  return b.battles.length;
}

export async function clearHistory(database: DebriefDb = defaultDb): Promise<void> {
  await database.transaction(
    "rw",
    [database.playthroughs, database.battles, database.saves, database.power],
    async () => {
      await Promise.all([
        database.playthroughs.clear(),
        database.battles.clear(),
        database.saves.clear(),
        database.power.clear(),
      ]);
    },
  );
}
