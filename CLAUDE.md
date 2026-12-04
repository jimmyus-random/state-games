# The State Games — Tech Summary

Browser-only, data-driven **battle-royale text simulator**. Tributes from randomly chosen U.S. states are dropped into an arena; the engine generates narrated events phase by phase (Cornucopia → Day → Night → Fallen announcement → Day…) until one survivor remains. The user is a spectator who clicks to advance; there is no player control during the game.

Read this file instead of re-parsing the codebase. Update it when architecture, data schemas, or conventions change.

## Running

- No build step, no package.json, no tests. Vanilla ES modules + Tailwind via CDN (`index.html`).
- Must be served over HTTP (JSON is loaded with `fetch`): `python3 -m http.server 8080` from this folder, then open `http://localhost:8080`.
- External network deps: Tailwind CDN, DiceBear avatar API (`api.dicebear.com/7.x`).

## File map

| File | Role |
|---|---|
| `index.html` | Three screens: `#setup-screen`, `#game-screen` (event log, history accordion, tribute sidebar), `#fallen-overlay`. Loads `js/main.js`. |
| `css/styles.css` | Custom styles (cards, sidebar status colors, winner screen). Tailwind utility classes used inline too. |
| `js/main.js` | Bootstrap (fetches all `data/*.json`), DOM event wiring, **phase state machine** (`currentPhase`), profile handlers. Owns the single `gameState`. |
| `js/engine.js` | Core simulation. **No DOM access.** Tribute generation, event selection/resolution, effects, hunger/thirst, drama weight, winner check, eulogies. Mutates `state` in place and returns `{ events, deaths, newState }`. |
| `js/alliances.js` | Alliance formation (probabilistic, per-phase), stability decay, dissolution, helpers (`sameAlliance`, `adjustAllianceStability`). |
| `js/ui.js` | All rendering. Reads state only (no mutation). Phase subtitles reflect real state: the Cornucopia line depends on whether anyone died; day lines (`DAY_LINES`/`getDayFlavor`) use an `arenaSnapshot` (alive count, share hungry/thirsty) taken in main.js before the day runs, rotating lines by day. Setup grid, event log, history accordion, sidebar (status colors/icons, alliance + inventory `<details>`), fallen overlay, winner screen ("How It Ended": all events from the final cycle, i.e. `e.cycle === state.cycle`, with the last death tagged "The Final Blow"; then up to 3 Notable Moments from earlier cycles; then a "Spectator's Assessment"). |
| `js/gamemaster.js` | Settings defaults (`getDefaultSettings`) and "Gamemaster profiles": save/load/delete in `localStorage` key `state_games_profiles`, JSON export/import. |
| `js/names.js` | Name generation by state's `culture` from `names.json`. |
| `js/text.js` | Text templating: `fillText` (event `{A}`/`{B}` placeholders, pronouns, weapons) and `fillPronouns` (`{he}`/`{his}`… in backgrounds and eulogies). |
| `js/faces.js` | DiceBear avatar URL, seeded by tribute name. Currently uses `avataaars` / `avataaars-neutral` styles. |
| `data/states.json` | 50 states: `name`, `abbreviation`, `region`, `culture`, `neighbors` (neighbors currently unused by code). |
| `data/roles.json` | 10 roles: hunter, survivalist, strategist, charmer, brute, scout, healer, coward, leader, wildcard. Each: `background_templates` (`{name}`/`{state}`), `attribute_modifiers`, `alliance_modifier`, `starting_item_weights`; wildcard has `is_wildcard: true`. |
| `data/items.json` | 28 items; types: weapon(8), tool(8), food(5), armor(4), water(3). `stats.attack_bonus` / `defense_bonus`, `rarity`, `cornucopia_zone`. |
| `data/names.json` | 11 cultures (new_england, appalachian, southern, cajun, midwestern, texan, southwestern, hispanic, pacific, nordic_scandinavian, mountain_west) → `male`, `female`, `surnames`. |
| `data/events_cornucopia_day.json` | 80 events (25 cornucopia, 55 day). |
| `data/events_night.json` | 50 night events. |

## Game flow (main.js phase machine)

`setup` → BEGIN → `cornucopia_intro` → (`runCornucopia`) `cornucopia` → (`runFallenAnnouncement`) `cornucopia_announcement` → (`runDayPhase`, cycle++) `day` → (`runNightPhase`) `night` → (`runFallenAnnouncement`) `announcement` → Continue → `day` … → `ended` when ≤1 alive (`checkWinner`). Restart = `location.reload()`.

Setup screen: state count slider (2–25), tributes per state (1–4); changing either regenerates the whole roster. Names (`.tribute-name-editor` input) and backgrounds (`.tribute-bg-editor` textarea) are editable per tribute via `handleTributeEdit` in main.js. A rename also replaces the old name inside the background text. Blank names are rejected. The avatar stays the same (faceUrl isn't regenerated).

## Core data model

**Tribute**: `id, name, gender, state, state_abbreviation, role, role_name, background, faceUrl, attributes{STR,AGI,PER,INT,WIS,CHA,CON}, effective_attributes, hunger(0–100), thirst(0–100), inventory[item copies], statuses[], alliance_id, alliance_likelihood(0–100), alive, kills, cycle_died, cause_of_death`.

**Profiles**: `{ name, settings, tributes }`. `initGame(profile)` restores `profile.tributes` when present (via `restoreTribute`: new id, in-game fields reset, inventory copied); otherwise it generates a random roster from settings. Changing the slider or the per-state count always regenerates.

**State** (`initGame` → `buildState`): `tributes, alliances, cycle, phase, dramaWeight, deaths_this_cycle[ids], events_this_phase, all_events, winner, settings`.

**Alliance**: `id, color_index(1–10), members[ids], stability(starts 80), formed_cycle`.

**Settings** (`getDefaultSettings`): `tributes_per_state, state_count, male_ratio, hunger_rate, thirst_rate, drama_weight_start, drama_weight_rate, alliance_frequency, max_alliance_size, cornucopia_items_total, allow_same_state_alliances, neighbor_state_alliance_bonus, same_state_alliance_bonus`. Optional `role_weights` is read by `selectRole` but not in defaults or UI. `cornucopia_items_total` is unused.

## Mechanics

- **Attributes**: base 8 + role modifier + random −3..+3 (clamped 1–20); wildcard rolls 6–14. Effective attrs penalized by statuses: Starving (STR−2, AGI−2), Parched (AGI−3, PER−2), Wounded (STR−2, AGI−1).
- **Phase loop** (`runPhase`): each alive, unprocessed tribute picks one valid event (solo or duo) by weighted random; duo partner chosen weighted (allies favored for alliance/social events, disfavored for others). Each tribute is in at most one event per phase.
- **Event weight**: `weight_base × dramaWeight^drama_multiplier × (1 + hunger/100 × hunger_weight) × (1 + thirst/100 × thirst_weight) × needBoost`. `needBoost`: events tagged at load (`tagSustenance`) as `provides_food` / `provides_water` (restore effects or food/water items) get up to ×(1+`NEED_BOOST_MAX`=6) as hunger/thirst rises from 40 to 100.
- **Drama weight**: starts 1.0, rises each phase by `drama_weight_rate` + a bonus for deaths so far, capped at 5. Pushes toward violent events and speeds alliance decay.
- **Resolution types**: `always` (first outcome), `combat` (optional `escape` if defender AGI+d20 ≥ 12 + 2×(drama−1), so escapes get harder late in the game; else attacker STR+weapon+d10 vs defender CON+armor+AGI/2+d10 → `A_wins`/`B_wins`), `alliance_check` (avg alliance_likelihood → `success`/`fail`), `attribute_check:STAT:DC` (stat+d20 ≥ DC), `random:PCT`.
- **Hunger/thirst** (`updateHungerThirst`, runs *after* the phase's events): grow each phase by rate × `max(0.3, 1 − CON/40)` (default rates hunger 5, thirst 6; profiles saved before this change may still have 8/10). Tributes then eat/drink from inventory (`consumeSupplies`) at ≥`CONSUME_THRESHOLD` (50), choosing the smallest item that covers the need. Food/water items carry `stats.hunger_restore`/`thirst_restore`. Statuses at ≥40 (Hungry/Thirsty) and ≥70 (Starving/Parched). Tributes at ≥95 are checked in **random order**, and each dies if d20+CON < 15. Checks stop once one tribute is left. Each death produces a narrated `environmental` event (`NATURAL_DEATH_TEXT`) that's added to the phase's events.
- **Final alliance break** (`breakFinalAlliance`): after each day/night, if every survivor is in one alliance it dissolves, with a narrated event. Without this, allied final tributes never fight each other.
- **Last-survivor guard**: `runPhase` stops handing out events once ≤1 tribute is alive, and `checkWinner` runs after the cornucopia, each day and each night. No event kills both participants, so every game ends with exactly one winner.
- **Event alliances**: an outcome with `alliance_form: true` (in A or B effects) calls `formAllianceFromEvent` after both sides' effects apply. It creates a new alliance if both are unallied, or the unallied one joins the other's alliance if it has room (`max_alliance_size`). If both are in different alliances, nothing changes.
- **Random alliances**: after cornucopia and each day, unallied pairs roll `(likeA+likeB)/200 × alliance_frequency + geo bonus` (cap 0.9); 30% chance to join an existing alliance with room instead. Stability decays `2 + (drama−1)×3` per day/night; below 30 there's a break chance. Dead members are pruned; alliances of ≤1 dissolve.

## Event JSON schema

```jsonc
{
  "id": "unique_id",
  "phase": ["cornucopia" | "day" | "night"],
  "category": "forage|combat|social|shelter|environmental|alliance",
  "participants": 1 | 2,
  "resolution": "always|combat|alliance_check|attribute_check:STAT:DC|random:PCT",
  "attacker": "A",                    // combat only, optional
  "weight_base": 1.2, "drama_multiplier": 1.6, "hunger_weight": 0.3, "thirst_weight": 0.3,
  "conditions": {
    "A": { "alive": true, "min_STR": 10, "max_AGI": 12, "min_hunger": 40, "max_thirst": 60,
           "has_item": "knife", "has_item_type": "weapon", "in_alliance": true, "min_items": 1 },
    "B": { /* same keys (no min/max_thirst or min_items for B) */ },
    "relationship": "allied|not_allied|enemy_or_neutral|same_state",
    "min_cycle": 2
  },
  "outcomes": {
    "<success|fail|A_wins|B_wins|escape>": {
      "text": "{A} ... {B} ...",      // see "Event text" below
      "A_effects": { /* see below */ }, "B_effects": { }
    }
  }
}
```

**Event text** (`js/text.js`, filled before effects apply). `{A}`/`{B}` give the full "Name (ST)" on first mention and the first name after that (full name every time if both share a first name). `{X_full}` and `{X_first}` force one form. `{X_he|him|his|himself}` are pronouns from gender; capitalize the field (`{X_He}`) to capitalize the word. `{X_weapon}` is the first weapon, lowercased (`bow and arrows`), or `fists`; only write it as `with {X_his} {X_weapon}`. Cause strings follow the same rule (full name on first mention).

**Writing style** (owner's choice): gritty, blunt young-adult voice. Present tense, short plain sentences, and the outcome always explicit (who died, who got hurt, who got what), usually 15 to 30 words. No aphorisms, coy hints, em dashes or purple prose. In two-tribute sentences, use names rather than subject/object pronouns, since both may be the same gender. Don't use terms or quotes from *The Hunger Games* (no "Gamemakers", "Capitol", "May the odds…"); the game's text must be original.

**Effects keys**: `dead` + `cause` (supports `{A}`/`{B}`), `kills` (put on the killer), `hunger`/`thirst` (add), `hunger_restore`/`thirst_restore` (subtract), `wound`, `heal_wound`, `add_item`/`add_item_2` (item id or `random_weapon|random_food|random_tool|random_item`), `remove_item` (id or `random_food|random_item`), `status_add`/`status_add_2`/`status_remove` (string or array; e.g. `Sheltered`, `Hidden`), `alliance_break` (dissolves the whole alliance), `alliance_leave` (only this tribute leaves; dissolves if ≤1 member remains), `steal_item` (move a random item from the other participant to this one), `alliance_stability_change`, `<STAT>_change`, `alliance_form` (A and B join one alliance; see Mechanics).

## Known quirks / gotchas

- Engine mutates state in place. `newState` is the same object.
- Cycle 0 = the Cornucopia. The fallen overlay for it is titled "NIGHT AFTER THE CORNUCOPIA", and eulogies say "at the Cornucopia" instead of "on day 0" (`{when}` placeholder in `eulogyTemplates`).
- Balance (simulated, 12 states × 2, default settings): games average about 13–14 days, and starvation/dehydration cause about 2% of deaths. Event hunger/thirst increases were halved in the data. If you rebalance, re-simulate (see Testing) and watch for stalemates: two well-supplied survivors who keep escaping.
- Neighbor-state alliance bonus ignores `states.json` neighbors; every non-same-state pair gets `neighbor_state_alliance_bonus × 0.5`.
- UI builds HTML with template strings + `innerHTML` (names, backgrounds, event text are not escaped). Imported profiles are trusted.
- Weapon bonus uses only the first weapon in inventory; armor bonuses stack.
- `allianceCounter` is module-global and never reset between games (only on reload).

## Testing

No test suite. The engine is DOM-free, so you can run headless simulations with Node (v22+ loads these ES modules directly): import `js/engine.js` and `js/names.js`, call `loadEngineData`/`loadNameData` with the parsed `data/*.json`, then loop `runCornucopia` → `runDayPhase`/`runNightPhase` until `state.phase === 'ended'`. `node --check --input-type=module < js/<file>.js` checks syntax for the DOM files.

## Conventions

- Keep `engine.js`/`alliances.js` DOM-free and `ui.js` mutation-free.
- New content goes in `data/*.json`, not code.
- Every outcome's `text` must name (`{A}`/`{B}`) each participant its effects touch, especially anyone who dies. Otherwise the ☠ in the log lands next to the wrong name. New event fields require matching logic in `checkConditions` / `applyEffects` / `resolveEvent`.
