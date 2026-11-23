// The Allocation tab: how the planets are spent, for deciding what to designate next. Donuts
// show each group's share of the planets, the pops and one resource's making and using; a
// table gives the numbers; below, every resource's monthly balance for the whole empire beside
// which groups make and use it, so a shortfall and what feeds it read on one line.
import { useStoredState } from "@/app/prefs";
import { AllocLegend, type Measure } from "./AllocLegend";
import type { PlanetRow } from "./actions";
import { COLOUR_SLOTS, colourSlots, OTHER, resourceLines, slices } from "./allocation";
import { amount, int } from "./allocFormat";
import { BalanceTable } from "./BalanceTable";
import { Donut } from "./Donut";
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
}: {
  rows: PlanetRow[];
  names: Record<string, string>;
  strategic: readonly string[];
  budget: BudgetRow[] | undefined;
}) {
  const [mode, setMode] = useStoredState<AllocGroup>("planetAllocGroup", "designation");
  const [stored, setRes] = useStoredState<string>("planetAllocRes", "");
  const groups = groupRows(rows, mode);
  const slots = colourSlots(groups);
  const lines = resourceLines(groups, slots, budget, strategic);
  const res =
    lines.find((l) => l.key === stored)?.key ??
    lines.find((l) => l.level === "short")?.key ??
    lines[0]?.key ??
    "";
  const resName = names[res] ?? res;
  const made = (r: PlanetRow) => resourceFlow(r.p, res, "made");
  const used = (r: PlanetRow) => resourceFlow(r.p, res, "used");
  const measures: Measure[] = [
    ["Planets", () => 1, "planets", int],
    ["Pops", (r) => r.p.pops, "pops", int],
    [`${resName} made`, made, "a month", amount],
    [`${resName} used`, used, "a month", amount],
  ];
  const slotOf = (key: string) => {
    const s = slots.get(key) ?? OTHER;
    return s === OTHER ? COLOUR_SLOTS : s;
  };
  // The legend in colour order, then the groups folded into Other.
  const ordered = [...groups].sort((a, b) => slotOf(a.key) - slotOf(b.key));
  const totals = measures.map(([, f]) => sumOf(rows, f));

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
        {measures.map(([title, f, unit, format], i) => (
          <Donut
            key={title}
            title={title}
            slices={slices(groups, slots, f)}
            total={format(totals[i] ?? 0)}
            unit={unit}
            format={format}
          />
        ))}
        <AllocLegend
          groups={ordered}
          slots={slots}
          measures={measures}
          totals={totals}
          heading={GROUPS.find(([m]) => m === mode)?.[1] ?? ""}
        />
      </div>

      <h3>Resources</h3>
      {!budget && (
        <p className="notice">
          The empire's balance needs a newer import: click <b>All new</b> to re-read your saves.
        </p>
      )}
      <BalanceTable lines={lines} names={names} selected={res} select={setRes} />
    </div>
  );
}
