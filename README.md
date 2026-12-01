# Stellaris Analyzer

A web app that reads your Stellaris saves and keeps what it finds, so you can see trends and act
on them instead of clicking through every planet or keeping a spreadsheet. It has three tools.

**Planets.** Every colony you own, from every save you import:

- **Overview:** role, pops, fill (housing used ÷ housing), growth, open jobs, idle pops, free districts,
  open building slots, strategic resources (monthly output, a dot per deposit) and alerts as icons.
  Cells are coloured only when they call for a decision: fill in the 40–60% growth sweet spot,
  under 200 open jobs (build), over 600 (hold off), 200+ idle pops, room to build. Pops, growth,
  open jobs and idle pops have a small change and **sparkline** beside them, against the previous
  import, ~1 year, ~5 years or the first one.
- **Groups and totals** on every tab: an **All planets** row totals each column that adds up
  (output per resource, districts built of their cap, pops, open jobs, idle pops, room to build).
  Group by sector, designation or plan and each group gets the same row; fold groups one by one or
  all at once for a summary table (how much food your agri-worlds make, how many of their districts
  are built). Groups go A–Z, or by planets or pops ("Groups by"); sorting by a column that adds up
  orders them by its totals. Planets go A–Z until a column is sorted.
- **Population:** estimated max colony size (pops at which housing runs out), fill, growth (hover for causes), open jobs by stratum, idle robots, organic /
  robot / machine pops, main species.
- **Jobs & species:** rows of jobs, species or planets, each opening onto the other two in the
  order you pick: a job's planets then who works it there, a species' planets then its jobs (or its
  jobs then where), a planet's jobs and its species as two lists. Each row has its pops (workers,
  for a job) with change and sparkline, its share of the rows beside it with a bar, jobs, open
  jobs, idle pops, **job efficiency** (bonus workforce from traits, buildings and technologies),
  what species **traits** add (a species in a job: its bonus there; a species: the job its traits
  suit best; a job: its best-suited worker), and what it's mostly made of ("Enforcer 100%").
  Pops without a real job show under their placeholder (Civilian, Undergoing Assimilation…) in
  italics. Find a row by name. How many telepaths do you have, and where? Rows: Jobs, then find
  "telep".
- **Land & resources:** city, generator, mining and agriculture districts against the deposit cap,
  other districts, zones in place, strategic resources, other deposit bonuses.
- **Output:** each planet's monthly **production**, **consumption** (upkeep) or **net**, one sortable
  column per resource (hover a value for all three), beside its governor: sort production by alloys
  to find the forge worlds a governor's bonus would help, or net by energy to find side industries
  running a deficit.
- **Allocation:** how your planets are spent, by designation, plan or sector, for deciding what to
  designate next. Donuts of each group's share of the planets, the pops and one resource's making
  and using, with the numbers beside them (sort by any column). Groups that specialise wear their
  resource's colour from the game (mining red, agri green, forge purple). Then every resource's
  **balance for the whole empire** as the top bar's tooltip has it: net, produced, consumed and
  market trades, marked **short** or **thin**, and a caret opens the tooltip's lines (Jobs,
  Starbases, Megastructures, …). Beside them, which groups make it and which use it. Point at a
  group to light up what it makes; pick a resource to light up who makes most of it; click a
  group to pin it. Minerals short? See which designations make them and which eat them on one
  line. A save made on the 1st of a month (every autosave) can differ from the top bar; a save
  from a few days later matches it.
- **Plan:** set what each world should become (and notes), next to the roles it suits and **which
  zone to put in each district's specialization slots**. Advice comes from what the planet has, not
  what's built: size, district room, and strategic deposits. A deposit lets one rural district
  extract it (gases in agriculture, motes in generator, crystals in mining districts), and the city
  zone whose buildings consume it pairs with it (gases → society research, motes → physics or
  foundries, crystals → engineering, factories, unity or trade), read from the game's own files.
  The strategic resource columns repeat here.
- **Cues:** idle pops and where to resettle them, jobs running out, housing full, stability, crime,
  amenities, a sector without a governor, enforcers where crime is already low, soldiers, a plan
  that doesn't match the designation.
- **Balance:** planets planned and set up per role, and your research output by field.
- Click a planet for its full breakdown: output as surplus and deficit icons, zone advice with
  reasons, pops by species and stratum, every job, districts, zones, buildings, deposits, and
  larger trend charts.

Hide the sidebar with « for more room; the table's header and planet column stay in view as you
scroll.

**Governors.** Which leader should govern which planet, from their traits and what each planet
makes:

- **By planet:** its governor now and what their traits add, the best pick (wherever they serve
  now) and how much more they'd add, sorted by that gain. A sector capital's governor also counts
  their sector bonus on the sector's planets without a governor of their own. Planets no trait
  helps get the highest-level free leader.
- **By leader:** what each leader's traits boost (planet and sector), what they add now, and the
  colonies they'd add the most to.
- **Reshuffle:** the set of moves that adds the most across the empire, one leader per colony, so a
  leader who suits five planets goes where they matter most.
- **Your tiers:** gains are weighed by how much you value each resource (S alloys, A unity and
  research, B energy, minerals, consumer goods, trade and strategic resources, C food), each tier
  counting double the one below. Change any of them above the table.
- Choose whether admirals and generals (they'd leave their fleet) and leaders for hire count.

Values are estimates: a trait's +10% adds to the base output of the jobs it covers, read from the
game files, and the save doesn't record what each job makes after other bonuses.

**Battles.** Every fleet battle, with the per-weapon tables the in-game _Fleet Combat Stats_ window
can't show:

- **Three sections to jump between**, each a table you open row by row (▸), or all at once:
  - **Summary:** each side (ships, losses, power before and after, damage dealt and taken), then its
    fleets, then their ships, with the share of the enemy's fire each drew and how much it dodged.
  - **Damage:** each of our weapons opens onto **the enemy classes it hit** and **our ships
    equipped with it** (from your ship designs, even ones that weren't in the fight, with how many
    each carries). Their weapons open onto the ships of ours they hit, or group by their fleet.
  - **Defenses:** our ships under their fire, or theirs under ours: who drew fire, how much they
    dodged, and which layers soaked it, by fleet, ship or the weapon that hit them.
  - Child rows say how they relate to the row above ("hit by", "hit"), and the first column's
    heading names every level.
- **Weapons show their slot** (S, M, L, X, T for titan, G for torpedo, P for point defense, H for
  hangar) beside their damage type.
- **Cells read six ways**: damage with its % of the column beside it (the default), damage with
  its % of all damage, damage alone, % of the column (a weapon's part of all hull damage), % of all
  damage, or efficiency. The two numbers line up as columns. **Bars** puts a share bar under every
  damage cell, so the big ones stand out. **Colour** shows effectiveness by default (green: the
  weapon suits that layer, red: it doesn't, none near 100%), or damage heat, or nothing. Hover a
  cell for every reading. All three choices are remembered.
- **Hit / dodged / missed** per weapon, and **point-defense interception** of their missiles.
- **Enemy classes and fleets.** Class names and hulls only, never loadouts; their weapons are shown
  for their whole side and per fleet as damage, never per class.
- **Fleet power before and after the battle.** "Before" comes from the newest imported save dated before
  the fight.
- **Plain-language takeaways**, such as "they lean on armor" or "their main weapon is anti-shield, so
  move some defense to armor".
- **History by playthrough**, grouped by **species** (or empire, war, system, date).

It runs entirely in your browser. Saves are read locally and never uploaded. The history is stored in
the browser's IndexedDB, so it stays after the game has rotated a save away.

## Using it

Use **Chrome or Edge**. Opening the saves folder needs the File System Access API, which Firefox
doesn't have. In Firefox, use _Open a save file_ instead.

1. **Setup → Game data.** Drag your Stellaris install folder onto the drop box. To find it in Steam:
   right-click Stellaris → Manage → Browse local files.
   - Browsers won't let a site _open_ folders under `C:\Program Files`, but dropping a folder works.
   - The app reads the English localisation, weapon templates, icons, leader traits, and the
     deposit, job, zone, building, resource and economic category definitions.
   - Repeat this after a game update, or when the app asks (a new version reads more). Then click
     **All new** to re-read your saves.
2. **Setup → Save games folder.** Pick `Documents\Paradox Interactive\Stellaris\save games`.
3. Save in-game (or let an autosave happen), then click **Import latest save**. **All new** imports
   every save you haven't imported yet, oldest first, including older ones still on disk, so planet
   trends start with a few points.
4. You can also drop a `.sav` file anywhere on the page.

**Set autosaves to monthly or yearly** in the game options and import now and then: each import adds
a point to every planet's trends. The game keeps a battle's combat stats for only **about two in-game
months**, so import within that window after a fight.

**Setup → History** downloads a JSON backup (battles, planet and leader snapshots and your plans), or merges one
back in. Clearing this site's data in the browser deletes the history.

### What the game doesn't record

- **A planet's real district cap.** Free districts are estimated from planet size and deposits;
  capital, habitat and tech bonuses aren't in the save.
- **Colony capacity**, which the growth curve follows. Fill uses housing used ÷ housing, the
  closest number the save keeps, and max colony size is estimated from it.
- **Which of your fleets or ships fired a weapon.** Damage is recorded per weapon and per _enemy_
  fleet only. A battle report shows only recorded numbers until you tick **Estimate per-fleet and
  per-ship numbers** (top of the report; it's remembered). A number that's certain still shows
  without it, such as a weapon only one design in one fleet carries. With it on, each weapon's
  damage is split across your surviving ships that carry it, by how many they carry, and shows in
  italics. A fleet aura or admiral bonus doesn't show in those splits.
- **Damage taken per design.** Shots, hits and dodges per design exist, but damage doesn't; with
  estimates on it's split by the hits each design took.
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

## Deploying to Cloudflare

The site runs as a Cloudflare Workers project that serves the build as static assets.
`wrangler.jsonc` says so: no server code, the files in `dist/`, and no single-page-app fallback
(routes are `#tool/path`). With the project connected to this repository, every push to `main`
builds and deploys. Its build settings:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

The site's data lives in each visitor's browser, per origin, so moving to another host (or
domain) starts with an empty history there: download a backup first (Setup → History) and merge it
in on the new site.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` checks, builds and publishes the site on every push to `main` (or
`master`). It needs no secrets. The build uses relative paths, so any repository name works.

Set it up once:

1. **Create the repository and push.** With the GitHub CLI:

   ```
   gh repo create StellarisAnalyzer --public --source . --push
   ```

   Or create an empty repository on github.com, then:

   ```
   git remote add origin https://github.com/<you>/StellarisAnalyzer.git
   git push -u origin main
   ```

   Pages on a private repository needs a paid GitHub plan, so make it public unless you have one.
2. **Turn on Pages with GitHub Actions as the source.**
   - On the web: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   - Or from the CLI:

     ```
     gh api -X POST repos/<you>/StellarisAnalyzer/pages -f build_type=workflow
     ```

3. **Run the first deploy.** The push in step 1 already started a run, but it fails if Pages wasn't on
   yet. In that case, re-run it from the **Actions** tab, or run
   `gh workflow run "Deploy to GitHub Pages"`.
4. **Open the site** at `https://<you>.github.io/StellarisAnalyzer/`. The URL also appears on the
   workflow run and under Settings → Pages.

There is nothing else to configure:

- The workflow declares its own permissions (`pages: write`, `id-token: write`), so the repository's
  default _read_ workflow permission is fine.
- No tokens or secrets are needed.

If a deploy is rejected with "Branch is not allowed to deploy to github-pages", go to **Settings →
Environments → github-pages → Deployment branches** and add the branch you push to.
