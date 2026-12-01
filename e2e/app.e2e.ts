import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";
import { readGameData } from "../src/gamedata/load";
import { readSaveText } from "../src/parse/gamestate";
import { exists, GAME_DIR, NodeSource, SAVE_DIR } from "../src/test/nodeSource";

/**
 * The real flow against the local install and saves: load game data through the
 * folder input, import saves through the file input (the folder picker can't be
 * automated), then open a battle and a species overview.
 */

const FIXTURE = join(import.meta.dirname, ".fixtures", "Stellaris");
const SHOTS = join(import.meta.dirname, ".results");

/** Copy just the game files the loader reads, so the input doesn't upload 40k files. */
async function buildGameFixture() {
  const read = new Set<string>();
  const source = new NodeSource(GAME_DIR);
  const recording = {
    list: source.list.bind(source),
    read: async (path: string) => {
      const blob = await source.read(path);
      if (blob) read.add(path);
      return blob;
    },
  };
  await readGameData(recording);
  rmSync(FIXTURE, { recursive: true, force: true });
  for (const rel of read) {
    const to = join(FIXTURE, rel);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(GAME_DIR, rel), to);
  }
}

function playthroughSaves(): string[] {
  if (!exists(SAVE_DIR)) return [];
  const folders = readdirSync(SAVE_DIR)
    .map((f) => join(SAVE_DIR, f))
    .filter((p) => statSync(p).isDirectory())
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  const newest = folders[0];
  return newest
    ? readdirSync(newest)
        .filter((f) => f.endsWith(".sav"))
        .map((f) => join(newest, f))
    : [];
}

/** Combat stats expire ~2 game months after a fight, so the newest saves may hold none. */
function newestSaveWithBattles(): string | null {
  const all = readdirSync(SAVE_DIR)
    .map((f) => join(SAVE_DIR, f))
    .filter((p) => statSync(p).isDirectory())
    .flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => f.endsWith(".sav"))
        .map((f) => join(dir, f)),
    )
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return (
    all.slice(0, 20).find((p) => readSaveText(readFileSync(p)).includes('"COMBAT_STATS"')) ?? null
  );
}

test("load game data, import saves, read planets, a battle and a species", async ({ page }) => {
  test.skip(
    !exists(GAME_DIR) || playthroughSaves().length === 0,
    "needs Stellaris and saves on disk",
  );
  await buildGameFixture();
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Setup" })).toBeVisible();
  await page.locator('input[type="file"][webkitdirectory]').setInputFiles(FIXTURE);
  await expect(page.getByRole("heading", { name: "No planets yet" })).toBeVisible({
    timeout: 60_000,
  });
  await page.screenshot({ path: join(SHOTS, "1-empty.png") });

  await page.locator('input[type="file"][accept=".sav"]').setInputFiles(playthroughSaves());
  await expect(page.locator(".status.ok")).toBeVisible({ timeout: 120_000 });
  console.log(await page.locator(".status").textContent());

  // Planets: overview with trends, then each tab.
  await expect(page.locator(".planets-page h2")).toContainText("Planets", { timeout: 10_000 });
  await expect(page.locator("table.planets tbody tr").nth(1)).toBeVisible();
  await expect(page.locator(".spark svg").first()).toBeVisible();
  await expect(page.locator("table.planets img.gicon").first()).toBeVisible();
  await expect(page.locator("table.planets .sr").first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "2-planets.png") });
  await page.getByRole("tab", { name: "Population" }).click();
  await page.screenshot({ path: join(SHOTS, "3-population.png") });
  // Jobs & species: jobs with their icons; species opened onto planets and jobs; a planet's
  // jobs and species as two lists.
  await page.getByRole("tab", { name: "Jobs & species" }).click();
  await expect(page.locator(".wf-table tbody tr").first()).toBeVisible();
  await expect(page.locator(".wf-table tbody img.gicon").first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "3b-jobs.png") });
  await page.getByRole("radio", { name: "Species", exact: true }).click();
  await page.locator(".wf-table .caret").first().click();
  await page.locator(".wf-table tr.sub .caret").first().click();
  await expect(page.locator(".wf-table tr.sub.d2").first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "3c-species.png") });
  // The open species stays open under the other order.
  await page.getByRole("radio", { name: "Job ▸ planet" }).click();
  await page.screenshot({ path: join(SHOTS, "3e-species-jobs.png") });
  await page.getByRole("radio", { name: "Planets", exact: true }).click();
  await page.locator(".wf-table .caret").first().click();
  await expect(page.locator(".wf-list").first()).toBeVisible();
  await page.locator(".wf-table tr.sub .caret").first().click();
  await page.screenshot({ path: join(SHOTS, "3d-planet-lists.png") });
  await page.getByRole("radio", { name: "Jobs", exact: true }).click();
  await page.getByRole("tab", { name: "Land & resources" }).click();
  await page.screenshot({ path: join(SHOTS, "4-land.png") });
  await page.getByRole("tab", { name: "Output" }).click();
  await expect(page.locator("table.planets th img.gicon").first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "4b-output.png") });
  await page.getByRole("radio", { name: "Net" }).click();
  await page.screenshot({ path: join(SHOTS, "4c-output-net.png") });
  // Grouped by designation, every group folded: a summary table with totals per group.
  await page.getByLabel(/^Group(?!s)/).selectOption("designation");
  await expect(page.locator("table.planets tr.group-row").first()).toBeVisible();
  await page.locator(".fold-all").click();
  await expect(page.locator(".fold-all")).toHaveText("Expand all");
  await page.screenshot({ path: join(SHOTS, "4d-output-folded.png") });
  await page.locator(".fold-all").click();
  await page.getByLabel(/^Group(?!s)/).selectOption("none");
  await page.getByRole("radio", { name: "Production" }).click();
  // Allocation: donuts by designation and the empire's balance per resource.
  await page.getByRole("tab", { name: "Allocation" }).click();
  await expect(page.locator(".donut").first()).toBeVisible();
  await expect(page.locator(".balance-table tbody tr").first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "4e-allocation.png"), fullPage: true });
  // A pinned group lights up its slices and the resources it makes most of.
  await page.locator(".alloc-legend tbody tr").nth(1).click();
  await expect(page.locator(".alloc-legend tr.pinned")).toBeVisible();
  await page.locator(".alloc").screenshot({ path: join(SHOTS, "4f-allocation-pinned.png") });
  await page.locator(".alloc-legend tr.pinned").click();
  // A resource opens onto the top bar tooltip's lines.
  await page
    .locator(".balance-table tbody tr", { hasText: "Energy Credits" })
    .locator(".caret")
    .click();
  await expect(page.locator(".balance-table tr.sub").first()).toBeVisible();
  await page.locator(".balance-table").screenshot({ path: join(SHOTS, "4g-resource-lines.png") });
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  await expect(page.locator(".advice .zone").first()).toBeVisible();
  await page.locator(".plan-pick select").first().selectOption("unity");
  await expect(page.locator(".balance")).toContainText("Unity");
  await page.screenshot({ path: join(SHOTS, "5-plan.png") });

  await page.locator(".pname").first().click();
  await expect(page.locator(".planet-detail h2")).toBeVisible();
  await expect(page.locator(".planet-detail .plan-pick select")).toHaveValue("unity");
  await page.screenshot({ path: join(SHOTS, "6-planet.png"), fullPage: true });

  // Governors: by planet, by leader, and the reshuffle.
  await page.getByRole("tab", { name: "Governors" }).click();
  await expect(page.locator(".governors h2")).toContainText("Governors");
  await expect(page.locator(".governors table.planets tbody tr").first()).toBeVisible();
  await expect(page.locator(".governors .score").first()).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "6b-governors.png") });
  await page.getByRole("tab", { name: "By leader" }).click();
  await page.screenshot({ path: join(SHOTS, "6c-leaders.png") });
  await page.getByRole("tab", { name: "Reshuffle" }).click();
  await page.screenshot({ path: join(SHOTS, "6d-reshuffle.png") });

  // Battles: import a save that still has one, open the newest battle, then a species.
  await page.getByRole("tab", { name: "Battles" }).click();
  const withBattles = newestSaveWithBattles();
  test.skip(!withBattles, "no save on disk still holds combat stats");
  await page.locator('input[type="file"][accept=".sav"]').setInputFiles(withBattles as string);
  await expect(page.locator(".status.ok")).toContainText("battle", { timeout: 60_000 });
  // A new battle opens by itself; one already imported with the folder doesn't.
  if (!(await page.locator(".battle h2").isVisible()))
    await page.locator(".tree .battle-item").first().click();
  await expect(page.locator(".battle h2")).toContainText("Battle of", { timeout: 10_000 });
  await expect(page.locator(".weapons tbody tr").first()).toBeVisible();
  await expect(page.locator(".wicon").first()).toHaveAttribute("src", /^data:image\/png/);
  await page.screenshot({ path: join(SHOTS, "7-battle.png"), fullPage: false });
  await expect(page.locator(".brand .version")).toHaveText(/^\d+\.\d+\.\d+$/);

  // Summary: open every side, fleet and ship.
  await page.locator(".forces .expand-all").click();
  await expect(page.locator(".forces tr.sub").first()).toBeVisible();
  // Estimates start off: only recorded numbers. Then turn them on for the rest.
  const estimates = page.locator(".est-toggle input");
  await expect(estimates).not.toBeChecked();
  await page
    .locator("#battle-section-summary")
    .screenshot({ path: join(SHOTS, "7c-summary-recorded.png") });
  await estimates.check();
  // Our weapons, each opened onto what it hit and the designs fitted with it, as share of each
  // column. Which of our fleets fired isn't recorded, so Fleet is off for our weapons.
  const damage = page.locator("#battle-section-damage");
  await expect(damage.getByRole("radio", { name: "Fleet" })).toBeDisabled();
  await damage.getByRole("radio", { name: "% of column" }).click();
  await damage.locator(".expand-all").click();
  await expect(damage.locator(".rel", { hasText: "Equipped on our ships" }).first()).toBeVisible();
  // Total column (4th damage cell) always has a value.
  await expect(damage.locator(".weapons tbody tr").first().locator("td.dmg").nth(3)).toContainText(
    "%",
  );
  // The content pane scrolls on its own; a tall window shows the whole section.
  await page.setViewportSize({ width: 1600, height: 3000 });
  await damage.screenshot({ path: join(SHOTS, "7b-our-weapons.png") });
  // Damage with its share of the column beside it, and a share bar under each cell.
  await damage.getByRole("radio", { name: "Damage + % col" }).click();
  await damage.getByRole("checkbox", { name: "Bars" }).check();
  await expect(
    damage.locator(".weapons tbody tr").first().locator(".dshare").first(),
  ).toBeVisible();
  await damage.screenshot({ path: join(SHOTS, "7f-damage-share-bars.png") });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await damage.getByRole("radio", { name: "Damage", exact: true }).click();
  // Their weapons by fleet.
  await damage.getByRole("radio", { name: /Their weapons/ }).click();
  await damage.getByRole("radio", { name: "Fleet" }).click();
  await damage.locator(".expand-all").click();
  await damage.screenshot({ path: join(SHOTS, "7e-their-weapons.png") });
  await damage.getByRole("radio", { name: /Our weapons/ }).click();
  await page.locator("#battle-section-summary").screenshot({ path: join(SHOTS, "7c-summary.png") });
  const defenses = page.locator("#battle-section-defenses");
  await defenses.locator(".expand-all").click();
  await defenses.screenshot({ path: join(SHOTS, "7d-defenses.png") });

  await page.locator(".group-name").first().click();
  await expect(page.locator(".battle h2")).toContainText("battle(s)");
  await page.screenshot({ path: join(SHOTS, "8-species.png") });
  await page.getByRole("tab", { name: "War" }).click();

  // History survives a reload (IndexedDB), and the hash keeps the view.
  await page.reload();
  await expect(page.locator(".tree .group").first()).toBeVisible();
});
