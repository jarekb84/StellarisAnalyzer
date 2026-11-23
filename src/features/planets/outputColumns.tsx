// The Output tab: what each planet makes, uses and nets a month, one sortable column per
// resource, beside who governs it. Sorting made alloys finds the forge worlds a governor's
// bonus would help most; net shows where a side industry runs a deficit.
import { orderResources } from "@/domain/resources";
import type { PlanetRow } from "./actions";
import { type OutputView, resourceFlow } from "./metrics";
import { type Column, summed } from "./PlanetTable";

export const OUTPUT_VIEWS: [OutputView, string, string][] = [
  ["made", "Production", "What jobs and buildings make a month, before upkeep"],
  ["used", "Consumption", "Upkeep a month: what the planet's jobs, buildings and pops use"],
  ["net", "Net", "Production minus consumption. Red: the planet uses more than it makes"],
];

const amount = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString() : n.toFixed(1));

/** The planet's governor; without one, the sector governor's name, dimmed. */
function GovernorCell({ row }: { row: PlanetRow }) {
  const { p } = row;
  if (p.governor)
    return (
      <span
        className="nowrap"
        title={p.sectorCapital ? `Sector governor of ${p.sector}` : "Planet governor"}
      >
        {p.governor}
        {p.sectorCapital && <span className="flag"> ★</span>}
      </span>
    );
  if (!p.sectorGovernor) return null;
  return (
    <span
      className="nowrap dimmed"
      title="No planet governor: the sector governor's sector bonuses apply here"
    >
      {p.sectorGovernor}
    </span>
  );
}

/** Resources any planet has a flow of in this view, in the app's order (strategic ones last). */
function producedResources(
  rows: PlanetRow[],
  strategic: readonly string[],
  view: OutputView = "made",
): string[] {
  const keys = new Set<string>();
  for (const r of rows)
    for (const k of new Set([...Object.keys(r.p.produces), ...Object.keys(r.p.net)]))
      if (Math.abs(resourceFlow(r.p, k, view)) >= 0.05) keys.add(k);
  return orderResources(keys, strategic);
}

export function outputColumns(
  rows: PlanetRow[],
  names: Record<string, string>,
  strategic: readonly string[],
  view: OutputView,
): Column[] {
  const governor: Column = {
    key: "governor",
    label: "Governor",
    title:
      "Planet governor (★: also the sector governor). Dimmed: no planet governor, so the sector governor's.",
    render: (r) => <GovernorCell row={r} />,
    sort: (r) => r.p.governor ?? "",
  };
  const [, viewLabel, viewTitle] = OUTPUT_VIEWS.find(([v]) => v === view) ?? ["made", "", ""];
  const resources = producedResources(rows, strategic, view).map((key): Column => {
    const name = names[key] ?? key;
    return {
      key: `out:${key}`,
      label: name,
      icon: `res:${key}`,
      iconOnly: true,
      title: `${name}: ${viewLabel.toLowerCase()}. ${viewTitle}. Hover a value for all three.`,
      className: "n",
      render: (r) => {
        const v = resourceFlow(r.p, key, view);
        if (Math.abs(v) < 0.05) return null;
        const tip = OUTPUT_VIEWS.map(
          ([w, label]) => `${label} ${amount(resourceFlow(r.p, key, w))}`,
        ).join(" · ");
        return (
          <span title={tip} className={view === "net" && v < 0 ? "bad" : undefined}>
            {amount(v)}
          </span>
        );
      },
      sort: (r) => resourceFlow(r.p, key, view),
      ...summed(
        (r) => resourceFlow(r.p, key, view),
        (v) =>
          Math.abs(v) < 0.05 ? null : (
            <span className={view === "net" && v < 0 ? "bad" : undefined}>{amount(v)}</span>
          ),
      ),
    };
  });
  return [governor, ...resources];
}
