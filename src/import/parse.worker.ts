/// <reference lib="webworker" />

import { db } from "@/db/schema";
import { emptyPlanetGameData } from "@/gamedata/planets";
import { readSaveText } from "@/parse/gamestate";
import { extractSave, type GameRefs } from "@/parse/save";
import type { ParseRequest, ParseResponse } from "./protocol";

/** Parses saves off the UI thread. Game data is read from IndexedDB once per load. */

let game: (GameRefs & { loadedAt: number }) | null = null;

async function gameData() {
  const meta = await db.gamedata.get("meta");
  if (meta?.id !== "meta") throw new Error("Game data not loaded yet.");
  if (game?.loadedAt === meta.loadedAt) return game;
  const loc = await db.gamedata.get("loc");
  const components = await db.gamedata.get("components");
  if (loc?.id !== "loc" || components?.id !== "components")
    throw new Error("Game data is incomplete. Load it again.");
  // Game data loaded before the planet tool existed has no planet row; reloading adds it.
  const planets = await db.gamedata.get("planets");
  const traits = await db.gamedata.get("traits");
  game = {
    loadedAt: meta.loadedAt,
    loc: loc.entries,
    components: components.entries,
    planets: planets?.id === "planets" ? planets.data : emptyPlanetGameData(),
    traits: traits?.id === "traits" ? traits.entries : new Map(),
  };
  return game;
}

self.onmessage = async (e: MessageEvent<ParseRequest>) => {
  const { id, bytes, playthroughId, saveName } = e.data;
  let reply: ParseResponse;
  try {
    const { loadedAt: _, ...refs } = await gameData();
    const text = readSaveText(new Uint8Array(bytes));
    reply = {
      id,
      ok: true,
      result: extractSave(text, { playthroughId, saveName, game: refs }),
    };
  } catch (err) {
    reply = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage(reply);
};
