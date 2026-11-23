// The Allocation tab's resource table, in the terms of the top bar's tooltip: per resource the
// empire's change a month, what's produced, consumed and traded on the market; a caret opens
// the tooltip's lines (Jobs, Starbases, Megastructures, …). Beside them, bars of what the
// planets make and use, split by group, on the same scale as Produced and Consumed, so the
// gap is what comes from (or goes to) everything that isn't a planet.
import { Fragment } from "react";
import { GameIcon } from "@/app/icons";
import { useStoredSet } from "@/app/prefs";
import { SortButton, type SortValue, sortRows, useSort } from "@/app/sort";
import type { ResourceLine, Slice } from "./allocation";
import { amount, pct, signed } from "./allocFormat";
import { colourStyle } from "./Donut";
import type { EmpireFlow } from "./empireFlow";

const blank = (n: number) => (Math.abs(n) >= 0.05 ? amount(n) : null);
const blankSigned = (n: number) => (Math.abs(n) >= 0.05 ? signed(n) : null);

/** A thin bar split by group, as wide as `width` (0–1) of the cell. */
function SplitBar({ list, width, name }: { list: Slice[]; width: number; name: string }) {
  if (!list.length) return null;
  return (
    <div className="split-bar" style={{ width: `${Math.max(width * 100, 1).toFixed(1)}%` }}>
      {list.map((s) => (
        <span
          key={s.key}
          style={{ ...colourStyle(s.colour), flexGrow: s.value }}
          title={`${s.label}: ${amount(s.value)} ${name} (${pct(s.share)} of the planets')`}
        />
      ))}
    </div>
  );
}

function NetCell({ line }: { line: ResourceLine }) {
  const f = line.empire;
  if (!f || (Math.abs(f.net) < 0.05 && !f.produced && !f.consumed)) return <td className="n" />;
  const cls = line.level === "short" ? "n lv lv-bad" : line.level === "thin" ? "n lv-warn" : "n";
  return (
    <td className={cls}>
      {signed(f.net)}
      {line.level && <span className="small level-word"> {line.level}</span>}
    </td>
  );
}

/** The tooltip's lines under a resource: what makes it, then what it's spent on. */
function FlowRows({ flow }: { flow: EmpireFlow }) {
  const row = (key: string, rel: string, name: string, at: 2 | 3, n: number) => (
    <tr key={key} className="sub">
      <td>
        <span className="flow-rel">{rel}</span> {name}
      </td>
      <td />
      <td className="n">{at === 2 ? amount(n) : null}</td>
      <td className="n">{at === 3 ? amount(n) : null}</td>
      <td />
      <td colSpan={2} />
    </tr>
  );
  return (
    <>
      {flow.producedBy.map((l) => row(`p:${l.line}`, "made by", l.name, 2, l.amount))}
      {flow.consumedBy.map((l) => row(`c:${l.line}`, "spent on", l.name, 3, l.amount))}
    </>
  );
}

function planetsTip(l: ResourceLine, name: string): string {
  const f = l.empire;
  if (!f) return `Planets make ${amount(l.made)} and use ${amount(l.used)} ${name} a month`;
  return `Planets make ${amount(l.made)} of the ${amount(f.produced)} ${name} produced, and use ${amount(l.used)} of the ${amount(f.consumed)} consumed. The rest is stations, starbases, ships, edicts and the like: open the row for the game's lines.`;
}

export function BalanceTable({
  lines,
  names,
  selected,
  select,
  lit,
  hover,
}: {
  lines: ResourceLine[];
  names: Record<string, string>;
  selected: string;
  select: (key: string) => void;
  /** Resources lit up with what's pointed at, and the hover handler. */
  lit: ReadonlySet<string>;
  hover: (key: string | null) => void;
}) {
  // No column picked: the game's resource order.
  const [sort, toggle] = useSort();
  const [open, setOpen] = useStoredSet("planetBudgetOpen");
  const by: Record<string, (l: ResourceLine) => SortValue> = {
    name: (l) => names[l.key] ?? l.key,
    net: (l) => l.empire?.net ?? 0,
    produced: (l) => l.empire?.produced ?? 0,
    consumed: (l) => l.empire?.consumed ?? 0,
    trades: (l) => l.empire?.trades ?? 0,
  };
  const head = (key: string, label: string, desc = true) => (
    <SortButton sort={sort} col={key} onSort={() => toggle(key, desc)}>
      {label}
    </SortButton>
  );
  const openable = lines.filter((l) => l.empire?.producedBy.length || l.empire?.consumedBy.length);
  const anyOpen = openable.some((l) => open.has(l.key));
  const flip = (key: string) => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };
  return (
    <table className="mini balance-table">
      <thead>
        <tr>
          <th>
            {head("name", "Resource", false)}
            {openable.length > 0 && (
              <button
                type="button"
                className="link small fold-all"
                onClick={() => setOpen(anyOpen ? [] : openable.map((l) => l.key))}
              >
                {anyOpen ? "Collapse all" : "Expand all"}
              </button>
            )}
          </th>
          <th
            className="n"
            title="The empire's change a month, as the top bar shows: produced − consumed + monthly trades, from the save's budget. Short: it falls every month. Thin: the surplus is under 5% of what goes out (consumed and sold)."
          >
            {head("net", "Net / month")}
          </th>
          <th
            className="n"
            title="Everything that makes it a month, as the top bar's tooltip counts it: jobs, buildings, stations, starbases, the base. Open a row for the lines."
          >
            {head("produced", "Produced")}
          </th>
          <th
            className="n"
            title="Everything that costs it a month: buildings, districts, ships, starbases, megastructures, edicts, pops. Open a row for the lines."
          >
            {head("consumed", "Consumed")}
          </th>
          <th className="n" title="Monthly trades on the market: bought minus sold (or paid away)">
            {head("trades", "Trades")}
          </th>
          <th title="What the planets make, split by group. On the same scale as Produced and Consumed: the shorter the bar, the more comes from elsewhere. Hover a part for the group.">
            Planets make
          </th>
          <th title="What the planets use, split by group: jobs' upkeep (a factory's minerals), buildings and pops">
            Planets use
          </th>
        </tr>
      </thead>
      <tbody>
        {sortRows(lines, sort ? by[sort.key] : undefined, sort).map((l) => {
          const name = names[l.key] ?? l.key;
          const f = l.empire;
          const top = Math.max(f?.produced ?? 0, f?.consumed ?? 0, l.made, l.used) || 1;
          const canOpen = openable.includes(l);
          const isOpen = canOpen && open.has(l.key);
          return (
            <Fragment key={l.key}>
              <tr
                className={l.key === selected ? "on" : lit.has(l.key) ? "lit" : undefined}
                onClick={() => select(l.key)}
                onMouseEnter={() => hover(l.key)}
                onMouseLeave={() => hover(null)}
                title="Click to chart it above and light up the groups that make most of it: the top maker, and any making a quarter or more"
              >
                <td>
                  <span className="th-icon">
                    {canOpen ? (
                      <button
                        type="button"
                        className="caret"
                        aria-expanded={isOpen}
                        aria-label={isOpen ? "Hide the lines" : "Show the lines"}
                        onClick={(e) => {
                          e.stopPropagation();
                          flip(l.key);
                        }}
                      >
                        {isOpen ? "▾" : "▸"}
                      </button>
                    ) : (
                      <span className="caret-space" />
                    )}
                    <GameIcon id={`res:${l.key}`} title={name} fallback={null} />
                    {name}
                  </span>
                </td>
                <NetCell line={l} />
                <td className="n">{f ? blank(f.produced) : null}</td>
                <td className="n">{f ? blank(f.consumed) : null}</td>
                <td className="n">{f ? blankSigned(f.trades) : null}</td>
                <td className="bars" title={planetsTip(l, name)}>
                  <SplitBar list={l.madeBy} width={l.made / top} name="made" />
                </td>
                <td className="bars" title={planetsTip(l, name)}>
                  <SplitBar list={l.usedBy} width={l.used / top} name="used" />
                </td>
              </tr>
              {isOpen && f && <FlowRows flow={f} />}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
