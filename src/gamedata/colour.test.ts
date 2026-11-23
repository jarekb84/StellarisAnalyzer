import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { exists, GAME_DIR } from "@/test/nodeSource";
import { iconColour, shade } from "./colour";
import { decodeDds, type Rgba } from "./dds";

/** A square icon of one colour, with a transparent border and a white highlight. */
function icon(rgb: [number, number, number]): Rgba {
  const size = 8;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      const px = x === 3 && y === 3 ? [255, 255, 255] : rgb;
      data.set([...px, edge ? 0 : 255], o);
    }
  return { width: size, height: size, data };
}

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return { r, g, b } as { r: number; g: number; b: number };
};

describe("iconColour", () => {
  it("keeps the icon's hue at one lightness, ignoring white highlights", () => {
    const red = hue(iconColour(icon([150, 40, 40])) ?? "");
    expect(red.r).toBeGreaterThan(200);
    expect(red.g).toBeLessThan(110);
    expect(red.g).toBe(red.b);
    const green = hue(iconColour(icon([60, 140, 50])) ?? "");
    expect(green.g).toBeGreaterThan(green.r);
  });

  it("leaves a grey icon grey and has no colour for an empty one", () => {
    expect(iconColour(icon([90, 90, 90]))).toBe("#949494");
    expect(iconColour({ width: 1, height: 1, data: new Uint8ClampedArray(4) })).toBeNull();
  });

  it.skipIf(!exists(GAME_DIR))("gives the game's resources their colours", () => {
    const of = (key: string) => {
      const bytes = readFileSync(join(GAME_DIR, `gfx/interface/icons/resources/${key}.dds`));
      const image = decodeDds(new Uint8Array(bytes));
      return hue(image ? (iconColour(image) ?? "") : "");
    };
    const minerals = of("minerals");
    expect(minerals.r).toBeGreaterThan(minerals.g + 80);
    const food = of("food");
    expect(food.g).toBeGreaterThan(food.r);
    expect(food.g).toBeGreaterThan(food.b);
    const alloys = of("alloys");
    expect(alloys.b).toBeGreaterThan(alloys.g);
  });
});

describe("shade", () => {
  it("alternates lighter and darker, further each pair", () => {
    const base = "#e04a48";
    const light = (hex: string) =>
      [1, 3, 5].reduce((n, i) => n + Number.parseInt(hex.slice(i, i + 2), 16), 0);
    expect(shade(base, 0)).toBe(base);
    expect(light(shade(base, 1))).toBeGreaterThan(light(base));
    expect(light(shade(base, 2))).toBeLessThan(light(base));
    expect(light(shade(base, 3))).toBeGreaterThan(light(shade(base, 1)));
  });
});
