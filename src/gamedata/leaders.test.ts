import { describe, expect, it } from "vitest";
import { parseLeaderTraits, type TraitInfo } from "./leaders";
import {
  categoryChain,
  type JobOutput,
  parseEconomicCategories,
  parseJobOutput,
  tooltipLine,
} from "./planets";

function traits(text: string, vars: [string, number][] = []) {
  const out = new Map<string, TraitInfo>();
  parseLeaderTraits(text, new Map(vars), out);
  return out;
}

describe("leader traits", () => {
  it("reads planet and sector modifiers, resolving variables", () => {
    const t = traits(`@big = 0.2
leader_trait_forge_focus = {
  leader_class = { official commander }
  planet_modifier = { planet_jobs_alloys_produces_mult = @big }
  sector_modifier = { planet_jobs_alloys_produces_mult = 0.1 }
}`).get("leader_trait_forge_focus");
    expect(t).toEqual({
      name: "",
      classes: ["official", "commander"],
      planet: { planet_jobs_alloys_produces_mult: 0.2 },
      sector: { planet_jobs_alloys_produces_mult: 0.1 },
    });
  });

  it("reads the regular-empire variant of triggered blocks and skips species traits", () => {
    const all = traits(`trait_robust = { cost = 1 modifier = { pop_happiness = 0.1 } }
leader_trait_mining_focus = {
  leader_class = all
  triggered_planet_modifier = {
    potential = { trait_is_nomad_check = no }
    planet_jobs_minerals_produces_mult = 0.15
  }
  triggered_planet_modifier = {
    potential = { trait_is_nomad_check = yes }
    arkship_harvest_resources_produces_mult = 0.075
  }
  triggered_sector_modifier = {
    potential = { owner = { is_hive_empire = yes } }
    planet_jobs_minerals_produces_mult = 0.5
  }
}`);
    expect(all.has("trait_robust")).toBe(false);
    const t = all.get("leader_trait_mining_focus");
    expect(t?.classes).toEqual(["all"]);
    expect(t?.planet).toEqual({ planet_jobs_minerals_produces_mult: 0.15 });
    expect(t?.sector).toEqual({});
  });
});

describe("economic categories", () => {
  it("chains a category to its ancestors", () => {
    const parents = new Map<string, string>();
    parseEconomicCategories(
      `planet_jobs = { parent = planets }
planet_jobs_worker = { parent = planet_jobs }
planet_miners = { parent = planet_jobs_worker generate_mult_modifiers = { produces } }`,
      parents,
    );
    expect(categoryChain("planet_miners", parents)).toEqual([
      "planet_miners",
      "planet_jobs_worker",
      "planet_jobs",
      "planets",
    ]);
  });
});

describe("tooltip lines", () => {
  it("counts a category under its outermost visible ancestor, as the top bar does", () => {
    const parents = new Map<string, string>();
    const hidden = new Set<string>();
    parseEconomicCategories(
      `country = { hidden = yes }
planets = { parent = country hidden = yes }
planet_structures = { parent = planets hidden = yes }
planet_buildings = { parent = planet_structures }
planet_buildings_clone_vats = { parent = planet_buildings }
planet_jobs = { parent = planets }
planet_technician = { parent = planet_jobs }
planet_pops = { parent = planets }
planet_pops_traits = { parent = planet_pops hidden = yes }
planet_automated_jobs = { }`,
      parents,
      hidden,
    );
    const line = (c: string) => tooltipLine(c, parents, hidden);
    expect(line("planet_buildings_clone_vats")).toBe("planet_buildings");
    expect(line("planet_technician")).toBe("planet_jobs");
    expect(line("planet_pops_traits")).toBe("planet_pops");
    expect(line("planet_automated_jobs")).toBe("planet_automated_jobs");
    expect(line("not_in_the_files")).toBe("not_in_the_files");
  });
});

describe("job output", () => {
  it("sums untriggered produces, through inline scripts, with the job's modifier category", () => {
    const out = new Map<string, JobOutput>();
    const scripts = new Map([
      [
        "output/foundry_output",
        "produces = { alloys = 3 }\nproduces = { trigger = { x = yes } alloys = 1 }",
      ],
    ]);
    parseJobOutput(
      `foundry = { resources = { category = planet_metallurgists inline_script = "output/foundry_output" } }
miner = { resources = { category = planet_miners produces = { minerals = @m } upkeep = { energy = 1 } } }
civilian = { category = civilian }`,
      scripts,
      new Map([["@m", 4]]),
      out,
    );
    expect(out.get("foundry")).toEqual({
      category: "planet_metallurgists",
      produces: { alloys: 3 },
    });
    expect(out.get("miner")).toEqual({ category: "planet_miners", produces: { minerals: 4 } });
    expect(out.has("civilian")).toBe(false);
  });
});
