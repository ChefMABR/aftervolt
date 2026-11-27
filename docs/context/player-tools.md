# P1 Player tools: resource HUD and build orders

- **Status:** done 2026-11-27 (approved by chef 2026-11-27, plan PR #76). Tickets, one PR each: 1 `hud-resource-bar`, 2 `hud-alerts`, 3 `blueprint-orders`, 4 `blueprint-queue`, 5 `player-tools-gate`. As-built notes per ticket below.
- **Why:** chef wanted a better resource HUD ("more of a game rather than a idle sim") and to queue buildings as blueprints the crew builds when it can, like other colony sims.
- **Rules kept (chef's choices):** the crew still plays itself and keeps building on its own beside orders; an order picks what and where, not safety (caps stay; an ordered shelter waits for food); the bar shows only items the colony has seen. A run with no orders saves exactly as before, so there is no flag.
- **Original design:** our own layout, glyphs and words in the current Canvas and DOM ([visuals.md](visuals.md)).
- **Not in P1 (stays in I3):** saved layouts, copy and paste, deconstruct and upgrade planners, robots building blueprints, standing policies.

## Resource bar (ticket 1, done)

- `frontier/resource-ledger.js` (`resourceLedger()`, `resourceTotals()`, `foodRunway()` in days, observer-side `ResourceRateLedger`, never saved) and `resource-bar.js` (chips with item icons, trend, hover card; click opens the Inventory). Trend is net change over the last sim day; made vs eaten for food comes from `frontier/food-ledger.js` (Households ticket 1, see [households.md](households.md)). Test `tests/hud-resources.js`.

## Blueprints (ticket 3, done)

- Rules: `frontier/blueprints.js`. `placeBlueprint(kind, tile, orientation)` returns `{ok,id}` or `{ok:false,reason}`; `cancelBlueprint`, `moveBlueprint(id, +-1)`, `blueprintFit` (read-only, reasons: water, cliff, built, campfire, deposit, doorway, other blueprint, cap, too far, no water for a field, cuts a route), `blueprintMenu`, `blueprintWhy` (waiting for stock, food, kits, or skipped). Kinds: stockpile, field, shelter, plus ticket 4's (below). Max 8 waiting.
- The crew takes it through the existing `camp` goal: `campPlan` asks `blueprintPlan` first, which bypasses the camp rest and an operator hold; `proposeCamp` turns the first startable blueprint into the usual marked site (stockpile marked `operator: true`, free of the map's expansion slots but still capped by their count). Crew proposals avoid blueprint tiles (`chooseFootprint` options).
- Decision made here: a shelter blueprint waits (outline stays) until food is plentiful and no kit is owed, then is built and its settler arrives together; no empty shelter state. Alternative from the plan (build early, stand empty) needs a saved empty-shelter state.
- Save: optional `save.blueprints { next, list }`, absent until the first order. Caps are not re-checked on load; a blueprint over a filled cap just waits as "Skipped".
- Display: `build-menu.js` (menu under the map, pinned to the screen bottom on wide screens so a taller resource bar cannot push it off screen; shown from the start, greyed with the reason until something can be ordered; ghost, outlines, order chips with cancel; draw layer is `buildPaint`/`drawBuildOverlay`, using only `iso`, `pen`, `animPhase`). Touch: tap sets the ghost, tap again or Place confirms. Test: `tests/frontier-blueprints.js`.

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
