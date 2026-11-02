// One planet: plan, suggestions, cues, trends and the full breakdown behind the list's numbers.
import { useContext } from "react";
import type { PlanetAction, PlanetRow } from "./actions";
import { PlanNotes, PlanSelect } from "./columns";
import { metricsOf, TRENDS, type TrendDef } from "./data";
import { series } from "./history";
import { TrendContext } from "./PlanetTable";
import { currentRole, roleLabel } from "./roles";
import { Meter, Sparkline } from "./Sparkline";
import { suggestRoles } from "./suggest";

const int = (n: number) => Math.round(n).toLocaleString();

function TrendChart({ row, def }: { row: PlanetRow; def: TrendDef }) {
  const { snaps, strategic } = useContext(TrendContext);
  const points = series(snaps, row.p.planetId, (p) => def.get(p, metricsOf(p, strategic)));
  const now = def.get(row.p, row.m);
  return (
    <div className="trend-card">
      <div className="muted small">{def.label}</div>
      <div className="tile-value">{now === null ? "—" : def.format(now)}</div>
      {points.length > 1 ? (
        <Sparkline points={points} format={def.format} width={180} height={44} showRange />
      ) : (
        <div className="muted small">One import so far</div>
      )}
    </div>
  );
}

function Species({ row }: { row: PlanetRow }) {
  return (
    <table className="mini">
      <thead>
        <tr>
          <th>Species</th>
          <th>Stratum</th>
          <th className="n">Pops</th>
          <th className="n">Working</th>
          <th className="n">Idle</th>
          <th className="n">Habitability</th>
        </tr>
      </thead>
      <tbody>
        {row.p.groups.map((g) => (
          <tr key={`${g.speciesId}:${g.stratum}`}>
            <td>
              {g.species}
              {g.kind !== "organic" && !g.species.toLowerCase().includes(g.kind) && (
                <span className="muted small"> ({g.kind})</span>
              )}
            </td>
            <td>{g.stratumName}</td>
            <td className="n">{int(g.pops)}</td>
            <td className="n">{int(g.employed)}</td>
            <td className={`n ${g.idle ? "bad" : ""}`}>{int(g.idle)}</td>
            <td className="n">{Math.round(g.habitability * 100)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Jobs({ row }: { row: PlanetRow }) {
  return (
    <table className="mini">
      <thead>
        <tr>
          <th>Job</th>
          <th>Stratum</th>
          <th className="n">Filled</th>
          <th className="n">Of</th>
          <th className="n">Open</th>
        </tr>
      </thead>
      <tbody>
        {row.p.jobs.map((j) => (
          <tr key={j.type}>
            <td>{j.name}</td>
            <td className="muted">{j.stratum.charAt(0).toUpperCase() + j.stratum.slice(1)}</td>
            <td className="n">{int(j.filled)}</td>
            <td className="n">{int(j.max)}</td>
            <td className="n">
              {j.max > j.filled ? int(j.max - j.filled) : <span className="muted">0</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Counts({
  title,
  rows,
}: {
  title: string;
  rows: { type: string; name: string; count: number }[];
}) {
  return (
    <div>
      <h4>{title}</h4>
      {rows.length ? (
        <ul className="plain">
          {rows.map((r) => (
            <li key={r.type}>
              {r.name}
              {r.count > 1 && <span className="muted"> ×{r.count}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">None</p>
      )}
    </div>
  );
}

export function PlanetDetail({
  row,
  playthroughId,
  names,
  actions,
  back,
}: {
  row: PlanetRow;
  playthroughId: string;
  names: Record<string, string>;
  actions: PlanetAction[];
  back: () => void;
}) {
  const { p, m } = row;
  const suggestions = suggestRoles(p, m, names);
  const output = Object.keys(p.produces)
    .map((k) => ({ k, made: p.produces[k] ?? 0, net: p.net[k] ?? 0 }))
    .concat(
      Object.keys(p.net)
        .filter((k) => !(k in p.produces))
        .map((k) => ({ k, made: 0, net: p.net[k] ?? 0 })),
    )
    .sort((a, b) => b.net - a.net);

  return (
    <section className="planet-detail">
      <button type="button" className="link small" onClick={back}>
        ← All planets
      </button>
      <h2>
        {p.name}{" "}
        <span className="muted small">
          {p.className} · size {p.size}
        </span>
      </h2>
      <p className="facts">
        <span>{p.designationName}</span>
        <span>System {p.system}</span>
        <span>
          Sector {p.sector ?? "none"}
          {p.sectorCapital ? " (capital)" : ""}
          {p.sectorId && ` · sector governor ${p.sectorGovernor ?? "none"}`}
        </span>
        <span>Governor {p.governor ?? "none"}</span>
        <span>Colonized {p.colonizedOn || "?"}</span>
        <span>Automation {p.automation ? "on" : "off"}</span>
      </p>

      <div className="split">
        <div className="card">
          <h3>Plan</h3>
          <div className="row">
            <PlanSelect row={row} playthroughId={playthroughId} />
            <span className="muted small">Now: {roleLabel(currentRole(p))}</span>
          </div>
          <PlanNotes row={row} playthroughId={playthroughId} />
          <h4>Suits</h4>
          {suggestions.length ? (
            <ul className="suggestions">
              {suggestions.slice(0, 4).map((s) => (
                <li key={s.role}>
                  <span className={`chip fit-${s.fit}`}>{roleLabel(s.role)}</span>{" "}
                  <span className="muted small">{s.fit}</span>
                  <ul className="reasons">
                    {s.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No clear fit from size and deposits.</p>
          )}
        </div>
        <div className="card cues">
          <h3>Cues</h3>
          {actions.length ? (
            <ul>
              {actions.map((a) => (
                <li key={a.text} className={`sev-${a.severity}`}>
                  <span>{a.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing needs attention.</p>
          )}
          <h4>Housing</h4>
          <Meter fill={m.housingFill} title="Housing used ÷ housing" />{" "}
          <span className="muted small">
            {int(p.housingUsed)} of {int(p.housing)} · stability {Math.round(p.stability)} · crime{" "}
            {Math.round(p.crime)} · amenities {int(p.amenities - p.amenitiesUsed)} spare
          </span>
          <h4>Growth last month</h4>
          <p className="small">
            {Object.entries(p.growthBy)
              .map(([k, v]) => `${k} ${v > 0 ? "+" : ""}${v}`)
              .join(" · ") || "No change"}
          </p>
        </div>
      </div>

      <div className="trend-grid">
        {(
          [
            "pops",
            "growth",
            "openJobs",
            "idle",
            "housing",
            "stability",
            "jobs",
            "districts",
          ] as const
        ).map((k) => (
          <TrendChart key={k} row={row} def={TRENDS[k]} />
        ))}
      </div>

      <div className="split">
        <div className="card">
          <h3>Pops by species and stratum</h3>
          <Species row={row} />
        </div>
        <div className="card">
          <h3>
            Jobs{" "}
            <span className="muted small">
              {int(m.openJobs)} open of {int(m.jobs)}
            </span>
          </h3>
          <Jobs row={row} />
        </div>
      </div>

      <div className="card">
        <h3>Land</h3>
        <div className="columns">
          <div>
            <h4>Districts</h4>
            <ul className="plain">
              {p.districts.map((d) => (
                <li key={d.type}>
                  {d.name} <b>{d.built}</b>
                  {d.cap !== null && <span className="muted"> of {d.cap} the deposits allow</span>}
                </li>
              ))}
            </ul>
            <p className="muted small">
              {`About ${m.freeDistricts} free slot(s): planet size plus deposits, ~${p.maxDistricts}. Capital, habitat and tech bonuses aren't in the save.`}
            </p>
          </div>
          <Counts title="Zones" rows={p.zones} />
          <Counts title="Buildings" rows={p.buildings} />
          <div>
            <h4>Deposits</h4>
            <ul className="plain">
              {p.deposits.map((d) => (
                <li key={d.type} className={/blocker/.test(d.category) ? "muted" : ""}>
                  {d.name}
                  {d.count > 1 && ` ×${d.count}`}
                  {d.boosts.length > 0 && (
                    <span className="muted small">
                      {" "}
                      · {d.boosts.map((b) => names[b] ?? b).join(", ")}
                    </span>
                  )}
                  {/blocker/.test(d.category) && <span className="small"> (blocker)</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Output per month</h3>
        <table className="mini">
          <thead>
            <tr>
              <th>Resource</th>
              <th className="n">Produced</th>
              <th className="n">Net of upkeep</th>
            </tr>
          </thead>
          <tbody>
            {output.map((o) => (
              <tr key={o.k}>
                <td>{names[o.k] ?? o.k}</td>
                <td className="n">{o.made ? int(o.made) : <span className="muted">—</span>}</td>
                <td className={`n ${o.net < 0 ? "bad" : ""}`}>{int(o.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
