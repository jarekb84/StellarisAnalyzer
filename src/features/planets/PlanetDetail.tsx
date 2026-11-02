// One planet: output, plan and zone advice, cues, trends, and the breakdown behind the list.
import { useContext } from "react";
import { GameIcon } from "@/app/icons";
import { ACTION_ICON, LOW_CRIME, type PlanetAction, type PlanetRow } from "./actions";
import { adviseZones } from "./advice";
import { RoleIcon } from "./cells";
import { metricsOf, TRENDS, type TrendDef } from "./data";
import { series } from "./history";
import { TrendContext } from "./PlanetTable";
import { PlanNotes, PlanSelect } from "./plan";
import { currentRole, roleLabel } from "./roles";
import { Sparkline } from "./Sparkline";
import { utilizationLevel } from "./signals";
import { FAMILY_NAME, type PlanContext, suggestRoles } from "./suggest";
import type { ZoneSlotRow } from "./types";

const int = (n: number) => Math.round(n).toLocaleString();
const short = (n: number) =>
  Math.abs(n) >= 100 ? int(n) : n.toFixed(Math.abs(n) >= 10 ? 0 : 1).replace(/\.0$/, "");

function TrendChart({ row, def }: { row: PlanetRow; def: TrendDef }) {
  const { snaps, strategic } = useContext(TrendContext);
  const points = series(snaps, row.p.planetId, (p) => def.get(p, metricsOf(p, strategic)));
  const now = def.get(row.p, row.m);
  const values = points.map((p) => p.value);
  return (
    <div className="trend-card">
      <div className="muted small">{def.label}</div>
      <div className="tile-value">{now === null ? "" : def.format(now)}</div>
      {points.length > 1 ? (
        <>
          <Sparkline points={points} format={def.format} width={160} height={36} />
          <div className="muted small">
            {def.format(Math.min(...values))} – {def.format(Math.max(...values))}
          </div>
        </>
      ) : (
        <div className="muted small">One import so far</div>
      )}
    </div>
  );
}

/** Net output a month as the game shows it: icons grouped into surplus and deficit. */
function Output({ row, names }: { row: PlanetRow; names: Record<string, string> }) {
  const net = Object.entries(row.p.net).filter(([, v]) => Math.abs(v) >= 0.05);
  const group = (list: [string, number][]) =>
    list.map(([k, v]) => {
      const tip = `${names[k] ?? k}: ${v > 0 ? "+" : ""}${short(v)} a month (makes ${short(row.p.produces[k] ?? 0)})`;
      return (
        <span key={k} className="res" title={tip}>
          <GameIcon id={`res:${k}`} title={tip} fallback={names[k] ?? k} />
          {short(v)}
        </span>
      );
    });
  const surplus = net.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const deficit = net.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]);
  return (
    <div className="output">
      <span className="good-group">{group(surplus)}</span>
      {deficit.length > 0 && <span className="bad-group">{group(deficit)}</span>}
    </div>
  );
}

/** Zones in place, one line per kind, with their buildings and slots summed. */
function zoneTotals(slots: ZoneSlotRow[]) {
  const by = new Map<
    string,
    { zone: string; name: string; n: number; buildings: number; slots: number }
  >();
  for (const s of slots) {
    if (!s.zone || s.zone === "zone_default") continue;
    const z = by.get(s.zone) ?? { zone: s.zone, name: s.name, n: 0, buildings: 0, slots: 0 };
    z.n++;
    z.buildings += s.buildings;
    z.slots += s.slots;
    by.set(s.zone, z);
  }
  return [...by.values()];
}

/** Jobs that are a choice rather than a need: enforcers with little crime, soldiers. */
function flagJob(type: string, crime: number): string | null {
  if (/enforcer/.test(type) && crime < LOW_CRIME)
    return `Crime is ${Math.round(crime)}: fewer enforcers might do`;
  if (/soldier|warrior/.test(type))
    return "Soldiers add naval capacity; the pops could work elsewhere";
  return null;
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
            <td className="n">{g.employed ? int(g.employed) : ""}</td>
            <td className={`n ${g.idle ? "bad" : ""}`}>{g.idle ? int(g.idle) : ""}</td>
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
        {row.p.jobs.map((j) => {
          const flag = flagJob(j.type, row.p.crime);
          return (
            <tr key={j.type} className={flag ? "flagged" : undefined} title={flag ?? undefined}>
              <td>
                {j.name}
                {flag && <span className="flag-mark"> ●</span>}
              </td>
              <td className="muted">{j.stratum.charAt(0).toUpperCase() + j.stratum.slice(1)}</td>
              <td className="n">{int(j.filled)}</td>
              <td className="n">{int(j.max)}</td>
              <td className="n">{j.max > j.filled ? int(j.max - j.filled) : ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function PlanetDetail({
  row,
  playthroughId,
  plan,
  actions,
  back,
}: {
  row: PlanetRow;
  playthroughId: string;
  plan: PlanContext;
  actions: PlanetAction[];
  back: () => void;
}) {
  const { p, m } = row;
  const { names } = plan;
  const suggestions = suggestRoles(p, m, plan);
  const advice = adviseZones(p, m, row.plan?.role, suggestions, plan);
  const util = m.utilization;

  return (
    <section className="planet-detail">
      <button type="button" className="link small" onClick={back}>
        ← All planets
      </button>
      <h2>
        {p.name}{" "}
        <span className="muted small">
          {p.className} · size {p.size} · {p.designationName}
        </span>
      </h2>
      <p className="facts">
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
      <Output row={row} names={names} />

      <div className="split">
        <div className="card">
          <h3>Plan</h3>
          <div className="row">
            <PlanSelect row={row} playthroughId={playthroughId} />
            <span className="muted small">Now: {roleLabel(currentRole(p))}</span>
          </div>
          <PlanNotes row={row} playthroughId={playthroughId} />
          <h4>Zones to build</h4>
          {advice.length ? (
            <ul className="suggestions">
              {advice.map((a) => (
                <li key={a.family}>
                  <span className="th-icon">
                    <GameIcon id={plan.zones.get(a.zone)?.icon ?? ""} title={a.name} />
                    <b>{a.name}</b>
                    {a.count > 1 && ` ×${a.count}`}
                    <span className="muted small">
                      in {FAMILY_NAME[a.family]} districts
                      {a.done ? " · in place" : a.now.length ? ` · now ${a.now.join(", ")}` : ""}
                    </span>
                  </span>
                  <ul className="reasons">
                    <li>{a.reason}</li>
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Load the game data again in Setup to get zone advice.</p>
          )}
          <h4>Suits</h4>
          {suggestions.length ? (
            <ul className="suggestions">
              {suggestions.slice(0, 4).map((s) => (
                <li key={s.role}>
                  <span className="th-icon">
                    <RoleIcon role={s.role} />
                    {roleLabel(s.role)} <span className="muted small">{s.fit} fit</span>
                  </span>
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
                <li key={a.kind} className={`sev-${a.severity}`}>
                  <GameIcon id={ACTION_ICON[a.kind]} fallback="•" />
                  <span>{a.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing needs attention.</p>
          )}
          <h4>Colony</h4>
          <p className="small">
            <span className={`lv lv-${utilizationLevel(util) ?? "none"}`}>
              {util === null ? "" : `${Math.round(util * 100)}% full`}
            </span>{" "}
            <span className="muted">
              ({int(p.pops)} pops of {int(p.housing)} housing; {int(p.housingUsed)} housing used) ·
              stability {Math.round(p.stability)} · crime {Math.round(p.crime)} · amenities{" "}
              {int(p.amenities - p.amenitiesUsed)} spare
            </span>
          </p>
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
            "utilization",
            "growth",
            "openJobs",
            "idle",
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
                <li key={d.type} className="th-icon">
                  <GameIcon id={`district:${d.type}`} title={d.name} />
                  {d.name} <b>{d.built}</b>
                  {d.cap !== null && <span className="muted"> of {d.cap}</span>}
                </li>
              ))}
            </ul>
            <p className="muted small">
              {`About ${m.freeDistricts} free (estimate: size plus deposits, ~${p.maxDistricts}; capital, habitat and tech bonuses aren't in the save).`}
            </p>
          </div>
          <div>
            <h4>Zones</h4>
            <ul className="plain small">
              {zoneTotals(p.zoneSlots ?? []).map((z) => (
                <li key={z.zone} className="th-icon">
                  <GameIcon id={plan.zones.get(z.zone)?.icon ?? ""} title={z.name} />
                  {z.name}
                  {z.n > 1 && ` ×${z.n}`}{" "}
                  <span className="muted">
                    {z.buildings}/{z.slots} buildings
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Buildings</h4>
            <ul className="plain">
              {p.buildings.map((b) => (
                <li key={b.type}>
                  {b.name}
                  {b.count > 1 && <span className="muted"> ×{b.count}</span>}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Deposits</h4>
            <ul className="plain">
              {p.deposits.map((d) => (
                <li key={d.type} className={/blocker/.test(d.category) ? "muted" : ""}>
                  {d.boosts.map((b) => (
                    <GameIcon key={b} id={`res:${b}`} title={names[b] ?? b} />
                  ))}{" "}
                  {d.name}
                  {d.count > 1 && ` ×${d.count}`}
                  {/blocker/.test(d.category) && <span className="small"> (blocker)</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
