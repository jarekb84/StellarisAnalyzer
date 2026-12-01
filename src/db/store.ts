import { type BattleStoreResult, storeBattles } from "@/features/battles/store";
import { storeLeaders } from "@/features/governors/store";
import { storePlanets } from "@/features/planets/store";
import type { Rgba } from "@/gamedata/dds";
import type { GameDataWithIcons } from "@/gamedata/load";
import type { SaveExtract } from "@/parse/save";
import { type DebriefDb, db as defaultDb, playthroughTables } from "./schema";

export interface SaveInfo {
  /** Save-games subfolder; null for a loose file, which is matched to a playthrough by empire name. */
  playthroughId: string | null;
  fileName: string;
  lastModified: number;
  size: number;
}

export interface StoreResult extends BattleStoreResult {
  playthroughId: string;
  gameDate: string;
  planets: number;
}

/**
 * Bumped when an import starts reading something new from saves, so "All new"
 * re-reads saves imported before. 2: planets. 3: zone slots and their buildings.
 * 4: leaders, planet governor ids and job output. 5: our design loadouts, growth stages.
 * 6: the designs fitted with each weapon. 7: the empire's monthly budget.
 * 8: the budget's tooltip lines. 9: who works each job, bonus workforce, species and traits.
 */
export const EXTRACT_VERSION = 9;

/** Placeholder the worker uses in record ids when the playthrough isn't known yet. */
export const PENDING_PLAYTHROUGH = "\u0000pending";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "unnamed";

const withPlaythrough = (id: string, from: string, to: string) =>
  id.startsWith(from) ? to + id.slice(from.length) : id;

/** Move everything a loose playthrough holds (every tool's rows, and its saves) under `to`. */
async function adopt(from: string, to: string, database: DebriefDb): Promise<void> {
  const tables = playthroughTables(database);
  await database.transaction("rw", [...tables, database.playthroughs, database.saves], async () => {
    for (const table of tables) {
      const rows = await table.where("playthroughId").equals(from).toArray();
      await table.bulkDelete(rows.map((r) => r.id));
      await table.bulkPut(
        rows.map((r) => ({ ...r, playthroughId: to, id: withPlaythrough(r.id, from, to) })),
      );
    }
    const saves = await database.saves.where("playthroughId").equals(from).toArray();
    await database.saves.bulkDelete(saves.map((s) => s.id));
    await database.saves.bulkPut(
      saves.map((s) => ({
        ...s,
        playthroughId: to,
        id: withPlaythrough(s.id, from, to),
        battleIds: s.battleIds.map((id) => withPlaythrough(id, from, to)),
      })),
    );
    await database.playthroughs.delete(from);
  });
}

/**
 * The playthrough a save belongs to. Saves read from the save-games folder use their
 * subfolder name. A loose file has no folder, so it joins the most recent playthrough
 * with the same empire name, or starts a loose one that the folder adopts later.
 */
async function resolvePlaythrough(
  info: SaveInfo,
  empireName: string,
  database: DebriefDb = defaultDb,
): Promise<{ id: string; loose: boolean }> {
  const sameName = await database.playthroughs.filter((p) => p.name === empireName).toArray();
  sameName.sort((a, b) => b.lastImportAt - a.lastImportAt);
  if (info.playthroughId) {
    // Same record, same id once re-prefixed: adopting into an existing playthrough merges.
    const looseTwin = sameName.find((p) => p.loose);
    if (looseTwin) await adopt(looseTwin.id, info.playthroughId, database);
    return { id: info.playthroughId, loose: false };
  }
  const match = sameName.find((p) => !p.loose) ?? sameName[0];
  return match
    ? { id: match.id, loose: !!match.loose }
    : { id: `opened:${slug(empireName)}`, loose: true };
}

/** Store one save's extract: each tool stores its part, all in one transaction. */
export async function storeExtract(
  extract: SaveExtract,
  info: SaveInfo,
  database: DebriefDb = defaultDb,
): Promise<StoreResult> {
  const { id: playthroughId, loose } = await resolvePlaythrough(info, extract.meta.name, database);
  const gameDate = extract.meta.date;
  const save = { fileName: info.fileName, gameDate };
  let battles: BattleStoreResult = { newBattleIds: [], knownBattleIds: [] };
  let planets = 0;

  await database.transaction(
    "rw",
    [...playthroughTables(database), database.playthroughs, database.saves],
    async () => {
      await database.playthroughs.put({
        id: playthroughId,
        name: extract.meta.name,
        lastImportAt: Date.now(),
        ...(loose ? { loose: true } : {}),
      });
      battles = await storeBattles(database, extract.battles, playthroughId, save);
      planets = await storePlanets(database, extract.planets, playthroughId, save);
      await storeLeaders(database, extract.leaders, playthroughId, save);
      await database.saves.put({
        id: `${playthroughId}/${info.fileName}`,
        playthroughId,
        fileName: info.fileName,
        lastModified: info.lastModified,
        size: info.size,
        gameDate,
        importedAt: Date.now(),
        battleIds: [...battles.newBattleIds, ...battles.knownBattleIds],
        extractVersion: EXTRACT_VERSION,
      });
    },
  );
  return { playthroughId, gameDate, planets, ...battles };
}

export async function storeGameData(
  data: GameDataWithIcons,
  encodeIcon: (image: Rgba) => string,
  database: DebriefDb = defaultDb,
): Promise<void> {
  const icons = [...data.icons].map(([sprite, image]) => ({ sprite, dataUrl: encodeIcon(image) }));
  await database.transaction("rw", [database.gamedata, database.icons], async () => {
    await database.icons.clear();
    await database.icons.bulkPut(icons);
    await database.gamedata.bulkPut([
      { id: "loc", entries: data.loc },
      { id: "components", entries: data.components },
      { id: "planets", data: data.planets },
      { id: "traits", entries: data.traits },
      { id: "colours", entries: data.colours },
      {
        id: "meta",
        version: data.version,
        loadedAt: Date.now(),
        locKeys: data.loc.size,
        components: data.components.size,
        icons: icons.length,
      },
    ]);
  });
}
