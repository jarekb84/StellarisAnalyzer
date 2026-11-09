/**
 * Leader traits from common/traits: what each does for the planet it governs, and for the
 * sector when its leader governs the sector capital.
 *
 * A trait's governor effects are modifier blocks (`planet_modifier`, `sector_modifier` and
 * their `triggered_` forms) of keys like `planet_jobs_alloys_produces_mult = 0.1`, kept as
 * key → value so new traits from game updates are read without code changes. Species traits
 * live in the same folder; leader traits are the ones with a `leader_class`.
 *
 * Triggered blocks often come in exclusive pairs (gestalt or not, nomad or not). The app
 * reads the variant for a regular empire: blocks whose `potential` asks for a gestalt, hive,
 * machine, nomad or wilderness empire (or one without food or consumer goods) are skipped.
 */
import { PdxNode, parse } from "@/parse/pdx";
import { collectVariables } from "./planets";

export interface TraitInfo {
  /** Display name, localised once game text is read; "" until then. */
  name: string;
  /** Leader classes that can have it (official, commander, scientist), or ["all"]. */
  classes: string[];
  /** Modifiers on the colony its leader governs. */
  planet: Record<string, number>;
  /**
   * Modifiers on every planet of the sector when its leader governs the sector capital.
   * The game applies them only to planets without their own governor.
   */
  sector: Record<string, number>;
}

/** `potential` conditions that mean "not a regular empire": that variant is skipped. */
const OTHER_EMPIRE: [string, string][] = [
  ["trait_is_gestalt_check", "yes"],
  ["trait_is_nomad_check", "yes"],
  ["trait_is_wilderness_check", "yes"],
  ["trait_is_individual_machine_check", "yes"],
  ["is_hive_empire", "yes"],
  ["is_machine_empire", "yes"],
  ["is_gestalt", "yes"],
  ["country_uses_food", "no"],
  ["country_uses_consumer_goods", "no"],
];

/** Every `key = scalar` in a node, depth first, skipping a trigger block. */
function* scalars(node: PdxNode): Generator<[string, string]> {
  for (const [k, v] of node.entries) {
    if (v instanceof PdxNode) {
      if (k !== "potential" && k !== "trigger") yield* scalars(v);
    } else if (k !== null) yield [k, v];
  }
}

/** A triggered block meant for another kind of empire (any nesting: `owner = { … }`). */
function forOtherEmpire(potential: PdxNode | undefined): boolean {
  if (!potential) return false;
  const walk = (n: PdxNode): boolean =>
    n.entries.some(([k, v]) =>
      v instanceof PdxNode ? walk(v) : OTHER_EMPIRE.some(([ok, ov]) => ok === k && ov === v),
    );
  return walk(potential);
}

function readModifiers(
  block: PdxNode,
  kind: "planet" | "sector",
  vars: ReadonlyMap<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (mod: PdxNode) => {
    for (const [k, v] of scalars(mod)) {
      // `mult = value:…` scales a block by something only the game knows; skip such blocks' scale.
      if (k === "mult") continue;
      const n = v.startsWith("@") ? vars.get(v) : Number(v);
      if (n !== undefined && Number.isFinite(n) && n !== 0) out[k] = (out[k] ?? 0) + n;
    }
  };
  for (const mod of block.all(`${kind}_modifier`)) if (mod instanceof PdxNode) add(mod);
  for (const mod of block.all(`triggered_${kind}_modifier`)) {
    if (mod instanceof PdxNode && !forOtherEmpire(mod.node("potential"))) add(mod);
  }
  return out;
}

/** Collect every leader trait from one common/traits/*.txt file. */
export function parseLeaderTraits(
  text: string,
  globals: ReadonlyMap<string, number>,
  into: Map<string, TraitInfo>,
): void {
  const vars = new Map(globals);
  collectVariables(text, vars);
  for (const [key, block] of parse(text).items()) {
    if (!(block instanceof PdxNode) || key.startsWith("@")) continue;
    const cls = block.get("leader_class");
    if (cls === undefined) continue;
    into.set(key, {
      name: "",
      classes: cls instanceof PdxNode ? cls.values().filter((v) => typeof v === "string") : [cls],
      planet: readModifiers(block, "planet", vars),
      sector: readModifiers(block, "sector", vars),
    });
  }
}
