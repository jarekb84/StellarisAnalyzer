// Small battle visuals: where a side's damage landed (a strip of shields, armor and hull) and
// the insight bullets.
import type { ReactNode } from "react";
import { LAYER_LABEL, pct } from "./format";
import type { Layered } from "./types";

export function LayerStrip({ shares, caption }: { shares: Layered; caption: string }) {
  return (
    <>
      <div className="strip-cap">{caption}</div>
      <div className="strip">
        {(["shields", "armor", "hitpoints"] as const).map((l) => (
          <div
            key={l}
            className={`seg s-${l}`}
            style={{ flex: Math.max(shares[l], 0.0001) }}
            title={`${LAYER_LABEL[l]} ${pct(shares[l])}`}
          >
            {LAYER_LABEL[l]} {pct(shares[l])}
          </div>
        ))}
      </div>
    </>
  );
}

export function Insights({ items }: { items: ReactNode[] }) {
  if (!items.length) return null;
  return (
    <ul className="insights">
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: insights are a fixed, derived list
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
