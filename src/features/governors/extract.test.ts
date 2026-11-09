import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type GameData, readGameData } from "@/gamedata/load";
import { readSaveText } from "@/parse/gamestate";
import { extractSave, type SaveExtract } from "@/parse/save";
import { exists, GAME_DIR, NodeSource, newestSave } from "@/test/nodeSource";

/** Leaders and governors from the newest save on disk. Skipped without Stellaris (CI). */
const save = newestSave();

describe.skipIf(!exists(GAME_DIR) || !save)("extractLeaders on a real save", () => {
  let game: GameData;
  let extract: SaveExtract;

  beforeAll(async () => {
    game = await readGameData(new NodeSource(GAME_DIR));
    const s = save as { path: string; folder: string };
    const text = readSaveText(readFileSync(s.path));
    extract = extractSave(text, { playthroughId: s.folder, saveName: "t", game });
  });

  it("reads the player's leaders with names, traits and posts", () => {
    const { leaders } = extract.leaders;
    for (const l of leaders)
      console.log(
        [
          l.name.padEnd(24),
          l.class.padEnd(10),
          `L${l.level}`.padEnd(4),
          (l.post + (l.councilor ? "+c" : "")).padEnd(11),
          (l.colonyId ?? "").padEnd(6),
          l.traits
            .filter((t) => Object.keys(t.planet).length)
            .map((t) => t.name)
            .join(", "),
        ].join(" "),
      );
    expect(leaders.length).toBeGreaterThan(0);
    expect(leaders[0]?.name).not.toMatch(/^[A-Z0-9_%]+$/);
    expect(leaders.some((l) => l.post === "governor")).toBe(true);
    expect(leaders.some((l) => l.councilor)).toBe(true);
    expect(leaders.some((l) => l.traits.some((t) => Object.keys(t.planet).length))).toBe(true);
  });

  it("joins governors to the colonies that name them, and records job output", () => {
    const governors = extract.leaders.leaders.filter((l) => l.post === "governor");
    const planets = extract.planets.planets;
    for (const g of governors) {
      const p = planets.find((x) => x.colonyId === g.colonyId);
      expect(p?.governorId).toBe(g.leaderId);
    }
    const forge = planets.flatMap((p) => p.jobBase ?? []).find((r) => r.produces.alloys);
    expect(forge?.categories).toContain("planet_jobs");
    expect(forge?.jobs).toBeGreaterThan(0);
  });
});
