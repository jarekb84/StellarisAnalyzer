// Small charts drawn as inline SVG: a sparkline with per-point hover, a value with its
// trend and delta, and a fill meter.
import { useId } from "react";
import type { Point } from "./history";

export function Sparkline({
  points,
  format,
  width = 52,
  height = 18,
  showRange = false,
}: {
  points: Point[];
  format: (v: number) => string;
  width?: number;
  height?: number;
  /** Print min and max beside the line (the detail view's larger charts). */
  showRange?: boolean;
}) {
  const id = useId();
  if (points.length < 2) return <span className="spark-empty" style={{ width }} />;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 3;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (points.length - 1);
  const y = (v: number) =>
    max === min ? height / 2 : pad + ((max - v) * (height - pad * 2)) / (max - min);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
  const last = points[points.length - 1] as Point;
  const label = `${points[0]?.date}: ${format(points[0]?.value ?? 0)} → ${last.date}: ${format(last.value)}`;
  return (
    <span className="spark">
      <svg width={width} height={height} role="img" aria-labelledby={id}>
        <title id={id}>{label}</title>
        <path d={d.join("")} className="spark-line" />
        {points.map((p, i) => (
          <circle
            key={p.date}
            cx={x(i)}
            cy={y(p.value)}
            r={i === points.length - 1 ? 2.5 : 6}
            className={i === points.length - 1 ? "spark-last" : "spark-hit"}
          >
            <title>{`${p.date}: ${format(p.value)}`}</title>
          </circle>
        ))}
      </svg>
      {showRange && (
        <span className="spark-range">
          <span>{format(max)}</span>
          <span>{format(min)}</span>
        </span>
      )}
    </span>
  );
}

/** Signed change since the comparison snapshot, coloured by whether that's good. */
export function Delta({
  now,
  then,
  better,
  format,
}: {
  now: number | null;
  then: number | null | undefined;
  better: "up" | "down" | null;
  format: (v: number) => string;
}) {
  if (now === null || then === null || then === undefined) return null;
  const diff = now - then;
  if (Math.abs(diff) < 1e-9) return <span className="delta muted">±0</span>;
  const good = better === null ? null : diff > 0 === (better === "up");
  const cls = good === null ? "muted" : good ? "good" : "bad";
  const text = format(Math.abs(diff)).replace(/^\+/, "");
  return <span className={`delta ${cls}`}>{`${diff > 0 ? "▲" : "▼"}${text}`}</span>;
}

/** Fill meter: housing used. Turns to warning past 80% and to danger past 95%. */
export function Meter({ fill, title }: { fill: number | null; title: string }) {
  if (fill === null) return <span className="muted">—</span>;
  const level = fill >= 0.95 ? "danger" : fill >= 0.8 ? "warning" : "ok";
  return (
    <span className="meter-cell" title={title}>
      <span className={`meter ${level}`}>
        <span style={{ width: `${Math.min(100, Math.round(fill * 100))}%` }} />
      </span>
      <span className="num">{Math.round(fill * 100)}%</span>
    </span>
  );
}
