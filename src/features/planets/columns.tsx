import type { ActionKind, PlanetAction, PlanetRow } from "./actions";
import { adviseZones } from "./advice";
import { AlertsCell, int, PlanetCell, RoleCell, RoleIcon, SrCell } from "./cells";
import { TRENDS } from "./data";
import { sumOf } from "./grouping";
import { landColumns } from "./landColumns";
import type { OutputView } from "./metrics";
import { outputColumns } from "./outputColumns";
import { type Column, summed, trendValue } from "./PlanetTable";
import { PlanNotes, PlanSelect, SuggestionIcons, ZoneAdviceCell } from "./plan";
import { populationColumns } from "./populationColumns";
import { currentRole } from "./roles";
import { fillLevel, idleLevel, isRipe, openJobsLevel } from "./signals";
import { type PlanContext, suggestRoles } from "./suggest";

export type PlanetTab =
  | "overview"
  | "population"
  | "workforce"
  | "land"
  | "output"
  | "plan"
  | "allocation";
/** The tabs that are a planet list; Jobs & species is a tree, Allocation is charts. */
type ListTab = Exclude<PlanetTab, "allocation" | "workforce">;

export const TABS: [PlanetTab, string][] = [
  ["overview", "Overview"],
  ["population", "Population"],
  ["workforce", "Jobs & species"],
  ["land", "Land & resources"],
  ["output", "Output"],
  ["plan", "Plan"],
  ["allocation", "Allocation"],
];

export interface ColumnContext {
  playthroughId: string;
  rows: PlanetRow[];
  open: (planetId: string) => void;
  names: Record<string, string>;
  actions: Map<string, PlanetAction[]>;
  /** Strategic resources to give a column, in order. */
  srKeys: string[];
  plan: PlanContext;
  /** What the Output tab shows: production, consumption or net. */
  output: OutputView;
}

/** Columns more than one tab shows. */
export interface SharedColumns {
  planet: Column;
  pops: Column;
  maxPops: Column;
  fill: Column;
  growth: Column;
  idle: Column;
  free: Column;
  slots: Column;
  /** One per strategic resource. */
  sr: Column[];
}

/** Cues the overview already shows as columns; the alerts column leaves them out. */
const SHOWN_AS_COLUMNS: ActionKind[] = ["idle", "jobsFull", "target", "room", "plan"];

const blank = (n: number) => (Math.round(n) ? int(n) : null);
const amount = (n: number) => (n < 0.05 ? null : n >= 10 ? int(n) : n.toFixed(1));

export function tabColumns(tab: ListTab, ctx: ColumnContext): Column[] {
  const planet: Column = {
    key: "planet",
    label: "Planet",
    className: "pcol",
    render: (r) => <PlanetCell row={r} open={ctx.open} />,
    sort: (r) => r.p.name,
  };
  const pops: Column = {
    key: "pops",
    label: "Pops",
    icon: "GFX_text_pops",
    className: "n strong",
    render: trendValue(TRENDS.pops),
    sort: (r) => r.p.pops,
    ...summed((r) => r.p.pops),
    trend: TRENDS.pops,
  };
  const fill: Column = {
    key: "util",
    label: "Fill",
    icon: "GFX_text_housing",
    title:
      "Housing used ÷ housing (specialists and robots need half a housing, so pops can pass housing with room left). Growth is fastest around half: green at 40–60%, pale green at 30–70%, amber past 70%, red past 90%.",
    className: "n",
    render: (r) => (r.m.housingFill === null ? null : `${Math.round(r.m.housingFill * 100)}%`),
    sort: (r) => r.m.housingFill ?? -1,
    total: (rows) => {
      const housing = sumOf(rows, (r) => r.p.housing);
      return housing
        ? `${Math.round((sumOf(rows, (r) => r.p.housingUsed) / housing) * 100)}%`
        : null;
    },
    level: (r) => fillLevel(r.m.housingFill),
  };
  const maxPops: Column = {
    key: "maxPops",
    label: "≈ Max",
    title:
      "Estimated max colony size: the pops at which housing runs out, if new pops need housing like the ones there now (pops × housing ÷ housing used). The save doesn't record the game's colony capacity. Hover for the room left.",
    className: "n",
    render: (r) =>
      r.m.maxPops === null ? null : (
        <span title={`${int(Math.max(0, r.m.maxPops - r.p.pops))} pops of room`}>
          {int(r.m.maxPops)}
        </span>
      ),
    sort: (r) => r.m.maxPops ?? -1,
    ...summed((r) => r.m.maxPops ?? 0),
  };
  const growth: Column = {
    key: "growth",
    label: "Growth",
    title: "Change in pops last month (hover a value for its causes)",
    className: "n",
    render: (r) => (
      <span
        title={Object.entries(r.p.growthBy)
          .map(([k, v]) => `${k} ${v > 0 ? "+" : ""}${v}`)
          .join("\n")}
      >
        {trendValue(TRENDS.growth, true)(r)}
      </span>
    ),
    sort: (r) => r.p.growth,
    ...summed(
      (r) => r.p.growth,
      (n) => (Math.round(n) ? TRENDS.growth.format(n) : null),
    ),
    trend: TRENDS.growth,
  };
  const openJobs: Column = {
    key: "openJobs",
    label: "Open jobs",
    icon: "GFX_text_job",
    title: "Jobs nobody works. Under 200: build the next building or zone. Over 600: hold off.",
    className: "n",
    render: trendValue(TRENDS.openJobs),
    sort: (r) => r.m.openJobs,
    ...summed((r) => r.m.openJobs),
    trend: TRENDS.openJobs,
    level: (r) => openJobsLevel(r.m.openJobs),
  };
  const idle: Column = {
    key: "idle",
    label: "Idle",
    icon: "GFX_text_job_unemployment",
    title: "Civilians and unemployed: build jobs here or resettle them. Red from 200.",
    className: "n",
    render: trendValue(TRENDS.idle, true),
    sort: (r) => r.m.idle,
    ...summed((r) => r.m.idle),
    trend: TRENDS.idle,
    level: (r) => idleLevel(r.m.idle),
  };
  const free: Column = {
    key: "free",
    label: "Free districts",
    icon: "GFX_text_districtadd",
    iconOnly: true,
    title:
      "Free district slots, estimated: planet size plus deposits, minus what's built (capital, habitat and tech bonuses aren't in the save). Highlighted with few open jobs: room to grow.",
    className: "n",
    render: (r) => blank(r.m.freeDistricts),
    sort: (r) => r.m.freeDistricts,
    ...summed((r) => r.m.freeDistricts),
    level: (r) => (r.m.freeDistricts > 0 && isRipe(r.m) ? "act" : null),
  };
  const slots: Column = {
    key: "slots",
    label: "Open building slots",
    icon: "GFX_text_building",
    iconOnly: true,
    title:
      "Empty building slots in the zones built (3 per specialization zone). Highlighted with few open jobs.",
    className: "n",
    render: (r) => blank(r.m.openSlots),
    sort: (r) => r.m.openSlots,
    ...summed((r) => r.m.openSlots),
    level: (r) => (r.m.openSlots > 0 && isRipe(r.m) ? "act" : null),
  };
  const sr: Column[] = ctx.srKeys.map((key) => ({
    key: `sr:${key}`,
    label: ctx.names[key] ?? key,
    icon: `res:${key}`,
    iconOnly: true,
    title: `${ctx.names[key] ?? key}: output a month, a dot per deposit (hollow: not extracted)`,
    className: "n sr-col",
    render: (r) => <SrCell row={r} sr={key} name={ctx.names[key] ?? key} />,
    sort: (r) => (r.p.produces[key] ?? 0) + (r.m.srDeposits[key] ?? 0) / 100,
    ...summed((r) => r.p.produces[key] ?? 0, amount),
  }));
  const alerts = (skip: ActionKind[]): Column => ({
    key: "alerts",
    label: "Alerts",
    title: "Hover an icon for what needs doing",
    render: (r) => <AlertsCell list={ctx.actions.get(r.p.planetId)} skip={skip} />,
    sort: (r) => (ctx.actions.get(r.p.planetId) ?? []).filter((a) => !skip.includes(a.kind)).length,
  });

  const shared: SharedColumns = { planet, pops, maxPops, fill, growth, idle, free, slots, sr };
  switch (tab) {
    case "overview":
      return [
        planet,
        {
          key: "role",
          label: "Role",
          title: "The plan's role (dimmed: no plan, so what it's set up as). Amber: they differ.",
          render: (r) => <RoleCell row={r} />,
          sort: (r) => r.plan?.role || currentRole(r.p),
        },
        pops,
        fill,
        growth,
        openJobs,
        idle,
        free,
        slots,
        ...sr,
        alerts(SHOWN_AS_COLUMNS),
      ];
    case "population":
      return populationColumns(shared);
    case "land":
      return landColumns(shared, ctx.names, ctx.plan.zones);
    case "output":
      return [planet, ...outputColumns(ctx.rows, ctx.names, ctx.srKeys, ctx.output)];
    case "plan":
      return [
        planet,
        {
          key: "now",
          label: "Now",
          title: "What the designation sets it up as",
          render: (r) => (
            <RoleIcon role={currentRole(r.p)} title={`Set up as ${r.p.designationName}`} />
          ),
          sort: (r) => currentRole(r.p),
        },
        {
          key: "plan",
          label: "Plan",
          render: (r) => <PlanSelect row={r} playthroughId={ctx.playthroughId} />,
          sort: (r) => r.plan?.role ?? "",
        },
        {
          key: "suits",
          label: "Suits",
          title: "Roles its size, deposits and strategic resources favour. Hover for why.",
          render: (r) => <SuggestionIcons list={suggestRoles(r.p, r.m, ctx.plan)} />,
        },
        {
          key: "zones",
          label: "Zones to build",
          title:
            "Per district type, the specialization to pick. Outlined: change it; dimmed: already in place. Hover for why.",
          render: (r) => (
            <ZoneAdviceCell
              list={adviseZones(r.p, r.m, r.plan?.role, suggestRoles(r.p, r.m, ctx.plan), ctx.plan)}
              ctx={ctx.plan}
            />
          ),
        },
        {
          key: "notes",
          label: "Notes",
          render: (r) => <PlanNotes row={r} playthroughId={ctx.playthroughId} />,
        },
        ...sr,
      ];
  }
}
