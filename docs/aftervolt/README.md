# Aftervolt systems handoff

Aftervolt is an original colony observer. The live colony is Frontier, an undeveloped map where the crew chooses its own goals and builds a settlement. The operator observes and can answer requests. The simulation runs locally on Windows. Relay Nine is no longer part of the simulation.

The long-term experience is watching the crew discover a problem, propose different responses, commit resources, coordinate work, and explain the outcome. Factory depth comes from material flows, spatial constraints, machines, recipes, rates, and tradeoffs. Start with four agents and one district, then expand when their needs generate reasons to do so.

## Pickup log

Newest six entries are kept here. Older Pickups were moved to [roadmap-archive.md](roadmap-archive.md#pickup-log-archive-moved-2026-11-27) on 2026-11-27 (grep it; never read whole).

## Pickup — 2026-11-28 (field-lab)

M6 Research ticket 4 done, schema 16. New `frontier/field-lab.js`: with research on and a project picked (`pickResearch`, saved as `research.pick`), the crew builds a field lab near camp from boards, bricks, glass and two instruments, which the workshop now makes for it. The lab takes no batch yet (ticket 5 gives it stages). Art: timber lab, glassware, night lamp, turning wind gauge, badge. `tests/field-lab.js`. Next: `projects`.

## Pickup — 2026-11-28 (paper-instruments)

M6 Research ticket 3 done, schema 15. New `frontier/lab-supplies.js`: Paper (the loom's second weave, from reeds) and Instruments (1 glass and 1 fitting at the workshop), made only when `labAsks()` asks, which it does not until the field lab (ticket 4), so no run changes. Research looms save a `weave` and `woven` counts; the glassworks, bench fittings, furnace and pit add batches when instruments are short. Item art for both. `tests/lab-supplies.js` forges asks. Next: `field-lab`.

## Pickup — 2026-11-27 (research-locks)

M6 Research ticket 2 done, opt-in `research: true`, schema 14. `frontier/research.js` gains `knows(tech)`, `available(id, kind)` and `researchNeed`; the Build menu greys a locked kind with "Needs <tech>.", blueprints refuse it, crew proposals skip it (`buildVetoed`) and `proposeIndustry` never makes it. Every tier 0 to 2 tech starts known, so nothing buildable today is locked. `save.research { known }` loads last; older saves start with every known tech and a standing building's tech counts as known. `tests/research-locks.js` forges a lock on the farm and kiln. Next: `paper-instruments`.

## Pickup — 2026-11-27 (tech-registry)

M6 Research ticket 1 done, no behaviour change, no flag, no save change. New `frontier/research.js` (loaded last): 18 tech rows, 14 known (tiers 0 to 2 sum up every building and recipe today, so nothing is locked) and 4 tier 3 (Drainage, Coppicing, Radio repair, Field survey) with samples of existing items and 1 to 2 lab days. `researchProblems` and `tests/frontier-research.js` refuse cycles, unknown items or buildings, a lock with no tech and a tech that unlocks nothing. `contentCounts()` gains `technologies`. Next: `research-locks`.

## Pickup — 2026-11-27 (research-plan)

Docs only: the M6 Research plan in [docs/context/research.md](../context/research.md), approved by chef 2026-11-27 (seasons move after I1). Measured on New Colony with households (30 days): radio parts and credits go unspent and idle climbs late (v7 197 to 54%). 11 tickets: tech registry, locks, paper and instruments, field lab, four-stage projects, Research pane, crew picks, first techs (Drainage, Coppicing, Radio repair), fog and scouts, finds, gate. Next: ticket 1 `tech-registry`.

## Pickup — 2026-11-27 (households-gate)

Households ticket 12, the gate, done; New Colony now plays with `households: true` (`MORE_TO_BUILD` in `world.js`), saves keep their flags. The day-30 drops came from the "no break" stretch having no ceiling: with households on (`morale.js`) the crew rests in turns, a stretch counts at most a day and a break starts a new one. Growth stalls fixed in `households.js` (`growthKitWait`, `spareKitsWait`, `shelterReady`, `campRush`, `housingShort` for land clearing in `space.js`); `freeHand` in `people.js`. Gate `tests/households-gate.js` (~5 min). v7 197 idle rises with the bigger crew (STATUS Known bugs).

## Pickup — 2026-11-27 (requests-focus)

Households ticket 11 done, with `households: true` (requests also need stakes; turn off with `requests: false`), no schema bump. In `frontier/people.js`: the Crew pane focus row (`crew-card.js` `refreshCrewFocus`) keeps a worker to hauling, stations, farm or building; requests every 2 days on the crew question card (kind `request`): a quarter day off, half a day on their best work, or a lamp of their own; yes +10 morale, no -5, the crew says yes unanswered. Saved at `continuity.requests`. Older households suites pin `requests: false`. Day-30 people dropped on 4 of 8 v8 maps (see households.md); ticket 12 gate is next.

## Pickup — 2026-11-27 (settler-candidates)

Households ticket 10 done, with `households: true` and traits on (turn off with `candidates: false`), no schema bump. In `frontier/people.js`: the next bed (free, or the first of a home going up) asks on the crew question card which of two people comes, the bed's own entry or its new `FRONTIER_CANDIDATES` entry (36 names appended to `FRONTIER_NAMES`, other trait), each with a best skill they arrive fully practised in. No answer in half a day: the crew picks the skill it is least practised at. Bed checks accept either name (`bedNameFits`). Test `tests/households-candidates.js`. Next: ticket 11 `requests-focus`.

## Pickup — 2026-11-27 (skills)

Households ticket 9 done, with `households: true` (turn off with `skills: false`), no schema bump. In `frontier/people.js`: each worker's practice (days of work) in gather, haul, build, craft and farm speeds that work up to +25%, saved on the worker; on even ticks a worker leaves station, farm or build work to a free, more practised worker later in the order. Crew card shows skills and the last hand-off. Older households suites pin `skills: false`. Test `tests/households-skills.js`. Next: ticket 10 `settler-candidates`.

## Pickup — 2026-11-27 (traits)

Households ticket 8 done, with `households: true` (turn off with `traits: false`), no save change. New `frontier/people.js` (after `rehousing.js`): one trait per person from their name (Homebody, Hardy, Tinkerer, Early riser), each changing one choice; `traitWhy` is the observer's why. New display file `crew-card.js` (after `build-queue.js`): Crew pane card with a drawn portrait. Older households suites pin `traits: false`. Test `tests/households-traits.js`. Next: ticket 9 `skills`.

## Pickup — 2026-11-27 (build-menu-visible)

chef saw the Build menu "disappear randomly". It was never hidden mid-game: on wide screens the map column is pinned at the top and the menu sits under the map, so when the resource bar above gains or loses a row the menu slides past the bottom edge (the wheel zooms the map, so it could not be scrolled back). Fix: `world.css` pins `.build-menu` to the screen bottom above 850 px (`.world` now `overflow:clip`, which sticky needs). `build-menu.js` keeps the bar shown at game start, greyed, with "Nothing to order yet" and the reason. Display only.

## Pickup — 2026-11-27 (rehousing)

Households ticket 7 done, needs `households: true` and `upkeep: true`, no schema bump. New `frontier/rehousing.js` (after `families.js` in `FRONTIER_MODULES` and `index.html`): home roofs wear 8 days after they are built or mended; a leaking home's people sleep at the campfire (morale reason), growth pauses on a "Rehousing" reason, the Crew pane line and a sticky alert have Locate, the boards come from a stockpile and one worker mends the roof at the door (job `roof`). Saved as `save.rehousing`. Test `tests/households-rehousing.js`. Next: ticket 8 `traits`.

## Pickup — 2026-11-27 (fuel-haul-save)

v8 4242 Standard households saves at day 6.07 failed "industry haul": a furnace fuel haul carries up to `FURNACE_FUEL` (4) charcoal, but the industry branch of `saveJobStage` (frontier/save-crew.js) capped every industry haul at 3. Fuel hauls now allow 4. `FURNACE_FUEL` is exported from `frontier.js`; `tests/frontier-v8-saves.js` adds the 4242 run, a save with a full fuel haul and a forged count of 5.
## Pickup — 2026-11-27 (children)

Households ticket 6 done, opt-in `households: true`, no schema bump. In `frontier/families.js`: a child eats half rations (hungry 0.8 days after a meal) that a parent brings home on a short `care` job, and grows into a worker with their own name in the bed they grew up in after 6 days (`grownTick`). New display file `child-art.js` (after `worker-art.js`): children play by their door on both renderers. Test `tests/households-children.js`. Next: ticket 7 `rehousing`.

## Pickup — 2026-11-27 (v8-saves)

Two v8 New Colony save-load bugs fixed. `saveWorkshop` (frontier/save-sites.js) now checks the workshop with `frontierFootprint(tile, 3, 2, orientation)`, so a turned workshop (2 x 3) no longer reads as overlapping its neighbour ("workshop footprint", 9001 Standard from day 1). `stockpileFree` (frontier/hauling.js) counts wood-yield trips into the main stockpile, so other hauls stop filling it while one is out ("stockpile storage", 197 Rich households day 13.8); the load check `storage overclaimed` still leaves them out so older saves load. New suite `tests/frontier-v8-saves.js`.
## Pickup — 2026-11-27 (code-health re-audit)

Audit after #102 to #128: full suite 97/97 locally (CI down), healthy. Two live save bugs on v8 New Colony runs (9001 Standard "workshop footprint", 197 Rich households "stockpile storage"); `work` in `crew.js` is 328 lines; ranked tickets A to G in `docs/context/CODE_HEALTH.md`. Removed unused `buildActive` (`build-menu.js`).

## Pickup — 2026-11-27 (households)

Households ticket 5 done, opt-in `households: true`, no schema bump. New `frontier/families.js` (after `housing.js` in `FRONTIER_MODULES` and `index.html`): two settlers in cabin or bunkhouse beds pair into a household (seeded, stable `household-N`); a settled household with a free bed and food for one more keeps the bed, the radio forecasts the birth, and it is applied once at its due tick (`save.households`). Children and pending births count as people; a child is only a name holding a bed until ticket 6. Test `tests/households-births.js`. Next: ticket 6 `children`.

## Pickup — 2026-11-27 (art-sprite-cache)

Look 2 D1 done (display only, infrastructure). New `sprite-sheets.js` (after `anim-clock.js` in `index.html` and the art test lists). A sprite sheet is a `.js` file whose `data:` URI image (file:// blocks PNG files in WebGL) and frame table (rect, strip count, anchor, scale) go to `registerSpriteSheet`. `item:<item>` frames replace the drawn item icon everywhere it shows, `worker:<action>[:<facing>]` frames replace a worker's body; anything missing, broken or off its image falls back to the code art for that key. WebGL rebakes when a sheet loads or `?sprites=off` is used. No sheet ships yet (`SPRITE_SHEET_FILES` is empty), so nothing looks different. Test `tests/frontier-sprite-sheets.js` (Node registry plus a file:// browser check on both renderers). Next: D2 pilot, waits on chef (generator, and a folder for sheet files).

## Pickup — 2026-11-27 (art-world-life)

Look 2 B5 done (display only). New `life-art.js` (after `coast-art.js` in `index.html` and the art test lists). Trees sway in a wind that rolls across the map in gusts (harder in a dust storm); the renderers shear the tree about its trunk base (Canvas transform, WebGL sprite skew), so it costs no texture bakes. Crops show their stage (furrow, sown, sprout, leafy, tall, heading, ripe, stubble) and tall ones ripple row by row; farms and fields got a `look()` for the WebGL frame cache. Flocks circle over wide water by day. Only a hut someone lives in smokes: a thin wisp by day, puffs from dusk (smoke code moved out of `frontier-art.js`, now on the animation clock). All still under reduced motion, also switched mid-game. Test `tests/frontier-life-art.js`, sway check in `tests/renderer-pixi.js`. Screenshots and GIFs: project files `look2-growth/`. Next: D1 `art-sprite-cache`.

## Pickup — 2026-11-27 (storage-jam)

Fix, with or without `households`: once homes and stations covered the map's 3 or 4 expansion slots, storage could never grow, and a store full of goods with no wood or stone left the logistics goal waiting for storage to free up for good, with the camp goal behind it. `stockpileSite(demand)` in `frontier/construction.js` falls back to open land within `SHELTER_RADIUS` of camp (up to `CAMP_PILE_EXTRA` 3 more piles than slots); the logistics budget counts deposits, and any stockpile gathers its own bill. Saves accept a crew pile near camp off the slots. Test `tests/frontier-storage-jam.js`. Next: households ticket 5.

## Pickup — 2026-11-27 (art-coasts-cliffs)

Look 2 C2 done (display only). New `coast-art.js` (after `effect-art.js` in `index.html` and the art test lists). Shores: a land corner with water on both sides is rounded, a water corner with land on both sides gets a sand fillet, so stair-stepped coasts and river bends read as curves; where land stands in front of the lower water a sand bank face with a foam line replaces the dark gap. Cliffs are rock masses with columns, a stratum, moss and a sunlit top edge, and a ridge shares its sides; far view draws them as lit ridges. Water and far-view ground have no tile seams. Rivers ripple toward their lake. All in the ground bake, so Canvas and WebGL match. `frontier-art.js` shrank (drawCliff and glints moved). Test `tests/frontier-coast-art.js`. Screenshots: project files `look2-coasts/`. Next: B5 `art-world-life`.

## Pickup — 2026-11-27 (beds-bunkhouse)

Households ticket 4 done, opt-in `households: true`, no schema bump. New `frontier/housing.js` (after `kitchen.js` in `FRONTIER_MODULES` and `index.html`): housing is beds (huts 4, shelter 1, bunkhouse 4, cap 16); a finished home is saved empty beds and a settler walks in from the map edge (job stage `arrive`) when food allows; full housing names its reason; the bunkhouse (boards, bricks, glass, furniture) follows the 4 shelters, its bill kept from the caravan and made by its stations; orderable in the Build menu. A wanted stockpile with no open expansion slot no longer blocks camp growth (households only). Bunkhouse art in `station-art.js`. Test `tests/households-beds.js`. Crew at day 16 up on 4 of 6 v8 maps (households.md). Screenshots: project files `households-beds/`. Next: ticket 5 `households`.

## Pickup — 2026-11-27 (art-effects)

Look 2 C1 done (display only). New `effect-art.js` (after `badge-art.js` in `index.html`, `tests/m01.js` and `frontier-render.js`); `render()` calls `drawMapEffects()` after the objects and before the night, on `#map` in both renderers. From new `colony.events` entries and worker steps: footfall dust, a chopped-out tree tips over away from the cutter and lands in dust, a finished building puffs with chips, drop-offs sparkle. From the stakes state: dust storm haze and blowing streaks, pit fire flames, smoke and embers (plus a night light in `nightLights`), frost on a cold night (harsher if the huts were cold), blight browning plants in `drawFrontierFarm`. Nothing spawns under reduced motion. Test `tests/frontier-effect-art.js`. Screenshots: project files `look2-effects/`. Next: C2 `art-coasts-cliffs`.

## Pickup — 2026-11-27 (art-badges)

Look 2 C3 done (display only). New `badge-art.js` (after `station-art.js` in `index.html` and the art test lists): `drawMachineBadge` moved here from `frontier-art.js`; `drawPowerOverlay` now calls `drawMachineBadges()`. Badges are about 6.5 px on screen at any zoom, sit on the east roof corner below the peak (chimneys and smoke stay visible), neighbours in one state with no batch merge into one badge with a count chip and pips, and far view shows a 2 px dot per machine. Still drawn on `#map` before the night, so they dim in Canvas and WebGL. Test `tests/frontier-badge-art.js`. Screenshots: project files `look2-badges/`. Next: C1 `art-effects`.

## Pickup — 2026-11-27 (art-worker-actions)

Look 2 B2 done (display only). New `worker-art.js` (after `canvas-art.js` in `index.html`, `tests/m01.js`, `frontier-render.js` and `frontier-campfire.js`): `drawWorker` and the worker palette moved here; `workerAction(worker)` shows chop (trees, clearing), mine (ore, stone, scrap), dig (clay, sand, pit fire), pick (berries, reeds, seeds, survey, harvest), hammer (build, bench, workshop, machines), hoe (plant, water, replant), fish, stir (kitchen), haul (load in both arms), eat (a moment after a meal), and sit or sleep at the campfire (`campfireNaps` in `frontier-art.js`). Work poses show only at the job tile. Pixi `workerLook` keys textures by pose and frame. Test `tests/frontier-worker-art.js`. Screenshots: project files `look2-poses/`. Next: C3 `art-badges`.

## Pickup — 2026-11-27 (kitchen-fishery)

Households ticket 3 done, opt-in `households: true`, schema 13 (Fish and Stew in every inventory, `kitchen` and `jetty` industry slots). New `frontier/kitchen.js` (after `households.js` in `FRONTIER_MODULES` and `index.html`): once all fields stand and food is short, a camp kitchen cooks 2 crops or 2 fish with 1 wood into 3 stew; a fishing jetty then opens two fishing grounds on the shore. Workers eat stew first; `mealsPerDay()` feeds the shelter rule. Station batch sizes now come from `industryBatchIn/Out`, `industryOutputCap` and `industryFuelItem`. Art for both buildings, fishing grounds, Fish and Stew. Test `tests/households-kitchen.js`. Crew growth now waits on the camp goal's turn, not food (households.md). Follow-up #119 (review findings): older households saves gain the fishing grounds and `stewMeals` on load; the kitchen, jetty and fishing ground art moved to `station-art.js`. Next: ticket 4 `beds-bunkhouse`.

## Pickup — 2026-11-27 (art-deposits)

Look 2 A3 done (display only). New `deposit-art.js` (after `machine-art.js` in `index.html` and the art test sandboxes): `drawDeposit(node)` gives ore (angular rocks, rust veins, glints), stone (boulders), clay (dug pit and cut bank), sand (ripples and a heap), scrap (rusted heap), berries (bush with berries), wild seed (grass heads) and reeds (stalks with heads) their own shapes; pieces and size follow `remaining / capacity`; worked-out ore, stone and scrap leave a scar, renewable kinds show a bare form. `frontierNodeHeight` uses `depositHeight`; far-view blocks shrink too. Trees are unchanged. Pixi needs no change (node entries rebake on `watch`). Test `tests/frontier-deposit-art.js`. Screenshots: project files `look2-deposits/`. Next: B2 `art-worker-actions`.

## Pickup — 2026-11-27 (pixi-default)

Renderer R6 done (display only): the WebGL map is the default (`chooseRenderer`: only a remembered or `?renderer=canvas` keeps Canvas; no WebGL falls back). chef's RTX 3070 run is in docs/context/renderer.md and DECISIONS.md. Fixed the R5 gap: under Pixi `mapNight` is `drawOverlayNight`, which darkens `#map`'s badges and bubbles with the night mask (`source-atop`); `overlayNightDim` is gone. Parity shots in project files `pixi-default/`. The renderer plan is complete.

## Pickup — 2026-11-27 (food-growth)

Households ticket 2 done, opt-in `households: true` (no save change beyond the flag). New `frontier/households.js` (last in `FRONTIER_MODULES` and `index.html`): fields are dug when crops a day fall short of meals for the crew plus one, and a shelter waits for that surplus and a day in the pantry; the wait names the shortfall. With the flag storage grows at half free and big harvests leave a quarter of slots free. Test `tests/households-food-growth.js`. Sweep and gaps in docs/context/households.md. Next: ticket 3 `kitchen-fishery`.

## Pickup — 2026-11-27 (art-machines-working)

Look 2 B3 done (display only). New `machine-art.js` (after `stockpile-art.js` in `index.html` and the art test sandboxes): running machines move in an 8-frame loop from `animFrame` (fire, sparks, smoke, flywheel, saw, shuttle, beam, grinder arm), slow at half speed, stalled ones show embers and a rest pose. Machine entries carry a `look()`; `pixi-renderer.js` keeps up to 16 baked looks per record and swaps them, so a loop bakes once. Tests: `tests/frontier-machine-art.js`, a frame-cache check in `tests/renderer-pixi.js`. Screenshots and GIFs: project files `look2-machines/`. Next: A3 `art-deposits`.

## Pickup — 2026-11-27 (pixi-night)

Renderer R5 done (display only). Night is a `mapNight` seam in `world.js`; under Pixi it is a light map (wash render texture with `erase` pools, `add` glows) above the sprites, built from the same `nightLights` and `NIGHT_*` constants as Canvas. Overlays on `#map` (status badges, bubbles) stay bright at night under Pixi; glints dim. Fixed a Pixi crash when crew sit at the campfire. Details in docs/context/renderer.md. Next: R6 `pixi-default` after chef's GPU run.

## Pickup — 2026-11-27 (food-ledger)

Households ticket 1 done (read only, no flag). New `frontier/food-ledger.js` (in `FRONTIER_MODULES` and `index.html` after `resource-ledger.js`): `foodLedger()` counts the pantry with pockets and days left; observer `FoodLedger` (fed every tick in `world.js`, never saved) keeps made vs eaten per day by item. Food chip and runway hover cards show them. Test `tests/hud-food-ledger.js`. Next: ticket 2 `food-growth`.

## Pickup — 2026-11-27 (goals-split)

- Code health ticket 5: `reassessColony` (~490 lines) is now `goalsFacts`, `goalsChoices` and `goalsHelpers` in `frontier/goals.js`, then 16 rank-order steps in the new `frontier/goals-steps.js` (added to `FRONTIER_MODULES` and `index.html`); each step returns true once it decides. Bodies moved verbatim. Behaviour-neutral: 10 colonies over 20 days, with random operator answers and pins, give identical saves at every 1,000 ticks. Next code-health ticket: `test-helpers`.

## Pickup — 2026-11-27 (households-plan)

M5.8 Households plan written in [households.md](../context/households.md): 12 tickets, opt-in `households: true`. Measured the ordered-shelter gap: the farm makes half the diet and workers carry the crops, so stored crops never reach 8; tickets 1 `food-ledger` and 2 `food-growth` fix it. Approved by chef 2026-11-27 as written; no code. Next: ticket 1 `food-ledger`.

## Pickup — 2026-11-27 (art-stockpiles)

Look 2 A2 done (display only). New `stockpile-art.js` (after `canvas-art.js` in `index.html` and the art test sandboxes): stockpile goods stand in five bays clear of the drop-off pad, stacked by `STOCK_STYLE` (log pile, heap, sacks, pallet, crates, else rising icons) and taller with the count; `drawFrontierStockpile` calls `drawStockpileGoods`. Pixi bakes it unchanged. `tests/frontier-render.js` checks styles and growth. Screenshots: project files `look2-stockpiles/`. Next: B3 `art-machines-working`.

## Pickup — 2026-11-27 (player-tools-gate)

P1 ticket 5 done, so P1 Player tools is done. `tests/frontier-player-tools-gate.js` (stockpile, field and kiln ordered on day 2 on v7 197 with New Colony flags, built by day 6, runway never dry, resource bar shows every held item, round trip) and a "Build menu" tour step in `tour.js`. An ordered shelter waits for crops past day 6 on this map (known gap). Next in the order: M5.8 Households, which needs a plan chef approves. Notes in [player-tools.md](../context/player-tools.md).

## Pickup — 2026-11-27 (save-split)

- Code health ticket 4: `fromSave` (~1,140 lines) is now `saveContext` plus 28 `save<Section>(ctx)` calls in `frontier/save.js`; sections moved verbatim into `save-sites.js`, `save-camp.js`, `save-market.js`, `save-crew.js`, `save-checks.js`, `save-state.js` (added to `FRONTIER_MODULES` and `index.html`). Behaviour-neutral: 21,000 mutated saves load or fail with identical results. Next code-health ticket: `goals-split`.

## Pickup — 2026-11-27 (pixi-objects)

Renderer R3 done (display only; `pixi-renderer.js`, a split of `drawFrontierObjects` into `frontierObjectList` plus `frontierDrawWorkers`, a `pose` argument on `drawWorker`, `drawFuelLegBelt`/`drawFuelLegHead` split out of `drawFrontierFuelLeg`, and a `mapObjects` seam in `world.js`; Canvas output is unchanged). With the WebGL map on, structures, workers, shadows and the fuel belt are sprites from the existing art, ordered by `groundDrawOrder`; ground and structure bakes share a 6 ms per-frame budget (stale textures keep showing, missing ones wait). Details and numbers in docs/context/renderer.md. Next: R4 `pixi-belts`; Look 2 A2 can start once R3 is merged. Follow-up (review findings): the belt no longer vanishes when its head is off screen, and every baked ground texture is uploaded at bake time (prefetched chunks were freed before first upload).

## Pickup — 2026-11-27 (blueprint-queue)

P1 ticket 4 done. `frontier/blueprint-queue.js` (`buildQueue`, `cancelBuild` with refund, one-day hold `buildVetoes` on a vetoed crew proposal, saved only while it lasts), new blueprint kinds in `frontier/blueprints.js` (cabin and carpentry shop as one-click upgrades, kiln, glassworks, salvage, joinery, loom, lamp press taken by the industry loop through `takeStationOrder`), `build-queue.js` (dock Build tab). Save checks for an ordered kiln or glassworks skip the chain rule; `glassworksWanted` needs a shelter. Tests `tests/frontier-blueprint-queue.js`, `tests/hud-build-queue.js`. Next: `player-tools-gate`. Notes in [player-tools.md](../context/player-tools.md).

## Pickup — 2026-11-27 (pixi-ground)

Renderer R2 done (display only, `pixi-renderer.js` and its test only). With the WebGL map on, ground chunks (12 by 12 tiles) are baked once by the existing art functions into a floor texture and a props-and-cliffs texture, canvases freed after upload, least-recently-shown cells dropped past 48M pixels, rebaked on a map, chunk-scale or far-view change. Panning only moves the world container; the 2D terrain layer is not redrawn. Same pixels as Canvas (mean difference 0.01 on v8 197). Headless render() JS time, Canvas to Pixi: standard pan 12.6 to 1.1 ms, zoom 0.4 17.2 to 0.6, huge zoom 0.3 13.0 to 0.9 (p95 21 to 13: a bake on entering new chunks). Next: R3 `pixi-objects`.

## Pickup — 2026-11-27 (dead-code)

- Code health ticket 3: removed `fireLost` (`frontier/stakes.js`) and `cabinFor` (`frontier/bricks.js`), both never called. A scan of method names in `frontier/` and `world.js` found no other unused name. Behaviour-neutral; full suite 78/78 pass locally (CI down). Ticket 4 `save-split` next, after chef's go.

## Pickup — 2026-11-27 (pixi-seam)

Renderer R1 done (display only). `vendor/pixi.min.js` loaded on demand by `pixi-renderer.js`; `world.js` `render()` draws its base through `mapBase` (Canvas or Pixi under `#map`). View switch "WebGL map (trial)" or `?renderer=pixi`; Canvas default and fallback. Also fixed a reload crash: resuming an autosave threw before `alerts` was declared. Test `tests/renderer-pixi.js`. Next: R2 `pixi-ground`.

## Pickup — 2026-11-27 (blueprint-orders)

P1 ticket 3 done: `frontier/blueprints.js` (place, cancel, move, fit with reasons, plan into the camp goal), `build-menu.js` (menu, ghost, outlines), optional `save.blueprints`, `tests/frontier-blueprints.js`. Shelter blueprints wait for food rather than standing empty. Next: `blueprint-queue` (Build pane, states, crew proposals, cabin and M5.6 kinds). Details: docs/context/player-tools.md.

## Pickup — 2026-11-27 (art-anim-clock)

- Look 2 B1: `anim-clock.js` (loads before `item-art.js`; `world.js` `render()` calls `animClock.tick()`). `animFrame`/`animPhase` give every later motion ticket one shared, reduced-motion-aware clock. No visible change. Test `tests/frontier-anim-clock.js`; `tests/m01.js` loads it. Perf scenario reports clock cost. Next: A2 `art-stockpiles`.

## Pickup — 2026-11-27 (mapgen-gate)

- Map generator v8 ticket 7: `tests/frontier-mapgen-gate.js` (80 maps, workshop reached, richness by distance, perf) and v8 becomes the default (`world.js` page start and dialog, `tests/m01.js`). `terrain.js`: v8 asks for at least 2 patches per resource (one beyond the pocket) and, from attempt 3, camps only on well-connected land. Open: Sparse stalls on 7 of 20 seeds, and v8 4242 builds few More to build types (STATUS.md).

## Pickup — 2026-11-27 (more-gate)

- M5.6 ticket 7: New Colony starts with bricks, glass, salvage, comforts and upkeep on (`MORE_TO_BUILD` in `world.js`, page start and both setup configurations). Gate `tests/frontier-more-gate.js` (v7 197, 16 days, stakes on, against the plain colony): 7 new building types built by the crew, idle 34.7% to 26.0%. M5.6 is done.

## Pickup — 2026-11-27 (art-item-icons)

- Look 2 A1: `item-art.js` draws every item as its own shape (24 icons), used for stockpile goods, carried and staged goods, hover cards and the Inventory table. Display only, no rule or save change. Test `tests/frontier-item-art.js`; the art test loaders now include `item-art.js`. Next: B1 `art-anim-clock`. Notes: [art-plan.md](../context/art-plan.md).


## Read in this order

1. [Roadmap and tracker](roadmap.md) gives the implementation sequence, acceptance gates, and open decisions.
2. [Simulation kernel](systems/01-kernel.md) and [world and navigation](systems/02-world.md) define runtime contracts.
3. Read the system spec named in the milestone before coding. Status and dependencies live in the tracker.

| System | Spec |
| --- | --- |
| Runtime, clock, saves and debugging | [01 Simulation kernel](systems/01-kernel.md) |
| Map, terrain and navigation | [02 World and navigation](systems/02-world.md) |
| Autonomous goals and learning | [03 Agent autonomy](systems/03-agents.md) |
| Cooperation, dialogue and operator requests | [04 Social and radio](systems/04-social.md) |
| Nutrition, energy, farming and day/night | [05 Survival and farming](systems/05-survival.md) |
| Items, recipes, machines and factory math | [06 Production](systems/06-production.md) |
| Storage, hauling, belts and routing | [07 Logistics](systems/07-logistics.md) |
| Construction, projects and expansion | [08 Construction](systems/08-construction.md) |
| Electricity and machine outages | [09 Power](systems/09-power.md) |
| Money, markets and trade | [10 Economy](systems/10-economy.md) |
| Science and technology tiers | [11 Research](systems/11-research.md) |
| Original graphics and observer experience | [12 Visual direction](systems/12-visuals.md) |
| Raw materials, depletion, extraction and fluids | [13 Resource economy](systems/13-resources.md) |
| Crafting chains, buildable families and full-game scope | [14 Industrial content catalog](systems/14-industrial-content.md) |
| Factory controls, blueprints and district-scale transport | [15 Factory control](systems/15-factory-control.md) |
| Biome rules, seeded generation and map validation | [16 Biomes and procedural generation](systems/16-biomes.md) |
| Conveyors, inserters, loaders and automated production cells | [17 Material handling and automation](systems/17-automation.md) |
| Ground vehicles, canal freight, fuel and construction robots | [18 Vehicles, fuel and robotics](systems/18-transport-and-robotics.md) |
| Surveys, outposts, commissioning and district specialization | [19 Agent-led expansion](systems/19-expansion.md) |
| Live map, statistics, stock inspection and agent decision history | [20 Observer interface](systems/20-observer.md) |
| Restart, seeds, map settings and generation preview | [21 World setup](systems/21-world-setup.md) |
| Housing capacity, reproduction and workforce growth | [22 Population and housing](systems/22-population.md) |
| Factory access, pedestrian crossings and underground belts | [23 Factory access and crossings](systems/23-factory-access.md) |
| Survival pressures, progression challenges and recovery | [24 Colony challenges](systems/24-challenges.md) |
| Manual tools, fuel recipes, power bootstrap and industrial tiers | [25 Industrial progression](systems/25-industrial-progression.md) |
| Undeveloped map, hand gathering, first buildings and workshop recipes | [26 Frontier start](systems/26-frontier-start.md) |
| Player partnership, contributions and optional resident play | [27 Player participation](systems/27-player-participation.md) |
| Repeatable goals, upkeep and open-ended growth | [28 Continuous colony goals](systems/28-continuous-colony.md) |

The specs are implementation proposals. Preserve the existing offline launch during early milestones. Keep mechanics and presentation independently testable and keep prototype behavior available as a baseline while replacing one subsystem at a time. Update the relevant spec and tracker when a contract changes.

