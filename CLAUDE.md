# Stellaris Battle Debrief

Static React + TypeScript app (Vite) that parses Stellaris `.sav` files in the browser and keeps a battle
history in IndexedDB (Dexie). Deployed to GitHub Pages by `.github/workflows/deploy.yml`.

- `src/parse/`: Clausewitz parser (`pdx.ts`) and save → `BattleRecord` extraction (`save.ts`). The save is
  sliced and indexed, never parsed whole.
- `src/gamedata/`: reads the install folder (localisation, component templates, gfx sprites, DDS icons)
  from a dropped folder or `<input webkitdirectory>`. File System Access is blocked under Program Files.
- `src/db/`: Dexie schema, storing imports (`store.ts`; a battle is keyed by playthrough, system, dates and
  our fleet ids, so re-importing is idempotent), and backup.
- `src/import/`: the parse worker and the importer. `src/fs/`: the save-games folder handle.
- `src/report/`: analysis (pure), takeaways, tables, battle and group reports, grouping.
- Never show enemy ship loadouts or modules (intel-gated in game). Class names and hulls only.

Checks: `npm run check` (tsc, biome, vitest). `npm run smoke` is Playwright in Edge against the real
install and the newest saves. Both real-data suites skip when Stellaris isn't on disk.
