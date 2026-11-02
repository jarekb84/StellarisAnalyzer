// Column sets for the planet list's tabs: Overview, Population, Land & resources, Plan.
import { useEffect, useState } from "react";
import { db } from "@/db/schema";
import type { PlanetAction, PlanetRow } from "./actions";
import { TRENDS } from "./data";
import { type Column, TrendCell } from "./PlanetTable";
import { currentRole, ROLES, roleLabel } from "./roles";
import { Meter } from "./Sparkline";
import { savePlan } from "./store";
import { type Suggestion, suggestRoles } from "./suggest";

export type PlanetTab = "overview" | "population" | "land" | "plan";

export const TABS: [PlanetTab, string][] = [
  ["overview", "Overview"],
  ["population", "Population"],
  ["land", "Land & resources"],
  ["plan", "Plan"],
];

export interface ColumnContext {
  playthroughId: string;
  open: (planetId: string) => void;
  names: Record<string, string>;
  actions: Map<string, PlanetAction[]>;
}

const int = (n: number) => Math.round(n).toLocaleString();
const STRATA: [string, string][] = [
  ["ruler", "Ruler"],
  ["specialist", "Spec."],
  ["worker", "Worker"],
];

function PlanetCell({ row, ctx }: { row: PlanetRow; ctx: ColumnContext }) {
  const { p } = row;
  return (
    <div className="planet-cell">
      <button type="button" className="link" onClick={() => ctx.open(p.planetId)}>
        {p.name}
      </button>
      {p.sectorCapital && (
        <span className="flag" title={`Capital of sector ${p.sector ?? ""}`}>
          ★
        </span>
      )}
      <div className="muted small" title={p.className}>
        {p.designationName} · size {p.size}
        {p.governor && <span title="Governor"> · ⚑ {p.governor}</span>}
      </div>
    </div>
  );
}

function Badges({ keys, names }: { keys: string[]; names: Record<string, string> }) {
  if (!keys.length) return <span className="muted">—</span>;
  return (
    <span className="badges">
      {keys.map((k) => (
        <span key={k} className={`badge res-${k}`}>
          {names[k] ?? k}
        </span>
      ))}
    </span>
  );
}

function ActionsCell({ list }: { list: PlanetAction[] | undefined }) {
  if (!list?.length) return <span className="muted">—</span>;
  const worst = list.some((a) => a.severity === "warn") ? "warn" : list[0]?.severity;
  return (
    <span className={`chip sev-${worst}`} title={list.map((a) => `• ${a.text}`).join("\n")}>
      {list.length}
    </span>
  );
}

function SuggestionChips({ list }: { list: Suggestion[] }) {
  if (!list.length) return <span className="muted">—</span>;
  return (
    <span className="badges">
      {list.slice(0, 3).map((s) => (
        <span key={s.role} className={`chip fit-${s.fit}`} title={s.reasons.join("\n")}>
          {roleLabel(s.role)}
        </span>
      ))}
    </span>
  );
}

export function PlanSelect({ row, playthroughId }: { row: PlanetRow; playthroughId: string }) {
  return (
    <select
      className="plan-select"
      value={row.plan?.role ?? ""}
      aria-label={`Plan for ${row.p.name}`}
      onChange={(e) => void savePlan(playthroughId, row.p.planetId, { role: e.target.value }, db)}
    >
      <option value="">No plan yet</option>
      {ROLES.filter((r) => r.plan).map((r) => (
        <option key={r.id} value={r.id}>
          {r.label}
        </option>
      ))}
    </select>
  );
}

export function PlanNotes({ row, playthroughId }: { row: PlanetRow; playthroughId: string }) {
  const saved = row.plan?.notes ?? "";
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  return (
    <input
      className="plan-notes"
      value={text}
      placeholder="Notes…"
      aria-label={`Notes for ${row.p.name}`}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== saved) void savePlan(playthroughId, row.p.planetId, { notes: text }, db);
      }}
    />
  );
}

export function tabColumns(tab: PlanetTab, ctx: ColumnContext): Column[] {
  const planet: Column = {
    key: "planet",
    label: "Planet",
    render: (r) => <PlanetCell row={r} ctx={ctx} />,
    sort: (r) => r.p.name,
  };
  const trend = (key: keyof typeof TRENDS, title?: string): Column => {
    const def = TRENDS[key];
    return {
      key,
      label: def.label,
      title,
      className: "n",
      render: (r) => <TrendCell row={r} def={def} />,
      sort: (r) => def.get(r.p, r.m) ?? -1,
    };
  };
  const housing: Column = {
    key: "housing",
    label: "Housing",
    title:
      "Housing used ÷ housing. Specialists and robots use half a housing each; pops being assimilated use none.",
    render: (r) => (
      <Meter
        fill={r.m.housingFill}
        title={`${int(r.p.housingUsed)} of ${int(r.p.housing)} housing used`}
      />
    ),
    sort: (r) => r.m.housingFill ?? -1,
  };

  switch (tab) {
    case "overview":
      return [
        planet,
        {
          key: "plan",
          label: "Plan",
          render: (r) => (r.plan?.role ? roleLabel(r.plan.role) : <span className="muted">—</span>),
        },
        trend("pops"),
        housing,
        trend("openJobs", "Jobs nobody works yet"),
        trend("idle", "Civilians and unemployed: pops with nothing to do"),
        trend("growth", "Change in pops last month"),
        trend("stability"),
        {
          key: "districts",
          label: "Districts",
          title:
            "Built, and roughly how many more fit (planet size plus deposits; capital, habitat and tech bonuses aren't in the save)",
          className: "n",
          render: (r) => `${r.m.builtDistricts} · ≈${r.m.freeDistricts} free`,
          sort: (r) => r.m.freeDistricts,
        },
        {
          key: "sr",
          label: "Strategic",
          render: (r) => <Badges keys={r.m.strategic} names={ctx.names} />,
        },
        {
          key: "actions",
          label: "Cues",
          className: "n",
          render: (r) => <ActionsCell list={ctx.actions.get(r.p.planetId)} />,
          sort: (r) => ctx.actions.get(r.p.planetId)?.length ?? 0,
        },
      ];
    case "population":
      return [
        planet,
        trend("pops"),
        housing,
        trend("growth"),
        {
          key: "growthBy",
          label: "Growth by cause",
          className: "compact",
          render: (r) =>
            Object.entries(r.p.growthBy)
              .map(([k, v]) => `${k} ${v > 0 ? "+" : ""}${v}`)
              .join(" · ") || <span className="muted">—</span>,
        },
        trend("openJobs"),
        {
          key: "openBy",
          label: "Open by stratum",
          className: "compact",
          render: (r) =>
            STRATA.filter(([s]) => r.m.openByStratum[s])
              .map(([s, label]) => `${label} ${int(r.m.openByStratum[s] ?? 0)}`)
              .join(" · ") || <span className="muted">—</span>,
        },
        trend("idle"),
        {
          key: "kinds",
          label: "Organic / robot / machine",
          className: "n",
          render: (r) =>
            ["organic", "robot", "machine"].map((k) => int(r.m.byKind[k] ?? 0)).join(" / "),
          sort: (r) => (r.m.byKind.robot ?? 0) + (r.m.byKind.machine ?? 0),
        },
        {
          key: "species",
          label: "Main species",
          render: (r) => {
            const by = new Map<string, number>();
            for (const g of r.p.groups) by.set(g.species, (by.get(g.species) ?? 0) + g.pops);
            return [...by]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([s, n]) => `${s} ${int(n)}`)
              .join(" · ");
          },
        },
      ];
    case "land":
      return [
        planet,
        {
          key: "districtList",
          label: "Districts (built / deposit cap)",
          render: (r) => (
            <span className="badges">
              {r.p.districts.map((d) => (
                <span key={d.type} className="chip plain" title={d.type}>
                  {d.name.replace(/ District$/, "")} {d.built}
                  {d.cap !== null ? `/${d.cap}` : ""}
                </span>
              ))}
            </span>
          ),
        },
        trend("districts"),
        {
          key: "free",
          label: "Free slots",
          title: "Estimated: planet size plus deposits, minus what's built",
          className: "n",
          render: (r) => `≈${r.m.freeDistricts}`,
          sort: (r) => r.m.freeDistricts,
        },
        {
          key: "zones",
          label: "Zones",
          render: (r) =>
            r.p.zones.map((z) => (z.count > 1 ? `${z.name} ×${z.count}` : z.name)).join(", ") || (
              <span className="muted">—</span>
            ),
        },
        {
          key: "sr",
          label: "Strategic",
          render: (r) => <Badges keys={r.m.strategic} names={ctx.names} />,
        },
        {
          key: "boosts",
          label: "Deposits boost",
          render: (r) => (
            <Badges keys={r.m.boosts.filter((b) => !r.m.strategic.includes(b))} names={ctx.names} />
          ),
        },
        {
          key: "net",
          label: "Main output (net / month)",
          render: (r) =>
            Object.entries(r.p.net)
              .filter(([, v]) => v > 0)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([k, v]) => `${ctx.names[k] ?? k} +${int(v)}`)
              .join(" · ") || <span className="muted">—</span>,
        },
      ];
    case "plan":
      return [
        planet,
        {
          key: "now",
          label: "Set up as",
          render: (r) => `${r.p.designationName} (${roleLabel(currentRole(r.p))})`,
          sort: (r) => currentRole(r.p),
        },
        {
          key: "plan",
          label: "Plan",
          render: (r) => <PlanSelect row={r} playthroughId={ctx.playthroughId} />,
          sort: (r) => r.plan?.role ?? "",
        },
        {
          key: "suggest",
          label: "Suits (hover for why)",
          render: (r) => <SuggestionChips list={suggestRoles(r.p, r.m, ctx.names)} />,
        },
        {
          key: "notes",
          label: "Notes",
          render: (r) => <PlanNotes row={r} playthroughId={ctx.playthroughId} />,
        },
      ];
  }
}
