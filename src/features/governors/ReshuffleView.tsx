// The whole-empire reshuffle: every governor change that together adds the most, biggest first.
import type { PlanetRecord } from "@/features/planets/types";
import type { Reshuffle } from "./assign";
import { LeaderName, PlanetLink } from "./cells";
import { postLabel } from "./score";
import { HIRE_COST, STAY_BONUS } from "./signals";
import type { LeaderRecord } from "./types";

const signed = (n: number) => `${n >= 0 ? "+" : ""}${Math.round(n)}`;

export function ReshuffleView({
  result,
  planets,
}: {
  result: Reshuffle;
  planets: readonly PlanetRecord[];
}) {
  if (!result.changes.length)
    return <p className="muted">Your governors are already where their traits add the most.</p>;
  const movedTo = (l: LeaderRecord | null) =>
    l && result.changes.find((x) => x.to?.leaderId === l.leaderId)?.colony;
  return (
    <>
      <p className="small muted">
        One leader per colony, placed where the empire gains the most in total: a leader who suits
        several planets goes where they add the most, and the next best fills the rest. A governor
        stays unless moving gains more than {STAY_BONUS}; a hire must add more than {HIRE_COST}.
        Sector bonuses are scored against today's governors.
      </p>
      <div className="table-wrap">
        <table className="planets">
          <thead>
            <tr>
              <th className="pcol">Planet</th>
              <th>Governor now</th>
              <th>Put there</th>
              <th className="n" title="Weighted output a month, by your tiers">
                Gain
              </th>
            </tr>
          </thead>
          <tbody>
            {result.changes.map((c) => (
              <tr key={c.colony.planetId}>
                <td className="pcol">
                  <PlanetLink p={c.colony} />
                </td>
                <td>
                  {c.from ? (
                    <span className="pick">
                      <LeaderName l={c.from} />
                      <span className="muted small">{signed(c.before)}</span>
                    </span>
                  ) : (
                    <span className="muted small">none</span>
                  )}
                </td>
                <td>
                  {c.to ? (
                    <span className="pick">
                      <LeaderName l={c.to} />
                      <span className="muted small">
                        {signed(c.after)} · {postLabel(c.to, planets)}
                      </span>
                    </span>
                  ) : (
                    <span className="muted small">
                      {movedTo(c.from)
                        ? `nobody: ${c.from?.name} moves to ${movedTo(c.from)?.name}`
                        : "nobody: their traits cost output here"}
                    </span>
                  )}
                </td>
                <td className="n">
                  <b>{signed(c.after - c.before)}</b>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>Total</td>
              <td className="n">
                <b>{signed(result.gain)}</b>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
