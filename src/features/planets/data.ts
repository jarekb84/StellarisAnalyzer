// Reading the planet history for a playthrough, and the values that get trend lines.
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "@/db/schema";
import type { ZoneInfo } from "@/gamedata/zones";
import { type PlanetRow, planetActions } from "./actions";
import { type PlanetMetrics, planetMetrics } from "./metrics";
import type { PlanContext } from "./suggest";
import type { PlanetPlan, PlanetRecord, PlanetSnapshot } from "./types";

const cache = new WeakMap<PlanetRecord, PlanetMetrics>();

export function metricsOf(p: PlanetRecord, strategic: ReadonlySet<string>): PlanetMetrics {
  let m = cache.get(p);
  if (!m) {
    m = planetMetrics(p, strategic);
    cache.set(p, m);
  }
  return m;
}

const NO_ZONES: ReadonlyMap<string, ZoneInfo> = new Map();

export interface PlanetData {
  /** Every snapshot, oldest first. */
  snaps: PlanetSnapshot[];
  current: PlanetSnapshot | null;
  rows: PlanetRow[];
  plans: Map<string, PlanetPlan>;
  strategic: ReadonlySet<string>;
  names: Record<string, string>;
  /** Names and the install's zone rules, for suggestions and zone advice. */
  plan: PlanContext;
  /** True while IndexedDB is still being read. */
  loading: boolean;
}

export function usePlanetData(playthroughId: string): PlanetData {
  const snaps = useLiveQuery(
    () =>
      playthroughId
        ? db.planets.where("playthroughId").equals(playthroughId).sortBy("gameDate")
        : Promise.resolve([] as PlanetSnapshot[]),
    [playthroughId],
  );
  const planList = useLiveQuery(
    () => db.plans.where("playthroughId").equals(playthroughId).toArray(),
    [playthroughId],
    [],
  );
  const gamedata = useLiveQuery(() => db.gamedata.get("planets"), []);
  const zones = gamedata?.id === "planets" ? gamedata.data.zones : undefined;
  return useMemo(() => {
    const all = snaps ?? [];
    const current = all[all.length - 1] ?? null;
    const strategic = new Set(current?.strategic ?? []);
    const plans = new Map(planList.map((p) => [p.planetId, p]));
    const rows = (current?.planets ?? []).map((p) => ({
      p,
      m: metricsOf(p, strategic),
      plan: plans.get(p.planetId),
    }));
    const names = current?.resourceNames ?? {};
    return {
      snaps: all,
      current,
      rows,
      plans,
      strategic,
      names,
      plan: { names, zones: zones ?? NO_ZONES },
      loading: snaps === undefined,
    };
  }, [snaps, planList, zones]);
}

export function useActions(rows: PlanetRow[]) {
  return useMemo(() => planetActions(rows), [rows]);
}

/** A value that gets a sparkline and a delta. `better` says which direction is good. */
export interface TrendDef {
  key: string;
  label: string;
  get: (p: PlanetRecord, m: PlanetMetrics) => number | null;
  better: "up" | "down" | null;
  format: (v: number) => string;
}

const int = (v: number) => Math.round(v).toLocaleString();
const pct = (v: number) => `${Math.round(v * 100)}%`;

export const TRENDS = {
  pops: { key: "pops", label: "Pops", get: (p) => p.pops, better: "up", format: int },
  openJobs: {
    key: "openJobs",
    label: "Open jobs",
    get: (_, m) => m.openJobs,
    better: null,
    format: int,
  },
  idle: { key: "idle", label: "Idle pops", get: (_, m) => m.idle, better: "down", format: int },
  housing: {
    key: "housing",
    label: "Housing used",
    get: (_, m) => m.housingFill,
    better: null,
    format: pct,
  },
  utilization: {
    key: "utilization",
    label: "Pops ÷ housing",
    get: (_, m) => m.utilization,
    better: null,
    format: pct,
  },
  growth: {
    key: "growth",
    label: "Growth / month",
    get: (p) => p.growth,
    better: "up",
    format: (v) => (v > 0 ? `+${int(v)}` : int(v)),
  },
  stability: {
    key: "stability",
    label: "Stability",
    get: (p) => p.stability,
    better: "up",
    format: int,
  },
  jobs: { key: "jobs", label: "Jobs", get: (_, m) => m.jobs, better: "up", format: int },
  districts: {
    key: "districts",
    label: "Districts built",
    get: (_, m) => m.builtDistricts,
    better: "up",
    format: int,
  },
} satisfies Record<string, TrendDef>;
