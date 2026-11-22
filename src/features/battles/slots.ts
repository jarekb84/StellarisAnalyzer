/**
 * Weapon slot sizes, looked up from the loaded game data when a report is shown. They're game
 * facts, not battle facts, so battles stored before slots were read (and whose saves are gone)
 * get them too. A slot stored with the battle wins.
 */
import type { ComponentInfo } from "@/gamedata/components";
import type { WeaponInfo } from "./types";

export type Components = ReadonlyMap<string, ComponentInfo>;

export function withSlots<V extends { weapons: Record<string, WeaponInfo> }>(
  view: V,
  components: Components | null,
): V {
  if (!components?.size) return view;
  const weapons: Record<string, WeaponInfo> = {};
  for (const [key, w] of Object.entries(view.weapons)) {
    const c = components.get(key);
    weapons[key] = w.slot || !c?.size ? w : { ...w, slot: c.size, kind: w.kind || c.kind };
  }
  return { ...view, weapons };
}

/** Game data loaded before slot sizes were read: it needs loading again. */
export function slotsMissing(components: Components | null): boolean {
  if (!components?.size) return false;
  for (const c of components.values()) if (c.size !== undefined) return false;
  return true;
}
