/**
 * An icon's colour, for drawing things in the game's own colours (minerals red, food green,
 * alloys purple). The average of the icon's opaque pixels, weighted toward the saturated ones
 * so outlines and highlights don't wash it out, then set to one lightness and a lifted
 * saturation so every colour reads the same on the dark theme. A grey icon stays grey.
 */
import type { Rgba } from "./dds";

const LIGHTNESS = 0.58;
const MAX_SATURATION = 0.75;
const SATURATION_LIFT = 1.35;

/** HSL (hue 0–360, saturation and lightness 0–1) of an RGB colour (0–1 each). */
function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function toHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return `#${[r, g, b]
    .map((v) =>
      Math.round((v + m) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** The icon's colour as `#rrggbb`, or null for an icon with no opaque pixels. */
export function iconColour(image: Rgba): string | null {
  const d = image.data;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i + 3 < d.length; i += 4) {
    const alpha = (d[i + 3] as number) / 255;
    if (alpha < 0.5) continue;
    const pr = d[i] as number;
    const pg = d[i + 1] as number;
    const pb = d[i + 2] as number;
    const max = Math.max(pr, pg, pb);
    const sat = max ? (max - Math.min(pr, pg, pb)) / max : 0;
    const w = alpha * (0.05 + sat * sat) * (max / 255);
    r += pr * w;
    g += pg * w;
    b += pb * w;
    n += w;
  }
  if (!n) return null;
  const [h, s] = toHsl(r / n / 255, g / n / 255, b / n / 255);
  return toHex(h, Math.min(MAX_SATURATION, s * SATURATION_LIFT), LIGHTNESS);
}

/** A lighter (step 1, 3, …) or darker (2, 4, …) shade, to tell apart groups sharing a colour. */
export function shade(hex: string, step: number): string {
  if (step <= 0) return hex;
  const [h, s, l] = toHsl(
    Number.parseInt(hex.slice(1, 3), 16) / 255,
    Number.parseInt(hex.slice(3, 5), 16) / 255,
    Number.parseInt(hex.slice(5, 7), 16) / 255,
  );
  const by = 0.12 * Math.ceil(step / 2);
  return toHex(h, s, Math.min(0.85, Math.max(0.25, step % 2 ? l + by : l - by)));
}
