import { describe, expect, it } from "vitest";
import { parseTraitWorkforce, parseWorkforceAliases, traitBonus } from "./workforce";

const TRAITS = `
@BIG = 0.25
trait_industrious = {
  modifier = { miner_jobs_bonus_workforce_mult = 0.15 }
  assembly_score = { modifier = { add = 1.5 } }
}
trait_strong = {
  modifier = {
    army_damage_mult = 0.20
    worker_and_simple_drone_cat_bonus_workforce_mult = 0.025
  }
}
trait_gifted = { modifier = { pop_bonus_workforce_mult = @BIG } }
trait_pretty = { modifier = { pop_happiness = 0.1 } }
leader_trait_miner = { leader_class = { official } modifier = { miner_jobs_bonus_workforce_mult = 0.5 } }
`;

const STATIC = `
miner_jobs_bonus_workforce_mult = {
  custom_tooltip = miner_jobs_bonus_workforce_mult_tt
  pop_miner_bonus_workforce_mult = 1
  pop_mining_drone_bonus_workforce_mult = 1
}
worker_and_simple_drone_cat_bonus_workforce_mult = {
  pop_cat_worker_bonus_workforce_mult = 1
  pop_cat_simple_drone_bonus_workforce_mult = 1
}
`;

describe("species trait job efficiency", () => {
  const traits = new Map<string, Record<string, number>>();
  parseTraitWorkforce(TRAITS, new Map(), traits);
  const aliases = new Map<string, string[]>();
  parseWorkforceAliases(STATIC, aliases);

  it("reads only a species trait's own workforce modifiers", () => {
    expect(traits.get("trait_industrious")).toEqual({ miner_jobs_bonus_workforce_mult: 0.15 });
    expect(traits.get("trait_strong")).toEqual({
      worker_and_simple_drone_cat_bonus_workforce_mult: 0.025,
    });
    expect(traits.get("trait_gifted")).toEqual({ pop_bonus_workforce_mult: 0.25 });
    expect(traits.has("trait_pretty")).toBe(false);
    expect(traits.has("leader_trait_miner")).toBe(false);
  });

  it("expands a modifier that stands for several", () => {
    expect(aliases.get("miner_jobs_bonus_workforce_mult")).toEqual([
      "pop_miner_bonus_workforce_mult",
      "pop_mining_drone_bonus_workforce_mult",
    ]);
  });

  it("adds what reaches a job: by job, by stratum, or every job", () => {
    const mods = {
      ...traits.get("trait_industrious"),
      ...traits.get("trait_strong"),
      ...traits.get("trait_gifted"),
    };
    expect(traitBonus(mods, "miner", "worker", aliases)).toBeCloseTo(0.425);
    expect(traitBonus(mods, "mining_drone", "simple_drone", aliases)).toBeCloseTo(0.425);
    expect(traitBonus(mods, "farmer", "worker", aliases)).toBeCloseTo(0.275);
    expect(traitBonus(mods, "researcher", "specialist", aliases)).toBeCloseTo(0.25);
  });
});
