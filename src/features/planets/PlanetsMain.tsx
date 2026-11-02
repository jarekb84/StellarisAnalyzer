// The planet overview: headline numbers, research and role balance, cues, and the planet list.
import { useMemo, useState } from "react";
import type { FeatureProps } from "@/app/feature";
import { useStoredState } from "@/app/prefs";
import type { PlanetAction, PlanetRow } from "./actions";
import { type ColumnContext, type PlanetTab, TABS, tabColumns } from "./columns";
import { type PlanetData, useActions } from "./data";
import { COMPARE_MODES, type CompareMode, compareWith } from "./history";
import { GROUP_MODES, type GroupMode, PlanetTable, TrendContext } from "./PlanetTable";
import { planetPath } from "./path";
import { currentRole, RESEARCH_FIELDS, ROLES } from "./roles";

const int = (n: number) => Math.round(n).toLocaleString();

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="tile">
      <div className="muted small">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}

function Balance({ rows }: { rows: PlanetRow[] }) {
  const output = RESEARCH_FIELDS.map((f) =>
    rows.reduce((n, r) => n + (r.p.produces[`${f}_research`] ?? 0), 0),
  );
  const total = output.reduce((a, b) => a + b, 0) || 1;
  const count = (f: (r: PlanetRow) => string | undefined, role: string) =>
    rows.filter((r) => f(r) === role).length;
  const roles = ROLES.filter((r) => r.plan);
  return (
    <div className="card balance">
      <h3>Balance</h3>
      <table className="mini">
        <thead>
          <tr>
            <th>Role</th>
            <th className="n" title="Planets whose plan is this role">
              Planned
            </th>
            <th className="n" title="Planets whose designation is this role now">
              Set up
            </th>
            <th className="n" title="Monthly output across all planets, and its share">
              Output
            </th>
          </tr>
        </thead>
        <tbody>
          {roles.map((role, i) => {
            const planned = count((r) => r.plan?.role, role.id);
            const now = count((r) => currentRole(r.p), role.id);
            const isField = i < RESEARCH_FIELDS.length;
            if (!planned && !now && !isField) return null;
            const out = isField ? (output[i] ?? 0) : 0;
            return (
              <tr key={role.id}>
                <td>{role.label}</td>
                <td className="n">{planned || <span className="muted">0</span>}</td>
                <td className="n">{now || <span className="muted">0</span>}</td>
                <td className="n">
                  {isField ? (
                    <>
                      {int(out)}{" "}
                      <span className="muted small">{Math.round((out / total) * 100)}%</span>
                    </>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small">
        A research world counts under the field it produces most. Plans are set on the Plan tab.
      </p>
    </div>
  );
}

function ActionsPanel({ actions, open }: { actions: PlanetAction[]; open: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? actions : actions.slice(0, 8);
  const label = { warn: "Warning", act: "Act", info: "Note" } as const;
  const icon = { warn: "⚠", act: "▶", info: "ℹ" } as const;
  return (
    <div className="card cues">
      <h3>Cues {actions.length > 0 && <span className="muted small">({actions.length})</span>}</h3>
      {!actions.length && <p className="muted">Nothing needs attention.</p>}
      <ul>
        {shown.map((a) => (
          <li key={`${a.planetId}:${a.text}`} className={`sev-${a.severity}`}>
            <span className="sev">
              {icon[a.severity]} {label[a.severity]}
            </span>
            <button type="button" className="link" onClick={() => open(a.planetId)}>
              {a.planet}
            </button>
            <span>{a.text}</span>
          </li>
        ))}
      </ul>
      {actions.length > shown.length && (
        <button type="button" className="link small" onClick={() => setAll(true)}>
          Show all {actions.length}
        </button>
      )}
    </div>
  );
}

export function PlanetsMain({ playthroughId, go, data }: FeatureProps & { data: PlanetData }) {
  const { rows, current, snaps, names, strategic } = data;
  const [tab, setTab] = useStoredState<PlanetTab>("planetTab", "overview");
  const [groupMode, setGroupMode] = useStoredState<GroupMode>("planetGroup", "sector");
  const [compareMode, setCompareMode] = useStoredState<CompareMode>("planetCompare", "1y");
  const actions = useActions(rows);
  const byPlanet = useMemo(() => {
    const m = new Map<string, PlanetAction[]>();
    for (const a of actions) m.set(a.planetId, [...(m.get(a.planetId) ?? []), a]);
    return m;
  }, [actions]);
  if (!current) return null;
  const compare = compareWith(snaps, current, compareMode);
  const open = (planetId: string) => go(planetPath(planetId));
  const ctx: ColumnContext = { playthroughId, open, names, actions: byPlanet };
  const sum = (f: (r: PlanetRow) => number) => rows.reduce((n, r) => n + f(r), 0);
  const before = compare?.planets.reduce((n, p) => n + p.pops, 0);
  const pops = sum((r) => r.p.pops);

  return (
    <section className="planets-page">
      <h2>
        Planets <span className="muted small">{current.gameDate}</span>
      </h2>
      {!current.strategic.length && (
        <p className="notice">
          Deposits, district caps and strategic resources need the game data loaded again:{" "}
          <a href="#setup">Setup</a> → drop the Stellaris folder, then import a save.
        </p>
      )}
      <div className="tiles">
        <Tile label="Colonies" value={String(rows.length)} />
        <Tile
          label="Pops"
          value={int(pops)}
          sub={
            before
              ? `${pops >= before ? "+" : ""}${int(pops - before)} since ${compare?.gameDate}`
              : undefined
          }
        />
        <Tile label="Open jobs" value={int(sum((r) => r.m.openJobs))} />
        <Tile label="Idle pops" value={int(sum((r) => r.m.idle))} />
        <Tile label="Growth last month" value={int(sum((r) => r.p.growth))} />
      </div>
      <div className="split">
        <ActionsPanel actions={actions} open={open} />
        <Balance rows={rows} />
      </div>

      <div className="controls">
        <div className="modes tabs" role="tablist" aria-label="Planet view">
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
        <label className="small">
          Group by{" "}
          <select value={groupMode} onChange={(e) => setGroupMode(e.target.value as GroupMode)}>
            {GROUP_MODES.map(([m, label]) => (
              <option key={m} value={m}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="small" title="What the ▲▼ changes are measured against">
          Compare with{" "}
          <select
            value={compareMode}
            onChange={(e) => setCompareMode(e.target.value as CompareMode)}
          >
            {COMPARE_MODES.map(([m, label]) => (
              <option key={m} value={m}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <span className="muted small">
          {compare
            ? `▲▼ vs ${compare.gameDate} · ${snaps.length} imports since ${snaps[0]?.gameDate}`
            : "Import more saves over time to see trends."}
        </span>
      </div>

      <TrendContext.Provider value={{ snaps, compare, strategic }}>
        <PlanetTable rows={rows} columns={tabColumns(tab, ctx)} groupMode={groupMode} />
      </TrendContext.Provider>
      <p className="muted small">
        {rows.filter((r) => r.plan?.role).length} of {rows.length} planets have a plan.
      </p>
    </section>
  );
}
