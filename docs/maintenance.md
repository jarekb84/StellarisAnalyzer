# Maintenance log

The recurring checks that keep the app safe and easy to change, when each last ran, and what's
waiting. Do a check when its row is more than a week old (AGENTS.md → Maintenance), then update its
row and add a line under History.

## Checks

| Check                | How                                                                   | Last done  | Result                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencies         | `node tools/audit.mjs`, then the policy in [security.md](security.md) | 2026-11-22 | No known vulnerabilities in 108 packages. Took Playwright 1.64.1 (39 days old). The rest is still baking or waiting (below).                  |
| Code security review | The checklist in [security.md](security.md)                           | 2026-11-22 | First review, over the whole app. No network use, no HTML from strings, saves only read. A Content-Security-Policy is noted, not yet shipped. |
| Hotspots             | `node tools/hotspots.mjs`, then [hotspots.md](hotspots.md)            | 2026-11-22 | Split `theme.css` and `planets.css`; first watchlist written.                                                                                 |
| Dead code            | `npm run dead` (also in `npm run check`)                              | 2026-11-22 | 41 exports used only in their own file no longer export. Nothing dead.                                                                        |

## Waiting

Updates held back by the 30-day rule, or not worth taking yet. Look again on the revisit date.

| What                                                                     | Why                                                                                  | Revisit    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ---------- |
| @types/node 26                                                           | Types for Node 26; we build and run on Node 22 (CI too). Move with the Node version. | 2027-01-15 |
| Biome, @vitejs/plugin-react, fake-indexeddb, Vite, Vitest patch releases | Newer than ours, all under 30 days old.                                              | 2026-12-15 |
| knip 6.43+                                                               | Took 6.42.1, the newest 30 days old.                                                 | 2026-12-15 |

## History

- **2026-11-22, the first round (before 1.0.0).**
  - Added `tools/audit.mjs`, `tools/hotspots.mjs`, knip, [security.md](security.md),
    [hotspots.md](hotspots.md) and this log.
  - Playwright 1.64.1. Biome's config schema migrated to the installed 2.6.
  - Stylesheets split by owner (see hotspots.md).
