import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type GameDataWithIcons, readGameData } from "@/gamedata/load";
import { readSaveText } from "@/parse/gamestate";
import { extractSave } from "@/parse/save";
import { exists, GAME_DIR, NodeSource, newestSave } from "@/test/nodeSource";
import { workIndex } from "./workforce";

/**
 * The real pipeline against the local install and the newest save on disk.
 * Skipped on machines without Stellaris (CI).
 */

const save = newestSave();

describe.skipIf(!exists(GAME_DIR) || !save)("extractPlanets on a real save", () => {
  let game: GameDataWithIcons;

  beforeAll(async () => {
    game = await readGameData(new NodeSource(GAME_DIR));
  });

  it("reads deposits and jobs from the install", () => {
    const d = game.planets.deposits;
    expect(d.get("d_rich_mountain")?.districts.district_mining).toBe(3);
    expect(d.get("d_ruined_district")?.maxDistricts).toBe(-1);
    expect(d.get("d_dust_desert")?.boosts).toContain("volatile_motes");
    expect(d.get("d_dust_desert")?.districts.district_generator).toBeGreaterThan(0);
    expect(d.get("d_fuming_bog")?.boosts).toContain("exotic_gases");
    expect(game.planets.jobs.get("foundry")).toBe("specialist");
    expect(game.planets.jobIcons?.get("dystopian_telepath")).toBe("telepath");
    expect(game.icons.has("job:telepath")).toBe(true);
    expect(game.icons.has("job:dystopian_telepath")).toBe(true);
    expect(game.planets.jobOutput?.get("foundry")?.category).toBe("planet_metallurgists");
    expect(game.planets.jobOutput?.get("foundry")?.produces.alloys).toBeGreaterThan(0);
    expect(game.planets.jobOutput?.get("miner")?.produces.minerals).toBeGreaterThan(0);
    const forge = game.traits.get("leader_trait_forge_focus");
    expect(forge?.name).not.toMatch(/^leader_trait/);
    expect(forge?.planet.planet_jobs_alloys_produces_mult).toBeGreaterThan(0);
    expect(forge?.sector.planet_jobs_alloys_produces_mult).toBeGreaterThan(0);
    expect(game.traits.get("leader_trait_bureaucrat")?.planet.planet_jobs_unity_produces_mult).toBe(
      0.15,
    );
    expect(game.planets.resources.find((r) => r.key === "rare_crystals")?.category).toBe(
      "strategic",
    );
  });

  it("extracts every owned colony with names, pops, jobs, districts and deposits", () => {
    const s = save as { path: string; folder: string };
    const t0 = performance.now();
    const text = readSaveText(readFileSync(s.path));
    const planets = extractSave(text, { playthroughId: s.folder, saveName: "t", game }).planets;
    const ms = performance.now() - t0;
    console.log(`${s.path}: ${planets.planets.length} colonies, ${ms.toFixed(0)} ms (incl. unzip)`);
    for (const p of planets.planets) {
      const open = p.jobs.reduce((n, j) => n + j.max - j.filled, 0);
      const idle = p.groups.reduce((n, g) => n + g.idle, 0);
      const built = p.districts.reduce((n, d) => n + d.built, 0);
      const sr = p.deposits.flatMap((d) => d.boosts.filter((b) => planets.resourceNames[b]));
      console.log(
        [
          p.name.padEnd(18),
          String(p.size).padStart(2),
          p.designationName.padEnd(20),
          `pops ${p.pops}`.padEnd(10),
          `housing ${p.housingUsed}/${p.housing}`.padEnd(20),
          `open ${open}`.padEnd(10),
          `idle ${idle}`.padEnd(9),
          `growth ${p.growth}`.padEnd(10),
          `districts ${built}/${p.maxDistricts}`.padEnd(15),
          `${p.sector ?? "-"}${p.sectorCapital ? "*" : ""}`.padEnd(16),
          `gov ${p.governor ?? "-"}`.padEnd(24),
          [...new Set(sr)].join(","),
        ].join(" "),
      );
    }
    const unity = planets.planets[0];
    expect(planets.planets.length).toBeGreaterThan(0);
    expect(unity?.name).not.toMatch(/^[A-Z0-9_]+$/);
    expect(unity?.designationName).not.toMatch(/^col_/);
    expect(unity?.groups.length).toBeGreaterThan(0);
    expect(unity?.groups[0]?.species).not.toMatch(/^Species #/);
    expect(unity?.jobs[0]?.name).not.toMatch(/^job_/);
    expect(planets.planets.some((p) => p.sector)).toBe(true);
    expect(planets.planets.some((p) => p.governor)).toBe(true);
    expect(planets.planets.some((p) => p.districts.some((d) => d.cap))).toBe(true);
  });

  it("reads the empire's monthly budget, by category, with names", () => {
    const s = save as { path: string; folder: string };
    const text = readSaveText(readFileSync(s.path));
    const { budget, planets } = extractSave(text, {
      playthroughId: s.folder,
      saveName: "t",
      game,
    }).planets;
    const net = (res: string, rows = budget) =>
      rows.reduce((n, b) => n + (b.income[res] ?? 0) - (b.expenses[res] ?? 0), 0);
    for (const res of ["energy", "minerals", "food", "consumer_goods", "alloys"]) {
      const onPlanets = planets.reduce((n, p) => n + (p.net[res] ?? 0), 0);
      console.log(
        `${res.padEnd(15)} empire ${net(res).toFixed(0)} planets ${onPlanets.toFixed(0)}`,
      );
    }
    expect(budget.length).toBeGreaterThan(5);
    const ships = budget.find((b) => b.category === "ships");
    expect(ships?.name).toBe("Ships");
    expect(ships?.expenses.energy).toBeGreaterThan(0);
    expect(budget.find((b) => b.category === "planet_farmers")?.income.food).toBeGreaterThan(0);
    expect(budget.every((b) => !/^[a-z_]+$/.test(b.name) || b.name === b.category)).toBe(true);
    // Filed under the top bar tooltip's lines: jobs under Jobs, market trades on their own.
    expect(budget.find((b) => b.category === "planet_farmers")?.lineName).toBe("Jobs");
    expect(budget.find((b) => b.category === "trade:monthly_trades")?.lineName).toBe(
      "Monthly Trades",
    );
  });

  it("reads who works each job, its bonus workforce, and each species' traits", () => {
    const s = save as { path: string; folder: string };
    const text = readSaveText(readFileSync(s.path));
    const { planets, species } = extractSave(text, {
      playthroughId: s.folder,
      saveName: "t",
      game,
    }).planets;
    const jobs = planets.flatMap((p) => p.jobs);
    // A job's workers by species, plus automation, add up to its filled workforce.
    for (const j of jobs) {
      const sum = Object.values(j.workers ?? {}).reduce((a, b) => a + b, j.automated ?? 0);
      expect(Math.abs(sum - j.filled)).toBeLessThanOrEqual(1);
    }
    expect(jobs.some((j) => (j.bonus ?? 0) > 0)).toBe(true);
    const ids = new Set(planets.flatMap((p) => p.groups.map((g) => g.speciesId)));
    expect(species.map((x) => x.id).sort()).toEqual([...ids].sort());
    const traits = species.flatMap((x) => x.traits);
    expect(traits.length).toBeGreaterThan(0);
    expect(traits.every((t) => t.name && !t.name.startsWith("trait_"))).toBe(true);
    // What traits add to jobs, from the install: Industrious miners +15%.
    expect(game.planets.traitWorkforce?.get("trait_industrious")).toEqual({
      miner_jobs_bonus_workforce_mult: 0.15,
    });
    expect(species.every((x) => x.jobBonus)).toBe(true);
    console.log(
      species
        .filter((x) => Object.keys(x.jobBonus ?? {}).length)
        .map((x) => `${x.name}: ${JSON.stringify(x.jobBonus)}`)
        .slice(0, 5)
        .join(" | "),
    );

    // Indexed for the Jobs & species tab: the empire's totals come out whole.
    let ix = workIndex(planets);
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) ix = workIndex(planets);
    const t1 = performance.now();
    for (let i = 0; i < 10; i++) workIndex(planets, false);
    const t2 = performance.now();
    console.log(
      `work index: ${((t1 - t0) / 10).toFixed(1)} ms, without splits ${((t2 - t1) / 10).toFixed(1)} ms`,
    );
    const all = ix.get({});
    expect(all?.pops).toBe(
      planets.reduce((n, p) => n + p.groups.reduce((a, g) => a + g.pops, 0), 0),
    );
    expect(all?.filled).toBe(jobs.reduce((n, j) => n + j.filled, 0));
    // A species' jobs, placeholders included, account for its pops (some may be in none).
    for (const [id, pops] of ix.split({}, "species")) {
      const inJobs = ix.split({ species: id }, "job").reduce((n, [, v]) => n + v, 0);
      expect(inJobs).toBeLessThanOrEqual(pops + 1);
      expect(inJobs).toBeGreaterThanOrEqual(pops * 0.9);
    }
    const telepaths = ix.split({}, "job").find(([job]) => job === "telepath");
    if (telepaths) expect(ix.split({ job: "telepath" }, "planet").length).toBeGreaterThan(0);
  });
});
