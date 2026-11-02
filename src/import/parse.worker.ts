/// <reference lib="webworker" />

import { db } from "@/db/schema";
import type { ComponentInfo } from "@/gamedata/components";
import { readSaveText } from "@/parse/gamestate";
import { extractSave } from "@/parse/save";
import type { ParseRequest, ParseResponse } from "./protocol";

/** Parses saves off the UI thread. Game data is read from IndexedDB once per load. */

let game: {
  loadedAt: number;
  loc: Map<string, string>;
  components: Map<string, ComponentInfo>;
} | null = null;

async function gameData() {
  const meta = await db.gamedata.get("meta");
  if (meta?.id !== "meta") throw new Error("Game data not loaded yet.");
  if (game?.loadedAt === meta.loadedAt) return game;
  const loc = await db.gamedata.get("loc");
  const components = await db.gamedata.get("components");
  if (loc?.id !== "loc" || components?.id !== "components")
    throw new Error("Game data is incomplete. Load it again.");
  game = { loadedAt: meta.loadedAt, loc: loc.entries, components: components.entries };
  return game;
}

self.onmessage = async (e: MessageEvent<ParseRequest>) => {
  const { id, bytes, playthroughId, saveName } = e.data;
  let reply: ParseResponse;
  try {
    const { loc, components } = await gameData();
    const text = readSaveText(new Uint8Array(bytes));
    reply = {
      id,
      ok: true,
      result: extractSave(text, { playthroughId, saveName, game: { loc, components } }),
    };
  } catch (err) {
    reply = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage(reply);
};
