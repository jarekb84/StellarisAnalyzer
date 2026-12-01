/**
 * Job efficiency from species traits. In 4.0 a job's efficiency is bonus workforce, and a
 * species trait gives it through modifiers on its pops:
 *   `pop_<job>_bonus_workforce_mult`          one job                  (common/traits)
 *   `pop_cat_<stratum>_bonus_workforce_mult`  every job of a stratum
 *   `pop_bonus_workforce_mult`                every job
 *   `miner_jobs_bonus_workforce_mult`         a static modifier standing for several of the
 *                                             above (common/static_modifiers): miners, mining
 *                                             drones and primitive miners
 * Read generically, so new traits and jobs from game updates need no code change. Only a trait's
 * own `modifier` block counts: triggered ones depend on the planet or empire.
 */
import { PdxNode, parse } from "@/parse/pdx";
import { collectVariables } from "./planets";

const WORKFORCE = /_bonus_workforce_mult$/;

/** Collect each species trait's job efficiency modifiers from one common/traits/*.txt file. */
export function parseTraitWorkforce(
  text: string,
  globals: ReadonlyMap<string, number>,
  into: Map<string, Record<string, number>>,
): void {
  const vars = new Map(globals);
  collectVariables(text, vars);
  for (const [key, block] of parse(text).items()) {
    if (!(block instanceof PdxNode) || block.get("leader_class") !== undefined) continue;
    const mods: Record<string, number> = {};
    for (const mod of block.all("modifier")) {
      if (!(mod instanceof PdxNode)) continue;
      for (const [k, v] of mod.items()) {
        if (typeof v !== "string" || !WORKFORCE.test(k)) continue;
        const n = v.startsWith("@") ? vars.get(v) : Number(v);
        if (n !== undefined && Number.isFinite(n) && n) mods[k] = (mods[k] ?? 0) + n;
      }
    }
    if (Object.keys(mods).length) into.set(key, mods);
  }
}

/** Collect static modifiers that stand for several workforce modifiers. */
export function parseWorkforceAliases(text: string, into: Map<string, string[]>): void {
  for (const [key, block] of parse(text).items()) {
    if (!(block instanceof PdxNode) || !WORKFORCE.test(key)) continue;
    const parts = block
      .items()
      .filter(([k, v]) => WORKFORCE.test(k) && v === "1")
      .map(([k]) => k);
    if (parts.length) into.set(key, parts);
  }
}

/** What some trait modifiers add to one job's workforce (0.15: +15%). */
export function traitBonus(
  mods: Record<string, number>,
  job: string,
  stratum: string,
  aliases: ReadonlyMap<string, string[]>,
): number {
  const reaches = new Set([
    `pop_${job}_bonus_workforce_mult`,
    `pop_cat_${stratum}_bonus_workforce_mult`,
    "pop_bonus_workforce_mult",
  ]);
  let sum = 0;
  for (const [key, value] of Object.entries(mods))
    if ((aliases.get(key) ?? [key]).some((k) => reaches.has(k))) sum += value;
  return sum;
}
