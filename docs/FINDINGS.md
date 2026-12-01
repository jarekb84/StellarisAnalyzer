# What's in a save, and how the app reads it

Checked against Stellaris 4.5.2 (Cygnus).

## Where the combat stats live

A `.sav` is a zip holding `meta` and `gamestate`. The gamestate is about 40 MB of Clausewitz text.
Each _Fleet Combat Stats_ popup is a top-level `message={ type="COMBAT_STATS" … combat_stats={ … } }`.
The message's `end` field is when the message expires. It's about two game-months after the battle,
and after that the stats are gone from every later save.

| Block                                       | Contents                                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `fleets` / `enemy`                          | Each side's fleets: id, owner country and name, fleet name, ship counts and losses per hull size, admiral and traits.               |
| `date`, `reason`                            | When the battle started, and why it ended (`no_more_enemies`, `we_disabled`, `we_escaped`, …). The message's own `date` is the end. |
| `damage_outgoing` / `_incoming`             | Per **weapon template × enemy fleet**: damage and base damage to hull, armor and shields.                                           |
| `hit_ratio_outgoing` / `_incoming`          | Per **weapon × target design × enemy fleet**: hits, misses and evades.                                                              |
| `targetables_killed_outgoing` / `_incoming` | Point-defense kills (missiles, strike craft) per enemy fleet.                                                                       |

- **`fleet_index`.** It always indexes the **enemy** side: the fleet we hit (outgoing), or the fleet
  that shot us (incoming).
- **`design` in `hit_ratio_*`.** It's the **target's** design. Incoming rows show which of _our_ designs
  drew fire. The target's bio-hull `growth_stage` sits next to it when it has one.
- **Support weapons.** Evasion and healing guns (`EVASION_GUN_3`, `HEALING_GUN_2`) shoot our own
  ships: their outgoing rows have `fleet_index=-1` and one of _our_ designs as the target. They
  aren't shots at the enemy.
- **Our loadouts.** Our designs' components are in `ship_design[id].growth_stages[i]` (one stage for
  hulls that don't grow): `ship_size`, then `section { component { template } }`. A ship's design and
  stage are `ships[id].ship_design_implementation.design` / `.growth_stage`. The player's fleets are
  `country[player].fleets_manager.owned_fleets`. Each import stores the loadouts of the designs our
  armed fleets fly (the newest save's version wins), so battles imported earlier can use them.
  Enemy loadouts are never read.
- **Slot size.** `size` in each `common/component_templates` entry: small, medium, large,
  extra_large, titanic, torpedo, point_defence, planet_killer (also aux and engulf for
  non-weapons). Stored on each battle's weapons at import.
- **Designs fitted with a weapon.** Read from our stored loadouts, not the battle: every design of
  ours whose newest loadout has the weapon, and how many of it fought. A battle's design id that no
  loadout has (replaced by an upgrade since) is matched by the design's name.
- **Efficiency.** It's damage ÷ base damage per layer. For example, a coilgun with 1158.39 damage on
  772.26 base is at 150% against shields.

### Not recorded anywhere

- Which of our fleets or ships fired a weapon. The app splits each weapon's damage and shots across
  the (fleet, design) pairs carrying it, weighted by how many of it they carry: our surviving ships
  at import, and the design's loadout at that growth stage. A weapon no surviving ship carries
  (ships lost in the battle, allies' ships, designs no imported save showed) stays "not matched".
  This can't show fleet auras, admirals or experience: two fleets with the same ships get the same
  share. See `src/features/battles/parts.ts`.
- What's recorded and what's split. Each slice of fire remembers which recorded rows it draws on
  and what share of each. A row of the report that holds all of each such row is as good as
  recorded (a weapon only one design in one fleet carries, a design only one fleet flies) and
  always shows. Anything less is a split, shown only with the report's estimates switch on, in
  italics.
- Damage taken per design. Split from each weapon × enemy fleet's damage by the hits each target
  design took, then across our fleets by how many of the design each flies. Their fire is never
  split by class, which would amount to showing their loadouts.
- Fleet power at the moment the battle started. The app uses the newest imported save dated at or before
  the start. Each import stores every armed fleet's `military_power`.

## Joining it with the rest of the save

| Need                                   | Where                                                                                                                                                                              |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| System name                            | `message.coordinate.origin` → `galactic_object[id].name`                                                                                                                           |
| Fleet power and ships after the battle | `fleet[id].military_power`, `fleet[id].ships` → `ships[id].ship_design_implementation.design`                                                                                      |
| Design name and hull                   | `ship_design[id].name`, `growth_stages[].ship_size`                                                                                                                                |
| Species                                | `country[id].founder_species_ref` → `species_db[id].name` / `class`                                                                                                                |
| War                                    | `war[id]`, where we're in `attackers` and they're in `defenders` (or the reverse). Ended wars are removed from the save, so a battle imported after its war ended has no war name. |
| Playthrough                            | The save-games subfolder name, e.g. `commonwealthofman_1251622081`. The gamestate itself has no id.                                                                                |

Names are rendered from the save's name blocks (`key`, `literal`, `variables`) through the game's
English localisation. They're resolved at import time and stored with the battle.

## Planets

Since 4.0 a planet's economy lives in the top-level `colony` table, not on the planet. Pop groups and
jobs say `planet=<id>`, but that id is the **colony's**.

| Need                         | Where                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which colonies are ours      | `colony[id].carrier.reference` → `planets.planet[id].owner` = the player (`player[0].country`)                                                          |
| Name, class, size, colonized | `planets.planet[id]`: `name` (name block), `planet_class`, `planet_size`, `colonize_date`                                                               |
| Designation                  | `colony.designation` (`col_foundry` → "Forge World" via localisation)                                                                                   |
| Pops, housing, stability…    | `colony.num_sapient_pops`, `total_housing`, `housing_usage`, `stability`, `crime`, `amenities`, `amenities_usage`                                       |
| Pops by species and stratum  | `colony.pop_groups` → `pop_groups[id]`: `key.species`, `key.category` (ruler, specialist, worker, civilian, assimilation…), `size`, `habitability`      |
| Jobs                         | `colony.pop_jobs` → `pop_jobs[id]`: `type`, `workforce`, `max_workforce`, and `pop_groups { pop_group amount }`                                         |
| Growth last month            | `colony.last_month_growth_data.growth_and_size.growth`; by cause in its `current_month_growth_details` (key/value pairs: Growth, Assembly, Emigration…) |
| Districts                    | `colony.districts` → `districts[id]`: `type`, `level` (how many are built), `zones` → `zones[id]`                                                       |
| Zones (specializations)      | `zones[id]`: `type`, `buildings` (ids). A district lists one id per slot; `4294967295` is an empty slot (none chosen, or not unlocked yet)              |
| Buildings                    | `colony.buildings_cache` → `buildings[id].type`                                                                                                         |
| Deposits                     | `planet.deposits` → `deposit[id].type`                                                                                                                  |
| Output                       | `colony.produces` (gross) and `colony.profits` (net of upkeep), per resource                                                                            |
| System, sector               | `planet.coordinate.origin` → `galactic_object[id]`; the sector whose `systems` lists it (`sectors[id]`, `owner`, `local_capital` = a colony id)         |
| Governors                    | `colony.governor` → `leaders[id].name.full_names`. The sector governor is the governor of the sector's `local_capital` colony.                          |
| Robots and machines          | `species_db[id].class` = `ROBOT` / `MACHINE`                                                                                                            |
| Who works a job              | `pop_jobs[id].pop_groups { pop_group amount }` → `pop_groups[id].key.species`; plus `automated_workforce` (automation, no pops)                         |
| Job efficiency               | `pop_jobs[id].bonus_workforce`: workforce the job's workers add beyond their numbers (see below)                                                        |
| Species traits, portrait     | `species_db[id].traits { trait="trait_…" … }`, `portrait` (`psionic_08`)                                                                                |

### What the numbers mean

- **Units.** Pops and jobs are in the planet view's units: a building's jobs come in hundreds.
- **Placeholder jobs.** Jobs with `max_workforce=-1` aren't jobs: `civilian` and `*_unemployment`
  hold idle pops; `assimilation` holds conquered pops being assimilated (they use no housing);
  others hold purge, livestock and so on. Only the first kind counts as idle.
- **Fill.** The list's fill is `housing_usage / total_housing`. It used to be pops ÷ housing (the
  player's spreadsheet formula), but specialists and robots use half a housing each and
  assimilating pops none, so pops can pass housing with room left: 8,724 pops in 7,000 housing
  used only 2,574 of it (124% vs 37%). Overcrowding is measured the same way: the defines stop
  growth once required housing ÷ housing reaches `OVERCROWDING_NO_GROWTH_THRESHOLD` (1.15) and
  shrink pops from `OVERCROWDING_DECLINE_THRESHOLD` (1.25).
- **Max colony size (estimated).** pops × `total_housing` ÷ `housing_usage`: the pops at which
  housing runs out if new pops need housing like the current ones. The real cap moves with the
  mix of strata and species.
- **Building slots.** A zone opens `max_buildings`, or the sum of its `zone_building_slots_add`
  (3 for city and rural specializations, 6 for the government zone). Open slots = slots − the
  zone's `buildings`.
- **Open jobs.** `max_workforce − workforce`, summed over real jobs.
- **Where pops without a job are.** Placeholder jobs hold them by species, like real jobs:
  `civilian` and `*_unemployment` (idle), `assimilation` (a whole species being assimilated:
  38,425 pops on one 2470 save, a tenth of the empire), `maintenance_drone`, `disconnected_drone`,
  `pre_sapient_*` and more.
- **Who works a job.** A real job's `pop_groups` amounts plus its `automated_workforce` add up to
  its `workforce` (on a 2440s save, 1,300 of a 2,600 physicist workforce was automated). Placeholder
  jobs can be off by one.
- **Job efficiency is bonus workforce.** 4.0 has no per-pop output multiplier: efficiency modifiers
  (`<job>_jobs_bonus_workforce_mult`, `pop_<job>_bonus_workforce_mult`,
  `pop_cat_<stratum>_bonus_workforce_mult`, `pop_bonus_workforce_mult`) give a job
  `bonus_workforce`, and it produces as if it had `workforce + bonus_workforce`. Miners at 200
  workforce had 283 bonus; physicists at 88, 11. The save keeps the total per job, not per species
  or source.
- **Logistic growth.** The defines (`NPop`, `LOGISTIC_POP_GROWTH_*`) grow pops on a logistic curve
  against a carrying capacity ("Colony Capacity", modifier `planet_carry_cap_add`) that isn't
  stored in the save. The app colours fill around 50% and shows the actual monthly change.

### The empire's budget

- **Where.** `country[player].budget.current_month`: `income` and `expenses` (both positive), each
  `category → resource → amount`, and `balance` (income − expenses). The market's monthly trades
  sit apart in `trade_income`, `trade_expenses` and `trade_balance` (category `monthly_trades`).
  `last_month` has the same shape. Categories are the economic categories in
  `common/economic_categories` (`planet_farmers`, `ships`, `edicts`, `orbital_mining_deposits`…)
  and localise by their own key ("Farming Jobs", "Ships"). Every category's root is `country`,
  so the tree doesn't say which are planets.
- **The top bar's change a month** is income − expenses over every category plus the market's
  trades. Planets are only part of it: on one 2416 save, planets netted +4,336 food and the
  empire +44 (the market sold 3,000, ships ate 397); planets netted −1,310 minerals and the
  empire −185 (mining stations made 1,618).
- **Planet output lags the budget.** Summed `colony.produces` matched `last_month`'s planet
  categories (energy 5,569 vs 5,655), not `current_month`'s (7,205), so each colony's tally is
  last month's. The Allocation tab shows the empire's balance from `current_month` (what the top
  bar shows) and the planets' split from their own tallies, and says so.
- **The top bar's tooltip lines** (Produced: Base, Stations, Starbases, Buildings, Trade Policy,
  Jobs; Consumed: Edicts, Megastructures, Ships, …; Monthly Trades) are the budget's categories
  rolled up the category tree in `common/economic_categories`: each category counts under its
  outermost ancestor that isn't `hidden = yes`. Hidden ones are `country`, `planets`,
  `planet_structures`, `diplomacy`, `country_container`, `planet_pops_traits` and a few more, so
  `planet_technician → … → planet_jobs` ("Jobs"), `orbital_mining_deposits → station_gatherers →
  stations` ("Stations"), `campaigns → edicts` ("Edicts"), `planet_pops_traits` (hidden) →
  `planet_pops` ("Pops"); `planet_automated_jobs` has no parent ("Automated Workforce"). The
  line's name is its key localised; the market's is `monthly_trades` ("Monthly Trades"). On the
  2416.12.03 save every line of the energy and food tooltips matched to the cent (energy: 9,600.32
  produced, 9,401.40 consumed, −51 traded, +147.92).
- **A save on the 1st holds a budget the game hasn't recounted.** The same empire saved on
  2416.12.01 had energy at −541 a month: starbase upkeep 970 instead of 602, jobs 7,260 instead
  of 7,431, and no `trade_policy` line at all (stored energy was the same to the decimal, so
  nothing had been paid in between). Two days later the save matched the tooltip. Every autosave
  falls on the 1st, so the Allocation tab notes it under the table for such a save.

### From the install folder

- **Deposits** (`common/deposits`): `planet_modifier` / `triggered_planet_modifier` keys say what a
  deposit does. `district_<type>_max_add` caps rural districts, `planet_max_districts_add` changes
  the slot count (blockers −1), `planet_<job>_<resource>_produces_add|mult` boosts a resource.
  Values can be `@variables` from `common/scripted_variables` (e.g. `@DISTRICTS_FROM_SR_DEPOSITS = 3`).
- **Strategic resources** are the `category = strategic | rare` entries of `common/strategic_resources`.
  On planets they come from `deposit_cat_rare_resource` deposits: gases (Fuming Bog, Bubbling
  Swamp), crystals (Crystalline Caverns, Crystal Forest), motes (Dust Desert, Dust Caverns).
- **Labs and strategic resources** (`common/buildings/05_research_buildings.txt`): physics labs
  cost volatile motes, biolabs (society) exotic gases, engineering facilities rare crystals.
- **Job strata** come from `category` in `common/pop_jobs`.
- **What species traits add to jobs.** A species trait's own `modifier` block (in `common/traits`,
  the entries without a `leader_class`) holds keys like `miner_jobs_bonus_workforce_mult = 0.15`
  (Industrious) or `worker_and_simple_drone_cat_bonus_workforce_mult = 0.025` (Strong). Those are
  static modifiers (`common/static_modifiers/24_static_modifiers_jobs.txt`) standing for several
  `pop_<job>_bonus_workforce_mult` or `pop_cat_<stratum>_bonus_workforce_mult` keys, each `= 1`.
  A trait reaches a job through `pop_<job>_…`, `pop_cat_<its stratum>_…` or
  `pop_bonus_workforce_mult`. Triggered trait modifiers aren't counted.
- **Zones** (`common/zones`) are mostly `inline_script`s (`common/inline_scripts/zones/*`, with
  `$PARAM$`s); the app expands them. `zone_sets` says which district slot takes a zone (`urban`,
  `food`, `energy`, `minerals`, `habitat_*`); `included_building_sets` which buildings it hosts.
- **Strategic deposits and extraction.** A strategic deposit adds 3 rural districts of one type and
  `planet_farmers_exotic_gases_produces_add` (0.1, with the tech). The matching rural zone
  (`zone_exotic_gases` in agriculture, `zone_volatile_motes` in generator, `zone_rare_crystals` in
  mining districts) turns those workers to it: `planet_<job>_<resource>_produces_add = 0.75`.
- **What a city zone consumes.** Its buildings' `resources.upkeep`, from `common/buildings`. A
  building is in several `building_sets` (a physics lab: `research`, `physics`), so it counts under
  its narrowest set, and a zone under the set it hosts that the fewest zones share. Ties go to the
  first file in load order (core labs in `05_research_buildings` before cosmic-storm buildings):
  physics → motes, society → gases, engineering → crystals, research → gases, foundry → motes,
  factory, unity and trade → crystals.
- **Icons.** Resources: `gfx/interface/icons/resources/<key>.dds`; districts:
  `gfx/interface/icons/districts/<type>.dds`; zones: the sprite in their `icon`; stats: `GFX_text_*`
  sprites; jobs: `gfx/interface/icons/jobs/job_<name>.dds`, where the name is the job's
  `swappable_data.default.icon` (`dystopian_telepath` → `telepath`) or else its key. All
  uncompressed 32-bit DDS.
- **Species pictures.** `species_db[id].portrait` names a portrait (`psionic_08`) in
  `gfx/portraits/portraits`: an animated 3D model (`entity`) with texture files, so there's no
  flat icon per species to show.

### Not recorded

- **A planet's real district cap.** The app estimates planet size plus deposit adjustments. Capital
  buildings, habitats and techs add slots the save doesn't list, so where more is built than that
  explains, the planet is treated as full (it is, in game).
- **Carrying capacity** for logistic growth (see above).
- **When a building slot unlocks.** Zones can unlock slots per district built
  (`districts_per_building`); the app counts a zone's full slot count.

## Leaders and governors

| Need                    | Where                                                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| The player's leaders    | `country[player].owned_leaders` → `leaders[id]`                                                                                               |
| Leaders for hire        | `country[player].modules.standard_leader_module.leaders` (the recruitment pool; their `country` isn't the player's)                           |
| Name, class, level, age | `leaders[id].name.full_names`, `class` (official, commander, scientist, envoy), `level`, `age`                                                |
| Traits                  | `traits="leader_trait_…"`, repeated; subclasses are traits too (`subclass_official_governor`)                                                 |
| Where a leader serves   | `leaders[id].location { type id }`: `planet` + a **colony** id, `ship`, `army`, `spy_network`, `galactic_community`, `federation`; none: free |
| Governor                | `colony[id].governor`. A `planet` location is a governorship only when that colony names the leader.                                          |
| Ruler, council          | `country.ruler`; `country.government.council_positions` → top-level `council_positions.council_positions[id].leader`                          |

- **Councilors keep their other post.** A governor or an admiral can also hold a council seat.
- **Several leaders share a name.** Names come from the species' name list, so two "Lokorik"s are
  normal; the app keys leaders by id.

### From the install folder

- **Trait effects** (`common/traits`, the entries with `leader_class`): `planet_modifier` applies to
  the colony the leader governs; `sector_modifier` to every system of the sector when the leader
  governs the sector capital, **but not to planets with their own governor**
  (`000_documentation_leader_traits.txt`). Triggered variants come in exclusive pairs (gestalt,
  nomad, hive…); the app reads the regular empire's.
- **Output keys.** `planet_jobs_<resource>_produces_mult` (all jobs), `planet_<category>_<resource>_produces_mult|add`
  (`planet_miners_minerals_produces_add`), `planet_jobs_<stratum>_produces_mult`, `planet_jobs_produces_mult`.
  Upkeep, stability, crime, housing and build-speed keys are effects too but don't make anything.
- **What a job makes** (`common/pop_jobs`): `resources { category = planet_miners produces = { minerals = 4 } }`,
  per job of 100 workforce. Some jobs use inline scripts (`output/foundry_output`). Triggered
  `produces` blocks are job swaps and civic variants. The planet's output is about 2–3× its jobs'
  base: the rest is modifiers, and a governor's percentage adds to those, so it multiplies the
  **base**, not the planet's output.

## Browser constraints

- **The install folder.** Chromium refuses File System Access handles under `C:\Program Files` (and
  other system folders), which is where Steam installs Stellaris. Two routes aren't blocked:
  - a drag-and-drop of the folder (legacy entries API);
  - `<input webkitdirectory>`.

  The app supports both, and caches what it read (about 15 MB of localisation, weapon templates,
  deposits, jobs, and 178 weapon icons decoded from DDS) in IndexedDB.
- **The save games folder.** It's under Documents, which _is_ allowed. Its handle is kept in IndexedDB.
  After a browser restart, Chrome or Edge asks to re-allow access on the first Import click, unless you
  chose "Allow on every visit".
- **Speed.** Parsing runs in a web worker and takes about 0.4 s per save (battles and 22 colonies,
  unzip included). The app slices the top-level sections it needs, indexes their children with one
  brace scan, and parses only the entries it references. See AGENTS.md for why it doesn't use jomini.
