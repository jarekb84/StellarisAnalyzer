// Column sets for the planet list's tabs: Overview, Population, Land & resources, Output, Plan.
// Overview carries what drives decisions (fill, open jobs, idle pops, room to build) and
// colours them only past the thresholds in signals.ts.
import { GameIcon } from "@/app/icons";
import type { ActionKind, PlanetAction, PlanetRow } from "./actions";
import { adviseZones } from "./advice";
import {
  AlertsCell,
  DistrictCount,
  int,
  PlanetCell,
  RoleCell,
  RoleIcon,
  SrCell,
  ZoneIcons,
} from "./cells";
import { TRENDS } from "./data";
import { sumOf } from "./grouping";
import { DISTRICT_FAMILIES, type DistrictFamily, type OutputView } from "./metrics";
import { outputColumns } from "./outputColumns";
import { type Column, summed, trendValue } from "./PlanetTable";
import { PlanNotes, PlanSelect, SuggestionIcons, ZoneAdviceCell } from "./plan";
import { currentRole } from "./roles";
import { fillLevel, idleLevel, isRipe, openJobsLevel } from "./signals";
import { FAMILY_NAME, type PlanContext, suggestRoles } from "./suggest";

export type PlanetTab = "overview" | "population" | "land" | "output" | "plan" | "allocation";
/** The tabs that are a planet list; Allocation is charts. */
type ListTab = Exclude<PlanetTab, "allocation">;

export const TABS: [PlanetTab, string][] = [
  ["overview", "Overview"],
  ["population", "Population"],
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

/** Cues the overview already shows as columns; the alerts column leaves them out. */
const SHOWN_AS_COLUMNS: ActionKind[] = ["idle", "jobsFull", "target", "room", "plan"];

const STRATA: [string, string][] = [
  ["ruler", "Ruler"],
  ["specialist", "Specialist"],
  ["worker", "Worker"],
];

const blank = (n: number) => (Math.round(n) ? int(n) : null);
const amount = (n: number) => (n < 0.05 ? null : n >= 10 ? int(n) : n.toFixed(1));

/** Districts of a family across planets: built, and the cap of the planets that have one. */
function familyTotal(rows: PlanetRow[], f: DistrictFamily) {
  const capped = rows.filter((r) => r.m.families[f].cap !== null);
  return {
    built: sumOf(rows, (r) => r.m.families[f].built),
    cap: capped.length ? sumOf(capped, (r) => r.m.families[f].cap ?? 0) : null,
  };
}

/** The species with the most pops across some planets, its share, and how many others. */
function MainSpecies({ rows }: { rows: PlanetRow[] }) {
  const by = new Map<string, number>();
  for (const r of rows)
    for (const g of r.p.groups) by.set(g.species, (by.get(g.species) ?? 0) + g.pops);
  const list = [...by].sort((a, b) => b[1] - a[1]);
  const pops = sumOf(rows, (r) => r.p.pops);
  const [top] = list;
  if (!top || !pops) return null;
  const tip = list.map(([s, n]) => `${s} ${int(n)}`).join("\n");
  return (
    <span title={tip}>
      {top[0]} <span className="muted">{Math.round((top[1] / pops) * 100)}%</span>
      {list.length > 1 && <span className="muted small"> +{list.length - 1}</span>}
    </span>
  );
}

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
      return [
        planet,
        pops,
        maxPops,
        fill,
        growth,
        ...STRATA.map(
          ([s, label]): Column => ({
            key: `open:${s}`,
            label: `Open ${label.toLowerCase()}`,
            className: "n",
            render: (r) => blank(r.m.openByStratum[s] ?? 0),
            sort: (r) => r.m.openByStratum[s] ?? 0,
            ...summed((r) => r.m.openByStratum[s] ?? 0),
          }),
        ),
        idle,
        {
          key: "idleRobots",
          label: "Idle robots",
          className: "n",
          render: (r) => blank(r.m.idleRobots),
          sort: (r) => r.m.idleRobots,
          ...summed((r) => r.m.idleRobots),
        },
        ...(["organic", "robot", "machine"] as const).map(
          (k): Column => ({
            key: `kind:${k}`,
            label: k[0]?.toUpperCase() + k.slice(1),
            className: "n",
            render: (r) => blank(r.m.byKind[k] ?? 0),
            sort: (r) => r.m.byKind[k] ?? 0,
            ...summed((r) => r.m.byKind[k] ?? 0),
          }),
        ),
        {
          key: "species",
          label: "Main species",
          className: "nowrap",
          render: (r) => <MainSpecies rows={[r]} />,
          total: (rows) => <MainSpecies rows={rows} />,
        },
      ];
    case "land":
      return [
        planet,
        ...DISTRICT_FAMILIES.map(
          (f): Column => ({
            key: `d:${f}`,
            label: FAMILY_NAME[f][0]?.toUpperCase() + FAMILY_NAME[f].slice(1),
            icon: `district:district_${f}`,
            title: `${FAMILY_NAME[f]} districts built, and the cap the deposits set`,
            className: "n",
            render: (r) => <DistrictCount {...r.m.families[f]} />,
            sort: (r) => r.m.families[f].built,
            sum: (r) => r.m.families[f].built,
            total: (rows) => <DistrictCount {...familyTotal(rows, f)} />,
          }),
        ),
        {
          key: "otherDistricts",
          label: "Other districts",
          render: (r) =>
            r.m.otherDistricts.length ? (
              <span className="chips">
                {r.m.otherDistricts.map((d) => (
                  <span key={d.type} className="dchip" title={d.name}>
                    <GameIcon id={`district:${d.type}`} title={d.name} fallback={d.name} />
                    <DistrictCount built={d.built} cap={d.cap} />
                  </span>
                ))}
              </span>
            ) : null,
        },
        free,
        slots,
        {
          key: "zones",
          label: "Zones",
          title: "Specializations in place (□: an empty slot)",
          render: (r) => <ZoneIcons slots={r.p.zoneSlots ?? []} zones={ctx.plan.zones} />,
        },
        ...sr,
        {
          key: "boosts",
          label: "Deposit bonuses",
          title: "Resources other deposits boost",
          render: (r) => {
            const keys = r.m.boosts.filter((b) => !r.m.srDeposits[b]);
            return keys.length ? (
              <span className="chips">
                {keys.map((k) => (
                  <GameIcon key={k} id={`res:${k}`} title={ctx.names[k] ?? k} fallback={k} />
                ))}
              </span>
            ) : null;
          },
        },
      ];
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
