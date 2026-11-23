// Number formats the Allocation tab shares: whole counts, amounts a month, signed changes, shares.
export const int = (n: number) => Math.round(n).toLocaleString();
export const amount = (n: number) =>
  Math.abs(n) >= 100 ? Math.round(n).toLocaleString() : n.toFixed(1).replace(/\.0$/, "");
export const signed = (n: number) => (n > 0 ? `+${amount(n)}` : amount(n));
export const pct = (n: number) => `${Math.round(n * 100)}%`;
