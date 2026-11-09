import type { DebriefDb } from "@/db/schema";
import type { LeaderExtract } from "./extract";

/** Store one save's leaders as a snapshot. Runs inside the importer's transaction. */
export async function storeLeaders(
  database: DebriefDb,
  extract: LeaderExtract,
  playthroughId: string,
  save: { fileName: string; gameDate: string },
): Promise<number> {
  if (!save.gameDate || !extract.leaders.length) return 0;
  await database.leaders.put({
    id: `${playthroughId}|${save.gameDate}`,
    playthroughId,
    gameDate: save.gameDate,
    saveName: save.fileName,
    leaders: extract.leaders,
  });
  return extract.leaders.length;
}
