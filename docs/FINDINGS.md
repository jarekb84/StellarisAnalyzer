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
  drew fire.
- **Efficiency.** It's damage ÷ base damage per layer. For example, a coilgun with 1158.39 damage on
  772.26 base is at 150% against shields.

### Not recorded anywhere

- Which of our fleets or ships fired a weapon.
- Damage taken per design.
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

## Browser constraints

- **The install folder.** Chromium refuses File System Access handles under `C:\Program Files` (and
  other system folders), which is where Steam installs Stellaris. Two routes aren't blocked:
  - a drag-and-drop of the folder (legacy entries API);
  - `<input webkitdirectory>`.

  The app supports both, and caches what it read (about 15 MB of localisation, weapon templates, and
  178 weapon icons decoded from DDS) in IndexedDB.
- **The save games folder.** It's under Documents, which _is_ allowed. Its handle is kept in IndexedDB.
  After a browser restart, Chrome or Edge asks to re-allow access on the first Import click, unless you
  chose "Allow on every visit".
- **Speed.** Parsing runs in a web worker and takes about 0.3 s per save. The app slices the top-level
  sections it needs, indexes their children with one brace scan, and parses only the entries a battle
  references.
