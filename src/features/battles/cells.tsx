// Cells shared by the battle tables: a damage cell that reads as damage, share of its
// column, share of all, or efficiency, tinted by effectiveness or damage heat; shot cells.
// A value split off a recorded total shows in italics with estimates on, and blank without.
import type { CSSProperties } from "react";
import type { Damage, Shots } from "./analysis";
import { HIDDEN_TIP, type Known } from "./estimates";
import { LAYER_LABEL, num, pct } from "./format";
import { effLevel } from "./signals";
import { LAYERS, type Layer } from "./types";

export type Show = "raw" | "col" | "all" | "eff";
export type Colour = "eff" | "heat" | "none";

const SHOWS: [Show, string, string][] = [
  ["raw", "Damage", "Damage dealt"],
  [
    "col",
    "% of column",
    "Share of the column: this row's part of all hull (or armor, shields) damage",
  ],
  ["all", "% of all", "Share of all damage, every layer together"],
  ["eff", "Efficiency", "Damage ÷ the weapon's base damage on that layer (100%: neutral)"],
];

const COLOURS: [Colour, string, string][] = [
  [
    "eff",
    "Effectiveness",
    "How well the weapons suit that layer: green 115%+ (dark green 150%+), red 85% or less (dark red 50% or less), none near 100%",
  ],
  ["heat", "Damage heat", "Darker: more damage, against the biggest cell in the table"],
  ["none", "None", "No colour"],
];

export interface CellOpts {
  show: Show;
  colour: Colour;
}

/** What a table's cells are measured against: column totals, the grand total, the peak cell. */
export interface Scale {
  col: Record<Layer, number>;
  grand: number;
  peak: number;
}

export function scaleOf(total: Damage, rows: { damage: Damage }[]): Scale {
  let peak = 0;
  for (const r of rows) for (const l of LAYERS) peak = Math.max(peak, r.damage.dealt[l]);
  return { col: { ...total.dealt }, grand: total.total, peak };
}

export function DmgCell({
  d,
  layer,
  scale,
  opts,
  strong,
  known = "recorded",
}: {
  d: Damage;
  layer: Layer | null;
  scale: Scale;
  opts: CellOpts;
  strong?: boolean;
  known?: Known;
}) {
  const Tag = strong ? "th" : "td";
  const dealt = layer ? d.dealt[layer] : d.total;
  if (dealt < 1) return <Tag className="n dmg" />;
  if (known === "hidden") return <Tag className="n dmg" title={HIDDEN_TIP} />;
  const eff = d.efficiency(layer ?? undefined);
  const col = layer ? scale.col[layer] : scale.grand;
  const of = layer ? `${LAYER_LABEL[layer].toLowerCase()} damage` : "damage";
  const title = [
    known === "estimated" ? `≈ ${num(dealt)} (estimated)` : num(dealt),
    `${pct(dealt / (col || 1))} of all ${of}`,
    layer && `${pct(dealt / (scale.grand || 1))} of all damage`,
    eff !== null && `${pct(eff)} efficiency`,
  ]
    .filter(Boolean)
    .join(" · ");
  const text =
    opts.show === "raw"
      ? num(dealt)
      : opts.show === "col"
        ? pct(dealt / (col || 1))
        : opts.show === "all"
          ? pct(dealt / (scale.grand || 1))
          : pct(eff);
  let cls = known === "estimated" ? "n dmg est" : "n dmg";
  let style: CSSProperties | undefined;
  if (opts.colour === "eff" && layer) {
    const level = effLevel(eff);
    if (level) cls += ` eff-${level}`;
  } else if (opts.colour === "heat" && layer && scale.peak && !strong) {
    const heat = Math.min(dealt / scale.peak, 1);
    style = { background: `rgba(63,193,201,${(heat * 0.35).toFixed(3)})` };
  }
  return (
    <Tag className={cls} style={style} title={title}>
      {text}
    </Tag>
  );
}

export function ShotCells({
  s,
  strong,
  known = "recorded",
}: {
  s: Shots | undefined;
  strong?: boolean;
  known?: Known;
}) {
  const Tag = strong ? "th" : "td";
  if (!s || s.total < 0.5 || known === "hidden") {
    const title = s && s.total >= 0.5 ? HIDDEN_TIP : undefined;
    return (
      <>
        {[0, 1, 2, 3].map((i) => (
          <Tag key={i} className="n" title={title} />
        ))}
      </>
    );
  }
  const n = known === "estimated" ? "n est" : "n";
  return (
    <>
      <Tag className={n}>{pct(s.ratio("hits"))}</Tag>
      <Tag className={n}>{pct(s.ratio("evades"))}</Tag>
      <Tag className={n}>{pct(s.ratio("misses"))}</Tag>
      <Tag className={`${n} muted`}>{num(s.total)}</Tag>
    </>
  );
}

export function ShareBar({
  value,
  strong,
  known = "recorded",
}: {
  value: number;
  strong?: boolean;
  known?: Known;
}) {
  const Tag = strong ? "th" : "td";
  if (!(value > 0.0005)) return <Tag className="n share" />;
  if (known === "hidden") return <Tag className="n share" title={HIDDEN_TIP} />;
  return (
    <Tag className={known === "estimated" ? "n share est" : "n share"}>
      <div className="bar" style={{ width: `${Math.min(value * 100, 100).toFixed(1)}%` }} />
      <span>{pct(value)}</span>
    </Tag>
  );
}

/** A quiet segmented control. Disabled options keep their place and say why in the tooltip. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: [T, string, string][];
  onChange: (v: T) => void;
  disabled?: Partial<Record<T, string>>;
}) {
  return (
    <span className="seg-ctl">
      <span className="seg-label">{label}</span>
      <span className="modes" role="radiogroup" aria-label={label}>
        {options.map(([v, text, title]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={value === v ? "on" : ""}
            title={disabled?.[v] ?? title}
            disabled={!!disabled?.[v]}
            onClick={() => onChange(v)}
          >
            {text}
          </button>
        ))}
      </span>
    </span>
  );
}

/** The cell options, shared by the Damage and Defenses sections. */
export function CellOptions({ opts, set }: { opts: CellOpts; set: (o: CellOpts) => void }) {
  return (
    <>
      <Segmented
        label="Show"
        value={opts.show}
        options={SHOWS}
        onChange={(show) => set({ ...opts, show })}
      />
      <Segmented
        label="Colour"
        value={opts.colour}
        options={COLOURS}
        onChange={(colour) => set({ ...opts, colour })}
      />
      {opts.colour === "eff" && (
        <span className="legend small muted">
          <i className="eff-great" />
          <i className="eff-good" /> strong vs that layer <i className="eff-poor" />
          <i className="eff-bad" /> weak
        </span>
      )}
    </>
  );
}
