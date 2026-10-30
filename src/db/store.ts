import type { Rgba } from "@/gamedata/dds";
import type { GameDataWithIcons } from "@/gamedata/load";
import type { SaveExtract } from "@/parse/save";
import { type DebriefDb, db as defaultDb } from "./schema";

export interface SaveInfo {
  /** Save-games subfolder; null for a loose file, which is matched to a playthrough by empire name. */
  playthroughId: string | null;
  fileName: string;
  lastModified: number;
  size: number;
}

export interface StoreResult {
  playthroughId: string;
  gameDate: string;
  newBattleIds: string[];
  knownBattleIds: string[];
}

/** Placeholder the worker uses in battle ids when the playthrough isn't known yet. */
export const PENDING_PLAYTHROUGH = "\u0000pending";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "unnamed";

const withPlaythrough = (id: string, from: string, to: string) =>
  id.startsWith(from) ? to + id.slice(from.length) : id;

/** Move a loose playthrough's battles, saves and power snapshots under `to`. */
async function adopt(from: string, to: string, database: DebriefDb): Promise<void> {
  await database.transaction(
    "rw",
    [database.battles, database.playthroughs, database.saves, database.power],
    async () => {
      const battles = await database.battles.where("playthroughId").equals(from).toArray();
      const saves = await database.saves.where("playthroughId").equals(from).toArray();
      const power = await database.power.where("playthroughId").equals(from).toArray();
      await database.battles.bulkDelete(battles.map((b) => b.id));
      await database.saves.bulkDelete(saves.map((s) => s.id));
      await database.power.bulkDelete(power.map((p) => p.id));
      await database.battles.bulkPut(
        battles.map((b) => ({ ...b, playthroughId: to, id: withPlaythrough(b.id, from, to) })),
      );
      await database.saves.bulkPut(
        saves.map((s) => ({
          ...s,
          playthroughId: to,
          id: withPlaythrough(s.id, from, to),
          battleIds: s.battleIds.map((id) => withPlaythrough(id, from, to)),
        })),
      );
      await database.power.bulkPut(
        power.map((p) => ({ ...p, playthroughId: to, id: withPlaythrough(p.id, from, to) })),
      );
      await database.playthroughs.delete(from);
    },
  );
}

/**
 * The playthrough a save belongs to. Saves read from the save-games folder use their
 * subfolder name. A loose file has no folder, so it joins the most recent playthrough
 * with the same empire name, or starts a loose one that the folder adopts later.
 */
export async function resolvePlaythrough(
  info: SaveInfo,
  empireName: string,
  database: DebriefDb = defaultDb,
): Promise<{ id: string; loose: boolean }> {
  const sameName = await database.playthroughs.filter((p) => p.name === empireName).toArray();
  sameName.sort((a, b) => b.lastImportAt - a.lastImportAt);
  if (info.playthroughId) {
    // Same battle, same id once re-prefixed: adopting into an existing playthrough merges.
    const looseTwin = sameName.find((p) => p.loose);
    if (looseTwin) await adopt(looseTwin.id, info.playthroughId, database);
    return { id: info.playthroughId, loose: false };
  }
  const match = sameName.find((p) => !p.loose) ?? sameName[0];
  return match
    ? { id: match.id, loose: !!match.loose }
    : { id: `opened:${slug(empireName)}`, loose: true };
}

export async function storeExtract(
  extract: SaveExtract,
  info: SaveInfo,
  database: DebriefDb = defaultDb,
): Promise<StoreResult> {
  const { id: playthroughId, loose } = await resolvePlaythrough(info, extract.meta.name, database);
  const battles = extract.battles.map((b) =>
    b.playthroughId === playthroughId
      ? b
      : { ...b, playthroughId, id: b.id.replace(b.playthroughId, playthroughId) },
  );
  const now = Date.now();
  const newBattleIds: string[] = [];
  const knownBattleIds: string[] = [];

  await database.transaction(
    "rw",
    [database.battles, database.playthroughs, database.saves, database.power],
    async () => {
      await database.playthroughs.put({
        id: playthroughId,
        name: extract.meta.name,
        lastImportAt: now,
        ...(loose ? { loose: true } : {}),
      });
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
      if (extract.meta.date) {
        await database.power.put({
          id: `${playthroughId}|${extract.meta.date}`,
          playthroughId,
          gameDate: extract.meta.date,
          saveName: info.fileName,
          fleets: extract.power,
        });
      }
      await database.saves.put({
        id: `${playthroughId}/${info.fileName}`,
        playthroughId,
        fileName: info.fileName,
        lastModified: info.lastModified,
        size: info.size,
        gameDate: extract.meta.date,
        importedAt: now,
        battleIds: battles.map((b) => b.id),
      });
    },
  );
  return { playthroughId, gameDate: extract.meta.date, newBattleIds, knownBattleIds };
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
