// A donut of one measure split by group, drawn as inline SVG: a ring of slices in the groups'
// colours with a surface gap between them, the total in the middle, each slice's name, value
// and share on hover. It scales to its grid cell (the viewBox is in fixed units); the legend
// table beside it carries the exact numbers.
import type { CSSProperties } from "react";
import type { Slice } from "./allocation";

const SIZE = 200;
const R = 98;
const WIDTH = 38;

const point = (angle: number, r: number) => {
  const a = angle * 2 * Math.PI - Math.PI / 2;
  return `${(SIZE / 2 + r * Math.cos(a)).toFixed(2)} ${(SIZE / 2 + r * Math.sin(a)).toFixed(2)}`;
};

/** A ring slice from `from` to `to` (fractions of the circle). */
function arc(from: number, to: number) {
  const outer = R;
  const inner = R - WIDTH;
  const large = to - from > 0.5 ? 1 : 0;
  return [
    `M ${point(from, outer)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${point(to, outer)}`,
    `L ${point(to, inner)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${point(from, inner)}`,
    "Z",
  ].join(" ");
}

/** Sets `--c`, the colour a slice, bar part or swatch is drawn in. */
export const colourStyle = (colour: string) => ({ "--c": colour }) as CSSProperties;

/** Slices dim when something else is lit; hovering or clicking one reports its group. */
interface DonutLinks {
  /** The groups lit up; null when nothing is pointed at. */
  lit: ReadonlySet<string> | null;
  hover: (key: string | null) => void;
  pick: (key: string) => void;
}

export function Donut({
  title,
  slices,
  total,
  unit,
  format,
  links,
}: {
  title: string;
  slices: Slice[];
  /** The middle's number, formatted. */
  total: string;
  unit: string;
  format: (n: number) => string;
  links: DonutLinks;
}) {
  let at = 0;
  const cls = (base: string, key: string) =>
    links.lit && !links.lit.has(key) ? `${base} dim` : base;
  // The folded groups' slice isn't one group, so it doesn't link.
  const events = (key: string) =>
    key === "other"
      ? {}
      : {
          onMouseEnter: () => links.hover(key),
          onMouseLeave: () => links.hover(null),
          onClick: () => links.pick(key),
        };
  return (
    <figure className="donut">
      <figcaption>{title}</figcaption>
      <svg className="donut-svg" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={title}>
        {slices.length === 0 && (
          <circle className="donut-empty" cx={SIZE / 2} cy={SIZE / 2} r={R - WIDTH / 2} />
        )}
        {slices.length === 1 && (
          <circle
            className={cls("donut-ring", slices[0]?.key ?? "")}
            style={colourStyle(slices[0]?.colour ?? "")}
            {...events(slices[0]?.key ?? "other")}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R - WIDTH / 2}
          >
            <title>{`${slices[0]?.label}: ${format(slices[0]?.value ?? 0)} (100%)`}</title>
          </circle>
        )}
        {slices.length > 1 &&
          slices.map((s) => {
            const from = at;
            at += s.share;
            return (
              <path
                key={s.key}
                className={cls("donut-slice", s.key)}
                style={colourStyle(s.colour)}
                d={arc(from, at)}
                {...events(s.key)}
              >
                <title>{`${s.label}: ${format(s.value)} (${Math.round(s.share * 100)}%)`}</title>
              </path>
            );
          })}
        <text className="donut-total" x={SIZE / 2} y={SIZE / 2 + 4} textAnchor="middle">
          {total}
        </text>
        <text className="donut-unit" x={SIZE / 2} y={SIZE / 2 + 26} textAnchor="middle">
          {unit}
        </text>
      </svg>
    </figure>
  );
}
