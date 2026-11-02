import { useContext } from "react";
import { IconsContext } from "@/app/icons";
import type { WeaponInfo } from "./types";

export function StatIcon({ sprite }: { sprite: string }) {
  const src = useContext(IconsContext).get(sprite);
  return src ? <img className="sicon" src={src} alt="" /> : null;
}

export function WeaponIcon({ weapon, small }: { weapon: WeaponInfo | undefined; small?: boolean }) {
  const src = useContext(IconsContext).get(weapon?.icon ?? "");
  const cls = small ? "wicon sm" : "wicon";
  return src ? <img className={cls} src={src} alt="" /> : <span className={`${cls} blank`} />;
}
