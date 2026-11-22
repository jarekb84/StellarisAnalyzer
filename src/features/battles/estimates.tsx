// The report-wide switch between recorded numbers only and estimated splits. The game records
// damage per weapon and enemy fleet, and shots per target design; who fired, and how damage on a
// fleet split across its ships, is worked out from our fleets and designs (parts.ts).
import { useStoredState } from "@/app/prefs";

/** How a value is known: as recorded (or a split that's certain), estimated, or not shown. */
export type Known = "recorded" | "estimated" | "hidden";

export function known(exact: boolean, estimates: boolean): Known {
  if (exact) return "recorded";
  return estimates ? "estimated" : "hidden";
}

/** A blank cell's tooltip, so the blank reads as "not recorded" rather than zero. */
export const HIDDEN_TIP =
  "Not recorded per row. Turn on estimates (top of the report) to split it.";

/** Whether estimated splits show; off by default, remembered per viewer. */
export function useEstimates(): [boolean, (on: boolean) => void] {
  const [v, set] = useStoredState<"on" | "off">("battleEstimates", "off");
  return [v === "on", (on) => set(on ? "on" : "off")];
}

const TIP = [
  "The game records damage per weapon and per enemy fleet, and shots per target design.",
  "It doesn't record which of our fleets or ships fired, or how damage on a fleet split across its ships.",
  "Off: only recorded numbers show, plus splits that are certain (a weapon only one design in one fleet carries).",
  "On: the rest is estimated from our fleets and designs. Each weapon's damage and shots are split across the surviving ships carrying it, by how many they carry; damage taken is split by the hits each design took, then across fleets by ship count.",
  "Estimates show in italics. A fleet aura, admiral or experience doesn't show in them.",
].join("\n\n");

export function EstimateToggle({ on, set }: { on: boolean; set: (on: boolean) => void }) {
  return (
    <label className={`est-toggle ${on ? "on" : ""}`} title={TIP}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      Estimate per-fleet and per-ship numbers
    </label>
  );
}
