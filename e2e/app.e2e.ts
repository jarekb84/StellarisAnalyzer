import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";
import { readGameData } from "../src/gamedata/load";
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

test("load game data, import saves, read a battle and a species", async ({ page }) => {
  test.skip(
    !exists(GAME_DIR) || playthroughSaves().length === 0,
    "needs Stellaris and saves on disk",
  );
  await buildGameFixture();
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Setup" })).toBeVisible();
  await page.locator('input[type="file"][webkitdirectory]').setInputFiles(FIXTURE);
  await expect(page.getByText(/^Game data loaded: Stellaris v/)).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: join(SHOTS, "1-setup.png") });

  await page.locator('input[type="file"][accept=".sav"]').setInputFiles(playthroughSaves());
  await expect(page.locator(".status.ok")).toBeVisible({ timeout: 120_000 });
  console.log(await page.locator(".status").textContent());

  // Import lands on the newest new battle.
  await expect(page.locator(".battle h2")).toContainText("Battle of", { timeout: 10_000 });
  await expect(page.locator(".tree .group").first()).toBeVisible();
  await expect(page.locator(".weapons tbody tr").first()).toBeVisible();
  await expect(page.locator(".wicon").first()).toHaveAttribute("src", /^data:image\/png/);
  await page.screenshot({ path: join(SHOTS, "2-battle.png"), fullPage: false });
  await page.locator(".content").evaluate((el) => {
    el.scrollTop = 900;
  });
  await page.screenshot({ path: join(SHOTS, "3-battle-weapons.png") });

  await page.getByRole("button", { name: "% of all damage" }).first().click();
  // Total column (4th damage cell) always has a value.
  await expect(page.locator(".weapons tbody tr").first().locator("td.dmg").nth(3)).toContainText(
    "%",
  );

  await page.locator(".group-name").first().click();
  await expect(page.locator(".battle h2")).toContainText("battle(s)");
  await page.screenshot({ path: join(SHOTS, "4-species.png") });
  await page.locator(".content").evaluate((el) => {
    el.scrollTop = 1400;
  });
  await page.screenshot({ path: join(SHOTS, "4b-species-designs.png") });

  await page.getByRole("tab", { name: "War" }).click();
  await page.screenshot({ path: join(SHOTS, "5-by-war.png") });

  // History survives a reload (IndexedDB), and the hash keeps the view.
  await page.reload();
  await expect(page.locator(".tree .group").first()).toBeVisible();
});
