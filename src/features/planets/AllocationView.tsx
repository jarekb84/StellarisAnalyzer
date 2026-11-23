// The Allocation tab: how the planets are spent, for deciding what to designate next. Donuts
// show each group's share of the planets, the pops and one resource's making and using; a
// table gives the numbers; below, every resource's monthly balance for the whole empire beside
// which groups make and use it, so a shortfall and what feeds it read on one line.
import { GameIcon } from "@/app/icons";
import { useStoredState } from "@/app/prefs";
import type { PlanetRow } from "./actions";
import {
  COLOUR_SLOTS,
  colourSlots,
  type EmpireFlow,
  OTHER,
  type ResourceLine,
  resourceLines,
  type Slice,
  slices,
} from "./allocation";
import { Donut, slotClass } from "./Donut";
import { type GroupMode, groupRows, sumOf } from "./grouping";
import { resourceFlow } from "./metrics";
import type { BudgetRow } from "./types";

type AllocGroup = Exclude<GroupMode, "none">;

const GROUPS: [AllocGroup, string][] = [
  ["designation", "Designation"],
  ["plan", "Plan"],
  ["sector", "Sector"],
];

const int = (n: number) => Math.round(n).toLocaleString();
const amount = (n: number) =>
  Math.abs(n) >= 100 ? Math.round(n).toLocaleString() : n.toFixed(1).replace(/\.0$/, "");
const signed = (n: number) => (n > 0 ? `+${amount(n)}` : amount(n));
const pct = (n: number) => `${Math.round(n * 100)}%`;

function empireTip(name: string, f: EmpireFlow): string {
  const parts = f.parts
    .slice(0, 6)
    .map((p) => `  ${p.name} ${signed(p.amount)}`)
    .join("\n");
  return `${name}: ${signed(f.net)} a month (income ${amount(f.income)}, expenses ${amount(f.expenses)})\nBiggest parts:\n${parts}`;
}

/** A thin bar split by group, as wide as `width` (0–1) of the cell. */
function SplitBar({ list, width, name }: { list: Slice[]; width: number; name: string }) {
  if (!list.length) return null;
  return (
    <div className="split-bar" style={{ width: `${Math.max(width * 100, 1).toFixed(1)}%` }}>
      {list.map((s) => (
        <span
          key={s.key}
          className={slotClass(s.slot)}
          style={{ flexGrow: s.value }}
          title={`${s.label}: ${amount(s.value)} ${name} (${pct(s.share)})`}
        />
      ))}
    </div>
  );
}

function EmpireCell({ line, name }: { line: ResourceLine; name: string }) {
  const f = line.empire;
  if (!f) return <td className="n" />;
  if (Math.abs(f.net) < 0.05 && !f.income && !f.expenses) return <td className="n" />;
  const cls = line.level === "short" ? "n lv lv-bad" : line.level === "thin" ? "n lv-warn" : "n";
  return (
    <td className={cls} title={empireTip(name, f)}>
      {signed(f.net)}
      {line.level && <span className="small level-word"> {line.level}</span>}
    </td>
  );
}

function BalanceTable({
  lines,
  names,
  selected,
  select,
}: {
  lines: ResourceLine[];
  names: Record<string, string>;
  selected: string;
  select: (key: string) => void;
}) {
  return (
    <table className="mini balance-table">
      <thead>
        <tr>
          <th>Resource</th>
          <th
            className="n"
            title="The empire's change a month, as the top bar shows: this month's budget over planets, ships, starbases, edicts, deposits in space and market trades. Short: it falls every month. Thin: the surplus is under 5% of what's spent. Hover for the biggest parts."
          >
            Empire / month
          </th>
          <th
            className="n"
            title="What planets make and use a month, by each colony's own tally (the game updates it monthly, so it can trail the budget)"
          >
            Planets make
          </th>
          <th className="n">Planets use</th>
          <th title="Which groups make it. Both bars share a scale, so the longer one is the larger amount. Hover a part for the group.">
            Made by
          </th>
          <th title="Which groups use it: jobs' upkeep (a factory's minerals), buildings and pops">
            Used by
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => {
          const name = names[l.key] ?? l.key;
          const top = Math.max(l.made, l.used) || 1;
          return (
            <tr
              key={l.key}
              className={l.key === selected ? "on" : undefined}
              onClick={() => select(l.key)}
              title="Click to chart it above"
            >
              <td>
                <span className="th-icon">
                  <GameIcon id={`res:${l.key}`} title={name} fallback={null} />
                  {name}
                </span>
              </td>
              <EmpireCell line={l} name={name} />
              <td className="n">{l.made >= 0.05 ? amount(l.made) : null}</td>
              <td className="n">{l.used >= 0.05 ? amount(l.used) : null}</td>
              <td className="bars">
                <SplitBar list={l.madeBy} width={l.made / top} name="made" />
              </td>
              <td className="bars">
                <SplitBar list={l.usedBy} width={l.used / top} name="used" />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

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
  const measures: [string, (r: PlanetRow) => number, string, (n: number) => string][] = [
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
        <table className="mini alloc-legend">
          <thead>
            <tr>
              <th>{GROUPS.find(([m]) => m === mode)?.[1]}</th>
              {measures.map(([title]) => (
                <th key={title} className="n" colSpan={2}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered.map((g) => (
              <tr key={g.key}>
                <td>
                  <span className={`swatch ${slotClass(slots.get(g.key) ?? OTHER)}`} />
                  {g.label}
                </td>
                {measures.flatMap(([title, f, , format], i) => {
                  const v = sumOf(g.rows, f);
                  const share = v / (totals[i] || 1);
                  return [
                    <td key={title} className="n">
                      {v >= 0.05 ? format(v) : null}
                    </td>,
                    <td key={`${title}%`} className="n muted small">
                      {v >= 0.05 ? pct(share) : null}
                    </td>,
                  ];
                })}
              </tr>
            ))}
          </tbody>
        </table>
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
