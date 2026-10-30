import { createContext, useContext } from "react";
import type { WeaponInfo } from "@/domain/types";

export const IconsContext = createContext<ReadonlyMap<string, string>>(new Map());

export function StatIcon({ sprite }: { sprite: string }) {
  const src = useContext(IconsContext).get(sprite);
  return src ? <img className="sicon" src={src} alt="" /> : null;
}

export function WeaponIcon({ weapon, small }: { weapon: WeaponInfo | undefined; small?: boolean }) {
  const src = useContext(IconsContext).get(weapon?.icon ?? "");
  const cls = small ? "wicon sm" : "wicon";
  return src ? <img className={cls} src={src} alt="" /> : <span className={`${cls} blank`} />;
}
