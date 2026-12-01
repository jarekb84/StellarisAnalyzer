// The Jobs & species tab's cells: what a row is (a planet with its role, a job with its icon, a
// species with its kind, or a row naming the list below it), and the biggest part of a row.
import { createContext, useContext } from "react";
import { GameIcon } from "@/app/icons";
import type { PlanetRow } from "./actions";
import { RoleCell } from "./cells";
import type { SpeciesRow } from "./types";
import {
  AUTOMATED,
  type Dim,
  type Filter,
  mainOf,
  type PivotNode,
  traitFit,
  type WorkIndex,
} from "./workforce";

export const DIM_NAME: Record<Dim, [string, string]> = {
  planet: ["Planet", "Planets"],
  job: ["Job", "Jobs"],
  species: ["Species", "Species"],
};

const KIND: Record<string, string> = {
  robot: "robot",
  machine: "machine",
  automated: "no pops: workforce from automation",
};

const PLACEHOLDER =
  "Not a real job: it holds pops without one (civilians, unemployed, pops being assimilated, purged…). No capacity, so no open jobs.";

const capital = (s: string) => (s ? s[0]?.toUpperCase() + s.slice(1) : "");
const pct = (x: number) => `+${Math.round(x * 100)}%`;

/** The current save's species, with their traits and what those add to each job. */
export const SpeciesContext = createContext<ReadonlyMap<string, SpeciesRow>>(new Map());

/** A job: its icon (the name as fallback text) and name, with its stratum small. */
function JobName({ ix, id, short }: { ix: WorkIndex; id: string; short?: boolean }) {
  const job = ix.jobs.get(id);
  const name = job?.name ?? id;
  if (job?.placeholder)
    return (
      <span className="wf-name wf-auto" title={PLACEHOLDER}>
        <GameIcon id={`job:${id}`} title={name} />
        {name}
      </span>
    );
  return (
    <span className="wf-name">
      <GameIcon id={`job:${id}`} title={name} />
      {name}
      {!short && job?.stratum && <span className="muted small">{capital(job.stratum)}</span>}
    </span>
  );
}

function SpeciesName({ ix, id }: { ix: WorkIndex; id: string }) {
  const sp = ix.species.get(id);
  const kind = sp ? KIND[sp.kind] : undefined;
  const traits = useContext(SpeciesContext)
    .get(id)
    ?.traits.map((t) => t.name)
    .join(", ");
  return (
    <span
      className={`wf-name${id === AUTOMATED ? " wf-auto" : ""}`}
      title={[kind, traits].filter(Boolean).join("\n") || undefined}
    >
      {sp?.name ?? `Species #${id}`}
      {kind && id !== AUTOMATED && <span className="muted small">{kind}</span>}
    </span>
  );
}

function PlanetName({
  ix,
  id,
  rows,
  open,
}: {
  ix: WorkIndex;
  id: string;
  rows: ReadonlyMap<string, PlanetRow>;
  open: (planetId: string) => void;
}) {
  const p = ix.planets.get(id);
  const row = rows.get(id);
  if (!p) return <span>{id}</span>;
  return (
    <span className="wf-name">
      <button type="button" className="pname" onClick={() => open(id)}>
        {p.name}
      </button>
      {row && <RoleCell row={row} />}
      <span className="muted small" title={p.className}>
        {p.size} · {p.designationName}
      </span>
    </span>
  );
}

/** What a row is. A list row names what's below it and how many. */
export function NodeLabel({
  n,
  ix,
  rows,
  open,
}: {
  n: PivotNode;
  ix: WorkIndex;
  rows: ReadonlyMap<string, PlanetRow>;
  open: (planetId: string) => void;
}) {
  if (n.kind === "list")
    return (
      <span className="wf-list">
        {DIM_NAME[n.dim][1]} <span className="muted small">{n.children.length}</span>
      </span>
    );
  if (n.dim === "job") return <JobName ix={ix} id={n.id} />;
  if (n.dim === "species") return <SpeciesName ix={ix} id={n.id} />;
  return <PlanetName ix={ix} id={n.id} rows={rows} open={open} />;
}

/** A row's name as text, for finding rows. */
export function nodeText(n: PivotNode, ix: WorkIndex): string {
  if (n.dim === "job") return ix.jobs.get(n.id)?.name ?? n.id;
  if (n.dim === "species") return ix.species.get(n.id)?.name ?? n.id;
  return ix.planets.get(n.id)?.name ?? n.id;
}

/** The biggest part of a slice along a dimension, and its share, e.g. "Enforcer 100%". */
export function MainCell({ ix, filter, dim }: { ix: WorkIndex; filter: Filter; dim: Dim }) {
  if (filter[dim] !== undefined) return null;
  const main = mainOf(ix, filter, dim);
  if (!main) return null;
  const pct = `${Math.round(main.share * 100)}%`;
  const others = ix.split(filter, dim).length - 1;
  return (
    <span className="wf-main" title={others ? `${others} more` : undefined}>
      {dim === "job" ? (
        <JobName ix={ix} id={main.id} short />
      ) : dim === "species" ? (
        <SpeciesName ix={ix} id={main.id} />
      ) : (
        <span className="wf-name">{ix.planets.get(main.id)?.name ?? main.id}</span>
      )}
      <span className="muted small">{pct}</span>
      {others > 0 && <span className="muted small">+{others}</span>}
    </span>
  );
}

export function TraitCell({ ix, filter }: { ix: WorkIndex; filter: Filter }) {
  const species = useContext(SpeciesContext);
  const fit = traitFit(ix, species, filter);
  if (!fit) return null;
  if (!fit.all.length) return <span>{pct(fit.bonus)}</span>;
  const name = (id: string) =>
    fit.dim === "job" ? (ix.jobs.get(id)?.name ?? id) : (ix.species.get(id)?.name ?? id);
  const tip = fit.all.map(([id, v]) => `${name(id)} ${pct(v)}`).join("\n");
  return (
    <span className="wf-main" title={tip}>
      {fit.dim === "job" ? (
        <JobName ix={ix} id={fit.id} short />
      ) : (
        <SpeciesName ix={ix} id={fit.id} />
      )}
      <span>{pct(fit.bonus)}</span>
      {fit.all.length > 1 && <span className="muted small">+{fit.all.length - 1}</span>}
    </span>
  );
}
