// The Jobs & species tab: pops and jobs as rows of jobs, species or planets, each opening onto
// the other two in the order picked ("Species ▸ planet ▸ job" or "Species ▸ job ▸ planet").
// Every row shows its pops (with change and trend), its share of the rows beside it, jobs, open
// jobs, idle pops, job efficiency, and its biggest part along the dimensions it doesn't name.
import { Fragment, type ReactNode, useMemo, useState } from "react";
import { GameIcon } from "@/app/icons";
import { useStoredState } from "@/app/prefs";
import { Segmented } from "@/app/Segmented";
import { SortButton, type SortValue, sortRows, useSort } from "@/app/sort";
import { CellBar, ExpandAll, TreeCell, useExpansion } from "@/app/tree";
import type { PlanetRow } from "./actions";
import { Delta, Sparkline } from "./Sparkline";
import type { PlanetSnapshot } from "./types";
import {
  type Dim,
  indexOf,
  type Level,
  type PivotNode,
  pivotTree,
  popsSeries,
  type Slice,
  traitFit,
  type WorkIndex,
} from "./workforce";
import {
  DIM_NAME,
  MainCell,
  NodeLabel,
  nodeText,
  SpeciesContext,
  TraitCell,
} from "./workforceCells";
import "./workforce.css";

const ROWS: [Dim, string, string][] = [
  ["job", "Jobs", "A row per job across the empire: how many work it, where, and who"],
  ["species", "Species", "A row per species: where it lives and what it works"],
  ["planet", "Planets", "A row per planet: its jobs and its species"],
];

/** What a row opens onto, per kind of row: [id, label, tooltip, the levels below]. */
const THEN: Record<Dim, [string, string, string, Level[]][]> = {
  job: [
    [
      "planet",
      "Planet ▸ species",
      "Each job's planets, then who works it there",
      [["planet"], ["species"]],
    ],
    [
      "species",
      "Species ▸ planet",
      "Each job's species, then where they work it",
      [["species"], ["planet"]],
    ],
  ],
  species: [
    [
      "planet",
      "Planet ▸ job",
      "Where the species lives, then what it works there",
      [["planet"], ["job"]],
    ],
    ["job", "Job ▸ planet", "What the species works, then where", [["job"], ["planet"]]],
  ],
  planet: [
    [
      "both",
      "Jobs and species",
      "Each planet's jobs and its species, as two lists",
      [["job", "species"]],
    ],
    ["job", "Job ▸ species", "Each planet's jobs, then who works them", [["job"], ["species"]]],
    [
      "species",
      "Species ▸ job",
      "Each planet's species, then what they work",
      [["species"], ["job"]],
    ],
  ],
};

const int = (n: number | null | undefined) => (n ? Math.round(n).toLocaleString() : null);
const share = (x: number) => (x < 0.005 ? "<1%" : `${Math.round(x * 100)}%`);

/** The first column's heading: the levels, top first. */
function heading(rows: Dim, levels: Level[]): string {
  const parts = [
    DIM_NAME[rows][0],
    ...levels.map((l) => l.map((d) => DIM_NAME[d][1].toLowerCase()).join(" and ")),
  ];
  return parts.join(" ▸ ");
}

interface Col {
  key: string;
  label: string;
  icon?: string;
  title: string;
  /** Sort key, from a row's slice. */
  sort: (s: Slice) => SortValue;
  cell: (s: Slice) => ReactNode;
}

const COLS: Col[] = [
  {
    key: "jobs",
    label: "Jobs",
    icon: "GFX_text_job",
    title:
      "Jobs, in the planet view's units (a building's jobs come in hundreds). Not split by species.",
    sort: (s) => s.jobs ?? -1,
    cell: (s) => int(s.jobs),
  },
  {
    key: "open",
    label: "Open",
    title: "Jobs nobody works yet. Not split by species.",
    sort: (s) => (s.jobs === null ? -1 : s.jobs - (s.filled ?? 0)),
    cell: (s) => (s.jobs === null ? null : int(Math.max(0, s.jobs - (s.filled ?? 0)))),
  },
  {
    key: "idle",
    label: "Idle",
    icon: "GFX_text_job_unemployment",
    title: "Pops with no real job (civilians, unemployed). Blank in a row that names a job.",
    sort: (s) => s.idle ?? -1,
    cell: (s) => int(s.idle),
  },
  {
    key: "eff",
    label: "Efficiency",
    title:
      "Job efficiency: bonus workforce ÷ workforce. +50% means 100 workers make what 150 would (species traits, buildings, technologies, edicts). Recorded per job, so not split by species.",
    sort: (s) => (s.filled ? (s.bonus ?? 0) / s.filled : -1),
    cell: (s) => (s.filled && s.bonus ? `+${Math.round((s.bonus / s.filled) * 100)}%` : null),
  },
];

export function WorkforceView({
  snaps,
  current,
  compare,
  rows,
  open,
}: {
  snaps: PlanetSnapshot[];
  current: PlanetSnapshot;
  compare: PlanetSnapshot | null;
  rows: PlanetRow[];
  open: (planetId: string) => void;
}) {
  const [by, setBy] = useStoredState<Dim>("workRows", "job");
  // Each kind of row remembers its own order.
  const thenBy: Record<Dim, [string, (v: string) => void]> = {
    job: useStoredState<string>("workThen:job", "planet"),
    species: useStoredState<string>("workThen:species", "planet"),
    planet: useStoredState<string>("workThen:planet", "both"),
  };
  const options = THEN[by];
  const [stored, setThen] = thenBy[by];
  const then = options.find((o) => o[0] === stored) ?? options[0];
  const levels = useMemo((): Level[] => [[by], ...(then?.[3] ?? [])], [by, then]);
  const [find, setFind] = useState("");
  const [sort, toggleSort] = useSort({ key: "pops", desc: true });
  const x = useExpansion();
  const ix = indexOf(current);
  const past = compare ? indexOf(compare) : null;
  const tree = useMemo(() => pivotTree(ix, levels), [ix, levels]);
  const byPlanet = useMemo(() => new Map(rows.map((r) => [r.p.planetId, r])), [rows]);
  const needle = find.trim().toLowerCase();
  const top = needle ? tree.filter((n) => nodeText(n, ix).toLowerCase().includes(needle)) : tree;
  const mains = (["job", "species", "planet"] as Dim[]).filter((d) => d !== by);
  const all = ix.get({});
  const species = useMemo(
    () => new Map((current.species ?? []).map((sp) => [sp.id, sp])),
    [current],
  );
  const oldGameData = (current.species ?? []).some((sp) => !sp.jobBonus);

  const sortBy = (n: PivotNode): SortValue => {
    const s = ix.get(n.filter);
    if (!s) return -1;
    if (sort?.key === "pops" || sort?.key === "share") return s.pops;
    if (sort?.key === "name") return nodeText(n, ix);
    if (sort?.key === "traits") return traitFit(ix, species, n.filter)?.bonus ?? -1;
    return COLS.find((c) => c.key === sort?.key)?.sort(s) ?? s.pops;
  };

  const render = (list: PivotNode[], depth: number): ReactNode => {
    const values = list.filter((n) => n.kind === "value");
    const sum = values.reduce((t, n) => t + (ix.get(n.filter)?.pops ?? 0), 0);
    const ordered = values.length === list.length ? sortRows(list, sortBy, sort) : list;
    return ordered.map((n) => {
      const s = n.kind === "value" ? ix.get(n.filter) : undefined;
      const isOpen = x.open.has(n.key);
      return (
        <Fragment key={n.key}>
          <tr className={depth ? `sub d${depth}` : undefined}>
            <td className="pcol">
              <TreeCell
                depth={depth}
                open={isOpen}
                hasChildren={n.children.length > 0}
                onToggle={() => x.toggle(n.key)}
              >
                <NodeLabel n={n} ix={ix} rows={byPlanet} open={open} />
              </TreeCell>
            </td>
            <td className="n strong">{int(s?.pops)}</td>
            <td className="t">{s && <Trend snaps={snaps} past={past} n={n} now={s.pops} />}</td>
            <td className="n bar-cell">
              {s && sum > 0 && s.pops > 0 && (
                <>
                  {share(s.pops / sum)}
                  <CellBar value={s.pops / sum} />
                </>
              )}
            </td>
            {COLS.map((c) => (
              <td key={c.key} className="n">
                {s && c.cell(s)}
              </td>
            ))}
            <td>{s && <TraitCell ix={ix} filter={n.filter} />}</td>
            {mains.map((d) => (
              <td key={d}>{s && <MainCell ix={ix} filter={n.filter} dim={d} />}</td>
            ))}
          </tr>
          {isOpen && render(n.children, depth + 1)}
        </Fragment>
      );
    });
  };

  const head = (key: string, label: ReactNode, title: string, className = "n") => (
    <th key={key} className={className} title={title}>
      <SortButton sort={sort} col={key} onSort={() => toggleSort(key, key !== "name")}>
        {label}
      </SortButton>
    </th>
  );

  return (
    <>
      <div className="toolbar">
        <Segmented label="Rows" value={by} options={ROWS} onChange={setBy} />
        <Segmented
          label="Then"
          value={then?.[0] ?? ""}
          options={options.map(([v, label, title]) => [v, label, title] as const)}
          onChange={setThen}
        />
        <input
          className="wf-find"
          type="search"
          placeholder={`Find a ${DIM_NAME[by][0].toLowerCase()}`}
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
      </div>
      {oldGameData && (
        <p className="notice">
          What species traits add to each job needs newer game data: <a href="#setup">Setup</a> →
          drop the Stellaris folder again, then <b>All new</b>.
        </p>
      )}
      {!ix.hasWorkers && (
        <p className="notice">
          Which species works which job is read from saves imported with version 1.4 or later: Setup
          → <b>All new</b> re-reads them. Until then, rows that name both a job and a species stay
          empty.
        </p>
      )}
      <SpeciesContext.Provider value={species}>
        <div className="table-wrap">
          <table className="planets wf-table">
            <thead>
              <tr>
                <th className="pcol">
                  <SortButton sort={sort} col="name" onSort={() => toggleSort("name", false)}>
                    {heading(by, levels.slice(1))}
                  </SortButton>
                  <ExpandAll nodes={top} x={x} />
                </th>
                <th
                  className="n"
                  colSpan={2}
                  title="Pops in the row; in a row that names a job, its workers (automation included)"
                >
                  <SortButton sort={sort} col="pops" onSort={() => toggleSort("pops")}>
                    <span className="th-icon">
                      <GameIcon id="GFX_text_pops" title="Pops" />
                      Pops
                    </span>
                  </SortButton>
                </th>
                {head("share", "Share", "Its part of the rows beside it (of its parent row)")}
                {COLS.map((c) =>
                  head(
                    c.key,
                    <span className="th-icon">
                      {c.icon && <GameIcon id={c.icon} title={c.label} />}
                      {c.label}
                    </span>,
                    c.title,
                  ),
                )}
                {head(
                  "traits",
                  "Traits",
                  "What species traits add to job efficiency, from the game's trait files (a trait's own modifier; not triggered ones, planet or technology bonuses). On a species in a job: its bonus there. On a species: the job its traits suit best. On a job: its best-suited species working it.",
                  "",
                )}
                {mains.map((d) => (
                  <th
                    key={d}
                    title={`The ${DIM_NAME[d][0].toLowerCase()} with the most of the row's pops, its share, and how many others`}
                  >
                    Mostly {DIM_NAME[d][0].toLowerCase()}
                  </th>
                ))}
              </tr>
              {all && (
                <tr className="totals">
                  <th className="pcol">All {by === "job" ? "jobs" : "pops"}</th>
                  <th className="n">{int(by === "job" ? all.filled : all.pops)}</th>
                  <th />
                  <th />
                  {COLS.map((c) => (
                    <th key={c.key} className="n">
                      {c.cell(all)}
                    </th>
                  ))}
                  <th />
                  {mains.map((d) => (
                    <th key={d} />
                  ))}
                </tr>
              )}
            </thead>
            <tbody>{render(top, 0)}</tbody>
          </table>
        </div>
      </SpeciesContext.Provider>
      <p className="note muted small">
        Pops and jobs are in the planet view's units. A job's workers and its efficiency are
        recorded per planet; across planets they add up. Click a planet to open it.
      </p>
    </>
  );
}

/** A row's change since the comparison save, over its sparkline. */
function Trend({
  snaps,
  past,
  n,
  now,
}: {
  snaps: PlanetSnapshot[];
  past: WorkIndex | null;
  n: PivotNode;
  now: number;
}) {
  const points = popsSeries(snaps, n.filter);
  const answers = past && !(n.filter.job && n.filter.species && !past.hasWorkers);
  const then = answers ? (past.get(n.filter)?.pops ?? 0) : undefined;
  if (!now && points.every((p) => !p.value)) return null;
  const format = (v: number) => Math.round(v).toLocaleString();
  return (
    <span className="tmini">
      <Delta now={now} then={then} better={null} format={format} />
      <Sparkline points={points} format={format} width={44} height={12} />
    </span>
  );
}
