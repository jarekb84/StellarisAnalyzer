import { describe, expect, it } from "vitest";
import type { ComponentInfo } from "@/gamedata/components";
import { slotsMissing, withSlots } from "./slots";
import type { WeaponInfo } from "./types";

const comp = (size?: string): ComponentInfo => ({
  kind: "instant",
  damageType: "energy",
  icon: null,
  size,
});

describe("slot sizes from game data", () => {
  const view: { weapons: Record<string, WeaponInfo> } = {
    weapons: {
      PERDITION: { name: "Perdition Beam", kind: "instant", damageType: "energy", icon: null },
      STORED: { name: "Stored", kind: "", damageType: "", icon: null, slot: "small" },
    },
  };

  it("fills in slots a stored battle lacks, keeping any it has", () => {
    const sized = withSlots(
      view,
      new Map([
        ["PERDITION", comp("titanic")],
        ["STORED", comp("large")],
      ]),
    );
    expect(sized.weapons.PERDITION?.slot).toBe("titanic");
    expect(sized.weapons.STORED?.slot).toBe("small");
  });

  it("asks for game data again only when it has no slot sizes at all", () => {
    expect(slotsMissing(new Map([["A", comp()]]))).toBe(true);
    expect(
      slotsMissing(
        new Map([
          ["A", comp()],
          ["B", comp("small")],
        ]),
      ),
    ).toBe(false);
    expect(slotsMissing(null)).toBe(false);
  });
});
