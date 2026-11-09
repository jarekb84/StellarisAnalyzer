// The governors tool's inputs: the newest leader snapshot, the planet snapshot from the same
// save, and the player's tiers and options (kept as per-viewer preferences).
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { useStoredState } from "@/app/prefs";
import { db } from "@/db/schema";
import type { PlanetSnapshot } from "@/features/planets/types";
import type { CandidateOptions } from "./score";
import { parseTiers, type Tier, type Weigh, weigher } from "./tiers";
import type { LeaderSnapshot } from "./types";

export interface GovernorData {
  leaders: LeaderSnapshot | null;
  planets: PlanetSnapshot | null;
  strategic: ReadonlySet<string>;
  names: Record<string, string>;
  /** Imported before leaders or job output were read: "All new" fills them in. */
  stale: boolean;
  loading: boolean;
}

export function useGovernorData(playthroughId: string): GovernorData {
  const leaderSnaps = useLiveQuery(
    () => db.leaders.where("playthroughId").equals(playthroughId).sortBy("gameDate"),
    [playthroughId],
  );
  const planetSnaps = useLiveQuery(
    () => db.planets.where("playthroughId").equals(playthroughId).sortBy("gameDate"),
    [playthroughId],
  );
  return useMemo(() => {
    const leaders = leaderSnaps?.[leaderSnaps.length - 1] ?? null;
    const all = planetSnaps ?? [];
    const planets =
      all.find((s) => s.gameDate === leaders?.gameDate) ?? all[all.length - 1] ?? null;
    return {
      leaders,
      planets,
      strategic: new Set(planets?.strategic ?? []),
      names: planets?.resourceNames ?? {},
      stale: !leaders || !!planets?.planets.some((p) => !p.jobBase),
      loading: leaderSnaps === undefined || planetSnaps === undefined,
    };
  }, [leaderSnaps, planetSnaps]);
}

export interface GovernorPrefs {
  tiers: Record<string, Tier>;
  setTier: (resource: string, tier: Tier) => void;
  resetTiers: () => void;
  weigh: Weigh;
  opts: CandidateOptions;
  setOpts: (o: CandidateOptions) => void;
}

export function useGovernorPrefs(strategic: ReadonlySet<string>): GovernorPrefs {
  const [rawTiers, setRawTiers] = useStoredState<string>("governorTiers", "{}");
  const [commanders, setCommanders] = useStoredState<"yes" | "no">("governorCommanders", "no");
  const [pool, setPool] = useStoredState<"yes" | "no">("governorPool", "yes");
  return useMemo(() => {
    const tiers = parseTiers(rawTiers);
    return {
      tiers,
      setTier: (r, t) => setRawTiers(JSON.stringify({ ...tiers, [r]: t })),
      resetTiers: () => setRawTiers("{}"),
      weigh: weigher(tiers, strategic),
      opts: { includeCommanders: commanders === "yes", includePool: pool === "yes" },
      setOpts: (o) => {
        setCommanders(o.includeCommanders ? "yes" : "no");
        setPool(o.includePool ? "yes" : "no");
      },
    };
  }, [rawTiers, commanders, pool, strategic, setRawTiers, setCommanders, setPool]);
}
