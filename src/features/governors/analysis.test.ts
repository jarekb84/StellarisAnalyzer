import { describe, expect, it } from "vitest";
import type { JobBaseRow, PlanetRecord } from "@/features/planets/types";
import { bestAssignment, reshuffle } from "./assign";
import { modifierGains, traitBoosts } from "./effects";
import { leaderRows, pickRows } from "./picks";
import { candidates, governorScore, rankFor, sectorReach } from "./score";
import { parseTiers, TIER_WEIGHT, weigher } from "./tiers";
import type { LeaderRecord, LeaderTrait } from "./types";

const FOUNDRY: JobBaseRow = {
  categories: [
    "planet_metallurgists",
    "planet_jobs_specialist",
    "planet_jobs_productive",
    "planet_jobs",
  ],
  jobs: 10,
  produces: { alloys: 30 },
};
const MINERS: JobBaseRow = {
  categories: ["planet_miners", "planet_jobs_worker", "planet_jobs_productive", "planet_jobs"],
  jobs: 20,
  produces: { minerals: 80 },
};
const LABS: JobBaseRow = {
  categories: ["planet_physicists", "planet_researchers", "planet_jobs_specialist", "planet_jobs"],
  jobs: 10,
  produces: { physics_research: 30 },
};

function planet(over: Partial<PlanetRecord> & { planetId: string }): PlanetRecord {
  return {
    colonyId: `c${over.planetId}`,
    name: `Planet ${over.planetId}`,
    sectorId: "s1",
    sectorCapital: false,
    governor: null,
    groups: [],
    deposits: [],
    jobBase: [],
    produces: {},
    net: {},
    ...over,
  } as PlanetRecord;
}

const trait = (name: string, planetMods: Record<string, number>, sector = {}): LeaderTrait => ({
  key: name,
  name,
  planet: planetMods,
  sector,
});

function leader(over: Partial<LeaderRecord> & { leaderId: string }): LeaderRecord {
  return {
    name: `Leader ${over.leaderId}`,
    class: "official",
    level: 3,
    age: 40,
    traits: [],
    post: "free",
    councilor: false,
    colonyId: null,
    ...over,
  };
}

const weigh = weigher({}, new Set(["volatile_motes"]));
const opts0 = { includeCommanders: false, includePool: false };
const FORGE = trait(
  "Forge Focused",
  { planet_jobs_alloys_produces_mult: 0.2 },
  {
    planet_jobs_alloys_produces_mult: 0.1,
  },
);
const LAB = trait("Analyst", { planet_researchers_produces_mult: 0.1 });

describe("modifierGains", () => {
  const forge = planet({ planetId: "1", jobBase: [FOUNDRY, MINERS] });

  it("multiplies the base output of every job under the category", () => {
    expect(modifierGains("planet_jobs_alloys_produces_mult", 0.2, forge)).toEqual([
      { resource: "alloys", amount: 6, how: "+20% of 30 base" },
    ]);
    expect(modifierGains("planet_jobs_specialist_produces_mult", 0.1, forge)).toEqual([
      { resource: "alloys", amount: 3, how: "+10% of 30 base" },
    ]);
    expect(modifierGains("planet_jobs_produces_mult", 0.1, forge).map((g) => g.amount)).toEqual([
      3, 8,
    ]);
  });

  it("adds per job for _add, and nothing where the jobs aren't worked", () => {
    expect(modifierGains("planet_miners_minerals_produces_add", 0.25, forge)).toEqual([
      { resource: "minerals", amount: 5, how: "0.25 × 20 jobs" },
    ]);
    expect(modifierGains("planet_farmers_food_produces_mult", 0.2, forge)).toEqual([]);
    expect(modifierGains("planet_stability_add", 5, forge)).toEqual([]);
  });

  it("counts pops of a stratum for pop-category modifiers", () => {
    const p = planet({
      planetId: "2",
      groups: [{ stratum: "worker", pops: 1500 } as PlanetRecord["groups"][number]],
    });
    expect(modifierGains("pop_category_workers_unity_produces_add", 0.5, p)[0]?.amount).toBe(7.5);
  });

  it("names the resource a trait boosts", () => {
    const boosts = traitBoosts([FORGE, LAB], ["alloys", "physics_research"]);
    expect(boosts.map((b) => [b.resource, b.scope, b.value])).toEqual([
      ["alloys", "planet", 0.2],
      ["alloys", "sector", 0.1],
      ["", "planet", 0.1],
    ]);
  });
});

describe("governorScore", () => {
  const capital = planet({ planetId: "1", sectorCapital: true, jobBase: [FOUNDRY] });
  const open = planet({ planetId: "2", jobBase: [FOUNDRY] });
  const governed = planet({ planetId: "3", jobBase: [FOUNDRY], governor: "Bob" });
  const elsewhere = planet({ planetId: "4", sectorId: "s2", jobBase: [FOUNDRY] });
  const planets = [capital, open, governed, elsewhere];

  it("adds sector bonuses only on the sector's planets without a governor", () => {
    expect(sectorReach(capital, planets).map((p) => p.planetId)).toEqual(["2"]);
    const s = governorScore(leader({ leaderId: "a", traits: [FORGE] }), capital, planets, weigh);
    // 6 alloys on the capital, 3 on the open planet, ×4 for S tier.
    expect(s.value).toBe(36);
    expect(s.gains.map((g) => g.planet)).toEqual([undefined, "Planet 2"]);
    expect(
      governorScore(leader({ leaderId: "a", traits: [FORGE] }), open, planets, weigh).value,
    ).toBe(24);
  });

  it("ranks candidates by weighted value, then level", () => {
    const pool = [
      leader({ leaderId: "lab", traits: [LAB], level: 9 }),
      leader({ leaderId: "forge", traits: [FORGE] }),
      leader({ leaderId: "none", level: 5 }),
    ];
    expect(rankFor(open, pool, planets, weigh).map((r) => r.leader.leaderId)).toEqual([
      "forge",
      "lab",
      "none",
    ]);
  });
});

describe("tiers", () => {
  it("weighs by the player's tiers, defaulting strategic resources to B", () => {
    expect(weigh("alloys")).toBe(TIER_WEIGHT.S);
    expect(weigh("food")).toBe(TIER_WEIGHT.C);
    expect(weigh("volatile_motes")).toBe(TIER_WEIGHT.B);
    expect(weigher({ food: "S" }, new Set())("food")).toBe(TIER_WEIGHT.S);
    expect(parseTiers('{"food":"S","unity":"Z"}')).toEqual({ food: "S" });
    expect(parseTiers("not json")).toEqual({});
  });
});

describe("bestAssignment", () => {
  it("finds the best total where picking greedily wouldn't", () => {
    // Greedy takes 10 then 1 (11); the best is 9 + 9.
    expect(
      bestAssignment([
        [10, 9],
        [9, 1],
      ]),
    ).toEqual([1, 0]);
    expect(bestAssignment([[1, 5, 2]])).toEqual([1]);
  });
});

describe("reshuffle", () => {
  const forgeWorld = planet({ planetId: "f", jobBase: [FOUNDRY] });
  const techWorld = planet({ planetId: "t", jobBase: [LABS] });
  const planets = [forgeWorld, techWorld];
  const opts = { includeCommanders: false, includePool: false };

  it("swaps two governors who'd each do more on the other's planet", () => {
    const leaders = [
      leader({ leaderId: "smith", traits: [FORGE], post: "governor", colonyId: "ct" }),
      leader({ leaderId: "sage", traits: [LAB], post: "governor", colonyId: "cf" }),
    ];
    const r = reshuffle(planets, leaders, opts, weigh);
    expect(r.changes.map((c) => [c.colony.planetId, c.from?.leaderId, c.to?.leaderId])).toEqual([
      ["f", "sage", "smith"],
      ["t", "smith", "sage"],
    ]);
    expect(r.gain).toBe(24 + 6);
  });

  it("leaves admirals, the ruler and envoys out unless asked", () => {
    const leaders = [
      leader({ leaderId: "adm", class: "commander", post: "fleet", traits: [FORGE] }),
      leader({ leaderId: "ruler", post: "ruler", traits: [FORGE] }),
      leader({ leaderId: "env", class: "envoy" }),
      leader({ leaderId: "hire", post: "pool", traits: [FORGE] }),
    ];
    expect(candidates(leaders, opts)).toEqual([]);
    expect(reshuffle(planets, leaders, opts, weigh).changes).toEqual([]);
    const withAll = { includeCommanders: true, includePool: true };
    expect(candidates(leaders, withAll).map((l) => l.leaderId)).toEqual(["adm", "hire"]);
    const r = reshuffle(planets, leaders, withAll, weigh);
    expect(r.changes.map((c) => c.to?.leaderId)).toEqual(["adm"]);
  });
});

describe("picks", () => {
  const forgeWorld = planet({ planetId: "f", jobBase: [FOUNDRY] });
  const farm = planet({ planetId: "farm", jobBase: [] });
  const planets = [forgeWorld, farm];
  const sage = leader({ leaderId: "sage", traits: [LAB], post: "governor", colonyId: "cf" });
  const smith = leader({ leaderId: "smith", traits: [FORGE], level: 2 });
  const vet = leader({ leaderId: "vet", level: 7 });
  const env = leader({ leaderId: "env", class: "envoy", post: "envoy" });
  const leaders = [sage, smith, vet, env];

  it("names the best pick and the gain over the governor now", () => {
    const rows = pickRows(planets, leaders, candidates(leaders, opts0), weigh);
    const f = rows.find((r) => r.p.planetId === "f");
    expect(f?.current?.leaderId).toBe("sage");
    expect(f?.best?.leader.leaderId).toBe("smith");
    expect(f?.gain).toBe(24);
  });

  it("falls back to the highest-level free leader where no trait helps", () => {
    const farmRow = pickRows(planets, leaders, candidates(leaders, opts0), weigh).find(
      (r) => r.p.planetId === "farm",
    );
    expect(farmRow?.best).toBeUndefined();
    expect(farmRow?.anyone?.leaderId).toBe("vet");
  });

  it("lists every leader who could govern, with where they'd add the most", () => {
    const rows = leaderRows(planets, leaders, ["alloys"], weigh);
    expect(rows.map((r) => r.l.leaderId)).toEqual(["sage", "smith", "vet"]);
    const s = rows.find((r) => r.l.leaderId === "smith");
    expect(s?.top.map((t) => t.p.planetId)).toEqual(["f"]);
    expect(s?.boosts.map((b) => b.resource)).toEqual(["alloys", "alloys"]);
    expect(rows.find((r) => r.l.leaderId === "sage")?.now?.value).toBe(0);
  });
});
