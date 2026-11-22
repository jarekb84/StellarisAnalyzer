import { describe, expect, it } from "vitest";
import { breakdown, forceSummary, groupKeys } from "./breakdown";
import { carriersOf, lookupFrom } from "./designs";
import { combatParts, type LoadoutLookup } from "./parts";
import { effLevel } from "./signals";
import type { BattleRecord, DamageRow, DesignLoadout, FleetRecord, Layered } from "./types";
import { ourWeaponTree, theirWeaponTree } from "./weaponTree";

const layered = (over: Partial<Layered>): Layered => ({
  hitpoints: 0,
  armor: 0,
  shields: 0,
  ...over,
});
const dmg = (weapon: string, fleet: number, dealt: Partial<Layered>, base = dealt): DamageRow => ({
  weapon,
  fleet,
  dealt: layered(dealt),
  base: layered(base),
});
const shot = (weapon: string, design: string, fleet: number, hits: number, evades = 0) => ({
  weapon,
  design,
  fleet,
  hits,
  misses: 0,
  evades,
});
const fleet = (id: string, designsAfter: FleetRecord["designsAfter"]): FleetRecord => ({
  id,
  name: `Fleet ${id}`,
  countryId: "0",
  countryName: "Us",
  sizes: [{ name: "Cruiser", count: designsAfter.reduce((n, d) => n + d.count, 0), lost: 0 }],
  leader: null,
  traits: [],
  powerAfter: 100,
  alive: true,
  designsAfter,
});

// Fleet A flies two "10"s; fleet B one "10" and one "11". A "10" carries 2 lasers, an "11"
// one laser and one torpedo. Nobody carries the mystery weapon (lost ships, allies).
const loadouts: Record<string, Record<string, number>> = {
  "10": { LASER: 2, ARMOR: 3 },
  "11": { LASER: 1, TORP: 1 },
};
const lookup: LoadoutLookup = (design) => loadouts[design] ?? null;

const battle = {
  ours: [
    fleet("A", [{ design: "10", count: 2, stage: 0 }]),
    fleet("B", [
      { design: "11", count: 1, stage: 0 },
      { design: "10", count: 1, stage: 0 },
    ]),
  ],
  theirs: [{ ...fleet("X", []), countryName: "Them" }],
  dmgOut: [
    dmg("LASER", 0, { hitpoints: 700 }),
    dmg("TORP", 0, { armor: 300 }, { armor: 200 }),
    dmg("MYSTERY", 0, { shields: 50 }),
  ],
  shotsOut: [
    shot("LASER", "90", 0, 6),
    shot("LASER", "91", 0, 1),
    // A healing gun's shot at one of our own ships isn't fire at them.
    shot("HEAL", "10", -1, 3),
  ],
  dmgIn: [dmg("CANNON", 0, { shields: 120 })],
  shotsIn: [shot("CANNON", "10", 0, 3, 2), shot("CANNON", "11", 0, 1)],
  designs: {
    "10": { name: "Lancer", size: "Cruiser" },
    "11": { name: "Torpedo", size: "Cruiser" },
    "90": { name: "Brick", size: "Battleship" },
    "91": { name: "Skiff", size: "Corvette" },
  },
} as unknown as BattleRecord;

describe("combatParts", () => {
  const parts = combatParts([battle], lookup);

  it("splits each of our weapons across the ships carrying it, by how many they carry", () => {
    const laser = parts.ourFire.filter((p) => p.weapon === "LASER");
    // Lasers carried: A 2×2 = 4, B's "10" 2, B's "11" 1 → 7.
    const at = (f: number, d: string) =>
      laser.find((p) => p.fleet === f && p.design === d)?.damage.dealt.hitpoints;
    expect(at(0, "10")).toBeCloseTo(400);
    expect(at(1, "10")).toBeCloseTo(200);
    expect(at(1, "11")).toBeCloseTo(100);
    const torp = parts.ourFire.find((p) => p.weapon === "TORP");
    expect(torp).toMatchObject({ fleet: 1, design: "11" });
    expect(torp?.damage.efficiency("armor")).toBeCloseTo(1.5);
    expect(parts.ourFire.find((p) => p.weapon === "MYSTERY")).toMatchObject({
      fleet: -1,
      design: "",
    });
  });

  it("splits our damage on an enemy fleet across its classes by hits, and skips support shots", () => {
    const laser = parts.onThem.filter((p) => p.weapon === "LASER");
    expect(laser.find((p) => p.design === "90")?.damage.dealt.hitpoints).toBeCloseTo(600);
    expect(laser.find((p) => p.design === "91")?.damage.dealt.hitpoints).toBeCloseTo(100);
    expect(parts.onThem.some((p) => p.weapon === "HEAL")).toBe(false);
    // The torpedo hit nothing on record: its damage stays on the fleet, class unknown.
    expect(parts.onThem.find((p) => p.weapon === "TORP")?.design).toBe("");
  });

  it("splits their damage on us by hits per design, then by ships per fleet", () => {
    const at = (f: number, d: string) =>
      parts.onUs.find((p) => p.fleet === f && p.design === d)?.damage.dealt.shields;
    // "10" took 3 of 4 hits (90), flown 2 in A and 1 in B; "11" took 30, only in B.
    expect(at(0, "10")).toBeCloseTo(60);
    expect(at(1, "10")).toBeCloseTo(30);
    expect(at(1, "11")).toBeCloseTo(30);
    const shotsAtA = parts.onUs.find((p) => p.fleet === 0)?.shots;
    expect(shotsAtA?.evades).toBeCloseTo(2 * (2 / 3));
  });

  it("keeps their fire per firing fleet only", () => {
    expect(parts.theirFire).toHaveLength(1);
    expect(parts.theirFire[0]).toMatchObject({ fleet: 0, design: "", weapon: "CANNON" });
    expect(parts.theirFire[0]?.shots.total).toBe(6);
  });

  it("offsets fleet indices when battles are merged", () => {
    const merged = combatParts([battle, battle], lookup);
    expect(Math.max(...merged.ourFire.map((p) => p.fleet))).toBe(3);
    expect(Math.max(...merged.theirFire.map((p) => p.fleet))).toBe(1);
  });
});

describe("breakdown", () => {
  const parts = combatParts([battle], lookup);

  it("groups by fleet, then ship, then weapon, biggest first and unmatched last", () => {
    const tree = breakdown(parts.ourFire, ["fleet", "design", "weapon"], groupKeys(battle, "ours"));
    expect(tree.map((n) => n.id)).toEqual(["1", "0", "-1"]);
    const b = tree[0];
    expect(b?.damage.total).toBeCloseTo(600);
    expect(b?.children.map((n) => n.id)).toEqual(["11", "10"]);
    expect(b?.children[0]?.children.map((n) => n.id)).toEqual(["TORP", "LASER"]);
  });

  it("groups a weapon by the ships carrying it", () => {
    const tree = breakdown(parts.ourFire, ["weapon", "design"], groupKeys(battle, "ours"));
    const laser = tree.find((n) => n.id === "LASER");
    expect(laser?.children.map((n) => [n.id, Math.round(n.damage.total)])).toEqual([
      ["10", 600],
      ["11", 100],
    ]);
  });
});

describe("recorded or split", () => {
  const parts = combatParts([battle], lookup);
  const keys = groupKeys(battle, "ours");

  it("calls a group recorded only when it holds all of each row it draws on", () => {
    const byFleet = breakdown(parts.ourFire, ["fleet", "design", "weapon"], keys);
    const b = byFleet.find((n) => n.id === "1");
    // B's lasers are shared with A, so B's total is a split; only B's "11"s carry torpedoes.
    expect(b?.dmgExact).toBe(false);
    const torp = b?.children.find((n) => n.id === "11")?.children.find((n) => n.id === "TORP");
    expect(torp?.dmgExact).toBe(true);
    // All the lasers together are recorded; the ships carrying them are a split.
    const laser = breakdown(parts.ourFire, ["weapon", "design"], keys).find(
      (n) => n.id === "LASER",
    );
    expect(laser?.dmgExact).toBe(true);
    expect(laser?.children[0]?.dmgExact).toBe(false);
  });

  it("keeps shots at each of our designs recorded, and the damage it took split", () => {
    const lancer = breakdown(parts.onUs, ["design"], keys).find((n) => n.id === "10");
    expect(lancer?.shotsExact).toBe(true);
    expect(lancer?.dmgExact).toBe(false);
  });

  it("in the summary, sides and enemy fleets are recorded; our fleets' damage isn't", () => {
    const [ours, theirs] = forceSummary(battle, parts);
    expect(ours?.dealtFrom.exact).toBe(true);
    expect(ours?.children.find((n) => n.id === "0")?.dealtFrom.exact).toBe(false);
    expect(theirs?.children[0]?.dealtFrom.exact).toBe(true);
    expect(theirs?.children[0]?.takenFrom.exact).toBe(true);
  });
});

const loadout = (
  designId: string,
  name: string,
  components: Record<string, number>,
  gameDate: string,
): DesignLoadout => ({
  id: `p|${designId}`,
  playthroughId: "p",
  designId,
  name,
  stages: [{ size: "Cruiser", components }],
  gameDate,
});

// Stored loadouts: the Lancer's newest version has a new id (an upgrade); a Picket carries
// lasers but wasn't in the battle; nothing stored carries the torpedo except the "11".
const rows = [
  loadout("20", "Lancer", { LASER: 2 }, "2400.01.01"),
  loadout("11", "Torpedo", { LASER: 1, TORP: 1 }, "2400.01.01"),
  loadout("30", "Picket", { LASER: 1 }, "2399.01.01"),
];

describe("our designs' loadouts", () => {
  it("falls back to a design's name when its id was replaced by an upgrade", () => {
    const look = lookupFrom(rows, battle.designs);
    expect(look("10")).toEqual({ LASER: 2 });
    expect(look("99")).toBeNull();
  });

  it("lists every design fitted with a weapon, and how many of each fought", () => {
    expect(carriersOf("LASER", rows, battle)).toEqual([
      { name: "Lancer", perShip: 2, ships: 3 },
      { name: "Torpedo", perShip: 1, ships: 1 },
      { name: "Picket", perShip: 1, ships: 0 },
    ]);
  });
});

describe("weapon trees", () => {
  const parts = combatParts([battle], lookupFrom(rows, battle.designs));

  it("opens our weapon onto the classes it hit and the designs fitted with it", () => {
    const laser = ourWeaponTree(battle, parts, rows).find((n) => n.id === "LASER");
    expect(laser?.children.map((n) => n.id)).toEqual(["on-them", "carried-by"]);
    const [on, carried] = laser?.children ?? [];
    expect(on?.children.map((n) => [n.id, n.side])).toEqual([
      ["90", "theirs"],
      ["91", "theirs"],
    ]);
    expect(carried?.children.map((n) => [n.carry?.name, Math.round(n.damage.total)])).toEqual([
      ["Lancer", 600],
      ["Torpedo", 100],
      ["Picket", 0],
    ]);
  });

  it("keeps fire no design accounts for apart", () => {
    const mystery = ourWeaponTree(battle, parts, rows).find((n) => n.id === "MYSTERY");
    expect(mystery?.children.map((n) => n.id)).toEqual(["on-them", "carried-by"]);
    expect(mystery?.children[1]?.children.map((n) => n.id)).toEqual([""]);
  });

  it("opens their weapon onto the designs of ours it hit", () => {
    const cannon = theirWeaponTree(battle, parts, "weapon")[0];
    expect(cannon?.children.map((n) => [n.id, n.side])).toEqual([
      ["10", "ours"],
      ["11", "ours"],
    ]);
    expect(theirWeaponTree(battle, parts, "fleet")[0]?.children[0]?.id).toBe("CANNON");
  });
});

describe("forceSummary", () => {
  it("adds up what each side, fleet and design dealt and took", () => {
    const [ours, theirs] = forceSummary(battle, combatParts([battle], lookup));
    expect(ours?.dealt.total).toBeCloseTo(1050);
    expect(ours?.taken.total).toBeCloseTo(120);
    expect(ours?.shotsAt.total).toBe(6);
    expect(ours?.children.map((n) => n.id)).toEqual(["1", "0", "-1"]);
    const a = ours?.children.find((n) => n.id === "0");
    expect(a?.children.map((n) => n.id)).toEqual(["10"]);
    expect(theirs?.dealt.total).toBe(120);
    expect(theirs?.taken.total).toBeCloseTo(1050);
    expect(theirs?.children[0]?.children.map((n) => n.id)).toEqual(["90", "91", ""]);
  });
});

describe("effLevel", () => {
  it("colours only clear strengths and weaknesses", () => {
    expect([0.25, 0.7, 1, 1.1, 1.3, 1.6].map(effLevel)).toEqual([
      "bad",
      "poor",
      null,
      null,
      "good",
      "great",
    ]);
    expect(effLevel(null)).toBeNull();
  });
});
