// The Planets tool: every colony from each imported save, with trends, cues, plans and suggestions.
import { useEffect, useMemo, useState } from "react";
import type { Feature, FeatureProps } from "@/app/feature";
import { useActions, usePlanetData } from "./data";
import { groupRows } from "./grouping";
import { PlanetDetail } from "./PlanetDetail";
import { PlanetsMain } from "./PlanetsMain";
import { TrendContext } from "./PlanetTable";
import { parsePlanetPath, planetPath } from "./path";
import "./planets.css";
import "./groups.css";
import "./allocation.css";
import "./panels.css";

function Empty() {
  return (
    <section className="setup">
      <h2>No planets yet</h2>
      <div className="card">
        <ol>
          <li>
            Choose your save games folder in <a href="#setup">Setup</a> (once), then click{" "}
            <b>Import latest save</b>. <b>All new</b> also reads every older save still on disk, so
            trends start with a few points.
          </li>
          <li>Every import keeps a snapshot of each colony, so trends build up as you play.</li>
          <li>Set autosaves to monthly or yearly in the game options and import now and then.</li>
        </ol>
      </div>
    </section>
  );
}

function PlanetsView(props: FeatureProps) {
  const data = usePlanetData(props.playthroughId);
  const view = parsePlanetPath(props.path);
  const actions = useActions(data.rows);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to top whenever the view changes
  useEffect(() => {
    document.querySelector(".content")?.scrollTo(0, 0);
  }, [props.path]);
  if (data.loading) return null;
  if (!data.current) return <Empty />;
  if (view.kind === "planet") {
    const row = data.rows.find((r) => r.p.planetId === view.id);
    if (row)
      return (
        <TrendContext.Provider
          value={{ snaps: data.snaps, compare: null, strategic: data.strategic }}
        >
          <PlanetDetail
            row={row}
            playthroughId={props.playthroughId}
            plan={data.plan}
            actions={actions.filter((a) => a.planetId === row.p.planetId)}
            back={() => props.go("")}
          />
        </TrendContext.Provider>
      );
  }
  return <PlanetsMain {...props} data={data} />;
}

function PlanetNav({ playthroughId, path, go }: FeatureProps) {
  const { rows } = usePlanetData(playthroughId);
  const actions = useActions(rows);
  const flagged = useMemo(
    () => new Set(actions.filter((a) => a.severity !== "info").map((a) => a.planetId)),
    [actions],
  );
  const groups = useMemo(() => groupRows(rows, "sector"), [rows]);
  const view = parsePlanetPath(path);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCollapsed(next);
  };
  return (
    <nav className="tree">
      <button
        type="button"
        className={`battle-item ${view.kind === "overview" ? "on" : ""}`}
        onClick={() => go("")}
      >
        <span className="sys">All planets</span>
        <span className="muted small">{rows.length}</span>
      </button>
      {groups.map((g) => (
        <div key={g.key} className="group">
          <div className="group-head">
            <button
              type="button"
              className="caret"
              onClick={() => toggle(g.key)}
              aria-label="Toggle"
            >
              {collapsed.has(g.key) ? "▸" : "▾"}
            </button>
            <button type="button" className="group-name" onClick={() => toggle(g.key)}>
              <span>{g.label}</span>
              <span className="muted small">{g.rows.length}</span>
            </button>
          </div>
          {!collapsed.has(g.key) && (
            <ul>
              {g.rows.map((r) => (
                <li key={r.p.planetId}>
                  <button
                    type="button"
                    className={`battle-item ${view.kind === "planet" && view.id === r.p.planetId ? "on" : ""}`}
                    onClick={() => go(planetPath(r.p.planetId))}
                  >
                    <span className="sys">
                      {flagged.has(r.p.planetId) && (
                        <span className="cue-dot" title="Has cues to act on" />
                      )}
                      {r.p.name}
                    </span>
                    <span className="muted small">{Math.round(r.p.pops).toLocaleString()}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}

export const planetsFeature: Feature = {
  id: "planets",
  label: "Planets",
  Nav: PlanetNav,
  Main: PlanetsView,
};
