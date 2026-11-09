// Leader by leader: what their traits boost, what they add where they govern now, and the
// colonies they'd add the most to.
import { type SortColumn, SortTable } from "@/app/SortTable";
import type { PlanetRecord } from "@/features/planets/types";
import { BoostChips, LeaderName, ScoreValue } from "./cells";
import type { LeaderRow } from "./picks";
import { postLabel } from "./score";
import type { Weigh } from "./tiers";

export function LeaderList({
  rows,
  planets,
  weigh,
  names,
}: {
  rows: LeaderRow[];
  planets: readonly PlanetRecord[];
  weigh: Weigh;
  names: Record<string, string>;
}) {
  const columns: SortColumn<LeaderRow>[] = [
    {
      key: "leader",
      label: "Leader",
      className: "pcol",
      render: (r) => (
        <div className="pcell">
          <LeaderName l={r.l} />
          <div className="psub">{postLabel(r.l, planets)}</div>
        </div>
      ),
      sort: (r) => r.l.name,
    },
    {
      key: "level",
      label: "Level",
      className: "n",
      render: (r) => r.l.level,
      sort: (r) => r.l.level,
    },
    {
      key: "boosts",
      label: "Boosts",
      title:
        "What their traits add to a governed planet; dimmed: to the sector, as sector governor",
      render: (r) => <BoostChips boosts={r.boosts} names={names} />,
      sort: (r) => r.boosts.length,
    },
    {
      key: "now",
      label: "Adds now",
      title: "What they add where they govern now",
      render: (r) => (r.now ? <ScoreValue score={r.now} weigh={weigh} names={names} /> : null),
      sort: (r) => r.now?.value ?? -1,
    },
    {
      key: "best",
      label: "Best colony",
      title: "Where their traits would add the most, and how much",
      render: (r) => {
        const [first] = r.top;
        if (!first) return null;
        return (
          <span className="pick">
            {first.p.name}
            {first.p.sectorCapital && <span className="flag"> ★</span>}
            <ScoreValue score={first.score} weigh={weigh} names={names} />
          </span>
        );
      },
      sort: (r) => r.top[0]?.score.value ?? 0,
    },
    {
      key: "also",
      label: "Also good",
      render: (r) => (
        <span className="others">
          {r.top.slice(1).map((t) => (
            <span key={t.p.planetId}>
              {t.p.name} <span className="muted small">+{Math.round(t.score.value)}</span>
            </span>
          ))}
        </span>
      ),
    },
  ];
  return (
    <SortTable rows={rows} columns={columns} rowKey={(r) => r.l.leaderId} initialSort="best" />
  );
}
