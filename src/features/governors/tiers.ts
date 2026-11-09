/**
 * How much the player values each resource, as tiers: S (alloys, needed all game), A (unity,
 * research), B (energy, minerals, consumer goods, trade, influence, strategic resources),
 * C (food, rarely short). A governor's gain is weighed by its resource's tier, so +10 alloys
 * counts for more than +10 food. The player can change any tier; these are the defaults.
 */

export type Tier = "S" | "A" | "B" | "C" | "-";

export const TIERS: [Tier, string][] = [
  ["S", "Most important"],
  ["A", "Important"],
  ["B", "Useful"],
  ["C", "Rarely short"],
  ["-", "Ignore"],
];

/** Each tier counts double the one below it. */
export const TIER_WEIGHT: Record<Tier, number> = { S: 4, A: 2, B: 1, C: 0.5, "-": 0 };

export const DEFAULT_TIERS: Record<string, Tier> = {
  alloys: "S",
  unity: "A",
  physics_research: "A",
  society_research: "A",
  engineering_research: "A",
  energy: "B",
  minerals: "B",
  consumer_goods: "B",
  trade: "B",
  influence: "B",
  food: "C",
};

/** Strategic resources not listed are B; anything else (minor artifacts, …) is C. */
export function tierOf(
  resource: string,
  tiers: Readonly<Record<string, Tier>>,
  strategic: ReadonlySet<string>,
): Tier {
  return tiers[resource] ?? DEFAULT_TIERS[resource] ?? (strategic.has(resource) ? "B" : "C");
}

export type Weigh = (resource: string) => number;

export function weigher(
  tiers: Readonly<Record<string, Tier>>,
  strategic: ReadonlySet<string>,
): Weigh {
  return (r) => TIER_WEIGHT[tierOf(r, tiers, strategic)];
}

/** The player's changes to the defaults, kept as a JSON string preference. */
export function parseTiers(json: string): Record<string, Tier> {
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const out: Record<string, Tier> = {};
    for (const [k, v] of Object.entries(raw ?? {}))
      if (TIERS.some(([t]) => t === v)) out[k] = v as Tier;
    return out;
  } catch {
    return {};
  }
}
