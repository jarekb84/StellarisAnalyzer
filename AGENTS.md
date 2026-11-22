# AGENTS.md

Guidance for AI coding agents (and humans) working on Stellaris Analyzer. Read this first.

## What it is

A static web app (Cloudflare, or GitHub Pages) that reads Stellaris save files in the browser and keeps what it
learns in IndexedDB, so the history outlives the game's autosave rotation. It replaces things the
player used to track by hand: a planet spreadsheet updated once a game year, and the per-weapon
battle numbers the in-game Fleet Combat Stats window can't show.

It has already pivoted twice: an in-game mod (dropped, since the game's UI shows too little), then
Battle Debrief (battles only), now a general analyzer with one **tool** per question (Planets,
Battles; shipyards are a likely next one). Expect more pivots. Build so the next tool is a new
folder, not a rewrite.

## Read before changing anything

- [docs/FINDINGS.md](docs/FINDINGS.md): what's in a save, where each number lives, and what the save
  doesn't record. Read the section for the tool you're touching, and add to it when you find
  something new in a save.
- [docs/ROADMAP.md](docs/ROADMAP.md): every request, done or deferred. Update it in the same commit
  that changes a request's status, and add a row for any new request that isn't covered yet.
- [README.md](README.md): what the user sees, and the deploy steps.
- [docs/maintenance.md](docs/maintenance.md): the recurring checks, when each last ran, and what's
  waiting. [docs/hotspots.md](docs/hotspots.md): where change concentrates, and the sign that would
  make each spot worth refactoring. [docs/security.md](docs/security.md): what keeps saves private,
  the dependency policy and the review checklist.

## Rules that never bend

- **Never show enemy ship loadouts or modules.** They're intel-gated in game. Class names and hulls
  are fine.
- **History is real.** The user's IndexedDB holds battles and planet snapshots from saves that no
  longer exist. Schema changes are append-only Dexie versions; never drop, rename or re-key a table
  in place. The database keeps its old name (`battle-debrief`) for that reason.
- **Saves are read, never written**, and never leave the browser.

## Layout

| Path                   | Owns                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`             | The shell: playthrough, import buttons, tool tabs, routing (`#<tool>/<path>`), Setup, game icons (`icons.tsx`). `feature.ts` is the tool contract; `features.ts` lists the tools. |
| `src/features/<tool>/` | One tool: `extract.ts` (save → records), `store.ts`, `types.ts`, pure analysis modules with tests, `index.tsx` (the `Feature`: Nav, Main, afterImport), its views and CSS.        |
| `src/parse/`           | `pdx.ts` (Clausewitz reader), `gamestate.ts` (one opened save: sections, lazy tables, meta, player), `save.ts` (runs every tool's extractor).                                     |
| `src/gamedata/`        | The install folder: localisation, component templates, deposits, jobs, resources, zones and buildings, icons. Read generically from game files, cached in IndexedDB.              |
| `src/db/`              | Dexie schema, the import transaction (`store.ts`), backup.                                                                                                                        |
| `src/import/`          | The parse worker and the importer. `src/fs/`: the save-games folder handle.                                                                                                       |
| `e2e/`                 | Playwright smoke test against the real install and saves.                                                                                                                         |
| `tools/`               | Repo checks (`check-size.mjs`).                                                                                                                                                   |

## Adding a tool

1. `src/features/<tool>/extract.ts`: a pure function `(gs: Gamestate, opts) → records`. Use
   `gs.table(...)` so only what's needed is parsed. Resolve names at import time (`renderName`,
   `localise`) so records stay readable after the save is gone.
2. Add its field to `SaveExtract` and one line to `extractSave` in `src/parse/save.ts`.
3. `store.ts`: store its part inside the transaction in `src/db/store.ts`. A new table goes in a new
   Dexie version in `schema.ts`, and in `playthroughTables` when its rows belong to a playthrough
   (ids start with the playthrough id), so adoption and backups pick it up.
4. Bump `EXTRACT_VERSION` in `src/db/store.ts` so "All new" re-reads saves imported before.
5. `index.tsx`: a `Feature` (Nav, Main, afterImport). Add one line to `src/app/features.ts`.
6. Game files it needs: read them in `src/gamedata/` generically (modifier keys, categories), not as
   hardcoded tables, so game updates don't need code changes.
7. Document where its data lives in `docs/FINDINGS.md`, and add a real-save test that skips
   without Stellaris (see `src/features/planets/extract.test.ts`).

## Rules

- **Extractors and analysis are pure.** Saves and records in, records out. The UI renders and
  formats; numbers like open jobs, cues and suggestions come from tested modules
  (`metrics.ts`, `actions.ts`, `suggest.ts`).
- **Say what's estimated.** When the save doesn't record something (fleet power at battle start,
  a planet's real district cap), compute the closest honest number and say so in the column's
  header tooltip (not in every cell) or next to it on a detail page.
- **Explain heuristics.** A suggestion or cue lists the reasons behind it.
- **Errors are loud and say what to do** ("Load the game data again: Setup → …").
- **Visuals are our own code** (sparklines, meters, tables); infrastructure uses mature libraries.

## UI rules (from the player's feedback)

The player scans tables down (planet against planet) and across (one planet's state). The app
replaced a spreadsheet, so it must be at least as dense and quicker to read.

- **Icons over words.** Roles, resources, districts, zones and stats use the game's own icons
  (`GameIcon` in `src/app/icons.tsx`, ids like `res:unity`, `district:district_city`, or a sprite
  name); the word goes in the tooltip.
- **Blank, not dashes.** Zero or nothing shows as an empty cell.
- **Colour only past a threshold** that calls for a decision, with the thresholds in a tested
  module (`signals.ts`). Tint the background only for the few cells that need action; use plain
  coloured text for the rest. A column of red is noise.
- **Value first.** Changes and sparklines sit small beside the value, never instead of it.
- **Headers stay readable and in view** (sticky header and first column); selects stay quiet.
- **Advice comes from what a planet has** (size, deposits, strategic resources), never from what's
  already built: what's built is what the advice is checked against.

## Showing a lot without overwhelming

Stellaris has far more numbers than one screen can hold, and the app exists to show them in
different cuts without burying the player. Every view follows these:

- **Simple surface, full depth on request.** The resting view answers the question the page is for
  (who won, which weapon carried, which planet needs work). Detail is one deliberate interaction
  away: a row caret, a hover title, a switch. Never in the resting state.
- **Controls sit next to what they change.** A table's filters go right above that table, not at
  the top of a section above unrelated text. A switch for the whole page goes in the page's sticky
  bar.
- **Every row says what it is.** When a tree changes side or meaning between levels, say so: name
  the levels in the first column's heading ("Our ship ▸ their weapons that hit it"), prefix child
  rows with how they relate ("hit by", "hit"), and put a labelled row above a list that means
  something different from its siblings ("Damage to their ships", "Equipped on our ships"). Direction
  goes in the control's label ("Our weapons → their ships").
- **Pick words that can't be misread.** "On their ships" under a weapon read as "fitted on their
  ships"; "Damage to their ships" can't. Test a label by asking what else it could mean.
- **Offer only what the data can answer.** A grouping or view with nothing recorded behind it is
  noise: remove it, or disable it with a tooltip that says why. Estimates stay behind a switch and
  look different (italics).
- **Read data from wherever the save keeps it.** If the battle record lacks something the player
  asks (which ships carry a weapon), look for it elsewhere in the save or game files before saying
  it can't be done.
- **Fewer clicks to the answer.** Remember choices per viewer (`useStoredState`), offer "Expand
  all", and keep the next likely question one click away.

## Working from long feedback sessions

The user gives feedback as long, transcribed voice notes: one session can cover one feature or ten,
with asides, corrections and repeated words. That's expected. How to work through one:

1. **Read it all first, then list every request** (including the small asides) and every question
   asked. Drop the transcription noise; keep the intent.
2. **Group and sequence.** Turn the list into commits that each do one thing. Put **groundwork
   first**: if the requests land on code that's tangled, oversized or untested, refactor it (with
   no behavior change) in its own commit before building on it. You don't need to ask.
3. **Prefer the general solution** when a request is an instance of a pattern (a new view is a new
   tool folder; a new planet column is a column definition).
4. **Answer the questions** in the final reply, even the ones the code doesn't change.
5. **Do the maintenance that's due** ([docs/maintenance.md](docs/maintenance.md)): any check last
   done over a week ago is part of the session, in its own commits (see Maintenance below).
6. **Keep velocity.** Every commit leaves `npm run check` passing. If something is deferred, say so
   and put it in docs/ROADMAP.md.
7. **Look at what you built.** `npm run smoke` saves screenshots in `e2e/.results/`; open them.
8. **Summarize, then offer to push.** Pushing to `main` deploys (see README). Say what changed by
   request, answer every question, list what was deferred, then ask before pushing.

### Reading the repo within a session

- Find the owner before opening files: new files start with a comment saying what they own
  (`grep -rn -m1 '^//\|^/\*\*' src --include='*.ts*'`).
- Batch independent reads, searches and checks in one turn.
- Run `npm run check` with no pipe and read it by exit code.
- Screenshots cost context: shoot what changed, once it's done.
- Exploring a save: unzip it to a scratch folder and grep the gamestate; don't commit saves.

## Keeping it easy to change

- Files stay under about 400 lines (hard limit 600), not counting tests. `tools/check-size.mjs`
  enforces it in `npm run check`. Split by responsibility when a file grows.
- One responsibility per file. A new feature is a new file or folder, wired in through the
  registry, rather than a bigger existing file.
- When a refactor replaces something, delete what it replaced in the same change. `npm run dead`
  (knip, part of `npm run check`) fails on unused files, exports and packages; drop `export` from a
  name only its own file uses.
- [docs/hotspots.md](docs/hotspots.md) lists where change concentrates. When a change lands on one
  of those files, check whether its sign has appeared.

## Maintenance

Four checks recur. Do each when its row in [docs/maintenance.md](docs/maintenance.md) is over a week
old (so several sessions in a day don't repeat them), then update the row and add a History line:

1. **Dependencies:** `node tools/audit.mjs`. Apply the 30-day rule in
   [docs/security.md](docs/security.md): take a release once it's 30 days old, sooner only for a
   critical or high vulnerability that reaches the app. Anything held back goes under Waiting with
   a revisit date. A new major version gets its own commit, with the changelog read first.
2. **Code security review:** the checklist in [docs/security.md](docs/security.md), over what
   changed since the last review. Fix what it finds in its own commit.
3. **Hotspots:** `node tools/hotspots.mjs` and [docs/hotspots.md](docs/hotspots.md). Has a watched
   spot's sign appeared? Has a file grown, or been touched in most recent commits? Is there a new
   spot? Refactor where the sign has appeared (groundwork commits, no behavior change), and update
   the watchlist.
4. **Dead code:** `npm run dead` runs in every check; the row records anything kept on purpose.

## Dependencies

| Dependency                      | Why                                                 |
| ------------------------------- | --------------------------------------------------- |
| React, react-dom                | UI                                                  |
| Dexie, dexie-react-hooks        | IndexedDB with versioned schemas and live queries   |
| fflate                          | Unzipping `.sav` files in the browser               |
| Vite, TypeScript, Vitest, Biome | Build, types, tests, lint and format                |
| fake-indexeddb (dev)            | Store tests in Node                                 |
| knip (dev)                      | Unused files, exports and packages (`npm run dead`) |
| @playwright/test (dev)          | Smoke test in the installed Edge                    |

Adding a dependency needs a row here with a one-line reason.

**Evaluated and not used: [jomini](https://github.com/nickbabcock/jomini)** (Rust/WASM Clausewitz
parser, 2026-11-02). On a 60 MB 4.5 gamestate it parsed every planet section in 0.5 s (whole file
1.7 s), and read everything correctly. But it merges repeated keys into arrays and returns a single
value when a key appears once, so every path needs `toArray` fixes, and it adds 1 MB of WASM. Our
`pdx.ts` keeps entry order and repeated keys and is as fast for what we read. The real work is
knowing where data lives in a save, which is the same either way. Revisit if `pdx.ts` misreads
something; only `src/parse/` would change.

## Database changes

1. Add `this.version(N).stores({...})` in `src/db/schema.ts` with only the new or changed tables.
   Never edit an earlier version's stores.
2. Playthrough-owned tables go in `playthroughTables`. Add them to `backup.ts` and its version.
3. If imports should fill the new table from saves already imported, bump `EXTRACT_VERSION`.

## Commands

| Task                                 | Command                                                |
| ------------------------------------ | ------------------------------------------------------ |
| Dev server                           | `npm run dev` (http://localhost:5173)                  |
| Everything before a commit           | `npm run check` (file sizes, tsc, Biome, knip, Vitest) |
| End to end in Edge, with screenshots | `npm run smoke`                                        |
| Format and fix lint                  | `npm run lint:fix`                                     |
| Production build                     | `npm run build`                                        |
| Unused code                          | `npm run dead`                                         |
| Dependency security and updates      | `node tools/audit.mjs`                                 |
| Where change concentrates            | `node tools/hotspots.mjs`                              |

Real-data tests read the install (`STELLARIS_GAME_DIR`) and saves (`STELLARIS_SAVE_DIR`), and skip
themselves when they're missing, as on CI.

## Versions

The version in `package.json` shows beside the title (`src/app/version.ts`), so the player can tell
which build the hosted site runs. Bump it in the last commit before a push: MINOR for a round of
feedback (new or changed behavior), PATCH for fixes only. Tag that commit `vX.Y.Z`.

## Files and line endings

Text files are LF (`.gitattributes`). Scripts that write files on Windows must write LF.

## Before you commit

- `npm run check` passes.
- UI changes: `npm run smoke`, then look at the screenshots in `e2e/.results/`.
- Behavior that matters gets a test where it lives: analysis in the tool's `*.test.ts`, storage in
  `src/db/store.test.ts`, extraction against a real save (skipped without Stellaris).
- Commit messages say what changed and why.
