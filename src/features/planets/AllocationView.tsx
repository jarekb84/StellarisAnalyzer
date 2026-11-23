// The Allocation tab: how the planets are spent, for deciding what to designate next. Donuts
// show each group's share of the planets, the pops and one resource's making and using; a
// table gives the numbers; below, every resource's monthly balance for the whole empire beside
// which groups make and use it, so a shortfall and what feeds it read on one line.
import { useState } from "react";
import { useIconColours } from "@/app/icons";
import { useStoredState } from "@/app/prefs";
import { sortRows, useSort } from "@/app/sort";
import { AllocLegend, legendSortValue, type Measure } from "./AllocLegend";
import type { PlanetRow } from "./actions";
import { type Focus, linked, resourceLines, slices } from "./allocation";
import { amount, int } from "./allocFormat";
import { BalanceTable } from "./BalanceTable";
import { Donut } from "./Donut";
import { groupColours } from "./groupColours";
import { type GroupMode, groupRows, sumOf } from "./grouping";
import { resourceFlow } from "./metrics";
import type { BudgetRow } from "./types";

type AllocGroup = Exclude<GroupMode, "none">;

const GROUPS: [AllocGroup, string][] = [
  ["designation", "Designation"],
  ["plan", "Plan"],
  ["sector", "Sector"],
];

export function AllocationView({
  rows,
  names,
  strategic,
  budget,
  gameDate,
}: {
  rows: PlanetRow[];
  names: Record<string, string>;
  strategic: readonly string[];
  budget: BudgetRow[] | undefined;
  gameDate: string;
}) {
  const [mode, setMode] = useStoredState<AllocGroup>("planetAllocGroup", "designation");
  const [stored, setRes] = useStoredState<string>("planetAllocRes", "");
  const groups = groupRows(rows, mode);
  const iconColours = useIconColours();
  // Sectors aren't about one resource, so they keep the palette.
  const colours = groupColours(
    groups,
    mode === "sector" ? null : (key) => iconColours.get(`res:${key}`),
    strategic,
  );
  const lines = resourceLines(groups, colours, budget, strategic);
  const res =
    lines.find((l) => l.key === stored)?.key ??
    lines.find((l) => l.level === "short")?.key ??
    lines[0]?.key ??
    "";
  const resName = names[res] ?? res;
  const made = (r: PlanetRow) => resourceFlow(r.p, res, "made");
  const used = (r: PlanetRow) => resourceFlow(r.p, res, "used");
  const measures: Measure[] = [
    { key: "planets", title: "Planets", value: () => 1, unit: "planets", format: int },
    { key: "pops", title: "Pops", value: (r) => r.p.pops, unit: "pops", format: int },
    { key: "made", title: `${resName} made`, value: made, unit: "a month", format: amount },
    { key: "used", title: `${resName} used`, value: used, unit: "a month", format: amount },
  ];
  const [legendSort, sortLegend] = useSort({ key: "name", desc: false });
  // The legend's order is the donuts' order too, so a group sits in the same place in each.
  const ordered = sortRows(groups, legendSortValue(measures, legendSort?.key ?? ""), legendSort);
  const totals = measures.map((m) => sumOf(rows, m.value));

  // Pointing at a group lights up what it makes most of, and pointing at a resource lights up
  // who makes most of it. A click pins a group; the picked resource holds otherwise.
  const [hover, setHover] = useState<Focus | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const focus: Focus = hover ?? { kind: pinned ? "group" : "resource", key: pinned ?? res };
  const lit = linked(lines, focus);
  const hoverGroup = (key: string | null) => setHover(key ? { kind: "group", key } : null);
  const pick = (key: string) => setPinned((p) => (p === key ? null : key));
  const links = { lit: hover || pinned ? lit.groups : null, hover: hoverGroup, pick };

  return (
    <div className="alloc">
      <div className="controls">
        <span className="quiet-label">Group by</span>
        <div className="modes" role="radiogroup" aria-label="Group by">
          {GROUPS.map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={mode === m ? "on" : ""}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="quiet-label">
          Resource
          <select className="quiet" value={res} onChange={(e) => setRes(e.target.value)}>
            {lines.map((l) => (
              <option key={l.key} value={l.key}>
                {names[l.key] ?? l.key}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="alloc-charts">
        <div className="donuts">
          {measures.map((m, i) => (
            <Donut
              key={m.key}
              title={m.title}
              slices={slices(ordered, colours, m.value)}
              total={m.format(totals[i] ?? 0)}
              unit={m.unit}
              format={m.format}
              links={links}
            />
          ))}
        </div>
        <AllocLegend
          groups={ordered}
          colours={colours}
          names={names}
          measures={measures}
          totals={totals}
          heading={GROUPS.find(([m]) => m === mode)?.[1] ?? ""}
          sort={legendSort}
          onSort={sortLegend}
          lit={lit.groups}
          pinned={pinned}
          hover={hoverGroup}
          pick={pick}
        />
      </div>

      <h3>Resources</h3>
      {(!budget || budget.some((b) => !b.line)) && (
        <p className="notice">
          The empire's balance by the top bar's lines needs a newer import: click <b>All new</b> to
          re-read your saves.
        </p>
      )}
      {budget && gameDate.endsWith(".01") && (
        <p className="muted small">
          Saved on the 1st of the month, as every autosave is: the game recounts the month's budget
          in its first days, so these can differ from the top bar. A save from later in the month
          matches it line for line.
        </p>
      )}
      <BalanceTable
        lines={lines}
        names={names}
        selected={res}
        select={(key) => {
          setRes(key);
          setPinned(null);
        }}
        lit={lit.resources}
        hover={(key) => setHover(key ? { kind: "resource", key } : null)}
      />
    </div>
  );
}
