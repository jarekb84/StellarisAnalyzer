/**
 * Everything the app reads from one save. Each tool's extractor runs over the same
 * opened gamestate; a new tool adds its extractor here and its field to SaveExtract.
 */
import { type BattleExtract, extractBattles } from "@/features/battles/extract";
import type { ComponentInfo } from "@/gamedata/components";
import type { Loc } from "@/gamedata/loc";
import { Gamestate, type SaveMeta } from "./gamestate";

/** Game data the extractors need, read once from the install folder. */
export interface GameRefs {
  loc: Loc;
  components: ReadonlyMap<string, ComponentInfo>;
}

export interface ExtractOptions {
  playthroughId: string;
  saveName: string;
  game: GameRefs;
}

export interface SaveExtract {
  meta: SaveMeta;
  battles: BattleExtract;
}

export function extractSave(text: string, opts: ExtractOptions): SaveExtract {
  const gs = new Gamestate(text);
  const { playthroughId, saveName, game } = opts;
  return {
    meta: gs.meta(),
    battles: extractBattles(gs, { playthroughId, saveName, ...game }),
  };
}
