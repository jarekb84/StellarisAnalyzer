// Planet by planet: who governs it now and what they add, the best pick and how much more
// they'd add. Sorted by that gain, so the swaps worth making come first.
import { type SortColumn, SortTable } from "@/app/SortTable";
import type { PlanetRecord } from "@/features/planets/types";
import { LeaderName, MakesIcons, PlanetLink, ScoreValue } from "./cells";
import type { PickRow } from "./picks";
import { postLabel } from "./score";
import { gainLevel } from "./signals";
import type { Weigh } from "./tiers";

export function PlanetPicks({
  rows,
  planets,
  weigh,
  names,
}: {
  rows: PickRow[];
  planets: readonly PlanetRecord[];
  weigh: Weigh;
  names: Record<string, string>;
}) {
  const columns: SortColumn<PickRow>[] = [
    {
      key: "planet",
      label: "Planet",
      className: "pcol",
      render: (r) => <PlanetLink p={r.p} />,
      sort: (r) => r.p.name,
    },
    {
      key: "makes",
      label: "Makes",
      title: "What it makes most of, weighed by your tiers",
      render: (r) => <MakesIcons p={r.p} weigh={weigh} names={names} />,
    },
    {
      key: "now",
      label: "Governor",
      title:
        "Its governor now (on a sector capital, also the sector governor) and what their traits add. Hover the value for the parts.",
      render: (r) =>
        r.current ? (
          <span className="pick">
            <LeaderName l={r.current} where={postLabel(r.current, planets)} />
            <ScoreValue score={r.now} weigh={weigh} names={names} />
          </span>
        ) : null,
      sort: (r) => r.now.value,
    },
    {
      key: "best",
      label: "Best pick",
      title:
        "The leader whose traits add the most here, wherever they serve now. On a sector capital this counts their sector bonus on the sector's planets without a governor.",
      render: (r) => {
        if (r.best)
          return (
            <span className="pick">
              <LeaderName l={r.best.leader} where={postLabel(r.best.leader, planets)} />
              {r.best.leader === r.current ? (
                <span className="muted small">already here</span>
              ) : (
                <>
                  <ScoreValue score={r.best.score} weigh={weigh} names={names} />
                  <span className="muted small">{postLabel(r.best.leader, planets)}</span>
                </>
              )}
            </span>
          );
        if (r.anyone)
          return (
            <span
              className="pick"
              title="No leader's traits add output here; any governor still beats none"
            >
              <LeaderName l={r.anyone} />
              <span className="muted small">highest level free</span>
            </span>
          );
        return null;
      },
      sort: (r) => r.best?.score.value ?? 0,
    },
    {
      key: "gain",
      label: "Gain",
      title:
        "How much more the best pick adds than the governor now. Tinted from 20, worth a swap.",
      className: "n",
      render: (r) => (r.gain >= 0.5 ? `+${Math.round(r.gain)}` : null),
      sort: (r) => r.gain,
      level: (r) => gainLevel(r.gain),
    },
    {
      key: "others",
      label: "Also good",
      render: (r) => (
        <span className="others">
          {r.others.map((o) => (
            <span key={o.leader.leaderId} title={postLabel(o.leader, planets)}>
              {o.leader.name} <span className="muted small">+{Math.round(o.score.value)}</span>
            </span>
          ))}
        </span>
      ),
    },
  ];
  return (
    <SortTable rows={rows} columns={columns} rowKey={(r) => r.p.planetId} initialSort="gain" />
  );
}
