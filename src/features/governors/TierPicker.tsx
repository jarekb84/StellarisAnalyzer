// The player's resource tiers, one quiet select per resource the empire makes.
import { GameIcon } from "@/app/icons";
import { TIERS, type Tier, tierOf } from "./tiers";

export function TierPicker({
  resources,
  tiers,
  strategic,
  names,
  setTier,
  reset,
}: {
  resources: string[];
  tiers: Record<string, Tier>;
  strategic: ReadonlySet<string>;
  names: Record<string, string>;
  setTier: (resource: string, tier: Tier) => void;
  reset: () => void;
}) {
  return (
    <div
      className="tiers"
      title="How much each resource counts: each tier counts double the one below"
    >
      {resources.map((r) => (
        <label key={r} className="tier">
          <GameIcon id={`res:${r}`} title={names[r] ?? r} fallback={names[r] ?? r} />
          <select
            className="quiet"
            value={tierOf(r, tiers, strategic)}
            onChange={(e) => setTier(r, e.target.value as Tier)}
            aria-label={`${names[r] ?? r} tier`}
          >
            {TIERS.map(([t, label]) => (
              <option key={t} value={t} title={label}>
                {t === "-" ? "–" : t}
              </option>
            ))}
          </select>
        </label>
      ))}
      {Object.keys(tiers).length > 0 && (
        <button type="button" className="link small" onClick={reset}>
          Reset
        </button>
      )}
    </div>
  );
}
