import { describe, expect, it } from "vitest";
import { parse } from "@/parse/pdx";
import { renderName } from "./loc";

const loc = new Map([
  ["SPEC_Vurxac", "Torrent"],
  ["SPEC_Pithok", "Pithok"],
  ["High_", "High "],
  ["NAME_Sol", "Sol"],
]);

const nameOf = (text: string) => renderName(loc, parse(`name=${text}`).get("name"));

describe("renderName", () => {
  it("localises a key, and keeps a literal as written", () => {
    expect(nameOf(`{ key="NAME_Sol" }`)).toBe("Sol");
    expect(nameOf(`{ key="Dison" literal=yes }`)).toBe("Dison");
  });

  it("fills a key that is its own template, in the template's order", () => {
    const name = `{
      key="$affix$$base$"
      variables={
        { key="base" value={ key="SPEC_Vurxac" } }
        { key="affix" value={ key="Ultra-" } }
      }
    }`;
    expect(nameOf(name)).toBe("Ultra-Torrent");
  });

  it("keeps the space a name part ends with", () => {
    const name = `{
      key="$affix$$base$"
      variables={
        { key="base" value={ key="SPEC_Pithok" } }
        { key="affix" value={ key="High_" } }
      }
    }`;
    expect(nameOf(name)).toBe("High Pithok");
  });
});
