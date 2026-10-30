import { describe, expect, it } from "vitest";
import { indexChildren, type PdxNode, parse, parseBlock, topLevelSections } from "./pdx";

describe("parse", () => {
  it("keeps repeated keys, bare lists and quoted strings", () => {
    const root = parse(
      'a=1\na=2\nlist={ 6 4 }\nname="Hello \\"World\\""\nnested={ { x=1 } { x=2 } }',
    );
    expect(root.all("a")).toEqual(["1", "2"]);
    expect(root.node("list")?.values()).toEqual(["6", "4"]);
    expect(root.str("name")).toBe('Hello \\"World\\"');
    expect(
      root
        .node("nested")
        ?.nodes()
        .map((n) => n.str("x")),
    ).toEqual(["1", "2"]);
  });

  it("reads script files with comments and comparison operators", () => {
    const root = parse(
      '# comment\nweapon = {\n  key = "X" # trailing\n  count > 2\n  tags = { weapon_type_kinetic }\n}',
    );
    const w = root.node("weapon") as PdxNode;
    expect(w.str("key")).toBe("X");
    expect(w.str("count")).toBe("2");
    expect(w.node("tags")?.values()).toEqual(["weapon_type_kinetic"]);
  });

  it("tolerates whitespace between = and a quoted value", () => {
    expect(parse('end=\t"2247.04.01"').str("end")).toBe("2247.04.01");
  });
});

describe("sections and child index", () => {
  const text =
    'version="v4"\nfleet=\n{\n\t1=\n\t{\n\t\tname="A {x}"\n\t\tmilitary_power=12\n\t}\n\t2=none\n\t3=\n\t{\n\t\tships={ 7 8 }\n\t}\n}\nmessage=\n{\n\ttype="X"\n}\nmessage=\n{\n\ttype="Y"\n}\n';

  it("slices repeated top-level sections", () => {
    const s = topLevelSections(text, new Set(["fleet", "message"]));
    expect(s.get("message")).toHaveLength(2);
    expect(s.get("fleet")).toHaveLength(1);
  });

  it("indexes block children and skips scalar ones", () => {
    const fleet = topLevelSections(text, new Set(["fleet"])).get("fleet")?.[0];
    if (!fleet) throw new Error("no fleet");
    const idx = indexChildren(text, fleet);
    expect([...idx.keys()]).toEqual(["1", "3"]);
    const one = parseBlock(text, idx.get("1") as [number, number]);
    expect(one.str("name")).toBe("A {x}");
    expect(one.num("military_power")).toBe(12);
    expect(
      parseBlock(text, idx.get("3") as [number, number])
        .node("ships")
        ?.values(),
    ).toEqual(["7", "8"]);
  });
});
