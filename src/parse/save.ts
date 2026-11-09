/**
 * Everything the app reads from one save. Each tool's extractor runs over the same
 * opened gamestate; a new tool adds its extractor here and its field to SaveExtract.
 */
import { type BattleExtract, extractBattles } from "@/features/battles/extract";
import { extractLeaders, type LeaderExtract } from "@/features/governors/extract";
import { extractPlanets, type PlanetExtract } from "@/features/planets/extract";
import type { ComponentInfo } from "@/gamedata/components";
import type { TraitInfo } from "@/gamedata/leaders";
import type { Loc } from "@/gamedata/loc";
import type { PlanetGameData } from "@/gamedata/planets";
import { Gamestate, type SaveMeta } from "./gamestate";

/** Game data the extractors need, read once from the install folder. */
export interface GameRefs {
  loc: Loc;
  components: ReadonlyMap<string, ComponentInfo>;
  planets: PlanetGameData;
  traits: ReadonlyMap<string, TraitInfo>;
}

export interface ExtractOptions {
  playthroughId: string;
  saveName: string;
  game: GameRefs;
}

export interface SaveExtract {
  meta: SaveMeta;
  battles: BattleExtract;
  planets: PlanetExtract;
  leaders: LeaderExtract;
}

export function extractSave(text: string, opts: ExtractOptions): SaveExtract {
  const gs = new Gamestate(text);
  const { playthroughId, saveName, game } = opts;
  return {
    meta: gs.meta(),
    battles: extractBattles(gs, { playthroughId, saveName, ...game }),
    planets: extractPlanets(gs, game),
    leaders: extractLeaders(gs, game),
  };
}
