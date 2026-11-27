# P1 Player tools: resource HUD and build orders

- **Status:** approved by chef 2026-11-27. Ticket 1 `hud-resource-bar` done 2026-11-27 (bar above the map: `frontier/resource-ledger.js` rules-side ledger and rate window, `resource-bar.js` display, `tests/hud-resources.js`; trend is net change over the last sim day, the made/used split is not tracked yet). Ticket 2 `hud-alerts` done 2026-11-27 (`alerts.js`, `tests/hud-alerts.js`; see Alerts below). Ticket 3 `blueprint-orders` and ticket 4 `blueprint-queue` done 2026-11-27 (see Blueprints and Build queue below). Ticket 5 `player-tools-gate` done 2026-11-27: **P1 is done** (see Gate below). Slot: right after M5.7 Contracts (`contract-gate`), before M5.8 Households. The M5.6 and map v8 lanes keep running beside it, one ticket at a time.
- **Why:** chef (2026-11-27): "i wanna add in a better resource hud ... and the ability to que buildings myself. so like other colony sims. i can place a blueprint of a building and they will get to it when they can", and "a better hud which will make it feel like more of a game rather than a idle sim". Blueprints sat late in I3; chef agreed to bring the HUD and simple blueprints forward.
- **Rule kept:** the crew still plays itself. An operator order is one more goal it weighs (like a pin), ranked below emergencies. A run where nobody places a blueprint plays and saves exactly as `main` does, so no `blueprints: true` flag is needed; the save block is optional, like contracts.
- **Original design:** the HUD and build menu are our own layout, glyphs and words, drawn in the current Canvas and DOM (see [visuals.md](visuals.md)). Nothing is copied from another game.

## What the player gets

1. **Resource bar** across the top of the map: one chip per item the colony has seen (its drawn icon from Item art, count, trend arrow), grouped Food, Raw (wood, stone, clay, ore, sand, scrap), Made (boards, charcoal, alloy, bricks, glass, tool kits, radio parts), then credits, crew (count and mood) and power. A chip turns amber or red from the pressure ledger's state. Hover shows on hand, reserved, incoming, made and used per day, and where it is stored; click opens the Inventory. The food runway reads in days, not "sim s".
2. **Alerts and feed:** a short stack of toasts for things that need the player (crew question, contract offer, event forecast, a blocked machine, a settler arriving or leaving) with **Locate** and a link to the card. A feed in the Radio pane keeps the last 30. Replaces nothing; the radio log stays.
3. **Build menu** under the map: buildings the crew knows how to build, each with its cost and whether stock covers it. Pick one and a ghost follows the cursor: green where it fits, red with the reason where not (blocked tile, cuts a route, too far from camp, cap reached). R rotates, click places, Esc cancels.
4. **Build queue:** placed blueprints are drawn as pale outlines on the map, numbered in order, and listed in a Build pane with each one's state ("waiting for 4 wood", "staging 2/4 boards", "building 40%"). The player can move one up or down or cancel it; staged materials go back to storage. The crew's own proposals show in the same list (marked "crew"), so the player can see and veto what the crew plans.

## How blueprints work in the rules

- A blueprint is `{ id, kind, tile, orientation, order, placedTick, by: "operator" | crew name }` in `colony.blueprints`, saved as optional `save.blueprints` with a check (kind known and unlocked, footprint walkable when placed, under the kind's cap, ids and order unique).
- A new `build` goal opens while any operator blueprint is waiting. It ranks below shortage goals and the Lift spirits goal, above growth goals (same band as a pin). The crew stages and builds the first blueprint it can supply, using the existing supply, haul and build jobs (`chooseCampWork`, `chooseExpansionWork`), so nothing new walks or carries.
- An order picks **what** and **where**, not whether it is safe: caps stay, and a shelter built early by order stands empty until food is plentiful, then its settler arrives (the crew says so). A placed tile that later becomes blocked (a felled stand regrows, a cliff on v8) is skipped with a reason; the player moves or cancels it.
- Kinds in P1: stockpile, field, shelter, cabin upgrade, and the M5.6 buildings whose flag is on (kiln, glassworks, salvage bench). Each later building adds a `blueprint` row in `frontier/content.js` in its own ticket.
- Not in P1 (stays in I3): saved layouts, copy and paste of groups, area deconstruct and upgrade planners, robots building blueprints, standing policies.

## Tickets (one PR each, in order)

1. `hud-resource-bar` (done): `resourceLedger()` and an observer-side rate window; bar, hover card, food runway in days. `tests/hud-resources.js`.
2. `hud-alerts` (done): toasts and Radio feed with Locate. `tests/hud-alerts.js`.
3. `blueprint-orders` (done): `placeBlueprint`, `cancelBlueprint`, `moveBlueprint`, the `build` plan and the save check for stockpile, field, shelter; Build menu with ghost and outlines. `tests/frontier-blueprints.js`.
4. `blueprint-queue` (done): Build pane, reorder, cancel with refund, crew proposals listed and vetoable, cabin and the flagged M5.6 buildings.
5. `player-tools-gate` (done): on v7 197 the player places 3 blueprints on day 2 and the crew finishes them all by day 6 without starving; the HUD shows every item the colony holds; a tour step points at the Build menu; docs.

Item art (chef 2026-11-27, plan in [visuals.md](visuals.md)) runs as a display-only lane beside these tickets; its first ticket (item icons) went before `hud-resource-bar` so the bar's chips use the same drawn icons.

## Blueprints (ticket 3, done)

- Rules: `frontier/blueprints.js`. `placeBlueprint(kind, tile, orientation)` returns `{ok,id}` or `{ok:false,reason}`; `cancelBlueprint`, `moveBlueprint(id, +-1)`, `blueprintFit` (read-only, reasons: water, cliff, built, campfire, deposit, doorway, other blueprint, cap, too far, no water for a field, cuts a route), `blueprintMenu`, `blueprintWhy` (waiting for stock, food, kits, or skipped). Kinds: stockpile, field, shelter, plus ticket 4's (below). Max 8 waiting.
- The crew takes it through the existing `camp` goal: `campPlan` asks `blueprintPlan` first, which bypasses the camp rest and an operator hold; `proposeCamp` turns the first startable blueprint into the usual marked site (stockpile marked `operator: true`, free of the map's expansion slots but still capped by their count). Crew proposals avoid blueprint tiles (`chooseFootprint` options).
- Decision made here: a shelter blueprint waits (outline stays) until food is plentiful and no kit is owed, then is built and its settler arrives together; no empty shelter state. Alternative from the plan (build early, stand empty) needs a saved empty-shelter state.
- Save: optional `save.blueprints { next, list }`, absent until the first order. Caps are not re-checked on load; a blueprint over a filled cap just waits as "Skipped".
- Display: `build-menu.js` (menu under the map, ghost, outlines, order chips with cancel; draw layer is `buildPaint`/`drawBuildOverlay`, using only `iso`, `pen`, `animPhase`). Touch: tap sets the ghost, tap again or Place confirms. Test: `tests/frontier-blueprints.js`.

## Build queue (ticket 4, done)

- Kinds added: `cabin` and `carpentry-shop` (upgrades in place: one click on the menu, the order stands on the next shelter or the bench, `UPGRADE_KINDS`) and the M5.6 stations `kiln, glassworks, salvage, joinery, loom, press` (`STATION_KINDS`, 2 x 2 with ghost). All show in the menu only with their flag on (`blueprintOn`); `blueprintGate(kind)` says why one is not available. Stations need the furnace and one each; the loom needs a reed bed.
- Stations are not taken by the camp goal: the industry loop calls `takeStationOrder` (in `chooseIndustryWork`) and the order becomes the usual `industry[kind]` site (reason starts "You ordered", which is how `buildOrdered(site)` tells operator sites from crew ones; no new site key). An ordered kiln or glassworks may stand before the shelter or kiln that would call for it, so `save.js` skips those two chain checks for ordered sites and `glassworksWanted` also needs a shelter. Cabin goes through `campPlan` as before; the carpentry shop makes `shopWanted` true and is filled by `advanceUpkeep`.
- `frontier/blueprint-queue.js`: `buildQueue()` (rows: waiting blueprints in line, then every marked site under way: operator or crew, with staging or building progress), `cancelBuild(id)` (staged items and a deliver-stage worker's cargo go back to piles; refused if storage lacks room; jobs dropped; a camp goal on it closes), `buildVetoed(kind)`. Cancelling a **crew** proposal holds that kind for one sim day (`buildVetoes`, optional `save.buildVetoes`, written only while a hold lasts, checked by `validVetoes`); an operator order cancelled is not held. Cancellable: stockpile (camp goal's), field, shelter, cabin, stations. Charcoal pit, furnace, workbench and farm are not.
- Display: `build-queue.js` fills the dock's Build tab (`#dock-build-panel`: state, progress bar, Locate, move, Cancel or Veto); `build-menu.js` orders an upgrade with one click. Tests: `tests/frontier-blueprint-queue.js`, `tests/hud-build-queue.js`.

## Gate (ticket 5, done)

- `tests/frontier-player-tools-gate.js`: v7 197 with New Colony flags (stakes, M5.6 content, contracts). Day 2: order a stockpile, a field (camp goal) and a kiln (industry loop) on the farthest fitting tiles; the Build tab lists 3. By day 6 all three stand on their tiles (they finish by day 4), the food runway is never dry and nobody leaves; every 3,000 ticks `resource-bar.js`, run on a fake page, shows a chip for every held item (Tools and Seed are not stock and never sit in a pile); the run round-trips. A run with no orders saving as before is checked in `tests/frontier-blueprints.js`.
- Why no shelter: an ordered shelter waits for 8 stored crops, and on this map stored crops stay at 0 to 6 through day 6 (listed in STATUS known gaps).
- Tour: a "Build menu" step after View panel points at `#build-menu`, or the Build tab while the menu is hidden.

## Alerts (ticket 2, done)

- `alerts.js` is display only and never saved. `AlertLog.scan(colony)` reads `questionCard()`, `contractCard()`, `stakesForecast()`, `moreForecasts()`, `fuelLineStages()` and `colony.events`; `startAlerts()` draws `#alert-stack` (over the map, max 3 toasts) and `#alert-feed` (Radio pane, last 30). `world.js` `refreshAlerts()` runs from `refresh()`; `locateAlert()` and `alertOpen` are the click handlers.
- Raised: a crew question, a contract offer, a cold night, dust storm, pit fire or blight, a fuel-line stage whose output is full, a settler arriving or leaving. Question, contract, forecast and blocked toasts stay until their reason is gone; a settler toast fades after 16 s. Each has Locate (worker, site or tile) and a link to its card; the feed keeps fading ones.
- The first scan of a colony (new game or load) only marks where the event log stands, so a save never floods the stack. To add a source, add a `scan*` method and a `link`/`locate` target.
- `tests/m01.js` loads `alerts.js` and checks Locate moves the camera.

## Choices for chef (recommended answer first; the plan uses it unless chef says otherwise)

- An order sets what and where, not safety: caps stay and an early shelter waits for food before a settler comes (alternative: an order also skips the crew's own conditions).
- The crew keeps building on its own beside the orders (alternative: a switch "only build what I order", which is a standing policy and sits in I3).
- The resource bar shows only items the colony has seen, to stay short on a phone (alternative: every item always).
