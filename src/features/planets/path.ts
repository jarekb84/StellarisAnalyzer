/** The planets tool's part of the URL: the overview, or one planet. */
export type PlanetView = { kind: "planet"; id: string } | { kind: "overview" };

export function parsePlanetPath(path: string): PlanetView {
  return path.startsWith("planet=")
    ? { kind: "planet", id: decodeURIComponent(path.slice(7)) }
    : { kind: "overview" };
}

export const planetPath = (id: string) => `planet=${encodeURIComponent(id)}`;
