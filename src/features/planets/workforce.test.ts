import { describe, expect, it } from "vitest";
import { planet } from "./fixture";
import type { JobRow, PlanetSnapshot, PopGroupRow } from "./types";
import { AUTOMATED, mainOf, pivotTree, popsSeries, workIndex } from "./workforce";

const group = (speciesId: string, pops: number, idle = 0): PopGroupRow => ({
  speciesId,
  species: speciesId === "h" ? "Human" : "Robot",
  kind: speciesId === "h" ? "organic" : "robot",
  stratum: "worker",
  stratumName: "Worker",
  pops,
  employed: pops - idle,
  idle,
  habitability: 1,
});

const job = (type: string, max: number, filled: number, more: Partial<JobRow> = {}): JobRow => ({
  type,
  name: type[0]?.toUpperCase() + type.slice(1),
  stratum: "specialist",
  max,
  filled,
  ...more,
});

// Earth: humans and robots research, robots and automation mine, telepaths aren't hired yet.
const earth = planet({
  planetId: "A",
  groups: [group("h", 300, 20), group("r", 100)],
  jobs: [
    job("researcher", 200, 200, { bonus: 50, workers: { h: 150, r: 50 } }),
    job("miner", 100, 60, { workers: { r: 50 }, automated: 10 }),
    job("telepath", 60, 0, { workers: {} }),
  ],
});
const mars = planet({
  planetId: "B",
  groups: [group("h", 100)],
  jobs: [job("researcher", 100, 100, { bonus: 10, workers: { h: 100 } })],
});

describe("workIndex", () => {
  const ix = workIndex([earth, mars]);

  it("adds up the whole empire: pops and idle from pop groups, jobs from capacity", () => {
    expect(ix.get({})).toEqual({ pops: 500, idle: 20, jobs: 460, filled: 360, bonus: 60 });
  });

  it("counts a job's workers as its filled workforce, with no idle", () => {
    expect(ix.get({ job: "researcher" })).toEqual({
      pops: 300,
      idle: null,
      jobs: 300,
      filled: 300,
      bonus: 60,
    });
  });

  it("splits a job's workers by species, but not its capacity", () => {
    expect(ix.get({ job: "researcher", species: "h" })).toEqual({
      pops: 250,
      idle: null,
      jobs: null,
      filled: null,
      bonus: null,
    });
    expect(ix.get({ planet: "A", species: "h" })).toMatchObject({
      pops: 300,
      idle: 20,
      jobs: null,
    });
  });

  it("lists a job with nothing filled, and automation as a worker of its own", () => {
    expect(ix.split({}, "job")).toEqual([
      ["researcher", 300],
      ["miner", 60],
      ["telepath", 0],
    ]);
    expect(ix.split({ job: "miner" }, "species")).toEqual([
      ["r", 50],
      [AUTOMATED, 10],
    ]);
    expect(ix.species.get(AUTOMATED)?.name).toBe("Automated");
  });

  it("splits a species by planet (pops) or by job (workers)", () => {
    expect(ix.split({ species: "h" }, "planet")).toEqual([
      ["A", 300],
      ["B", 100],
    ]);
    expect(ix.split({ species: "h" }, "job")).toEqual([["researcher", 250]]);
    expect(ix.split({ job: "researcher" }, "planet")).toEqual([
      ["A", 200],
      ["B", 100],
    ]);
  });

  it("names the biggest part of a slice and its share", () => {
    expect(mainOf(ix, { species: "h" }, "planet")).toEqual({ id: "A", share: 0.75 });
    expect(mainOf(ix, { job: "researcher" }, "species")).toEqual({ id: "h", share: 250 / 300 });
  });
});

describe("pivotTree", () => {
  const ix = workIndex([earth, mars]);

  it("nests the levels in the order asked", () => {
    const tree = pivotTree(ix, [["species"], ["job"], ["planet"]]);
    expect(tree.map((n) => n.id)).toEqual(["h", "r"]);
    const human = tree[0];
    expect(human?.children.map((n) => n.id)).toEqual(["researcher"]);
    expect(human?.children[0]?.children.map((n) => [n.id, ix.get(n.filter)?.pops])).toEqual([
      ["A", 150],
      ["B", 100],
    ]);
  });

  it("puts a named list per dimension when a level holds several", () => {
    const [a] = pivotTree(ix, [["planet"], ["job", "species"]]);
    expect(a?.children.map((n) => [n.kind, n.dim])).toEqual([
      ["list", "job"],
      ["list", "species"],
    ]);
    expect(a?.children[1]?.children.map((n) => n.id)).toEqual(["h", "r"]);
    const keys = new Set(a?.children.flatMap((l) => [l.key, ...l.children.map((n) => n.key)]));
    expect(keys.size).toBe(2 + 3 + 2);
  });
});

describe("snapshots imported before workers were read", () => {
  const old = planet({
    planetId: "A",
    groups: [group("h", 200)],
    jobs: [job("researcher", 200, 150)],
  });

  it("still answer jobs and species apart, but not together", () => {
    const ix = workIndex([old]);
    expect(ix.hasWorkers).toBe(false);
    expect(ix.get({ job: "researcher" })?.pops).toBe(150);
    expect(ix.get({ species: "h" })?.pops).toBe(200);
    expect(ix.get({ job: "researcher", species: "h" })).toBeUndefined();
  });

  it("drop out of a series that needs workers", () => {
    const snap = (gameDate: string, planets = [old]) =>
      ({ gameDate, planets }) as unknown as PlanetSnapshot;
    const snaps = [snap("2300.01.01"), snap("2301.01.01", [earth])];
    expect(popsSeries(snaps, { job: "researcher" }).map((p) => p.value)).toEqual([150, 200]);
    expect(popsSeries(snaps, { job: "researcher", species: "h" })).toEqual([
      { date: "2301.01.01", value: 150 },
    ]);
  });
});
