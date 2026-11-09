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
| Suggestions from what a planet has, not what's built on it (size, district room, strategic deposits)                                     | `suggest.ts`                                |
| Which zone to pick in each district's specialization slots (extraction for strategic deposits, the city zone that consumes them)         | `advice.ts`, Plan tab, planet page          |
| Zone and building rules read from the install (inline scripts, building sets, upkeep)                                                    | `src/gamedata/zones.ts`                     |
| Game icons for roles, resources, districts, zones and stats instead of words                                                             | `src/app/icons.tsx`                         |
| Fill = pops ÷ housing, coloured around the 40–60% growth sweet spot                                                                      | `signals.ts`, Overview                      |
| Colour only past thresholds: open jobs < 200 (build) / > 600 / > 1000, idle ≥ 200, room to build with few open jobs                      | `signals.ts`                                |
| Value first, change and sparkline small beside it; blank instead of dashes; quiet selects                                                | `PlanetTable.tsx`, `planets.css`            |
| Sticky header and planet column; collapsible sidebar                                                                                     | `planets.css`, `App.tsx`                    |
| Strategic resources as fixed columns with monthly output and a dot per deposit                                                           | `cells.tsx`                                 |
| City / generator / mining / agriculture districts as columns, other districts beside them; open building slots                           | Land & resources tab                        |
| Crime and stability only when they need action (alerts as icons)                                                                         | Overview alerts column                      |
| Flag enforcers where crime is low, and soldiers                                                                                          | `actions.ts`, planet page jobs              |
| Planet page: output as surplus / deficit icons; chart labels inside their cards                                                          | `PlanetDetail.tsx`                          |
| Strategic resources repeated on the Plan tab, so planning doesn't mean switching tabs                                                    | Plan tab                                    |
| Output per planet, one sortable column per resource, beside its governor (to find where a governor's bonus helps most)                   | Output tab, `outputColumns.tsx`             |

## Deferred

| Request                                                                  | Notes                                                                                                                                                                                   |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shipyards view (what's being built where, without clicking through each) | Next tool: queues are in the top-level `construction` section. Add as `src/features/shipyards/`.                                                                                        |
| Exact free-district counts                                               | The save doesn't record capital, habitat and tech district bonuses; the app shows an estimate (≈). Could read the capital building and tech modifiers if the estimate proves too rough. |
| Exact colony capacity for the growth curve                               | Not in the save. Fill uses pops ÷ housing, coloured around 50%. Revisit if the logistic formula's inputs turn up.                                                                       |
| Zone advice for habitats, ring worlds and other special districts        | Habitats get city advice only; their rural-like districts use other zone sets (`habitat_energy`…).                                                                                      |
| Exact building slots as they unlock per district                         | Counts each zone's full slot count; `districts_per_building` isn't applied.                                                                                                             |
| A better zone overview on Land & resources                               | Zones show as icons for now; the player wanted to revisit what this view should answer.                                                                                                 |
| Highlighting the best resettlement pairs across the whole empire         | Cues name one destination per crowded planet; a dedicated "migration" view could pair sources and targets.                                                                              |
