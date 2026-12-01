# Maintenance log

The recurring checks that keep the app safe and easy to change, when each last ran, and what's
waiting. Do a check when its row is more than a week old (AGENTS.md → Maintenance), then update its
row and add a line under History.

## Checks

| Check                | How                                                                   | Last done  | Result                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencies         | `node tools/audit.mjs`, then the policy in [security.md](security.md) | 2026-12-01 | No known vulnerabilities in 168 packages. Took knip 6.44.1 (31 days old). The rest is still baking (below).                                                               |
| Code security review | The checklist in [security.md](security.md)                           | 2026-12-01 | Over 1.3.0 → 1.4.0 (jobs and species, battle cells): no network use, no HTML from strings, new readers bounded by the save and safe on malformed numbers. Nothing to fix. |
| Hotspots             | `node tools/hotspots.mjs`, then [hotspots.md](hotspots.md)            | 2026-12-01 | Split the planet extractor into readers. New rows: the Jobs & species tab, `gamedata/load.ts`.                                                                            |
| Dead code            | `npm run dead` (also in `npm run check`)                              | 2026-12-01 | Nothing dead; `npm run dead` passes in every commit.                                                                                                                      |

## Waiting

Updates held back by the 30-day rule, or not worth taking yet. Look again on the revisit date.

| What                                                                     | Why                                                                                  | Revisit    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ---------- |
| @types/node 26                                                           | Types for Node 26; we build and run on Node 22 (CI too). Move with the Node version. | 2027-01-15 |
| Biome, @vitejs/plugin-react, fake-indexeddb, Vite, Vitest patch releases | Newer than ours, all under 30 days old.                                              | 2026-12-15 |
| knip 6.45+                                                               | Took 6.44.1, the newest 30 days old.                                                 | 2026-12-15 |

## History

- **2026-12-01, with 1.4.0.**
  - knip 6.44.1. Biome, Playwright, Vite, Vitest, React types and fake-indexeddb have newer
    releases, none 30 days old yet; @types/node 26 still waits for Node 26.
  - Security review over 36 changed files: nothing found.
  - `features/planets/extract.ts` split into readers by part (its hotspot sign appeared).

- **2026-11-22, the first round (before 1.0.0).**
  - Added `tools/audit.mjs`, `tools/hotspots.mjs`, knip, [security.md](security.md),
    [hotspots.md](hotspots.md) and this log.
  - Playwright 1.64.1. Biome's config schema migrated to the installed 2.6.
  - Stylesheets split by owner (see hotspots.md).
