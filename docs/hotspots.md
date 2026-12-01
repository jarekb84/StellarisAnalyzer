# Hotspots

Places that are fine today but are where change concentrates, each with the sign that would make a
refactor worth its cost. An abstraction pays when the same change keeps landing in several places
for the same reason; until then a little repetition is cheaper than a wrong abstraction. Review
this list when [maintenance.md](maintenance.md) says it's due, or when a change lands on one of
these files.

Measure before deciding: `node tools/hotspots.mjs` ranks files by recent commits × size.

## Watchlist

| Where                                                                                                     | Today                                                                                                                      | Act when                                                                           | Then                                                                                                                |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `features/planets/columns.tsx` (287 lines), `PlanetTable.tsx` (277)                                       | One definition per column; Population, Land and Output have their own files. Group totals are a column's `sum` or `total`. | A tab needs columns another tab already defines a second way.                      | Shared columns as data in one module, each tab only listing keys.                                                   |
| `features/planets/PlanetDetail.tsx` (378 lines)                                                           | The planet page: plan, cues, tiles, tables. Grows a panel per feedback round.                                              | The next panel, or 400 lines.                                                      | One component per panel beside it, the page only laying them out.                                                   |
| `features/planets/extract.ts` (186 lines) and its readers `readPops.ts`, `readLand.ts`, `readContext.ts`  | One reader per part of the colony; `extract.ts` assembles the record.                                                      | A reader passes 200 lines, or a part needs data from another reader.               | Split that reader again (groups, jobs), or pass what it needs in the `Context`.                                     |
| `app/Setup.tsx` (5 commits, 271 lines), `app/Sidebar.tsx` (5 commits, 303 lines)                          | The shell's pages. Each tool so far needed a line or two here.                                                             | A tool needs its own Setup card or sidebar control.                                | A `setup` slot in the `Feature` contract (`app/feature.ts`), rendered by Setup.                                     |
| `db/store.ts`, `db/schema.ts` (7 commits each, small)                                                     | The import transaction and the schema versions: one line per tool, by design.                                              | Never on its own; it's the seam.                                                   | Nothing.                                                                                                            |
| `features/battles/FireSections.tsx`, `breakdown.ts`, `parts.ts` (new, ~200–250 lines)                     | The battle report's sections and the slices behind them.                                                                   | A fourth section, or a second kind of split.                                       | One file per section; split rules in `parts.ts` as one function per kind of row.                                    |
| `e2e/app.e2e.ts` (15 commits, 239 lines, top of the ranking)                                              | One smoke test that walks every tool.                                                                                      | It passes 250 lines, or a tool's steps start failing others.                       | One test file per tool, sharing the import step.                                                                    |
| `features/planets/PlanetsMain.tsx` (10 commits, 333 lines)                                                | The planet page: stats, tabs, the sticky bar's controls (Group, Groups by, Change vs, Output view), cues.                  | Another tab-specific control in the bar, or 400 lines.                             | Each tab's controls in its own component beside the tab, the page only laying them out.                             |
| The Jobs & species tab: `workforce.ts` (324 lines), `WorkforceView.tsx` (377), `workforceCells.tsx` (new) | One index per snapshot answers every slice; the view lists its columns and orders as data at the top.                      | A new dimension (sector, stratum) or measure column, or the view passes 400 lines. | Columns and orders in their own module beside the view; measures as data in `workforce.ts`.                         |
| `gamedata/load.ts` (10 commits, 243 lines)                                                                | Reads the install for every tool: text, components, planet data, traits, icons.                                            | It passes 300 lines, or a tool needs its own loading step.                         | One reader per tool's data (`readPlanetData` and icon decoding in their own modules); `load.ts` only orchestrating. |
| The Allocation tab: `AllocationView.tsx`, `allocation.ts`, `BalanceTable.tsx` (new)                       | View state (hover, pin, sorts) in the view; colours, makers and the budget's lines in tested modules.                      | A fifth measure, or a third table linked to the others.                            | One focus state (a small store) the tables read, instead of props threaded through each.                            |

## History

- **2026-12-01, planet readers.** `extract.ts` (364 lines) was about to take a new section (who
  works each job), the sign on its row: pops and jobs moved to `readPops.ts`, districts and
  deposits to `readLand.ts`, shared helpers to `readContext.ts`.

- **2026-11-22, group totals.** `columns.tsx` passed 400 lines with group totals: Population and
  Land columns moved to `populationColumns.tsx` and `landColumns.tsx`, as the watchlist said.

- **2026-11-22, the first review.**
  - `app/theme.css` (642 lines, the top hotspot) split by owner: the shell's layout and sidebar
    into `app/shell.css`, the battle report's rules into `battles.css`. `planets.css` (537 lines)
    gave the planet page's rules to `planet-detail.css` and the panels to `panels.css`. The size
    check now counts CSS.
  - knip (`npm run dead`) found 41 exports used only in their own file, and nothing dead.
