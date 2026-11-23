// The Allocation tab's resource table: per resource, the empire's monthly balance beside what
// the planets make and use, and which groups do it.
import { GameIcon } from "@/app/icons";
import { SortButton, type SortValue, sortRows, useSort } from "@/app/sort";
import type { EmpireFlow, ResourceLine, Slice } from "./allocation";
import { amount, pct, signed } from "./allocFormat";
import { colourStyle } from "./Donut";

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
          style={{ ...colourStyle(s.colour), flexGrow: s.value }}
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
  const by: Record<string, (l: ResourceLine) => SortValue> = {
    name: (l) => names[l.key] ?? l.key,
    net: (l) => l.empire?.net ?? 0,
    made: (l) => l.made,
    used: (l) => l.used,
  };
  const head = (key: string, label: string, desc = true) => (
    <SortButton sort={sort} col={key} onSort={() => toggle(key, desc)}>
      {label}
    </SortButton>
  );
  return (
    <table className="mini balance-table">
      <thead>
        <tr>
          <th>{head("name", "Resource", false)}</th>
          <th
            className="n"
            title="The empire's change a month, as the top bar shows: this month's budget over planets, ships, starbases, edicts, deposits in space and market trades. Short: it falls every month. Thin: the surplus is under 5% of what's spent. Hover for the biggest parts."
          >
            {head("net", "Empire / month")}
          </th>
          <th
            className="n"
            title="What planets make and use a month, by each colony's own tally (the game updates it monthly, so it can trail the budget)"
          >
            {head("made", "Planets make")}
          </th>
          <th className="n">{head("used", "Planets use")}</th>
          <th title="Which groups make it. Both bars share a scale, so the longer one is the larger amount. Hover a part for the group.">
            Made by
          </th>
          <th title="Which groups use it: jobs' upkeep (a factory's minerals), buildings and pops">
            Used by
          </th>
        </tr>
      </thead>
      <tbody>
        {sortRows(lines, sort ? by[sort.key] : undefined, sort).map((l) => {
          const name = names[l.key] ?? l.key;
          const top = Math.max(l.made, l.used) || 1;
          return (
            <tr
              key={l.key}
              className={l.key === selected ? "on" : lit.has(l.key) ? "lit" : undefined}
              onClick={() => select(l.key)}
              onMouseEnter={() => hover(l.key)}
              onMouseLeave={() => hover(null)}
              title="Click to chart it above and light up the groups that make most of it: the top maker, and any making a quarter or more"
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
