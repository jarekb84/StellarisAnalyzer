// The order resources are listed in, everywhere: what the player values most first, then
// research, then the rest as the save names them. Resource keys are the game's own.

/** Basic, advanced and research resources in reading order; anything else follows, sorted. */
const RESOURCE_ORDER = [
  "alloys",
  "unity",
  "energy",
  "minerals",
  "food",
  "consumer_goods",
  "trade",
  "physics_research",
  "society_research",
  "engineering_research",
  "influence",
] as const;

/** Keys in the app's order: RESOURCE_ORDER first, then `then` (e.g. strategic), then the rest. */
export function orderResources(keys: Iterable<string>, then: readonly string[] = []): string[] {
  const set = new Set(keys);
  const rank = (k: string) => {
    const i = (RESOURCE_ORDER as readonly string[]).indexOf(k);
    if (i >= 0) return i;
    const j = then.indexOf(k);
    return j >= 0 ? RESOURCE_ORDER.length + j : Number.POSITIVE_INFINITY;
  };
  return [...set].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const RESEARCH = ["physics_research", "society_research", "engineering_research"];

/**
 * What a resource is made for, where a planet's purpose matters: the three kinds of research
 * are one (a tech world makes all three), named by the first, physics. Others are themselves.
 */
export const purposeOf = (key: string): string =>
  RESEARCH.includes(key) ? "physics_research" : key;
