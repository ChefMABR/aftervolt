# AGENTS.md — read this first

Any AI agent (Claude, ChatGPT, Codex, etc.) picking up Aftervolt starts here. It is short on purpose.

## Standing rules (from Brandon)

1. **Keep the docs current as you work.** After every fix or ticket, update the "Current state" block below and the Pickup section in `docs/aftervolt/README.md` in the same change. Another agent must be able to continue cold if you hit a usage limit mid-task.
2. **Work context- and token-efficiently.**
   - The rules are split into `frontier/*.js` (50–700 lines each). Open only the system file the ticket touches, and `grep -n` inside the big ones (`save.js`, `map.js`, `belts.js`, `crew.js`) before reading a range. Do not read `docs/aftervolt/roadmap.md` (~80 KB) whole: `grep -n` the heading, then read only that range.
   - `roadmap.md` is now short (tracker, current ticket, backlog). Read it whole. Old write-ups and audits are in `docs/aftervolt/roadmap-archive.md` (~70 KB): `grep -n` it, never read it whole.
   - Read a system spec in `docs/aftervolt/systems/` only when the ticket names it.
   - Run only the suites your change touches; run the full set before calling a ticket done.
3. **Stop only for a design decision the user must make.** Otherwise keep going ticket by ticket.
4. **Tech direction (decided 2026-11-25, see below).** Stay on JavaScript. A build step is now allowed, but only once the file split is done and the TypeScript/bundler ticket names it. Until then the game still opens by double-clicking `index.html`. No second runtime or engine.
5. **Git is the backup.** Do not create `_backup/` folders; the history on GitHub is the safety net (see "Git rules" below).
6. Do not build anything in the "User ideas backlog" or "Pitch" sections of the roadmap unless the user names it as a ticket.

## File map

| File | What it owns |
| --- | --- |
| `index.html`, `world.css` | Page layout and styling |
| `world.js` | Canvas scene, camera, HUD, inspector panes, save/load UI |
| `frontier.js` | Node entry only: lists `FRONTIER_MODULES` and loads them in one shared scope for `require("./frontier")`. No rules here. |
| `frontier/*.js` | Simulation rules, loaded in this order (same order as the `<script>` tags in `index.html`; `tests/m01.js` checks): |
| `frontier/constants.js` | Items, costs, recipes, power table, tile geometry helpers |
| `frontier/map.js` | Seeded map generators (fixed v1, v2–v4, v5 patches, v6 biomes). Frozen: a save rebuilds its map from the seed, so these must not change. |
| `frontier/terrain.js` | Map generator v7 (New Colony): warped gradient noise (`terrainFbm`, `terrainWarped`), rank-equalized biome shares (`terrainBiomes`), Poisson-disk patch centres (`terrainPoissonDisk`) and irregular patch shapes (`terrainGrow`). No trig or `Math.random` on this path, so every engine builds the same map. |
| `frontier/preview.js` | `paintFrontierPreview` for the New Colony preview (draws only on a canvas context it is handed) |
| `frontier/colony.js` | `FrontierColony` class fields, constructor, pace, terrain, routing, footprints, radio; `frontierMixin` helper |
| `frontier/gathering.js` | Node claims, gather choice |
| `frontier/hauling.js` | Stockpiles, stock claims, haul assignment, follow-on outputs |
| `frontier/construction.js` | Stockpile expansion |
| `frontier/farming.js` | Farm plots, farm work, food pickup, farm view |
| `frontier/crafting.js` | Carpentry bench, workshop, fabrication, tool wear and replacement kits (`wearTools`, `breakWornTools`, `kitShortfall`, `kitsMakeable`, `chooseToolKit`, `patchTools`), spare-kit floors (`spareKitFloor`, `kitDemand`) |
| `frontier/industry.js` | Charcoal pit / stone furnace jobs, batch targets, fuel hauls |
| `frontier/goals.js` | `reassessColony` (including the `pressure` goal and `pressureWhy`), goal completion, workshop surveys, wait status; each goal's `why` and growth `basis` (`growthBasis`) |
| `frontier/idle.js` | Idle trace and idle report |
| `frontier/crew.js` | Tick loop: `decide`, `step`, `advance`, `work` |
| `frontier/power.js` | Generator, poles, coverage, power settlement, brownout sharing (`allocatePower`) and generator refill batches (`generatorRefillBatches`) |
| `frontier/belts.js` | Fuel leg, inserter, splitter, wood feed, pit automation |
| `frontier/save.js` | `exportSave` / `fromSave` validation |
| `frontier/diagnostics.js` | Read-only fuel-line diagnostics: `fuelLineStages()` (pit, belt, splitter, generator and furnace buffers) and the observer-side `FuelLineLedger` that counts charcoal moved per day. Changes no state and is never saved. |
| `frontier/space.js` | Read-only space survey: `spaceSurvey()` runs while the crew waits on "needs new land" and compares compacting the layout (`spaceCompact`), clearing land near camp (`spaceClear`, `spaceClearTiles`) and proposing a district, naming the one the crew would take; the survey itself changes no state. Since ticket 2 it also holds land clearing: `chooseClearing` (a worker with Tools takes the nearest tile whose biome gives a short item) and `finishClearing` (the tile becomes a `cleared-x-y` deposit and Tools wear by one use). Since ticket 3, the district proposal: `spaceEdgeSites`, `proposeDistrict`, `chooseDistrictWork`, `approveDistrict` / `declineDistrict` (operator commands) and `districtCard`. Since ticket 4, opening it: `chooseWaystationWork`, `openDistrict`, `districtDeposits` (fixed by seed and edge), `gatherWork` and `workerAway`. |
| `frontier/market.js` | M5 market: treasury, order book with escrow, matching, fills, cancel and expiry (`placeOrder`, `cancelOrder`, `advanceMarket`, `marketHeld`, `marketView`). Since ticket 2, the trade post and caravan: `requestTradePost`, `chooseTradeWork`, `commissionTradePost`, `advanceCaravan`, and shipments (`chooseShipment`, `pickupShipment`, `deliverShipment`, `finishShipment`). Since ticket 3, the trade goal: `tradeReserve`, `tradeSurplus`, `tradeBudget`, `tradePlan`, `placeTradeOrders`, `tradeOutcome`, and `spaceTrade` (the space survey's "Buy from the caravan" option). Since ticket 4, failed shipments: `failShipment`, `checkShipmentRoutes`, `caravanLeave` / `departCaravan`, `uncrate` |
| `frontier/growth.js` | Camp growth: `campPlan` (what the camp is short of: a stockpile when under 25% of slots are free, a field when the crew eats nearly every crop and the store is low), `proposeCamp`, `campFieldSite`, `chooseCampWork`, `finishCampBuilding`, `fieldYield`, `cropsGrown`, `campSite`; since part 2, shelters (`campShelterSite`) and settlers (`addSettler`). The `camp` goal that opens it is in `goals.js`. |
| `frontier/pressure.js` | Read-only resource pressure ledger: `pressureLedger()` reports wood, ore and power, each with what is owed to known targets, what is on hand, what is left in reach (or the power runway in days), and a state. Changes no state and is never saved. |
| `frontier-art.js`, `canvas-art.js` | Isometric drawing |
| `simulation.js` | Thin constructor + clock |
| `tests/*.js` | Plain Node suites (exit 0 = pass) |
| `tests/run-all.js` | Runs every suite two at a time; one line per suite, then `N/<total> pass`; exits non-zero on any failure |
| `.github/workflows/tests.yml` | CI: runs `tests/run-all.js` on every pull request and every push to main |
| `scenarios/frontier-idle.js` | Idle-time report (`--summary`) |
| `scenarios/frontier-perf.js` | M4 performance benchmark: a 2,816-tile belt with up to 2,700 items; sim tick timings, and real frame timings with `--browser` (Playwright) |
| `docs/aftervolt/README.md` | Systems handoff, dated Pickup notes |
| `docs/aftervolt/roadmap.md` | Milestone tracker, current ticket, backlog and pitch, open decisions |
| `docs/aftervolt/roadmap-archive.md` | Completed M0–M3 notes, audits and old ticket write-ups (history only) |

## Running tests

`node tests/run-all.js` runs all 44 suites two at a time (~10 min) and prints `N/44 pass`. CI runs the same command on every pull request. Single suite: `node tests/<name>.js`. Measured 2026-11-25 on 2 cores, two at a time: `m01` ~125 s, `frontier-ambition` ~80 s, `m3a6` ~65 s, every other suite under 20 s. The full set takes ~8 min that way. Do not run them all in parallel — they time out from CPU contention, not failure. In Claude's device shell, background processes are killed when the call ends, so run suites in the foreground (each call allows ~3 min).

Fast smoke set (< 15 s): `frontier-pace`, `frontier-rotation`, `frontier-rotation-art`, `frontier-biomes`, `frontier-terrain` (~7 s), `frontier-render`.
UI set (touches `world.js`): `m01`, `frontier-render`.
Production/power set (touches pit, furnace, belt maths): `frontier-leg`, `m3a5`, `m3a6`, `frontier-pit`, `frontier-power`, `frontier-splitter`, `frontier-fuel-line` (~16 s), `frontier-brownout` (~12 s).

## Current state — 2026-11-26 (M5 ticket 4: failed shipments; M5 gate)

- **Ticket 4 built (`frontier/market.js`).** A shipment fails, visibly, for one of three causes (`SHIPMENT_FAILURES`): `route`, a load waiting for a carrier has no route between the depot (sales) or any pile (purchases) and the post, checked every 60 ticks only while a load waits (`checkShipmentRoutes`); `stock`, the crate no longer holds a sale's goods when its carrier comes (`pickupShipment`); `caravan`, the caravan breaks camp before the load is handed over. The caravan now waits at most `CARAVAN_GRACE` (0.5 sim day) past its time for loads still owed to it, and the operator can send it off at once (`caravanLeave()`).
- **Recovery (`failShipment`).** A sale still at the depot goes back from the crate to storage (`uncrate`, shared with order release); a sale on the road is carried back to the emptiest pile by its carrier (new job `trade-return`, an `INTO_PILE` purpose); a purchase not yet picked up returns its escrowed credits. A purchase already picked up is the colony's and is hauled in as usual. Each failed shipment keeps `cause`, `reason`, `recovery` and `recoveredBy` ("Camp" or the carrier), a `shipment-failed` event and a radio line; its fill ends `failed`. The Market section lists the last three failures with reason and recovery; the trade goal's outcome names failed loads.
- **M5 gate met** (`tests/frontier-trade-failures.js`): a 12-ore buy fills 9, the remainder is cancelled and its 15 credits return, the 9 ore settle with escrow at 0; a closed road, a caravan leaving with a board on the road or a load at the post, and missing stock each fail visibly with the recovery named.
- **Normal play unchanged** (nothing trades on the standard seeds yet).
- Save: failed shipments in `shipped` (cause, reason matching the cause, recovery, recoveredBy from the roster or "Camp"); fill status `failed`, and `failed: true` on a fill still shipping; `trade-return` jobs; event `shipment-failed` (worker optional). Schema version unchanged.
- Tests: new `tests/frontier-trade-failures.js` (~6 s). 44 suites.

**Next (chef chose 2026-11-26):** ticket 5, spare hands make goods to sell. Idle workers run extra board and alloy batches for the caravan while deposits last, so the crew earns credits it can spend when the land runs dry.

Earlier, M5 ticket 3 (the crew trades for a reason):

- **Ticket 3 built: the `trade` goal ("Trade with the caravan", `frontier/goals.js`, rules in `frontier/market.js`).** A growth goal with two stages. `post`: when storage holds surplus above reserves and storage plus deposits can pay 4 wood and 2 stone, the crew asks for the trade post (`requestTradePost(why)`) and the goal stays open until it is built. `orders`: once per caravan visit (`continuity.tradeVisit`), with the caravan camped, the crew places its plan (`tradePlan`) and the goal stays open until those orders close and every shipment is hauled; the outcome reads "Sold 1 tool kit for 14 credits. The treasury holds 14 credits."
- **Rules.** Sell only above reserves (`tradeReserve`): every tool kit up to one per worker, boards and alloy one per kit owed (`kitDemand(true)`) plus `TRADE_KEEP` (2 each). Buy only the space survey's shortfall (the wood or ore the crew needs new land for), at the caravan's ask, no more than it sells. Open buys may escrow at most half of the credits held (`tradeBudget`: half of treasury + escrow, less escrow). Every order's `why` says what was in storage and what was kept, or what was short and the budget.
- **Space survey.** A fourth option, "Buy from the caravan" (`spaceTrade`), between clearing land and a district: recommended when the post stands, the caravan sells the whole shortfall and half the credits cover it. The crew then waits with `TRADE_WAITING` ("... Waiting for its next visit to the trade post.") instead of proposing a district, and buys when the caravan camps.
- **Normal play is unchanged:** with 0 starting credits the reserves leave no surplus on v5 197, v6 4242 or v7 197, so no post is asked for; saves to 120,000 ticks are identical to `ticket/trade-post` apart from the new goal choice. Trade happens once something is above its reserves (the test lowers the reserves to show it).
- Save: goals may be `trade` with `stage` ("post" or "orders") and `orders` (ids below `nextOrder`); other goals carry neither. Optional `continuity.tradeVisit` (at most the caravan's visits). Decision `trade`. Schema version unchanged.
- Tests: new `tests/frontier-trade-goal.js` (~40 s). Updated: `m01` (11 goal choices, 4 space lines), `frontier-space` (option ids). 43 suites.

Earlier, M5 ticket 2 (trade post and visiting caravan):

- **Ticket 2 built (`frontier/market.js`).** `requestTradePost(reason)` marks a trade post (a 2 by 2 yard like a waystation) on the edge site nearest camp (`spaceEdgeSites`); the crew hauls 4 wood and 2 stone to it (`post-supply`, gathered from deposits when storage has none) and builds it (`post-build`, 180 work). Once it is commissioned the caravan comes half a day later, camps for one day, posts its standing orders (`CARAVAN_OFFERS`: buys boards 6 at 4, alloy 4 at 6, tool kits 2 at 14; sells ore 9 at 5, wood 9 at 2, stone 6 at 2, all expiring when it leaves), then goes and returns every 3 days. It never leaves while a shipment is open.
- **Shipments.** A colony order placed while the post stands delivers there (`deliver: "post"`; earlier orders still settle at the depot). Its fills are not paid at once: each becomes shipments of at most 3 (`SHIPMENT_LOAD`), status `accepted` then `in-transit` then `settled`. `trade-out`: a worker takes the goods from the crate at the depot and carries them to the post, where the sale is paid. `trade-in`: a worker collects the goods at the post (escrow is spent then, and the difference between the bid and the caravan's price goes back to the treasury) and carries them to a pile with room. The fill shows `shipping` until its last load settles. Last 24 settled loads kept in `shipped`.
- **Nothing in normal play asks for a post yet** (the trade goal does, ticket 3), so play is unchanged: v5 197, v6 4242 and v7 197 to 84,000 ticks give saves identical to `main` apart from the `market` block.
- Observer: the Market section adds a line on the post and the caravan and a list of open shipments with their carriers; the map draws the post as a yard labelled "Trade post staging", "Trade post" or "Trade post · caravan here"; crew cards name the trade jobs.
- Save: `market` gains `wantPost`, `post`, `caravan`, `nextShipment`, `shipments`, `shipped` (ticket 1 saves load with defaults). Checked: the post site and its staged kit (material accounting counts it), the caravan's state, that caravan orders expire when it leaves once the post stands, shipment fields, escrow and crate still matching open orders plus accepted shipments, each shipment carried by at most one worker, and every in-transit load held by its carrier. New events `post-proposed`, `post-delivered`, `post-commissioned`, `shipment-picked`, `shipment-settled`, `caravan-arrived`, `caravan-left`.
- Tests: new `tests/frontier-trade-post.js` (~12 s; also a post asked for late, built from gathered wood and stone, and a post built at batch duration 0.5 that saves and loads). Updated: `m01` (post line). 42 suites.

Earlier, camp growth part 2:

- **Built: shelters and settlers.** The `camp` goal (`frontier/growth.js`) now also builds a shelter (2 x 2 within `SHELTER_RADIUS` 7 of camp, 3 stone and 1 clay, at most `SHELTER_CAP` 4) while food is plentiful: at least 2 crops stored per worker and no tool kit owed. When a shelter is commissioned the next settler in `FRONTIER_SETTLERS` (Wren, Tamsin, Oriel, Bram) joins at its door with a set of hand tools and no rations (`addSettler`). More mouths eat the crop store down, which makes the field rule dig the next field, so the camp keeps growing. Camp growth now ranks above an open ambition goal (the ambition goal closes, "Set aside: the camp has room to grow first.").
- **Measured (v7 seed 197, 200,000 ticks):** field-1 at tick 89,293, shelter-1 (Wren) 96,363, stockpile-2 107,194, field-2 119,178, shelters 2-4 (Tamsin, Oriel, Bram) by 170,541, field-3 152,570. Crew 4 to 8, structures 8 to 16, saves round-trip every 1,999 ticks. Workers have no job about 48% of the time (42% before camp growth): with 8 workers the single furnace, pit, bench and workshop slots are now the visible bottleneck ("X holds the operator slot"). Second machines are the next step.
- `FRONTIER_ROSTER` (founders then settlers) replaces `FRONTIER_CREW` wherever saves check a sponsor or an event's worker. The Crew pane adds rows as settlers arrive (`syncCrewRows` in `world.js`); shelters draw as small huts (`drawFrontierShelter`).
- Save: optional `shelters` (older saves load); loading rebuilds each commissioned shelter's settler before the crew check, so a crew bigger or smaller than its shelters is refused. Camp goals may name `shelter-N`. New events `shelter-proposed`, `shelter-commissioned`, `settler-arrived`. Schema version unchanged.
- Tests: new `tests/frontier-settlers.js` (~21 s). Updated: `frontier-camp-growth` (shelter goals). 41 suites.

Earlier, camp growth part 1:

- **Why the crew stopped building (found 2026-11-26):** every building except stockpiles and camp stakes is a single slot (`farm`, `bench`, `workshop`, `power.generator`, `industry.charcoal/furnace`), so on the default map all eight footprints were up by tick ~16,000 and nothing new was ever built. The only repeatable building, a stockpile, needed every pile full for 10 s, which stopped happening once the workshop existed. The growth goals add batches or clear land; none places a building.
- **Built: the `camp` goal ("Grow the camp", `frontier/growth.js`).** After the drive, with spare hands and nothing wrong, the crew builds what the camp is short of: a stockpile (marked `camp: true`, it may gather its own wood and stone) when fewer than 25% of reachable slots are free, or a field (2 x 2 beside water near the farm, 3 stone, at most 3) when the crew ate at least 90% of the crops grown since the last field and fewer than 2 crops per worker are stored. A commissioned field ripens with the farm's crop and adds 4 crops to each harvest. The goal ranks below wood yield, pressure, space and district (they pause it; the half-built site is still finished), above ambition, and rests half a sim day after each building.
- **Measured (200,000 ticks):** v7 197: field-1 and stockpile-2 built; v5 197: stockpile-2 and stockpile-3 plus a field; v6 4242 and v7 9001: two fields and a stockpile. With four workers the crew eats only about one field's worth of extra crops, so growth then stops; part 2 (shelters and new workers arriving, chef chose "do both, bottleneck first") is what keeps it going.
- Save: `fields` (optional, older saves load), `campCooldown`, camp goals carry `site`, extra piles may carry `camp: true`, new jobs `camp-supply` / `camp-build` and gathered `pile-supply`. Crop accounting counts field harvests. Schema version unchanged.
- Tests: new `tests/frontier-camp-growth.js` (~13 s). Updated: `m01` (10 goal choices), `frontier-continuity` (the jam scenario rests camp growth). 40 suites.

Earlier, M5 ticket 1 (treasury and order book):

- **Fix: saves at any batch duration load.** Found in review on PR #23. Before this, a run at a batch duration other than 1 failed to load once anything was built, crafted, smelted, farmed or fabricated: `fromSave` checked work against the batch-1 targets (180 build work and so on). The operator can also change the pace mid-task. Now `frontier/save.js` checks work in progress against the longest target the pace allows (`paced(base)`, base x 3), and checks a commissioned site only for some work done. Play is unchanged. Evidence: `tests/frontier-pace.js` saves every 97 ticks to tick 40,000 at batch 2 then 0.5, and at 0.5 then 2.
- **M5 started.** Plan approved by Brandon 2026-11-26 (all three recommendations): https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx . A visiting caravan is the counterparty; the crew trades on its own within a budget and the operator can cancel any colony order; the colony starts with 0 credits. Four tickets: market rules (this one), trade post and caravan, the crew trades for a reason, failure paths.
- **Ticket 1 built: `frontier/market.js` (loaded last).** `colony.market` holds the treasury, escrowed credits, `earned` and `spent` (always `treasury + escrow === earned - spent`), the open orders, the last 24 closed orders (`done`) and fills, the trade crate (items set aside for colony sell orders), `received` (bought items waiting to be hauled in, ticket 2) and cumulative `imported` / `exported`. `placeOrder({ owner, side, item, quantity, price, minFill, expires, why })` escrows on placement (a colony sell sets the items aside from storage, a colony buy moves `quantity x price` from the treasury), matches the other side's open orders by best price then oldest at the resting order's price with minimum fills, and settles each fill at once (delivery is at the depot until ticket 2). `cancelOrder(id)` and expiry (`advanceMarket()`, every tick, nothing while the book is empty) release what is left. Tradeable: wood, stone, ore, boards, alloy, tool kits (`MARKET_ITEMS`).
- **Nothing places orders yet** (the caravan arrives in ticket 2), so play is unchanged: v5 197, v6 4242 and v7 197 to 84,000 ticks give saves identical to `main` apart from the new `market` block.
- Observer: a Market section in the Goals pane (hidden until the colony has traded or holds an order) shows the treasury, escrow, earned and spent, the open orders with a Cancel order button on colony orders, and recent trades (`refreshMarket` in `world.js`).
- Save: top-level `market` (older saves load with an empty one), checked for the treasury identity, order fields, ids, open-order expiry, and escrow matching the open colony orders. The material, board, alloy and tool-kit accounting adds `marketHeld(item)` (crate + received + exported - imported). New events `order-placed`, `order-filled`, `order-cancelled`, `order-expired` (no worker). Schema version unchanged.
- Tests: new `tests/frontier-market.js` (~5 s), including the M5 gate's first half (a partial fill settles once; the cancelled remainder returns every item; an expired buy returns its credits). Updated: `m01` (Market section and Cancel button). 39 suites.

Earlier, growth choices explained:

- **Pitch step 4 built: the observer shows why each growth choice was made.** Brandon said "continue" after the M4 performance check. When a goal opens, `reassessColony()` (`frontier/goals.js`, inside `setDecision`) stores the reason it opened with as `why` on the goal, and for a growth goal (`GROWTH_GOALS` in `constants.js`: ambition, wood-yield, pressure, space, district) also `basis`, a one-line summary of wood, ore and power from the pressure ledger (`growthBasis()`, e.g. "Wood 5 owed, 0 on hand, 49 in reach (needs gathering). Ore 3 owed, ... Power no load, 1 charcoal held."). Both go into the goal history when it closes.
- **What the player sees (Goals pane, `world.js`):** the start line reads "Opened day 3 08:00 because: ... Resources then: ..."; while a growth goal (or a dry wait) is the decision, the evidence line shows the live wood, ore and power facts instead of meals and storage slots; each Goal history row now reads "Day 3 14:00 · Relieve resource pressure, 0.6 days. Why: ... Resources then: ... Result: ..." (`goalHistoryLine`). Entries from older saves, and the first workshop, show the outcome only, as before.
- **No rule change:** v5 197, v6 4242 and v7 197 play to 84,000 ticks with saves identical to `main` once `why` and `basis` are removed.
- Save: optional `why` (string, up to 600) and `basis` (string, up to 1,200, growth kinds only) on the active goal and history entries. Older saves load. Schema version unchanged.
- **Seen, not changed:** on v5 seed 197 the district goal opens three times between ticks 73,782 and 77,242 ("Land is no longer short" closes it twice while the kit is staged) before it reaches "awaiting"; the new history makes this visible. An ambition goal opened as "Raise food output" can be shown later as "Raise alloy output" once the sixth harvest is in.
- Tests: new `tests/frontier-growth-why.js` (~6 s). Updated: `m01` (the evidence line may show resources). 38 suites.

Earlier, M4 performance check:

- **M4 performance check done (Tech direction step 5): no engine change needed.** Benchmark: `node scenarios/frontier-perf.js [--browser]`. It takes v5 seed 197 at its fuel belt (tick 56,029), adds a camp stake every 5 tiles (118 poles, every tile powered) and stretches the fuel belt over all 2,816 tiles of the map with up to 2,700 charcoal on it. It never saves the stress layout.
- **Found and fixed (no rule change):** a tick under that load took 26 ms (over a 16.7 ms frame), with spikes to 500 ms. Causes: `livePoles()` rebuilt the network (poles × poles) on every ask, `legInsideSupply()` checked every belt tile against every pole, and `walkable()` rebuilt every structure footprint for each tile a route search asked about. Now `livePoles()` (`frontier/power.js`, the work moved to `findLivePoles()`), `legInsideSupply()` (`belts.js`) and the new `blockedTiles()` (`colony.js`, used by `walkable()` and `route()`) keep their answer until a pole, the generator, the belt layout or a structure changes. Drawing: the belt's rollers and cargo are batched into a few paths (`polygonBatch`, `floorPoints`, `blockFaces` in `canvas-art.js`, 8 shapes a path; longer paths rasterize slower) and tiles off screen are skipped (`tileOnScreen`, `frontier-art.js`).
- **Measured, Node (6,000 ticks):** stressed (2,700 items, 118 poles): mean 0.38 ms a tick, p99 1.4 ms, max 8 ms (before: mean 2.1, p99 57, max 507). Normal play is about 3x faster too: v5 197, v6 4242, v7 197 and v7 9001 to 60,000 ticks take 4-6.5 s (12-21 s before), with saves byte-identical to `main` at ticks 20,000, 40,000 and 60,000.
- **Measured, headless Chromium (software raster, 1120×740 canvas, 4× speed):** no stress: 60 fps, render about 1 ms. 2,700 items at zoom 1: render 3.8 ms, frames at 60 fps p50 (51 fps mean). Zoomed out to 0.55 with the whole belt in view: render about 6 ms, sim 2 ms a frame, about 30-37 fps; most of the remaining time is the browser rasterizing shapes, not JavaScript. That is the job of Tech direction step 4 (PixiJS sprites), not a reason to change engine.
- **Seen, not changed:** on the default map (v7 seed 197) the fuel belt is never built (`logistics.skipped`: no belt path inside the stake square), so the benchmark uses v5 seed 197.
- Tests: new `tests/frontier-perf.js` (~5 s): the kept answers match a fresh computation (every tile's `walkable`, the live network), are dropped when a pole is commissioned, the generator goes down or the belt moves, and the stressed tick stays under 5 ms. 37 suites.

Earlier, save overclaim fix:

- **Fixed: v6 seed 42 saves would not load.** The wood-yield goal ("move to the next stand", `reassessColony` in `frontier/goals.js`) picked the next stand by what was left on it and sent a worker for 3, without counting wood other gatherers had already claimed there. On v6 seed 42 (on the code before eat-on-the-way) a pit's wood run and the wood-yield goal both took 3 from a stand of 5 at tick 19,654: the stand went to -1, and every save after that was refused ("resource overclaimed", then "resource node"). It now counts only unclaimed stock (`remaining - nodeClaims`), for both the target and the "stand outside reach" wait.
- Eat-on-the-way had already shifted seed 42's timing so the clash no longer happened there, but the bug was still live for any map where the two claims meet.
- **Measured:** with the fix on the old code, seed 42 saves load at every 10,000 ticks to 60,000. On `main`, v5, v6 and v7 × 16 seeds (1-12, 42, 197, 4242, 9001) to 60,000 ticks: no stand ever overclaimed. No save format change.
- Tests: new `tests/frontier-save-claims.js` (~20 s): the clash set up directly, plus seed 42 round-trips to 60,000.

Earlier, eat on the way:


- **Workers no longer run out of energy before the drive.** A worker on a job eats food they carry (`eatCarried`, `frontier/crew.js`) once energy falls under `HUNGER_FLOOR` (8, `constants.js`) before the drive, or under 24 after it (unchanged). Before, mid-job meals waited for the drive, so on v7 seeds 197 and 9001 (and v6 seed 42) a worker on a far first-day delivery carried rations all the way to 0 energy and worked at 32% effort for a few hundred ticks.
- The floor sits under the lowest pre-drive energy of the measured maps (v5 seed 197 about 39, v6 seed 4242 about 9), so they play tick for tick as before: v5 seed 197 still stores the drive at 13,702 and v6 seed 4242 at 16,823.
- **Measured:** v7 seeds 1-15 played to 50,000 ticks: no worker below 8 energy, every save valid. v7 seed 197 now stores the drive at 20,945 (21,201 before).
- No save change: a meal on the way was already a valid event after the drive.
- Tests: new `tests/frontier-hunger.js` (~26 s).

Earlier, default map v7:

- **The page now opens on generator version 7, seed 197** (`FRONTIER_GENERATOR_VERSION` in `world.js`, and `frontierLaunch()` in `simulation.js`, which `new Colony()` uses with no arguments). Brandon asked to keep building after the v7 and ground-art tickets; this was the roadmap's next map ticket.
- **Who moved:** only `tests/m01.js` used the default (page harness and `new Colony()`); it passes unchanged apart from expecting version 7. Every other suite already passes its own configuration (mostly v5 seed 197 or v6 seed 4242), so their measured baselines in the entries below still hold and still name v5 or v6.
- **Measured, v7 seed 197 (100,000 ticks):** the drive is stored at tick 21,201 (v5: 13,710); the crew never waits on "needs new land" (v5: about 10% of post-drive time before the Space step); it clears 16 tiles and fits 20 tool kits; no district is proposed; saves round-trip every 20,000 ticks.
- **Seen, not changed:** before the drive one worker on a long delivery reaches 0 energy (they carry rations but only eat mid-job after the drive). At 0 energy work runs at 32% effort; nobody dies. Now visible on the default map.
- Old saves keep their own `generatorVersion`, so a v5 save still loads as v5.

Earlier, ground art:

- **Display only: the map ground no longer repeats on a grid.** `drawFrontierGround()` (`frontier-art.js`) drew its little grass marks with `!(mix & 3)`, where `mix` was a multiply-only hash whose low bits depend only on x mod 4 and y mod 4, so the marks sat on an exact 4×4 grid. It now uses `groundHash()` (full avalanche on x, y and seed) and works out each tile's look once per map in `groundTiles()` (cached on `colony.map`).
- **What the player sees:** each tile's colour drifts lighter or darker with a smooth value noise (`groundDrift`, 6-tile scale) plus a small per-tile jitter (`groundShade`); a thin band of each neighbouring biome's colour softens biome edges, and water gets a pale shore line; low props are scattered by hash (`GROUND_PROPS`: shrubs on timber, reeds on silt, pebbles on brine, rubble and rods on foundry, tufts on v5 scrub), never on a deposit tile or within a tile of a building site, and drawn after every floor so none is cut off. Props are a few pixels tall, so workers are never hidden behind one.
- No rule, tick or save change; the ground still goes to the cached terrain layer, redrawn only when the camera moves.
- Tests: `frontier-render` checks every 4×4 residue class gets 15–60% decorated tiles, props stay off deposits, tone varies, and the ground is worked out once per map.

Earlier, map generator v7:

- **New Colony now builds maps with generator version 7** (`frontier/terrain.js`), chosen by Brandon 2026-11-25 because v5 and v6 spawned things in visible patterns. Causes found: v5 and v6 put every field patch centre on one 8-tile grid; every patch grew by the same fixed-order flood, so all were the same T or line of 3–4 sites; v6 biomes were one octave of value noise on a 16-tile lattice (blocky blobs, staircase edges); the camp was always near the centre; the v5 lake is one oval.
- **What v7 does.** Elevation, moisture and a ruin-density field are each 5 octaves of gradient noise, every octave turned ~37° so no lattice lines up with the tile grid, then domain-warped (sampled at a point pushed by two more noise fields) for coastlines and lobes. Each field is rank-equalized over the map, so biome shares hold steady from seed to seed (water about 8%). Biomes: low ground is water, dense ruins on higher ground are foundry, dry ground brine, wet low ground silt, the rest timber; damp shores become silt; a small per-tile jitter and one majority pass give ragged but speck-free edges. If no water is in reach of camp, a pond fills from the lowest ground, lowest tile first. The camp is a random land tile within a quarter of the map of the centre. Starter pockets grow as irregular blobs (`terrainGrow`, random edge growth) and still guarantee `FRONTIER_STARTER_FLOORS` within 18 tiles. Field patches take Poisson-disk centres (Bridson, spacing about sqrt(area / 60)), each becoming the resource of the biome it lands in (silt alternates clay and berries), preferring centres well inside their biome; patch sizes vary by -1..+1 site around the size setting, and richness varies per patch (ore by ruin density).
- **Unchanged:** v1–v6 are byte-identical (`tests/frontier-terrain.js` checks fingerprints of v5 seed 197 and v6 seeds 197 and 4242), so old saves load as before. (The page default moved to v7 in a later ticket.) Patch settings, `patchStats`, `biomeAt`, clearing land and districts work the same on v7.
- **Measured.** 72 maps (24 seeds × 3 sizes) build in under 0.1 s each; patch centres cover all 64 positions mod 8 (the old grid gave a handful) with 75 distinct patch shapes. Eleven standard seeds played to 40,000–60,000 ticks: the drive is stored at ticks 16,600–21,200 (v6: about 16,800–19,500 on the same seeds) and every save round-trips.
- Save: configuration `generatorVersion` 7 keeps `size` and `patchSettings` like 5 and 6 (`colony.js`). Schema version unchanged.
- Tests: new `tests/frontier-terrain.js` (~7 s). Updated: `m01` (New Colony copies "version 7").
- **Seen while testing, not changed (also on v6):** before the drive a worker on a long delivery does not eat the rations they carry and can reach 0 energy (v7 seeds 197 and 9001, v6 seed 42; fixed in the eat-on-the-way ticket); v6 seed 42 gives an invalid save ("resource node") at tick 60,000 (fixed in the save overclaim ticket).

Earlier, district open:

- **Space step, ticket 4 of 4: the district opens.** After `approveDistrict()`, the next idle worker with food in reserve builds the waystation (`waystation-build`, 180 work ticks) from its staged kit. `openDistrict()` then sets the district `open`, commissions the site and adds the district's deposits as nodes at the waystation entrance: `districtDeposits()` gives `district-<edge>-ore`, `-wood` and `-stone` with sizes fixed by the seed and edge (`SPACE_DISTRICT_ITEMS`, 28-36 ore and wood, 16-24 stone). A gather there takes `SPACE_DISTRICT_TRIP` (1200) more work ticks (`gatherWork()`), the walk there and back; the worker is not drawn while away (`workerAway()`), and hauls home through the normal rules. The pressure ledger counts the deposits as in reach, so the pressure goal comes back on its own.
- If the district runs dry too, the wait reads `DISTRICT_OPEN_DRY` ("The new district is worked out too."). A second district is not built.
- Save: district status `open` needs a commissioned site; district deposits are checked against `districtDeposits()`; gather work on them is bounded by `gatherWork()` (the old literal 105 limit is now the same helper everywhere); `waystation-build` jobs; event `district-opened`.
- **Measured (v5 seed 197, 100,000 ticks, approved at the first Ready):** the waystation is up at tick 78,863; by tick 100,000 the crew has drawn 24 items from the district (12 ore) and fitted 7 more kits; land is short 0.6% of post-drive time (about 10% before the Space step).
- Tests: new `tests/frontier-district-open.js` (~33 s). Updated: `frontier-district` (approved districts go on to open).

Earlier, district proposal:

- **Space step, ticket 3 of 4: the district proposal.** When the space survey recommends a district (clearing cannot give the item that ran dry), `reassessColony()` opens goal kind and decision `district`, "Propose a new district". `proposeDistrict()` picks a waystation site with `chooseFootprint("waystation", [], spaceEdgeSites())` (land one tile in from each edge, the six nearest camp per edge) and stores `colony.district` = { status, edge, item, reason, proposedTick, decidedTick, restUntil, site }. The crew stages `WAYSTATION_COST` (4 wood, 6 stone) on the site (`district-supply` hauls from storage or deposits). When the kit is staged and food is ready, the status goes to `awaiting` and the goal closes; the dry wait then reads `DISTRICT_WAITING`, and the pressure goal can still take over if kits become makeable.
- Operator: `approveDistrict()` and `declineDistrict()`, taken only while `awaiting` (Goals pane, "Expansion readiness" card with Approve, Decline and Locate). Decline rests the proposal `SPACE_DISTRICT_REST` (3) sim days; after that, if land is still short, the crew asks again with the kit already staged. Approve records the choice; opening the district is ticket 4.
- **Deviation from the plan:** the kit is wood and stone on the edge site, not 2 tool kits and 4 boards in the depot, because once ore is gone no kit can be made.
- Save: optional top-level `district` (older saves load with none), validated with the same `validateSite` as other sites; `district-supply` jobs; staged wood and stone counted in material accounting; events `district-proposed`, `district-staged`, `district-ready`, `district-approved`, `district-declined`. Schema version unchanged.
- **Measured:** v5 seed 197 proposes a south-edge waystation at tick 73,782 (the first dry tick) and has the kit staged by tick 77,988. v6 seed 4242 never proposes: clearing covers it.
- Tests: new `tests/frontier-district.js` (~75 s). Updated: `m01` (9 goal choices, card hidden).

Earlier, clear land:

- **Space step, ticket 2 of 4: the crew clears land.** When the kits owed cannot be made from the wood and ore in reach (`PRESSURE_DRY`) and `spaceSurvey()` recommends clearing, `reassessColony()` opens a new goal kind and decision, `space` / "Clear land" (ranked just below the pressure goal; food and jams preempt it). While it is open, an idle worker with Tools takes a `clear` job (`purpose: "clear-land"`) on the nearest untouched tile whose biome gives a short item, works `SPACE_CLEAR_WORK` (240) ticks, and the tile becomes a deposit (`cleared-x-y`, with `biome` and `cleared` tick) of `SPACE_CLEAR_YIELD` (timber 3 wood, foundry 2 ore). Clearing wears Tools by one use. The goal closes as soon as the kits become makeable, and the pressure goal does the gathering.
- Goal choices gain "Clear land" (8 choices). Cleared ground is drawn as bare earth under the deposit; the Sites resource list marks it "cleared land" and rebuilds when deposits are added.
- Save: cleared deposits follow the map's nodes in the order cleared; each must sit on a tile `spaceClearTiles()` still allows, with its biome's item and size. A `clear` job is checked against the same tiles. New event `land-cleared`. Kind and decision `space`. Schema version unchanged; old saves load.
- **Measured (84,000 ticks):** v6 seed 4242: "needs new land" waits fall from about 86% of post-drive time to 0%; 16 tiles cleared (timber first, then foundry when ore runs out too) and 16 kits fitted (none before); workers are on a job about 58% of post-drive time (11% before). v5 seed 197 plays the same as before (scrub has no ore, so it still waits about 10% on new land); only the saved goal choices list is longer.
- Tests: new `tests/frontier-clear-land.js` (~22 s). Updated: `m01` (8 goal choices), `frontier-space` (a dry check that can clear land now opens the space goal).

Earlier, space survey:

- **Space step, ticket 1 of 4: the read-only space survey is in.** `frontier/space.js` (loaded last) adds `colony.spaceSurvey()`. While the decision is a wait on `PRESSURE_DRY`, it lists the wood and ore the owed kits still need beyond stock and deposits (`kitRawNeed()`, split out of `kitsMakeable()` in `crafting.js` with no behaviour change), then rates three responses: compact the layout (an empty extra stockpile the other piles can stand in for, half its cost back), clear land (untouched tiles within `SPACE_CLEAR_RADIUS` 20 of camp, `SPACE_CLEAR_YIELD` per biome: timber 3 wood, foundry 2 ore, brine 2 stone, silt 1 clay; v5 has no biome grid, so its land is scrub at 1 wood), and propose a district (needs the operator). The cheapest local response that covers the shortfall is recommended; otherwise the district. The Goals pane shows it under "Running out of land", hidden until the crew needs new land.
- **Measured:** v6 seed 4242 is dry at tick 22,334, 1 wood short: clear land (594 tiles, 867 wood in reach of camp). v5 seed 197 is dry at tick 73,782, 3 ore short: scrub gives no ore, so a district. Compacting is declined on both: every structure is in use.
- Read-only: no tick, rule or save changed. New `tests/frontier-space.js` (~30 s); `tests/m01.js` checks the block. Plan for the rest of the step (clear land, district proposal, opening the district): https://claude.ai/artifact/1HkSZ95sUyd6Vr9hd5MaX5

Earlier, M4 brownout:

- **M4 gate item done: a brownout throttles production and recovers predictably.** Two rule changes in `frontier/power.js`, plus one small fix:
  - **Overload shares power.** `allocatePower()` serves the fuel belt and splitter first (they carry the charcoal that ends a brownout), then the workshop and charcoal pit share what is left in proportion to demand, in whole watts. A share under a machine's minimum is dropped (pit first) and goes to the other. Before, the order was strict (workshop, belt, pit, splitter), so at 120 W asked of 100 W the pit got 20 W and stopped; now both run at 80%. `describePower()` adds `throttle` (percent of the asked load that runs) and `loadsW` (each load's demand).
  - **An empty generator gets refilled.** `generatorRefillBatches()`: after the drive, once no charcoal is left in the generator or on its way (`GENERATOR_REFILL` is 1; on the way means the fuel belt, carried, a running pit batch or spare pit output) and something wants power (a load, or owed kits), the pit owes one more batch (`industryBatchTarget("charcoal")`), and the existing hand haul (`choosePowerFuel`) carries it. Needs 3 wood in camp or reach. A trigger at 2 changed post-drive play enough on the Ore-richness-200 map that the crew met its spare-kit floors and then sat idle, breaking `frontier-fuel-line` and `frontier-pressure`, so the trigger waits for an empty generator; the last charcoal's burn remainder (up to 6,000 ticks at 60 W) still covers most of the refill. Before, an emptied generator often stayed empty: kits fell back to the bench, nothing drew power, and nothing ran the pit for it.
  - **Fix:** a new charcoal now goes in once the burn remainder is under this tick's load (was: under the load's minimum), so a fuelled generator no longer reads "Underpowered" for one tick before each new charcoal.
- Observer: the HUD power line adds "work at N%" while underpowered; the generator panel adds "Brownout: work runs at N% (workshop 48/60 W, ...)" and says when the pit owes a refill batch (`powerBrownoutText()` in `world.js`).
- Save: the pit batch cap grows by one per two charcoal the generator has burned (`industryCap` in `save.js`). No new fields; old saves load.
- **Measured.** Overload (seed 197, Ore richness 200, workshop kit + automated pit + loaded fuel belt and splitter, 125 W asked, forced): 60 ticks with the workshop at 45 W and the pit at 30 W, both at 75%, then full power the tick the belt empties. The reported "work at N%" is that production share, not the whole grid's (which would read 80%). Fuel-out (same map, generator emptied at 10 save points from tick 20,000 to 90,000): it refills in 8 of 10, after about 900 to 6,800 ticks (most under half a sim day); the other 2 have no wood left in reach. `main` refilled in 3 of the 10. Default maps play exactly as on `main` (v5 seed 197: 5 charcoal burned, power drawn in 34% of post-drive ticks, generator never empty; v6 seed 4242 unchanged).
- **Known gap:** a worker who started a workshop kit before the fuel ran out waits at the workshop until it is refilled (up to a few thousand "fuel-starved" ticks).
- Tests: new `tests/frontier-brownout.js` (~12 s): allocation rules, the overload spike tick by tick with a save replay, the fuel-out recovery (two runs identical, valid saves mid-recovery, refuelled within a sim day), and a forged pit batch count.

Earlier, workshop kits:

- **Pressure follow-up: post-drive tool kits are made at the powered workshop.** `kitStation()` (`frontier/crafting.js`) picks the workshop once the drive is stored, the shop is commissioned and electrified, and the generator has fuel or a burn buffer; otherwise, or while the bench already holds kit inputs, the bench makes them as before. A kit at the workshop takes `SHOP_KIT_WORK` (5) times the bench recipe's work (`fabricationWork(job)`) and holds the workshop's 60 W load while it runs, so kit demand now burns generator charcoal. `kitRunning()` counts a started kit at either station; `kitsInCamp`, `kitsMakeable` and `kitBatches` count the workshop's Tool kits output and (while it can run) its Boards and Alloy input.
- Workshop buffers gain `input.Boards` and `output["Tool kits"]`; older saves get both added at 0 on load. Save checks accept a `replacement` job at the workshop, count its inputs and output in board, alloy and kit accounting, and bound its work by the shop recipe.
- **Measured (84,000 ticks, v5 seed 197):** power is drawn in about 34% of post-drive ticks (0 before) and the generator burns about 5 charcoal after the drive (1 before), with one more pit batch. Routine upkeep stays about 1%. Kits are slower, so the ore in reach lasts longer and "needs new land" waits fall from about a third to about a tenth of post-drive time; workers wait on the workshop's operator slot more. v6 seed 4242 is unchanged: its wood runs out before any kit is made.
- Tests: new `tests/frontier-workshop-kits.js` (~13 s). Updated: `frontier-pressure` (power is drawn after the drive), `frontier-pressure-goal` (runs to 84,000; the first pressure goal can stay open into the floor), `frontier-fuel-line` (a generator holding fuel counts as fed), `frontier-leg` (leaves the furnace's charcoal reserve in the pit), `m3a6` (the requested spare may be made at either station).

Earlier, pressure goal:

- **Pressure step, ticket 3 of 3: the pressure goal and spare-kit floors are in.** A growth target that closes as met raises `continuity.growthLevel`: "Raise food output" to 1 (the crew keeps `ceil(workers / 2)` spare kits), "Raise alloy output" to 2 (one spare per worker). `spareKitFloor()` never asks for more kits than free stockpile room allows, less `KIT_FLOOR_SLACK` (4) slots. `kitDemand()` (worn sets plus the floor, less kits in camp and a running batch) now drives `kitBatches()`, the bench wood gather and the replacement fabrication; `kitShortfall()` still governs when a set may give out or be patched. Floor kits the wood and ore in reach cannot cover are not owed.
- `reassessColony()` has a new kind and choice, `pressure` / "Relieve resource pressure", ranked below wood yield and above ambition. It opens while kits are owed and can be made, states the kits and the ledger's wood and ore owed (`pressureWhy`), closes when nothing is owed, then rests one sim day (`continuity.pressureCooldown`). Food and jams preempt it. When kits are wanted but nothing in reach can make them, the decision says `PRESSURE_DRY` ("No reachable wood or ore for kits. The crew needs new land.") and idle workers report wait reason `resource-pressure`: the hand-off to pitch step 3 (Space).
- **`TOOL_WEAR_USES` is now 3 (Brandon chose this, 2026-11-25).** At 6, making a kit wore out less than one more set, so demand faded by about tick 32,000 even with the floors. At 3 the chain keeps going until the deposits in reach run dry.
- Two fixes the longer post-drive trips exposed: after the drive a worker below 24 energy eats carried food mid-job (`eatCarried`, `crew.js`), where one used to starve on a far ore trip; and the fuel leg's inserter no longer takes pit charcoal that a worker is on the way to pick up for the furnace (`legCanPull`, `belts.js`), which made a save invalid ("industry overclaimed").
- Save: optional `continuity.growthLevel` (0-2, only after the drive) and `continuity.pressureCooldown`; kind and decision `pressure`; batch caps allow one floor kit per worker once the level is above 0; `worker.toolWear` from older saves (up to 6) loads capped at 3. Schema version unchanged; old saves load. A mid-job meal never eats food the worker's delivery is carrying.
- **Measured (84,000 ticks):** v5 seed 197: ore in reach goes from 30 at the drive to 0 by about tick 56,000; post-drive Routine upkeep 0-1% per worker (81% on main, 63% after ticket 2), with about a third of post-drive time waiting on "needs new land" after the ore runs out. v6 seed 4242: that map's wood is gone early, so upkeep is 0-1% and nearly all post-drive waiting is "needs new land". Power is still barely drawn after the drive.
- **Trade-off:** on default seed 197 no ore is left for the late fuel line, so the splitter has nothing to send the furnace. `frontier-fuel-line`, `frontier-splitter` and `frontier-pressure` now play seed 197 with Ore richness 200.
- Tests: new `tests/frontier-pressure-goal.js` (~20 s): floors, one pressure goal per sim day, ore drawn, the dry hand-off, upkeep under 40%, save replay and forged growth levels. Updated: `m01` (7 goal choices), `frontier-continuity` (pressure goals and kit wood/ore allowed), `frontier-idle` (pressure waits), `frontier-tool-wear` (3 uses).

Earlier, tool wear:

- **Pressure step, ticket 2 of 3: tool wear is in.** Every finished tool job (cutting wood, working ore, a pit or furnace batch, a bench craft, a fabrication) adds one to `worker.toolWear`, capped at `TOOL_WEAR_USES` (6). A set only gives out after the drive is stored, so the run up to the drive plays out tick for tick as before; the only difference before then is the new `toolWear` field in saves. A worn-out worker loses `Tools`, cannot cut wood, work ore or run a station, and picks up a stored Tool kit (`tool-kit` pickup job) which turns back into Tools.
- Kits are made on demand: `kitShortfall()` (workers without Tools, less kits in camp or on the bench) adds bench, furnace and pit batches through `kitBatches()` on top of the planned targets (`plannedBatchTarget()`), and the bench makes `replacement` kits. The pressure ledger picks this up as wood and ore owed.
- Guards against stranding: one set gives out at a time; the last set in camp holds; a set holds while `kitsMakeable()` says the wood and ore in reach cannot cover its replacement; and a worker already without Tools, when no kit can be made, patches the old set for one more job (`patchTools`).
- Save: optional `worker.toolWear`, `fabrication.toolsWorn`, `fabrication.kitsUsed`, `fabrication.toolsPatched`; batch caps grow by one per worn set; a new tool accounting check (workers without Tools = worn - fitted - patched); events `tools-worn`, `tool-kit-fitted`, `tools-patched`. Schema version unchanged; old saves load.
- **Measured (84,000 ticks):** v5 seed 197: 5 sets worn and 5 kits fitted; Routine upkeep after the drive drops from about 81% to 63-67% per worker. v6 seed 4242: 1 set worn and patched, because that map runs out of wood; upkeep 81% vs 89-91% before. The chain fades by about tick 70,000 on seed 197, because nothing raises demand yet: that is ticket 3 (the pressure goal and spare-kit floors).
- Tests: new `tests/frontier-tool-wear.js` (~10 s). Suites that assumed an idle crew after the drive were updated: `frontier-continuity` and the `m01` storage drill-down start their storage scenarios on fresh tools; `frontier-idle` accepts the tool-kit and operator-slot waits; `frontier-leg` and `frontier-fuel-line` move or count charcoal instead of deleting it, since the generator is now often full; `frontier-pressure` now expects ore owed after the drive.

Earlier, pressure ledger:

- **Pressure step, ticket 1 of 3: the resource pressure ledger is in.** `frontier/pressure.js` (loaded last) adds `colony.pressureLedger()`: one row each for wood, ore and power. Wood and ore list what is owed to the current targets (boards, charcoal, the farm plot, alloy), what is on hand (free stock plus carried cargo), what is left in reachable deposits, and a state: nothing owed, covered, needs gathering, or runs dry. Power gives the current load, fuel in the generator plus charcoal already made, and days of runway: no generator, no load, covered, or under a day. The Goals pane shows the three rows under "Resource pressure".
- Read-only: no tick, rule or save changed. `tests/frontier-pressure.js` (~20 s) checks every row's state against its numbers on a seeded run, the owed ore against the furnace target, a dry ore case, a short power runway, and that a copy read every tick stays byte-identical (v5 and fixed v1). `tests/m01.js` checks the rows in the page harness. Checked in headless Chromium at 1366 and 380 px: no console errors, no sideways scroll.
- **Measured baseline of the idle gap:** on seed 197 the drive is stored at tick 13,710. From a sim day later until tick 50,000, ore is owed in 0 of 2,722 samples and nothing draws power in 0 of 2,722. The test asserts this baseline on purpose; tickets 2 and 3 change it and must update that assertion.
- **Follow-up fix (PR #5):** a batch that is already running (a started furnace or pit operator, the automated pit's loaded batch, or a started bench craft) has taken its input but is not yet counted in `batches`, so the ledger no longer counts that input as owed. Seed 197 at tick 6,661 now reads "No ore owed" instead of "3 ore owed". `tests/frontier-pressure.js` checks the corrected ore figure.
- Plan for the rest of the pressure step (tool wear, then the pressure goal) is in the pressure plan doc linked from the latest Pickup.

Earlier, M4.1 fuel-line diagnostics:

- **M4.1 throughput diagnostics for the fuel line are in.** A "Fuel line" strip under the HUD names each automated stage (charcoal pit, fuel belt, splitter, generator buffer, furnace buffer) with one state: running, waiting for input, output full, unpowered, idle, buffer full, has room, under construction or not built, plus a one-line reason. Clicking a stage opens its site. It stays hidden until something on the line is built.
- **Charcoal moved per day** shows today and yesterday: charcoal loaded off the pit, and delivered to the generator and to the furnace. `FuelLineLedger` (in `frontier/diagnostics.js`) counts it from outside the colony through a new optional `ColonyFrameClock.onStep` hook, so it is never saved and restarts after a load ("counted since day N").
- Read-only: no tick, rule or save changed. `tests/frontier-fuel-line.js` checks the stage states on a seeded run, conservation (loaded = delivered + still on the belt; furnace count = `splitter.diverted`), a blocked output and its recovery, an unpowered belt, that two copies of a save stay byte-identical when one is read every tick, and that a reload restarts the counts. `tests/m01.js` checks the strip in the page harness.
- Checked in headless Chromium at 1366 and 380 px: no console errors, no sideways scroll; at narrow widths the strip drops to two columns and hides the reason line.
- On seed 197 the line runs from about tick 60,000 and fills both buffers by about tick 63,000. After that the generator has no load, so the strip reads "buffer full" everywhere and the daily count is 0. That is the post-workshop idle below, now visible.

Earlier, module split:

- **`frontier.js` is split into 16 files under `frontier/`** (see File map). Methods were moved with their exact source text; each system file adds them with `frontierMixin(FrontierColony, class { ... })`, which keeps class-method semantics and throws on a duplicate name. `index.html` loads them with plain `<script>` tags, so double-clicking still works. `frontier.js` is now only the Node loader.
- Proof of no behaviour change: all 23 suites exit 0 and their output is byte-identical to the pre-split code (only `frontier-power`'s wall-clock ms differs). All 152 prototype/static members match the original source text, and seeded runs (v5 seed 197, v6 seed 4242, fixed v1) produce identical saves and save→load round-trips at every 10,000 ticks up to 62,000.
- Test loader change: `tests/m01.js` loads `FRONTIER_MODULES` and checks `index.html` lists the same files in the same order. Every other test still uses `require("../frontier")`, unchanged.
- To add a rules file: create it in `frontier/`, add it to `FRONTIER_MODULES` in `frontier.js` and a `<script>` tag in `index.html` at the same position.
- Opened in a real headless Chrome on 2026-11-25 (before the first upload): page loads, no console errors, clock advances, map canvas draws. Pre-split code lives only in the retired local `_backup/` folder, which is not on GitHub.
- **Night, radio and label fixes (2026-11-25):** the map now darkens at night with lit pools at the camp, generator and working pit/furnace; the Radio feed shows only whole messages; map labels spread out instead of stacking over the camp, and camp-stake/fuel-belt labels give way when crowded. Display code only. See the latest Pickup.
- Earlier the same day: UI polish pass (camera framing, `dayClock(tick)`, power HUD copy, header badge). Details in the 2026-11-25 Pickups in `docs/aftervolt/README.md`.

## Where the code lives — GitHub is the main copy

- **GitHub (`kinkyrascal/aftervolt`, private) is the main copy.** The OneDrive folder "Factorio style ai world" is retired for agent edits: do not edit it, do not copy files back into it. Brandon plays the game from a local clone at `C:\Projects\aftervolt`.
- Work from a fresh clone of the repo. Anything not merged to `main` on GitHub does not exist.

## Git rules

1. **`main` is the only permanent branch and always works.** All suites pass on it. Never push to `main`; it changes only by merging a pull request.
2. **One branch per ticket,** named `ticket/<short-name>` (for example `ticket/m4-belt-load`). **At most 2 ticket branches open at once.** Finish or close one before opening a third.
3. **One pull request per ticket,** with a plain-English summary Brandon can read without code knowledge: what changed, what the player will notice, and the CI result.
4. **Squash merge only.** Each ticket becomes one commit on `main`.
5. **Delete the branch after merge.**
6. **No stray files and no new top-level folders.** Do not add scratch files, screenshots, logs, backups or test output. Anything new goes in an existing folder (`frontier/`, `tests/`, `docs/aftervolt/`, `scenarios/`). A new top-level folder needs Brandon's approval.
7. **Before ending a session,** list open branches and pull requests (`git branch -r`, `gh pr list`), then clean up: merge-ready work gets a pull request, abandoned branches are deleted, and the handoff notes say what is still open.
8. Keep updating the "Current state" block and the Pickup in `docs/aftervolt/README.md` inside the ticket's own pull request.

## Saving usage

- **Fresh chat per ticket.** Start a new session for each ticket; do not carry a long chat across tickets.
- **Grep, don't read big files whole.** `grep -n` for the function or heading, then read only that range (this applies to `roadmap.md`, `save.js`, `map.js`, `belts.js`, `crew.js`, `world.js`).
- **Use `tests/run-all.js` and the CI result** instead of re-running suites by hand. Run only the suites the change touches while working; let `run-all.js` / CI be the full check, and do not re-run a suite that CI already passed.
- **Avoid screenshots** unless the layout itself is the point of the ticket. Prefer the DOM/canvas test suites and text output.
- **Use smaller models for routine tickets** (doc moves, small fixes, test additions). Save the largest models for design-heavy or cross-system tickets.

## Tech direction — decided by Brandon 2026-11-25

Do these in order. Each step is its own ticket. All tests must pass after each one.

1. **Done 2026-11-25. Split `frontier.js` into modules**, one file per system (see File map). Same ticks, same test output.
2. **Keep simulation and drawing separate.** Rules files must not touch the DOM or canvas, so the simulation could move to another engine later without a rewrite.
3. **TypeScript plus a bundler (build step allowed).** Do this only after the split. The built game must still open offline from one file or folder with no server.
4. **PixiJS (GPU sprite renderer)** replaces the Canvas drawing when the visuals become the priority (around M4–M5), together with a sprite-art pipeline (AI-generated sprites, Blender renders or bought isometric packs).
5. **Done 2026-11-25. M4 performance check:** put a few thousand belt items on the map and measure. Reconsider an engine (Godot) only if this fails. It passed after three kept answers and batched belt drawing (see Current state); no engine change.

Rejected for now: rewriting in Godot, Unity, Unreal or Rust. That would redo ~400 KB of working code and all the tests to get back to today.

## Known issues / open decisions

- **Post-workshop idle:** after the drive is stored, most of the crew sits on "Routine upkeep" for long stretches. This is the core gap M4 and the growth pitch are meant to close.
- **Idle once spare floors are met:** tools wear only on tool jobs, so if every worker has Tools and the spare-kit floor is already in stock, nothing is owed, the crew idles, and nothing wears. Seen on seed 197 / Ore 200 while tuning the brownout refill (an earlier trigger reached it by tick ~45,000); the shipped tuning avoids it there, but the loop has no rule that leaves this state.
- **Page default generator is version 7 (since 2026-11-25),** seed 197, the same as New Colony. Suites that measure v5 seed 197 already pass an explicit configuration, so they are unchanged; only `new Colony()` with no arguments and the page start moved to v7.

## Next

The Space step (pitch step 3) and the M4 performance check are done, so M4 is complete. Pitch step 4 is built (2026-11-26), so the growth pitch is done. M5 is in progress on the approved plan (https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx): tickets 1 (market rules) and 2 (trade post and visiting caravan) are built; next is ticket 3, the crew trades for a reason (`ticket/trade-goal`). A second district, compacting the layout as real salvage, and drawing the district as its own map are not scheduled; they need a ticket from Brandon. Before coding, read the "Next" paragraph of the latest Pickup in `docs/aftervolt/README.md`.
