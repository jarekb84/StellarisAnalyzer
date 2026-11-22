import type { Playthrough, SaveRecord } from "@/domain/types";
import type { BattleRecord, DesignLoadout, PowerSnapshot } from "@/features/battles/types";
import type { LeaderSnapshot } from "@/features/governors/types";
import type { PlanetPlan, PlanetSnapshot } from "@/features/planets/types";
import { type DebriefDb, db as defaultDb, playthroughTables } from "./schema";

/**
 * Everything imported and planned, as a portable file: to move browsers, keep a copy,
 * or share a playthrough. Versions 1 (battles only), 2 (no leaders) and 3 (no loadouts) still
 * restore.
 */
export interface Backup {
  app: "stellaris-analyzer" | "battle-debrief";
  version: 1 | 2 | 3 | 4;
  exportedAt: string;
  playthroughs: Playthrough[];
  battles: BattleRecord[];
  saves: SaveRecord[];
  power: PowerSnapshot[];
  planets?: PlanetSnapshot[];
  plans?: PlanetPlan[];
  leaders?: LeaderSnapshot[];
  loadouts?: DesignLoadout[];
}

export async function exportBackup(database: DebriefDb = defaultDb): Promise<Backup> {
  return {
    app: "stellaris-analyzer",
    version: 4,
    exportedAt: new Date().toISOString(),
    playthroughs: await database.playthroughs.toArray(),
    battles: await database.battles.toArray(),
    saves: await database.saves.toArray(),
    power: await database.power.toArray(),
    planets: await database.planets.toArray(),
    plans: await database.plans.toArray(),
    leaders: await database.leaders.toArray(),
    loadouts: await database.loadouts.toArray(),
  };
}

const tables = (database: DebriefDb) => [
  ...playthroughTables(database),
  database.playthroughs,
  database.saves,
];

/** Merge a backup in; records with the same id are replaced. Returns what it held. */
export async function importBackup(
  data: unknown,
  database: DebriefDb = defaultDb,
): Promise<{ battles: number; snapshots: number; plans: number }> {
  const b = data as Partial<Backup>;
  if (
    (b?.app !== "stellaris-analyzer" && b?.app !== "battle-debrief") ||
    !Array.isArray(b.battles)
  ) {
    throw new Error("That file isn't a Stellaris Analyzer (or Battle Debrief) backup.");
  }
  await database.transaction("rw", tables(database), async () => {
    await database.playthroughs.bulkPut(b.playthroughs ?? []);
    await database.battles.bulkPut(b.battles ?? []);
    await database.saves.bulkPut(b.saves ?? []);
    await database.power.bulkPut(b.power ?? []);
    await database.planets.bulkPut(b.planets ?? []);
    await database.plans.bulkPut(b.plans ?? []);
    await database.leaders.bulkPut(b.leaders ?? []);
    await database.loadouts.bulkPut(b.loadouts ?? []);
  });
  return {
    battles: b.battles.length,
    snapshots: b.planets?.length ?? 0,
    plans: b.plans?.length ?? 0,
  };
}

export async function clearHistory(database: DebriefDb = defaultDb): Promise<void> {
  await database.transaction("rw", tables(database), async () => {
    await Promise.all(tables(database).map((t) => t.clear()));
  });
}
