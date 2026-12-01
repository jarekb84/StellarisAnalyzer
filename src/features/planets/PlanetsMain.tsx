// The planet overview: a line of totals, the planet list, then cues and the role balance.
import { useMemo, useState } from "react";
import type { FeatureProps } from "@/app/feature";
import { GameIcon } from "@/app/icons";
import { useStoredState } from "@/app/prefs";
import { AllocationView } from "./AllocationView";
import { ACTION_ICON, type PlanetAction, type PlanetRow } from "./actions";
import { RoleIcon } from "./cells";
import { type ColumnContext, type PlanetTab, TABS, tabColumns } from "./columns";
import { type PlanetData, useActions } from "./data";
import { GROUP_MODES, GROUP_ORDERS, type GroupMode, type GroupOrder } from "./grouping";
import { COMPARE_MODES, type CompareMode, compareWith } from "./history";
import type { OutputView } from "./metrics";
import { OUTPUT_VIEWS } from "./outputColumns";
import { PlanetTable, TrendContext } from "./PlanetTable";
import { planetPath } from "./path";
import { currentRole, RESEARCH_FIELDS, ROLES } from "./roles";
import { WorkforceView } from "./WorkforceView";

const int = (n: number) => Math.round(n).toLocaleString();

/** The three strategic resources every empire uses come first, in a fixed order. */
const CORE_SR = ["volatile_motes", "exotic_gases", "rare_crystals"];

function Stat({
  icon,
  label,
  value,
  sub,
}: {
  icon?: string;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <span className="stat" title={label}>
      {icon ? (
        <GameIcon id={icon} title={label} fallback={label} />
      ) : (
        <span className="muted">{label}</span>
      )}
      <b>{value}</b>
      {sub && <span className="muted small">{sub}</span>}
    </span>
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
            <th className="n" title="Monthly research across all planets, and its share">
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
                <td>
                  <span className="th-icon">
                    <RoleIcon role={role.id} />
                    {role.label}
                  </span>
                </td>
                <td className="n">{planned || ""}</td>
                <td className="n">{now || ""}</td>
                <td className="n">
                  {isField && (
                    <>
                      {int(out)}{" "}
                      <span className="muted small">{Math.round((out / total) * 100)}%</span>
                    </>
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
  const shown = all ? actions : actions.slice(0, 10);
  return (
    <div className="card cues">
      <h3>Cues {actions.length > 0 && <span className="muted small">({actions.length})</span>}</h3>
      {!actions.length && <p className="muted">Nothing needs attention.</p>}
      <ul>
        {shown.map((a) => (
          <li key={`${a.planetId}:${a.kind}`} className={`sev-${a.severity}`}>
            <GameIcon id={ACTION_ICON[a.kind]} fallback="•" />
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
  const { rows, current, snaps, names, strategic, plan } = data;
  const [tab, setTab] = useStoredState<PlanetTab>("planetTab", "overview");
  const [groupMode, setGroupMode] = useStoredState<GroupMode>("planetGroup", "none");
  const [groupOrder, setGroupOrder] = useStoredState<GroupOrder>("planetGroupOrder", "name");
  const [compareMode, setCompareMode] = useStoredState<CompareMode>("planetCompare", "1y");
  const [output, setOutput] = useStoredState<OutputView>("planetOutput", "made");
  const actions = useActions(rows);
  const byPlanet = useMemo(() => {
    const m = new Map<string, PlanetAction[]>();
    for (const a of actions) m.set(a.planetId, [...(m.get(a.planetId) ?? []), a]);
    return m;
  }, [actions]);
  const srKeys = useMemo(() => {
    const used = new Set(
      rows.flatMap((r) => [
        ...Object.keys(r.m.srDeposits),
        ...[...strategic].filter((k) => (r.p.produces[k] ?? 0) >= 0.05),
      ]),
    );
    return [...CORE_SR, ...[...used].filter((k) => !CORE_SR.includes(k)).sort()];
  }, [rows, strategic]);
  if (!current) return null;
  const compare = compareWith(snaps, current, compareMode);
  const open = (planetId: string) => go(planetPath(planetId));
  const ctx: ColumnContext = {
    playthroughId,
    rows,
    open,
    names,
    actions: byPlanet,
    srKeys,
    plan,
    output,
  };
  const sum = (f: (r: PlanetRow) => number) => rows.reduce((n, r) => n + f(r), 0);
  const before = compare?.planets.reduce((n, p) => n + p.pops, 0);
  const pops = sum((r) => r.p.pops);
  const stale = rows.some((r) => !r.p.zoneSlots) || !plan.zones.size;

  return (
    <section className="planets-page">
      <div className="page-head">
        <h2>
          Planets <span className="muted small">{current.gameDate}</span>
        </h2>
        <div className="stats">
          <Stat label="Colonies" value={String(rows.length)} />
          <Stat
            icon="GFX_text_pops"
            label="Pops"
            value={int(pops)}
            sub={before ? `${pops >= before ? "+" : ""}${int(pops - before)}` : undefined}
          />
          <Stat icon="GFX_text_job" label="Open jobs" value={int(sum((r) => r.m.openJobs))} />
          <Stat
            icon="GFX_text_job_unemployment"
            label="Idle pops"
            value={int(sum((r) => r.m.idle))}
          />
          <Stat label="Growth / month" value={`+${int(sum((r) => r.p.growth))}`} />
        </div>
      </div>
      {stale && (
        <p className="notice">
          Some numbers need newer game data: <a href="#setup">Setup</a> → drop the Stellaris folder
          again, then click <b>All new</b> to re-read your saves. Strategic resources, zones and
          building slots stay blank until then.
        </p>
      )}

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
        {tab === "output" && (
          <div className="modes output-views" role="radiogroup" aria-label="Output view">
            {OUTPUT_VIEWS.map(([v, label, title]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={output === v}
                title={title}
                className={output === v ? "on" : ""}
                onClick={() => setOutput(v)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {tab !== "allocation" && tab !== "workforce" && (
          <>
            <label className="quiet-label">
              Group
              <select
                className="quiet"
                value={groupMode}
                onChange={(e) => setGroupMode(e.target.value as GroupMode)}
              >
                {GROUP_MODES.map(([m, label]) => (
                  <option key={m} value={m}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {groupMode !== "none" && (
              <label
                className="quiet-label"
                title="How groups are ordered. Sorting by a column that adds up (pops, jobs) orders them by its totals instead."
              >
                Groups by
                <select
                  className="quiet"
                  value={groupOrder}
                  onChange={(e) => setGroupOrder(e.target.value as GroupOrder)}
                >
                  {GROUP_ORDERS.map(([o, label]) => (
                    <option key={o} value={o}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {tab !== "allocation" && (
          <label
            className="quiet-label"
            title={
              compare
                ? `Changes are measured against ${compare.gameDate}. ${snaps.length} imports since ${snaps[0]?.gameDate}.`
                : "Import more saves over time to see trends."
            }
          >
            Change vs
            <select
              className="quiet"
              value={compareMode}
              onChange={(e) => setCompareMode(e.target.value as CompareMode)}
            >
              {COMPARE_MODES.map(([m, label]) => (
                <option key={m} value={m}>
                  {label}
                </option>
              ))}
            </select>
            {compare && <span className="muted">{compare.gameDate}</span>}
          </label>
        )}
      </div>

      {tab === "workforce" ? (
        <WorkforceView snaps={snaps} current={current} compare={compare} rows={rows} open={open} />
      ) : tab === "allocation" ? (
        <AllocationView
          rows={rows}
          names={names}
          strategic={current.strategic}
          budget={current.budget}
          gameDate={current.gameDate}
        />
      ) : (
        <TrendContext.Provider value={{ snaps, compare, strategic }}>
          <PlanetTable
            rows={rows}
            columns={tabColumns(tab, ctx)}
            groupMode={groupMode}
            groupOrder={groupOrder}
          />
        </TrendContext.Provider>
      )}

      <div className="split below">
        <ActionsPanel actions={actions} open={open} />
        <Balance rows={rows} />
      </div>
    </section>
  );
}
