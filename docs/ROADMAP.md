# Roadmap

Every request, and where it stands. Update the row in the same commit that changes it.

## Done

| Request                                                                                                                                  | Where                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Battle history with per-weapon debriefs, grouped by species, empire, war, system                                                         | `src/features/battles/`                     |
| One app for several tools, renamed from Battle Debrief; battle debrief kept as a tool                                                    | `src/app/feature.ts`, `src/app/features.ts` |
| Planet list read from saves instead of a hand-kept spreadsheet                                                                           | `src/features/planets/extract.ts`           |
| Size, designation, open districts, housing (cap), pops, utilization, available jobs, idle pops ("denizens"), growth, strategic resources | Overview tab                                |
| Pops broken down by species, stratum and robots / machines; idle robots                                                                  | Population tab, planet page                 |
| Snapshots kept per import; sparkline next to each value; change vs previous / ~1y / ~5y / first import                                   | `history.ts`, `PlanetTable.tsx`             |
| Group by sector; sector capital, sector governor and planet governor flags                                                               | Group by, planet cell, planet page          |
| A plan per planet (target role, research field) separate from the game's designation, with notes                                         | Plan tab, planet page                       |
| Suggestions for a planet's role from size, deposits and strategic resources (motes → physics, gases → society, crystals → engineering)   | `suggest.ts`                                |
| Research balance: planets planned / set up per field, and output share                                                                   | Balance card                                |
| Actionable cues: build when jobs run out, resettle idle pops (and where), housing full, stability, crime, amenities                      | `actions.ts`, Cues card                     |

## Deferred

| Request                                                                  | Notes                                                                                                                                                                                   |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shipyards view (what's being built where, without clicking through each) | Next tool: queues are in the top-level `construction` section. Add as `src/features/shipyards/`.                                                                                        |
| Exact free-district counts                                               | The save doesn't record capital, habitat and tech district bonuses; the app shows an estimate (≈). Could read the capital building and tech modifiers if the estimate proves too rough. |
| Carrying capacity / the 50% growth sweet spot                            | Not in the save. The app shows housing fill and the actual monthly growth instead. Revisit if the logistic formula's inputs turn up.                                                    |
| Highlighting the best resettlement pairs across the whole empire         | Cues name one destination per crowded planet; a dedicated "migration" view could pair sources and targets.                                                                              |
