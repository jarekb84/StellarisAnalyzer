# Stellaris Battle Debrief

A web app that reads your Stellaris saves and keeps a history of every fleet battle, with the per-weapon
tables the in-game _Fleet Combat Stats_ window can't show:

- **Weapon × hull/armor/shields tables** for both sides, with totals and three views: damage, % of all
  damage, and efficiency against each layer.
- **Hit / dodged / missed** per weapon, and **point-defense interception** of their missiles.
- **Which of your designs drew fire**, and how well each one dodged.
- **Enemy classes engaged.** Class names and hulls only, never loadouts.
- **Fleet power before and after the battle.** "Before" comes from the newest imported save dated before
  the fight.
- **Plain-language takeaways**, such as "they lean on armor" or "their main weapon is anti-shield, so
  move some defense to armor".
- **History by playthrough**, grouped by **species** (or empire, war, system, date). Click a species to
  see every battle against it merged, plus a per-battle table that shows them adapting over the war.

It runs entirely in your browser. Saves are read locally and never uploaded. The history is stored in
the browser's IndexedDB, so a battle stays after the game has rotated its save away.

## Using it

Use **Chrome or Edge**. Opening the saves folder needs the File System Access API, which Firefox
doesn't have. In Firefox, use _Open a save file_ instead.

1. **Setup → Game data.** Drag your Stellaris install folder onto the drop box. To find it in Steam:
   right-click Stellaris → Manage → Browse local files.
   - Browsers won't let a site _open_ folders under `C:\Program Files`, but dropping a folder works.
   - The app reads only the English localisation, the weapon templates and the weapon icons.
   - Repeat this after a game update.
2. **Setup → Save games folder.** Pick `Documents\Paradox Interactive\Stellaris\save games`.
3. After a battle, save in-game (or let an autosave happen), then click **Import latest save**.
   **All new** imports every save you haven't imported yet, oldest first.
4. You can also drop a `.sav` file anywhere on the page.

The game keeps a battle's combat stats for only **about two in-game months**, so import within that
window. **Set autosaves to monthly** in the game options: "Import all new" then catches everything, and
"power before" comes from a save close to the battle.

**Setup → Battle history** downloads a JSON backup, or merges one back in. Use it to move to another
browser, or to share a war with someone. Clearing this site's data in the browser deletes the history.

### What the game doesn't record

- **Which of your fleets or ships fired a weapon.** Damage is recorded per weapon and per _enemy_ fleet only.
- **Damage taken per design.** Shots, hits and dodges per design exist, but damage doesn't.
- **Fleet power at the moment the battle started.** The app uses the newest earlier save instead.

[docs/FINDINGS.md](docs/FINDINGS.md) has the details of what's in the save and how it's read.

## Development

```
npm install
npm run dev        # http://localhost:5173
npm run check      # typecheck + lint + unit tests
npm run smoke      # end-to-end in Edge against your real game install and newest saves
npm run build      # static site in dist/
```

- **Real-data tests.** `src/parse/save.test.ts` and `npm run smoke` read the local Stellaris install and
  your newest saves. Override the paths with `STELLARIS_GAME_DIR` and `STELLARIS_SAVE_DIR`. Both skip
  themselves when Stellaris isn't installed, as on CI.
- **Storage is per origin.** The local dev server has its own IndexedDB, so history imported on
  `localhost` won't show up on the deployed site.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` checks, builds and publishes the site on every push to `main` (or
`master`). It needs no secrets. The build uses relative paths, so any repository name works.

Set it up once:

1. **Create the repository and push.** With the GitHub CLI:

   ```
   gh repo create StellarisBattleDebrief --public --source . --push
   ```

   Or create an empty repository on github.com, then:

   ```
   git remote add origin https://github.com/<you>/StellarisBattleDebrief.git
   git push -u origin main
   ```

   Pages on a private repository needs a paid GitHub plan, so make it public unless you have one.
2. **Turn on Pages with GitHub Actions as the source.**
   - On the web: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   - Or from the CLI:

     ```
     gh api -X POST repos/<you>/StellarisBattleDebrief/pages -f build_type=workflow
     ```

3. **Run the first deploy.** The push in step 1 already started a run, but it fails if Pages wasn't on
   yet. In that case, re-run it from the **Actions** tab, or run
   `gh workflow run "Deploy to GitHub Pages"`.
4. **Open the site** at `https://<you>.github.io/StellarisBattleDebrief/`. The URL also appears on the
   workflow run and under Settings → Pages.

There is nothing else to configure:

- The workflow declares its own permissions (`pages: write`, `id-token: write`), so the repository's
  default _read_ workflow permission is fine.
- No tokens or secrets are needed.

If a deploy is rejected with "Branch is not allowed to deploy to github-pages", go to **Settings →
Environments → github-pages → Deployment branches** and add the branch you push to.
