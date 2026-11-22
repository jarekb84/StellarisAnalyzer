import type { DebriefDb } from "@/db/schema";
import type { BattleExtract } from "./extract";

export interface BattleStoreResult {
  newBattleIds: string[];
  knownBattleIds: string[];
}

/**
 * Store one save's battles, fleet power and our design loadouts (the newest save's wins). Runs inside the importer's transaction.
 * A battle is keyed by playthrough, system, dates and our fleet ids, so re-importing is idempotent.
 */
export async function storeBattles(
  database: DebriefDb,
  extract: BattleExtract,
  playthroughId: string,
  save: { fileName: string; gameDate: string },
): Promise<BattleStoreResult> {
  const battles = extract.records.map((b) =>
    b.playthroughId === playthroughId
      ? b
      : { ...b, playthroughId, id: b.id.replace(b.playthroughId, playthroughId) },
  );
  const newBattleIds: string[] = [];
  const knownBattleIds: string[] = [];
  for (const b of battles) {
    const existing = await database.battles.get(b.id);
    if (!existing) {
      await database.battles.add(b);
      newBattleIds.push(b.id);
    } else {
      knownBattleIds.push(b.id);
      // A save closer to the battle gives a truer "power after".
      if (b.sourceDate && b.sourceDate < existing.sourceDate) {
        await database.battles.put({ ...b, importedAt: existing.importedAt });
      }
    }
  }
  for (const l of extract.loadouts) {
    const row = { ...l, playthroughId, id: `${playthroughId}|${l.designId}` };
    const existing = await database.loadouts.get(row.id);
    if (!existing || existing.gameDate <= row.gameDate) await database.loadouts.put(row);
  }
  if (save.gameDate) {
    await database.power.put({
      id: `${playthroughId}|${save.gameDate}`,
      playthroughId,
      gameDate: save.gameDate,
      saveName: save.fileName,
      fleets: extract.power,
    });
  }
  return { newBattleIds, knownBattleIds };
}
