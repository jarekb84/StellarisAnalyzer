import { afterEach, describe, expect, it } from "vitest";
import { groupBattles } from "@/features/battles/grouping";
import type { BattleRecord } from "@/features/battles/types";
import type { SaveExtract } from "@/parse/save";
import { DebriefDb } from "./schema";
import { PENDING_PLAYTHROUGH, storeExtract } from "./store";

let n = 0;
const fresh = () => new DebriefDb(`test-${++n}`);
let database: DebriefDb;
afterEach(() => database?.delete());

function battle(over: Partial<BattleRecord> & { id: string; playthroughId: string }): BattleRecord {
  return {
    systemId: "1",
    system: "Sol",
    startDate: "2240.01.01",
    endDate: "2240.01.05",
    reason: "no_more_enemies",
    ours: [],
    theirs: [],
    enemies: [],
    dmgOut: [],
    dmgIn: [],
    shotsOut: [],
    shotsIn: [],
    pdOut: [],
    pdIn: [],
    designs: {},
    weapons: {},
    sourceSave: "a.sav",
    sourceDate: "2240.02.01",
    importedAt: 0,
    ...over,
  };
}

const extract = (date: string, battles: BattleRecord[]): SaveExtract => ({
  meta: { name: "Commonwealth of Man", date, version: "v4.5.2" },
  battles: { records: battles, power: { "12": 340 } },
});

describe("storeExtract", () => {
  it("keeps one record per battle across saves and prefers the save closest to it", async () => {
    database = fresh();
    const info = { playthroughId: "cwm_1", fileName: "autosave.sav", lastModified: 1, size: 1 };
    const later = battle({ id: "cwm_1|x", playthroughId: "cwm_1", sourceDate: "2240.03.01" });
    const first = await storeExtract(extract("2240.03.01", [later]), info, database);
    expect(first.newBattleIds).toEqual(["cwm_1|x"]);

    const closer = battle({ id: "cwm_1|x", playthroughId: "cwm_1", sourceDate: "2240.02.01" });
    const second = await storeExtract(
      extract("2240.02.01", [closer]),
      { ...info, fileName: "older.sav" },
      database,
    );
    expect(second.newBattleIds).toEqual([]);
    expect(second.knownBattleIds).toEqual(["cwm_1|x"]);
    expect((await database.battles.get("cwm_1|x"))?.sourceDate).toBe("2240.02.01");
    expect(await database.power.count()).toBe(2);
    expect(await database.saves.count()).toBe(2);
  });

  it("files a loose save under the playthrough with the same empire name", async () => {
    database = fresh();
    await storeExtract(
      extract("2240.01.01", []),
      { playthroughId: "commonwealthofman_123", fileName: "a.sav", lastModified: 1, size: 1 },
      database,
    );
    const b = battle({ id: `${PENDING_PLAYTHROUGH}|y`, playthroughId: PENDING_PLAYTHROUGH });
    const out = await storeExtract(
      extract("2240.06.01", [b]),
      { playthroughId: null, fileName: "dropped.sav", lastModified: 2, size: 1 },
      database,
    );
    expect(out.playthroughId).toBe("commonwealthofman_123");
    expect(await database.battles.get("commonwealthofman_123|y")).toBeDefined();
  });
});

describe("loose files", () => {
  it("start their own playthrough, which the save-games folder adopts later", async () => {
    database = fresh();
    const loose = battle({ id: `${PENDING_PLAYTHROUGH}|z`, playthroughId: PENDING_PLAYTHROUGH });
    const first = await storeExtract(
      extract("2240.02.01", [loose]),
      { playthroughId: null, fileName: "dropped.sav", lastModified: 1, size: 1 },
      database,
    );
    expect(first.playthroughId).toBe("opened:commonwealth_of_man");
    expect((await database.playthroughs.get(first.playthroughId))?.loose).toBe(true);

    const fromFolder = battle({ id: "cwm_9|z", playthroughId: "cwm_9" });
    const second = await storeExtract(
      extract("2240.03.01", [fromFolder]),
      { playthroughId: "cwm_9", fileName: "autosave.sav", lastModified: 2, size: 1 },
      database,
    );
    expect(second.knownBattleIds).toEqual(["cwm_9|z"]);
    expect((await database.playthroughs.toArray()).map((p) => p.id)).toEqual(["cwm_9"]);
    expect(await database.battles.count()).toBe(1);
    expect((await database.saves.get("cwm_9/dropped.sav"))?.battleIds).toEqual(["cwm_9|z"]);
    expect(await database.power.where("playthroughId").equals("cwm_9").count()).toBe(2);
  });
});

describe("groupBattles", () => {
  const enemy = (countryName: string, species: string | null, war: string | null) => ({
    countryId: countryName,
    countryName,
    countryType: "default",
    species,
    speciesClass: null,
    war,
    ships: 1,
  });

  it("groups by species, lists a two-enemy battle under both, newest first", () => {
    const a = battle({
      id: "a",
      playthroughId: "p",
      endDate: "2240.01.01",
      enemies: [enemy("Blorg Empire", "Blorg", "War 1")],
    });
    const b = battle({
      id: "b",
      playthroughId: "p",
      endDate: "2241.01.01",
      enemies: [enemy("Blorg Empire", "Blorg", "War 1"), enemy("Space Amoeba", null, null)],
    });
    const groups = groupBattles([a, b], "species");
    expect(groups.map((g) => g.key)).toEqual(["Blorg", "Space Amoeba"]);
    expect(groups[0]?.battles.map((x) => x.id)).toEqual(["b", "a"]);
    expect(groups[0]?.sub).toBe("Blorg Empire");
    expect(groupBattles([a, b], "war").map((g) => g.key)).toEqual(["War 1", "No declared war"]);
  });
});
