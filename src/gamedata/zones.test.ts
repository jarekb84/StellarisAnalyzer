import { describe, expect, it } from "vitest";
import {
  type BuildingInfo,
  linkZoneUpkeep,
  parseBuildings,
  parseZones,
  type ZoneInfo,
} from "./zones";

const SCRIPTS = new Map([
  [
    "zones/shared_gas",
    `icon = GFX_gas
included_building_sets = { farming }
planet_modifier = { zone_building_slots_add = 3 planet_farmers_exotic_gases_produces_add = $AMOUNT$ }`,
  ],
  ["zones/shared_lab", "icon = GFX_lab\nincluded_building_sets = { society research }"],
]);

function zones(text: string) {
  const out = new Map<string, ZoneInfo>();
  parseZones(text, SCRIPTS, ["exotic_gases", "food", "volatile_motes"], out);
  return out;
}

describe("zones", () => {
  it("expands inline scripts with their parameters and reads slots and extraction", () => {
    const z = zones(`zone_gas = {
  inline_script = { script = zones/shared_gas AMOUNT = 0.75 }
  zone_sets = { food }
}`).get("zone_gas");
    expect(z).toEqual({
      name: "",
      sets: ["food"],
      buildingSets: ["farming"],
      slots: 3,
      produces: ["exotic_gases"],
      consumes: [],
      icon: "GFX_gas",
    });
  });

  it("links a zone to what its own buildings use, not what a shared set's do", () => {
    const all = zones(`zone_society = { inline_script = zones/shared_lab zone_sets = { urban } }
zone_physics = { included_building_sets = { physics research } zone_sets = { urban } }`);
    const buildings = new Map<string, BuildingInfo>();
    parseBuildings(
      `building_biolab = { building_sets = { research society } resources = { upkeep = { energy = 2 exotic_gases = 1 } } }
building_physics_lab = { building_sets = { research physics } resources = { upkeep = { volatile_motes = 1 } } }
building_lab = { building_sets = { research } resources = { upkeep = { energy = 1 } } }`,
      buildings,
    );
    linkZoneUpkeep(all, buildings, new Set(["exotic_gases", "volatile_motes"]));
    expect(all.get("zone_society")?.consumes).toEqual(["exotic_gases"]);
    expect(all.get("zone_physics")?.consumes).toEqual(["volatile_motes"]);
  });
});
