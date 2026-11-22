import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { type GameData, readGameData } from "@/gamedata/load";
import { readSaveText } from "@/parse/gamestate";
import { extractSave } from "@/parse/save";
import { exists, GAME_DIR, NodeSource, SAVE_DIR } from "@/test/nodeSource";

/**
 * Runs the real pipeline against the local game install and the newest save that
 * still holds combat stats. Skipped on machines without Stellaris (CI).
 */
function newestSaveWithBattles(): { path: string; folder: string } | null {
  if (!exists(SAVE_DIR)) return null;
  const all: { path: string; folder: string; mtime: number }[] = [];
  for (const folder of readdirSync(SAVE_DIR)) {
    const dir = join(SAVE_DIR, folder);
    if (!statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir)) {
      if (f.endsWith(".sav"))
        all.push({ path: join(dir, f), folder, mtime: statSync(join(dir, f)).mtimeMs });
    }
  }
  all.sort((a, b) => b.mtime - a.mtime);
  for (const s of all.slice(0, 10)) {
    if (readSaveText(readFileSync(s.path)).includes('"COMBAT_STATS"')) return s;
  }
  return null;
}

const save = newestSaveWithBattles();
const local = exists(GAME_DIR) && save !== null;

describe.skipIf(!local)("extractSave on a real save", () => {
  let game: GameData;

  beforeAll(async () => {
    game = await readGameData(new NodeSource(GAME_DIR));
  });

  it("loads game data", () => {
    expect(game.loc.size).toBeGreaterThan(50_000);
    expect(game.components.get("SMALL_MASS_DRIVER_1")?.damageType).toBe("kinetic");
    expect(game.components.get("PERDITION_BEAM_TITAN")?.size).toBe("titanic");
    expect(game.loc.get("SMALL_MASS_DRIVER_1")).toBe("Small Mass Driver");
  });

  it("extracts battles with resolved names, enemies and power", () => {
    const s = save as { path: string; folder: string };
    const t0 = performance.now();
    const text = readSaveText(readFileSync(s.path));
    const extracted = extractSave(text, {
      playthroughId: s.folder,
      saveName: "test.sav",
      game,
    });
    const ms = performance.now() - t0;
    const out = {
      ...extracted,
      battles: extracted.battles.records,
      power: extracted.battles.power,
    };
    console.log(`${s.path}: ${out.battles.length} battle(s) in ${ms.toFixed(0)} ms`);
    for (const b of out.battles) {
      console.log(
        `  ${b.startDate} → ${b.endDate} ${b.system}: ${b.ours.length} vs ${b.theirs.length} fleets;`,
        b.enemies
          .map(
            (e) =>
              `${e.countryName} [${e.species ?? "-"} / ${e.speciesClass ?? "-"}] war=${e.war ?? "-"}`,
          )
          .join("; "),
      );
    }
    expect(out.meta.name).not.toBe("");
    expect(out.meta.date).toMatch(/^\d{4}\.\d{2}\.\d{2}$/);
    expect(Object.keys(out.power).length).toBeGreaterThan(10);
    expect(out.battles.length).toBeGreaterThan(0);

    const b = out.battles[0];
    if (!b) return;
    expect(b.system).not.toBe("Unknown system");
    expect(b.ours.length).toBeGreaterThan(0);
    expect(b.theirs.length).toBeGreaterThan(0);
    expect(b.dmgOut.length + b.dmgIn.length).toBeGreaterThan(0);
    expect(b.enemies[0]?.species).toBeTruthy();
    for (const w of Object.values(b.weapons)) expect(w.name).not.toMatch(/^[A-Z0-9_]+$/);
    expect(Object.values(b.weapons).some((w) => w.slot)).toBe(true);
    expect(Object.values(b.designs).some((d) => d.size)).toBe(true);

    // Our armed designs' loadouts: weapons per growth stage, matching the battle's templates.
    const loadouts = extracted.battles.loadouts;
    expect(loadouts.length).toBeGreaterThan(0);
    const carried = new Set(
      loadouts.flatMap((l) => l.stages.flatMap((st) => Object.keys(st.components))),
    );
    const ourWeapons = new Set(b.dmgOut.map((r) => r.weapon));
    expect([...ourWeapons].some((w) => carried.has(w))).toBe(true);
    const flown = b.ours.flatMap((f) => f.designsAfter);
    expect(flown.every((d) => d.stage !== undefined)).toBe(true);
  });
});
