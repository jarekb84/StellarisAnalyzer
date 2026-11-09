// The Governors tool: which leader should govern which planet (and sector), from their traits
// and what each planet makes, weighed by the player's resource tiers.
import { useMemo } from "react";
import type { Feature, FeatureProps } from "@/app/feature";
import { useStoredState } from "@/app/prefs";
import { orderResources } from "@/domain/resources";
import { reshuffle } from "./assign";
import { useGovernorData, useGovernorPrefs } from "./data";
import { LeaderList } from "./LeaderList";
import { PlanetPicks } from "./PlanetPicks";
import { leaderRows, pickRows } from "./picks";
import { ReshuffleView } from "./ReshuffleView";
import { candidates } from "./score";
import { TierPicker } from "./TierPicker";
import "./governors.css";

type Tab = "planets" | "leaders" | "reshuffle";
const TABS: [Tab, string][] = [
  ["planets", "By planet"],
  ["leaders", "By leader"],
  ["reshuffle", "Reshuffle"],
];

function GovernorsMain({ playthroughId }: FeatureProps) {
  const data = useGovernorData(playthroughId);
  const prefs = useGovernorPrefs(data.strategic);
  const [tab, setTab] = useStoredState<Tab>("governorTab", "planets");
  const planets = data.planets?.planets ?? [];
  const leaders = data.leaders?.leaders ?? [];
  const { weigh, opts } = prefs;
  const pool = useMemo(() => candidates(leaders, opts), [leaders, opts]);
  const resources = useMemo(() => {
    const made = new Set<string>();
    for (const p of planets)
      for (const [k, v] of Object.entries(p.produces)) if (v > 0) made.add(k);
    return orderResources(made, [...data.strategic]);
  }, [planets, data.strategic]);
  const view = useMemo(() => {
    if (tab === "leaders")
      return { kind: tab, rows: leaderRows(planets, leaders, Object.keys(data.names), weigh) };
    if (tab === "reshuffle") return { kind: tab, result: reshuffle(planets, leaders, opts, weigh) };
    return { kind: "planets" as const, rows: pickRows(planets, leaders, pool, weigh) };
  }, [tab, planets, leaders, pool, opts, weigh, data.names]);

  if (data.loading) return null;
  if (!data.planets)
    return (
      <section className="setup">
        <h2>No planets yet</h2>
        <p>
          Import a save first: <b>Import latest save</b> in the sidebar.
        </p>
      </section>
    );
  const props = { planets, weigh: prefs.weigh, names: data.names };
  return (
    <section className="planets-page governors">
      <div className="page-head">
        <h2>
          Governors{" "}
          <span className="muted small">{data.leaders?.gameDate ?? data.planets.gameDate}</span>
        </h2>
      </div>
      {data.stale && (
        <p className="notice">
          Leaders and job output come from newer imports: <a href="#setup">Setup</a> → drop the
          Stellaris folder again if it asks, then click <b>All new</b> to re-read your saves.
        </p>
      )}
      <div className="controls">
        <div className="modes tabs" role="tablist" aria-label="Governor view">
          {TABS.map(([t, label]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? "on" : ""}
              onClick={() => setTab(t)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="quiet-label" title="Count leaders who'd leave a fleet or an army">
          <input
            type="checkbox"
            checked={opts.includeCommanders}
            onChange={(e) => prefs.setOpts({ ...opts, includeCommanders: e.target.checked })}
          />
          Admirals and generals
        </label>
        <label
          className="quiet-label"
          title="Count leaders in the recruitment pool (they cost unity to hire)"
        >
          <input
            type="checkbox"
            checked={opts.includePool}
            onChange={(e) => prefs.setOpts({ ...opts, includePool: e.target.checked })}
          />
          Leaders for hire
        </label>
      </div>
      <TierPicker
        resources={resources}
        tiers={prefs.tiers}
        strategic={data.strategic}
        names={data.names}
        setTier={prefs.setTier}
        reset={prefs.resetTiers}
      />
      {view.kind === "planets" && <PlanetPicks rows={view.rows} {...props} />}
      {view.kind === "leaders" && <LeaderList rows={view.rows} {...props} />}
      {view.kind === "reshuffle" && <ReshuffleView result={view.result} planets={planets} />}
      <p className="small muted below">
        Values are weighted output a month: what a leader's traits add to the base output of the
        planet's jobs, times your tier for each resource. Estimates: the save doesn't say what each
        job makes after other bonuses. Stability, crime, upkeep and build-speed traits aren't
        counted.
      </p>
    </section>
  );
}

export const governorsFeature: Feature = {
  id: "governors",
  label: "Governors",
  Main: GovernorsMain,
};
