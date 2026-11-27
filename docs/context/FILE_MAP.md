# File map (detail)

One row per source file with the functions it owns. `AGENTS.md` carries the short map; open this only when you need to know which function lives where. Keep rows in load order. Add a row for every new file.

| File | What it owns |
| --- | --- |
| `index.html`, `world.css` | Page layout and styling |
| `world.js` | Canvas scene, camera, HUD, inspector panes, save/load UI |
| `sound.js`, `tour.js` | Operator voice 4: Web Audio sound with saved mute (`soundMix`, `createSound`, `startSound`) and the first-run tour (`TOUR_STEPS`, `startTour`). Display only; `world.js` starts them. |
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
| `frontier/save.js` | `exportSave`; `fromSave` is a short list of section calls over one shared `ctx` (`saveContext`); the first sections: `saveFaceSouth`, `saveLegacy` (older schemas gain fields), `saveLimits` (batch caps, `validateSite`) |
| `frontier/save-sites.js` | Load sections: `saveBasics` (stockpile, bench, farm), `saveExtraPiles`, `saveIndustry`, `saveWorkshop`, `saveRoutes`, `savePower`, `saveFuelLine` |
| `frontier/save-camp.js` | Load sections: `saveDistrict`, `saveFields`, `saveShelters`, `saveComforts`, `saveUpkeep`, `saveCabins` |
| `frontier/save-market.js` | Load section `saveMarket` (order book, trade post, caravan, shipments) |
| `frontier/save-crew.js` | Load sections: `saveNodes`, `saveWorkers` and one worker's job checks (`saveWorker`, `saveJob`, `saveJobStage`, `saveJobSupply`, `saveJobOther`, `saveJobGather`) |
| `frontier/save-checks.js` | Load sections: `saveClaims`, `saveStationClaims` (nothing promised twice), `saveSurveyMeals`, `saveMaterials` (every item accounted for), `saveEvents` |
| `frontier/save-state.js` | Load sections: `saveContinuity` (goals, questions), `saveForestry`, `saveStakes`, `saveFinish` (settle fields, blueprints) |
| `frontier/diagnostics.js` | Read-only fuel-line diagnostics: `fuelLineStages()` (pit, belt, splitter, generator and furnace buffers) and the observer-side `FuelLineLedger` that counts charcoal moved per day. Changes no state and is never saved. |
| `frontier/space.js` | Read-only space survey: `spaceSurvey()` runs while the crew waits on "needs new land" and compares compacting the layout (`spaceCompact`), clearing land near camp (`spaceClear`, `spaceClearTiles`) and proposing a district, naming the one the crew would take; the survey itself changes no state. Since ticket 2 it also holds land clearing: `chooseClearing` (a worker with Tools takes the nearest tile whose biome gives a short item) and `finishClearing` (the tile becomes a `cleared-x-y` deposit and Tools wear by one use). Since ticket 3, the district proposal: `spaceEdgeSites`, `proposeDistrict`, `chooseDistrictWork`, `approveDistrict` / `declineDistrict` (operator commands) and `districtCard`. Since ticket 4, opening it: `chooseWaystationWork`, `openDistrict`, `districtDeposits` (fixed by seed and edge), `gatherWork` and `workerAway`. |
| `frontier/market.js` | M5 market: treasury, order book with escrow, matching, fills, cancel and expiry (`placeOrder`, `cancelOrder`, `advanceMarket`, `marketHeld`, `marketView`). Since ticket 2, the trade post and caravan: `requestTradePost`, `chooseTradeWork`, `commissionTradePost`, `advanceCaravan`, and shipments (`chooseShipment`, `pickupShipment`, `deliverShipment`, `finishShipment`). Since ticket 3, the trade goal: `tradeReserve`, `tradeSurplus`, `tradeBudget`, `tradePlan`, `placeTradeOrders`, `tradeOutcome`, and `spaceTrade` (the space survey's "Buy from the caravan" option). Since ticket 4, failed shipments: `failShipment`, `checkShipmentRoutes`, `caravanLeave` / `departCaravan`, `uncrate`. Since ticket 5, trade goods: `updateTradeGoods`, `goodsBatches`, `countGoodsBatch` (`TRADE_STOCK`, `GOODS_FLOOR`) |
| `frontier/growth.js` | Camp growth: `campPlan` (what the camp is short of: a stockpile when under 25% of slots are free, a field when the crew eats nearly every crop and the store is low), `proposeCamp`, `campFieldSite`, `chooseCampWork`, `finishCampBuilding`, `fieldYield`, `cropsGrown`, `campSite`; since part 2, shelters (`campShelterSite`) and settlers (`addSettler`). The `camp` goal that opens it is in `goals.js`. |
| `frontier/forestry.js` | Forestry: felled stands leave tree seeds (`treeSeedsFrom`, `keepTreeSeeds`, `colony.forestry`), `plantSites`, `plantGround`, `forestryPlan` (the replant goal's reason), `choosePlanting` / `finishPlanting` (job stage `replant`), `advanceForestry`, `groveStage`, `forestryLine`. The `replant` goal is in `goals.js`. |
| `frontier/questions.js` | Operator voice: crew questions (`askAboutGoal`, `askDaily`, `advanceQuestions`, `answerQuestion`, `questionCard`), the hold and steer an answer sets (`questionHeld`, `takeSteer`), pins (`pinPriority`, `pinGoalKind`, `pinCard`, `ambitionWhy`), and their save check (`validQuestions`). Loaded last. |
| `frontier/pressure.js` | Read-only resource pressure ledger: `pressureLedger()` reports wood, ore and power, each with what is owed to known targets, what is on hand, what is left in reach (or the power runway in days), and a state. Changes no state and is never saved. |
| `frontier/morale.js` | Stakes morale. `moraleLedger()` gives each worker a score (start 70), food/rest/shelter reasons and a state (Content, Low, Miserable), shown in the Crew pane. With stakes off it is a read-only preview. With `stakes: true` (ticket 2): saved records (`moraleRecords`), `advanceMorale`, `moraleMeal`, `moraleEffort` (slow-down), and the Lift spirits goal's plan and work (`spiritsPlan`, `liftSpirits`). Ticket 3, leaving: `advanceLeaving` (a Miserable settler asks, then leaves; founders never), `askLeaving`, `giveDayOff`, `settlerLeaves`, `refillShelter`, and who lives where (`settlerEntry`, `shelterSettler`, `shelterOf`, `vacantShelter`). |
| `frontier/stakes.js` | Stakes events (ticket 4, only with `stakes: true`): the seeded schedule (`coldNightDays`), forecast and cold night (`advanceStakes`, `stakesForecast`, `pitSpare`, `coldReserve`, `coldNightBatches`, `moraleEvent`), saved as `save.stakes` `{ handled, current, burned }`. Charcoal the huts burn is counted in the save's charcoal accounting. Ticket 5 adds the dust storm, pit fire and blight under `save.stakes.more` (`eventDays`, `advanceStorm`, `advanceFire`, `chooseFireWork` / `finishFire`, `advanceBlight`, `blightHit`, `stormOn`, `pitOnFire`, `moreForecasts`). |
| `frontier/resource-ledger.js` | P1 ticket 1: `resourceLedger()` (items across piles, crew cargo, machine buffers; state), `resourceTotals()`, `foodRunway()` (days), and observer-side `ResourceRateLedger` (trend window, seen items; never saved). |
| `pixi-renderer.js` | Renderer R1 seam: `chooseRenderer(query, stored)`; in the page swaps `world.js` `mapBase` between `canvasMapBase` and a Pixi base drawn on `#pixi-map` under `#map`, loads `vendor/pixi.min.js` on demand, falls back to Canvas (no WebGL, failed start, context lost); `globalThis.aftervoltRenderer` for tests. Test `tests/renderer-pixi.js` (Playwright smoke, skipped without Playwright). |
| `alerts.js` | P1 alerts: `AlertLog` (reads question, contract, forecast, fuel-line and event state), `startAlerts()` toasts and Radio feed (display only); `refreshAlerts()` called from `world.js` `refresh()`. |
| `frontier/blueprints.js` | P1 ticket 3: operator blueprints (`placeBlueprint`, `cancelBlueprint`, `moveBlueprint`, `blueprintFit`, `blueprintPlan`, `blueprintMenu`, `validBlueprints`); the camp goal builds them. |
| `build-menu.js` | Build menu, ghost and blueprint outlines (display only); `refreshBuildMenu()` from `refresh()`. |
| `resource-bar.js` | Resource bar chips and hover card above the map (display only); `refreshResourceBar()` called from `world.js` `refresh()`. |
| `frontier/climate.js` | Map generator v8 (ticket 2): `generateClimateFrontier` (`generatorVersion: 8`, opt-in), `climateFields` (ranked elevation, moisture, temperature, ruin), `climateBiomes` (water by coverage slider, dry sand, marsh and the four resource biomes). Layout reuses `generateTerrainFrontier` in `terrain.js` through a biome hook. Ticket 4: `reliefApply` lays cliffs (biome `cliff`, `map.cliff`) and rivers last, keeping the camp's reach. |
| `frontier/mapsettings.js` | Map generator v8 settings (ticket 1): `mapgenSettings` (validated object: seed, size, terrain sliders, per-resource patch sliders), `mapgenPreset`, `mapCode` / `parseMapCode` (shareable `AV8-` code). Saved as optional `configuration.mapSettings`. No terrain yet. |
| `frontier/salvage.js` | M5.6 ticket 4 (only with `salvage: true`): `scrapPiles` / `scrapNodes` (scrap in the foundry biome near camp), `salvageWanted`, `salvageSite`, `salvageBatchTarget`; the bench is industry kind `salvage` (Scrap in, Radio parts out). |
| `frontier/comforts.js` | M5.6 ticket 5 (only with `comforts: true`, which needs glass): `reedBeds` / `reedNodes`, the joinery, loom and lamp press (industry kinds `joinery`, `loom`, `press`), `comfortBatchTarget`, and `advanceComforts` (furniture, clothes that wear out, lamps that burn oil at dusk, taken straight from a stockpile), `moraleComforts` (a morale reason). State in `colony.comforts`, saved as `save.comforts`. |
| `frontier/upkeep.js` | M5.6 ticket 6 (only with `upkeep: true`): station wear (`stationWorn`, `stationDown`), `advanceUpkeep` (repairs and the carpentry shop upgrade), `upkeepBoardsNeeded`. State `colony.upkeep`, saved as `save.upkeep`. |
| `frontier/content.js` | M5.6 content registry: `CONTENT_ITEMS`, `CONTENT_RECIPES`, `CONTENT_BUILDINGS` (id, tier, cost, why it exists) read from the rule constants, and `contentCounts()`. Changes no rules; `tests/frontier-content.js` checks reachability and pins counts. Loaded last; every new item, recipe or building adds a row. |
| `frontier/contracts.js` | M5.7 caravan contracts (only with `contracts: true`): `offerContract` on each caravan visit, operator `acceptContract` / `declineContract`, `settleContracts` at departure, `contractCard`, and the save check `validContracts`. State in `market.contracts`. Plan: `docs/context/contracts.md`. |
| `anim-clock.js` | `animClock` (`tick`, `reduced`, `callsLastFrame`), `animFrame`, `animPhase`; loads first of the art files, `world.js` `render()` ticks it once per frame |
| `item-art.js` | `ITEM_ART` icon painters, `drawItemIcon`, `drawItemSprite`, `itemIconUrl`/`itemIconImage`/`itemIconHtml` (loads before `canvas-art.js`) |
| `frontier-art.js`, `canvas-art.js` | Isometric drawing |
| `simulation.js` | Thin constructor + clock |
| `tests/*.js` | Plain Node suites (exit 0 = pass) |
| `tests/run-all.js` | Runs every suite two at a time; one line per suite, then `N/<total> pass`; exits non-zero on any failure |
| `.github/workflows/tests.yml` | CI: runs `tests/run-all.js` on every pull request and every push to main |
| `scenarios/frontier-idle.js` | Idle-time report (`--summary`) |
| `scenarios/frontier-perf.js` | M4 performance benchmark: a 2,816-tile belt with up to 2,700 items; sim tick timings, and real frame timings with `--browser` (Playwright) |
| `docs/context/` | Current state, decisions and per-system notes. Read STATUS.md first; update in every PR |
| `docs/aftervolt/README.md` | Systems handoff, dated Pickup notes |
| `docs/aftervolt/roadmap.md` | Milestone tracker, current ticket, backlog and pitch, open decisions |
| `docs/aftervolt/roadmap-archive.md` | Completed M0–M3 notes, audits and old ticket write-ups (history only) |
| `frontier/bricks.js` | M5.6 ticket 2 (only with `bricks: true`): brick kiln near camp (Clay in, Bricks out), shelter-to-cabin upgrade. Details: `docs/context/expansion.md`. |
| `frontier/glass.js` | M5.6 ticket 3 (only with `glass: true`): sand bars on the shore, glassworks (Sand in, Glass out), glazed cabins. |
