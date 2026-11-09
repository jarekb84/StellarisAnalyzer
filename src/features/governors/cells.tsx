// Cells shared by the governor views: a planet link, a leader with class and level (names
// repeat, so these tell them apart), a score with its breakdown, and what traits boost.
import { GameIcon } from "@/app/icons";
import type { PlanetRecord } from "@/features/planets/types";
import type { Boost, Gain } from "./effects";
import type { Score } from "./score";
import type { Weigh } from "./tiers";
import type { LeaderRecord } from "./types";

export const amount = (n: number) =>
  Math.abs(n) >= 10 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, "");
const signed = (n: number) => (n > 0 ? `+${amount(n)}` : amount(n));
const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 1000) / 10}%`;

export function PlanetLink({ p }: { p: PlanetRecord }) {
  return (
    <div className="pcell">
      <a className="pname" href={`#planets/planet=${encodeURIComponent(p.planetId)}`}>
        {p.name}
      </a>
      {p.sectorCapital && (
        <span className="flag" title={`Capital of ${p.sector ?? "its sector"}`}>
          ★
        </span>
      )}
      <div className="psub">
        {p.designationName}
        {p.sector ? ` · ${p.sector}` : ""}
      </div>
    </div>
  );
}

export function LeaderName({ l, where }: { l: LeaderRecord; where?: string }) {
  return (
    <span className="leader" title={where}>
      {l.name}{" "}
      <span className="muted small">
        {l.class} {l.level}
        {l.post === "pool" ? " · hire" : ""}
      </span>
    </span>
  );
}

function gainLine(g: Gain, names: Record<string, string>) {
  const on = g.planet ? ` on ${g.planet} (sector)` : "";
  return `${g.trait}: ${signed(g.amount)} ${names[g.resource] ?? g.resource}${on}, ${g.how}`;
}

/** The weighted value, with its biggest resources beside it and every part in the tooltip. */
export function ScoreValue({
  score,
  weigh,
  names,
}: {
  score: Score;
  weigh: Weigh;
  names: Record<string, string>;
}) {
  if (!score.gains.length) return null;
  const by = new Map<string, number>();
  for (const g of score.gains) by.set(g.resource, (by.get(g.resource) ?? 0) + g.amount);
  const top = [...by]
    .sort((a, b) => Math.abs(b[1] * weigh(b[0])) - Math.abs(a[1] * weigh(a[0])))
    .slice(0, 2);
  const tip = [
    `${signed(score.value)} weighted a month (estimate: job base × trait bonus, by your tiers)`,
    ...score.gains.map((g) => gainLine(g, names)),
  ].join("\n");
  return (
    <span className="score" title={tip}>
      <b>{signed(score.value)}</b>
      {top.map(([r, n]) => (
        <span key={r} className="chip-amt">
          <GameIcon id={`res:${r}`} title={names[r] ?? r} fallback={names[r] ?? r} />
          {signed(n)}
        </span>
      ))}
    </span>
  );
}

const jobsLabel = (key: string) =>
  key
    .replace(/^planet_(jobs_)?/, "")
    .replace(/_produces_(mult|add)$/, "")
    .replaceAll("_", " ") || "all";

/** What a leader's traits boost, as resource icons with the bonus; sector bonuses dimmed. */
export function BoostChips({ boosts, names }: { boosts: Boost[]; names: Record<string, string> }) {
  if (!boosts.length) return null;
  return (
    <span className="chips">
      {boosts.map((b) => {
        const label = b.resource ? (names[b.resource] ?? b.resource) : `${jobsLabel(b.key)} jobs`;
        const value = b.kind === "mult" ? pct(b.value) : `${signed(b.value)}/job`;
        const tip = `${b.trait}: ${value} ${label}${b.scope === "sector" ? " (sector)" : ""}`;
        return (
          <span
            key={`${b.trait}:${b.key}:${b.scope}`}
            className={`chip-amt ${b.scope === "sector" ? "dimmed" : ""}`}
            title={tip}
          >
            {b.resource ? (
              <GameIcon id={`res:${b.resource}`} title={tip} fallback={label} />
            ) : (
              <span className="small">{jobsLabel(b.key)}</span>
            )}
            {value}
          </span>
        );
      })}
    </span>
  );
}

/** What a planet makes most of, by weighted output: what it's for. */
export function MakesIcons({
  p,
  weigh,
  names,
}: {
  p: PlanetRecord;
  weigh: Weigh;
  names: Record<string, string>;
}) {
  const top = Object.entries(p.produces)
    .filter(([r, n]) => n > 0 && weigh(r) > 0)
    .sort((a, b) => b[1] * weigh(b[0]) - a[1] * weigh(a[0]))
    .slice(0, 3);
  return (
    <span className="chips">
      {top.map(([r, n]) => (
        <GameIcon
          key={r}
          id={`res:${r}`}
          title={`${names[r] ?? r}: ${amount(n)} a month`}
          fallback={names[r] ?? r}
        />
      ))}
    </span>
  );
}
