# Aftervolt systems handoff

Aftervolt is an original colony observer. The live colony is Frontier, an undeveloped map where the crew chooses its own goals and builds a settlement. The operator observes and can answer requests. The simulation runs locally on Windows. Relay Nine is no longer part of the simulation.

The long-term experience is watching the crew discover a problem, propose different responses, commit resources, coordinate work, and explain the outcome. Factory depth comes from material flows, spatial constraints, machines, recipes, rates, and tradeoffs. Start with four agents and one district, then expand when their needs generate reasons to do so.

<<<<<<< HEAD
## Pickup — 2026-11-27 (mapgen-gate)

- Map generator v8 ticket 7: `tests/frontier-mapgen-gate.js` (80 maps, workshop reached, richness by distance, perf) and v8 becomes the default (`world.js` page start and dialog, `tests/m01.js`). `terrain.js`: v8 asks for at least 2 patches per resource (one beyond the pocket) and, from attempt 3, camps only on well-connected land. Open: Sparse stalls on 7 of 20 seeds (crew-planner gap, STATUS.md).
=======
## Pickup — 2026-11-27 (visual-audit)

Docs only. Headless audit of v7 and v8 at several zooms, times and camp sizes; Look 2 plan with 13 display-only tickets and the AI sprite generator research in `docs/context/art-plan.md`. Waiting on chef's approval; first ticket `art-item-icons`.
>>>>>>> origin/main

## Pickup — 2026-11-27 (mapgen-large-maps)

- Map generator v8 ticket 6: `large` (128 x 88) and `huge` (192 x 132) sizes (`FRONTIER_SIZES`, `MAPGEN_SIZES`, New world only in the setup dialog). `terrain.js` camp search scans just the start radius (huge build 1.6 s to 1.1 s, maps unchanged). `frontier-art.js` caches ground floors in 12 x 12 tile chunk canvases on maps of 10,000+ tiles (panning huge at zoom 0.3: about 105 ms to 17 ms). Benchmark `scenarios/frontier-large-maps.js [--browser]`, test `tests/frontier-large-maps.js`. Next: ticket 7 `mapgen-gate`. Notes: [map-generation.md](../context/map-generation.md).

## Pickup — 2026-11-27 (plan: P1 Player tools, docs only)

- chef asked for a better resource HUD and blueprints the crew builds when it can. Plan and 5 tickets in `docs/context/player-tools.md`, slotted after M5.7 `contract-gate`, waiting for chef's approval. I3 keeps saved layouts, copy and paste and robots. chef also asked for item art (items drawn as what they are, also in stockpiles): a display-only lane slot beside P1 in `docs/context/visuals.md`; the visual audit thread writes its tickets. No code changed.

## Pickup — 2026-11-27 (mapgen-setup-ui)

- Map generator v8 ticket 5: New Colony gets a World generator select (Classic v7 default, New world v8 preview) with presets, grouped sliders, a map code box and a Show resources preview toggle. Display only; `world.js` builds the controls, `preview.js` takes `{ resources }`. The active settings line shows the map code. Checks in `tests/m01.js`. Next: ticket 6 `mapgen-large-maps`.

## Pickup — 2026-11-27 (mapgen-v8-cliffs-rivers)

- Map generator v8 ticket 4: `reliefApply` (`frontier/climate.js`) lays rivers (downhill to lakes) and elevation-contour cliffs with gaps after everything else; nodes, sites and camp do not move. Cliffs are biome `cliff`, `map.cliff(x, y)`, impassable (`surface` "cliff", `walkable` needs "land"); every port and deposit stays reachable. Next is ticket 5 `mapgen-setup-ui`. Test: `tests/frontier-relief.js`.

## Pickup — 2026-11-27 (salvage)

- M5.6 ticket 4: with `salvage: true`, three scrap piles sit in the foundry ruins near camp (`frontier/salvage.js`, item `Scrap`, finite), and once the furnace runs the crew builds a salvage bench (industry kind `salvage`, Scrap 3 in, Radio parts 2 out, no fuel) and makes 3 batches. Nothing spends radio parts yet (the relay arc, M6.5, will). Saves are schema 11; `tests/frontier-salvage.js`. Opt-in like bricks and glass, so the page and older suites are unchanged until ticket 7.
- M5.6 ticket 6: with `upkeep: true`, the kiln, glassworks, salvage bench, joinery, loom and lamp press wear after 6 batches and stop until repaired (`frontier/upkeep.js`: 3 boards from a stockpile, 300 ticks down). Once one has worn, the workbench upgrades in place to a carpentry shop (6 boards) and repairs cost 1 board. `colony.upkeep` is saved as `save.upkeep` and `upkeep.boards` joins the board accounting. Content registry: 23 buildings. Checks in `tests/frontier-upkeep.js`. Next: ticket 7 `more-gate`.
- M5.6 ticket 5: with `comforts: true` (and glass on), reed beds grow on the shore (`frontier/comforts.js`, item `Reeds`), and once the glassworks fires the crew builds a joinery, a loom and a lamp press (industry kinds `joinery`, `loom`, `press`; Furniture, Clothing and Lamp oil). The camp uses what they make straight from a stockpile (`advanceComforts`): furniture once per worker, clothes that wear out in 3 sim days, lamps (1 glass each, one per two workers) that burn oil every night. With stakes on each comfort lifts morale (`moraleComforts`). Saves are schema 12 with `save.comforts`; `tests/frontier-comforts.js`. Next: ticket 6 `upgrades-upkeep`.

## Pickup — 2026-11-27 (mapgen-v8-resources)

- Map generator v8 ticket 3: `terrain.js` takes optional `rules` ({ start, trees }) from `climate.js`; v7 passes none and is unchanged. Camps are chosen so every starter pocket sits inside the `start` radius; patches beyond it get richer (to about 5x) and wider with distance, only 30% lie within `2 x start`, shapes come from `terrainMaskGrow` (noise mask, no random calls), and `trees` scales Wood patches. Fingerprints for v8 197 and 4242 were re-pinned in `tests/frontier-climate.js`; new test `tests/frontier-resources.js`. Next: ticket 4 `mapgen-v8-cliffs-rivers`. Details: `docs/context/map-generation.md`.

## Pickup - 2026-11-27 (contract-delivery)

- M5.7 ticket 2: an accepted contract reserves its goods (`contractOwed`, in `tradeReserve`) so the bench and furnace make them and ordinary sales skip them; on the due visit the crew sells exactly that many into a caravan bid at the contract price and the contract closes `filled` (paid) or `failed`. Code `frontier/contracts.js`, `frontier/market.js` (`advanceCaravan` calls `advanceContract`), test `tests/frontier-contracts.js`. Next: ticket 3 `contract-gate`.

## Pickup — 2026-11-27 (mapgen-v8-climate)

- Map generator v8 ticket 2: `frontier/climate.js` (`generateClimateFrontier`, `climateFields`, `climateBiomes`) is `generatorVersion: 8`. It reuses v7's camp, site and patch layout through a biome hook in `terrain.js` (v7 maps unchanged, pinned in `tests/frontier-climate.js`). Reads `mapSettings` roughness, water and lakeSize; trees, cliffs and start are read in tickets 3 and 4. Adds `sand` and `marsh` biomes (no resources, not clearable yet). Next is ticket 3 `mapgen-v8-resources`. Test: `tests/frontier-climate.js`.

## Pickup — 2026-11-27 (sand-glass)

- M5.6 ticket 3: with `glass: true` and `bricks: true`, three sand bars appear on the shore near camp (`frontier/glass.js`, item `Sand`, they wash back after 4,000 ticks), a glassworks (industry kind `glassworks`, Sand 3 in, Glass 2 out, no fuel) is built once the kiln fires, and each cabin is glazed: its bill is 4 bricks and 2 glass (`cabinCost()`). `Sand` and `Glass` are new items, saves are schema 10. Off by default until ticket 7. On v7 197 the glassworks is commissioned about tick 79,900 and cabin 1 about 84,300 (was 79,500 with bricks alone). Test: `tests/frontier-glass.js`. Next: ticket 4 `salvage`.

## Pickup - 2026-11-27 (contract-offers)

- M5.7 ticket 1: with `contracts: true` each caravan visit posts one contract (alloy or boards, bid plus half again); the operator accepts or declines on the Goals pane card; unanswered offers lapse; an accepted one is due next visit. Code `frontier/contracts.js`, test `tests/frontier-contracts.js`, plan [docs/context/contracts.md](../context/contracts.md).

## Pickup — 2026-11-27 (mapgen-settings)

- Map generator v8 ticket 1: `frontier/mapsettings.js` holds one validated settings object, four presets and the `AV8-` map code; it is saved as optional `configuration.mapSettings`. No terrain change. Next is ticket 2 `mapgen-v8-climate` (reads these settings). Test: `tests/frontier-mapsettings.js`.

## Pickup — 2026-11-26 (plan: map generator v8 and off-world)

Docs only. Proposed v8 generator lane (7 tickets) in `docs/context/map-generation.md` and milestone O1 Off-world (after I4) in `docs/context/offworld.md`; chef wants long, grindy progression. chef approved both 2026-11-26; next is v8 ticket 1 `mapgen-settings`.

## Pickup — 2026-11-27 (stakes-gate)

- Stakes ticket 6 (the gate): `tests/frontier-stakes-gate.js` plays v7 197 for 16 days, crew against a no-response control. Gate met (events at most 3 days apart, every fire put out, crew Content at the end; the control gets cold nights and a pit that burns for 10 days). New Colony now starts with `stakes: true` in `world.js`; existing saves keep their own setting. Details in `docs/context/stakes.md`. M5.5 is done; the next step needs chef's choice (see `docs/context/STATUS.md`).

## Pickup — 2026-11-27 (stakes-more-events)

- Stakes ticket 5 (stakes on only): a dust storm, a pit fire and a blight, each seeded, in `frontier/stakes.js` (state under `save.stakes.more`). The storm is forecast half a day ahead and closes new caravan shipments and district gathering for a quarter day. The pit fire has no warning: it loses the burning batch and stops the pit until the first free worker puts it out. The blight is forecast and halves one harvest. New job stage `extinguish`; save checks for each; test `tests/frontier-more-events.js`. Next: ticket 6 `stakes-gate`. Details in `docs/context/stakes.md`.

## Pickup — 2026-11-27 (stakes-events)

- Stakes ticket 4 (stakes on only): `frontier/stakes.js` holds the seeded cold nights (same seed, same nights), the half-day forecast on the radio and in the Goals pane, extra pit batches to prepare, and the dusk burn: no charcoal in the pit means a cold night and a morale pull. Saved as `save.stakes`; `burned` joins the charcoal accounting. `tests/frontier-events.js` covers schedule, forecast, warm and cold nights and save checks. Next: ticket 5 `stakes-more-events` (dust storm, pit fire, blight), see `docs/context/stakes.md`.

## Pickup — 2026-11-27 (clay-bricks)

- M5.6 ticket 2: with `bricks: true` a brick kiln (industry kind `kiln`, `frontier/bricks.js`) and cabins (camp site kind `cabin`, one per shelter, upgraded in place) appear; `Bricks` is a new item, saves are schema 9, clay banks silt back in a bricks run. Registry counts are 16 / 8 / 17. `tests/frontier-bricks.js`. Next: ticket 3 `sand-glass`.

## Pickup — 2026-11-27 (stakes-leaving)

- Stakes ticket 3 (stakes on only): a settler Miserable for a day asks ("thinking of leaving"; answers: let them decide, or half a day off) and leaves a day later if still Miserable; founders never leave; an empty shelter takes a newcomer after a day when food is plentiful. New: `advanceLeaving` etc. in `frontier/morale.js`, `FRONTIER_NEWCOMERS` / `FRONTIER_NAMES` in constants, shelter `occupants`/`settler`/`vacantSince` and save `departedMeals`. `tests/frontier-leaving.js`. Next: ticket 4, stakes-events.

## Pickup — 2026-11-27 (content-registry)

- M5.6 ticket 1: `frontier/content.js` lists every item, recipe and building type with tier, cost and a why; no rules changed. `tests/frontier-content.js` checks reachability and pins counts (15 / 7 / 15). Next: ticket 2 `clay-bricks`.

## Pickup — 2026-11-27 (stakes-morale-effects)

- Stakes ticket 2: with `stakes: true`, morale is saved (`save.morale`), moves with meals, hunger, rest and long stretches without a break, slows low workers (85% floor), and opens the `spirits` goal ("Lift spirits"). Off by default until ticket 6. `tests/frontier-morale-effects.js`. Next: ticket 3, stakes-leaving.

## Pickup — 2026-11-26 (expansion roadmap, docs only)

chef asked for every dropped plan back on the roadmap, more buildings and items first. Proposed milestones M5.6 to M7 and I1 to I4 in `docs/context/expansion.md`, tracker rows and a backlog triage table in `roadmap.md`. Order awaits chef; nothing built.

## Pickup — 2026-11-27 (deselect-worker)

- `crewSelected` in `world.js` (display only): Close button, Esc, empty-ground click or a second click on the selected worker clears the selection; `frontier-art.js` skips the worker badge when it is false. The map's Plan button re-selects. Test: `tests/frontier-deselect.js`.

## Pickup — 2026-11-27 (stakes-morale-ledger)

- Stakes ticket 1: `frontier/morale.js` `moraleLedger()` is read-only (score, state, food/rest/shelter reasons per worker) and shows under the worker detail in the Crew pane. `tests/frontier-morale.js` checks it and that saves match a run that never reads it. Next: ticket 2, stakes-morale-effects.

## Pickup — 2026-11-27 (look-trade)

- The trade post is a market stall (awning, counter, lantern, wagon while the caravan camps) and the fuel belt a timber-railed conveyor with an inserter lamp. Both glow at night (`nightLights()`, `fuelLegLights()`) and flatten in the far view. Display only (`frontier-art.js`, `world.js`). The Look step has only the optional sprite pilot left, which needs chef. Test: `tests/frontier-render.js` section 14.

## Pickup — 2026-11-27 (look-map-views)

- Zoomed out below 0.5 the map shows a far view: no ground props, deposits and buildings become flat blocks, crates and motion drop, cables and pole coverage stay. The New Colony preview uses the map's sunlit colours and sand-and-shallows shores. Display only (`frontier-art.js`, `frontier/preview.js`). The Look step is done; the fuel belt and trade post restyle is a follow-up.
- Workers are redrawn as small figures (skin head, cap in their own colour, slate tunic, trousers, back pack); footprint and hit box unchanged. Display only (`canvas-art.js`). Water glints and dusk chimney smoke add gentle motion (still under reduced motion). Next: look-map-views.

## Pickup — 2026-11-27 (look-hud)

- The top of the page is slimmer: pace selects (day, crafting, urgency) moved into the Colony session menu, the overview strip is one thin line (full text in titles), the fuel line is one row of chips (detail and "charcoal moved" in titles). Display only (`index.html`, `world.css`, `world.js`). Next: look-workers.

## Pickup — 2026-11-27 (look-night)

- Shadows fade through dusk (`shadowAlpha`), hut windows glow and each hut throws a lamplight pool at night; `nightDepth` now lives in `frontier-art.js`. Display only. Fuel belt and trade post keep the older look (follow-up). Next: look-hud.

## Pickup — 2026-11-27 (look-industry-buildings)

- Pit, furnace, generator and workshop redrawn with `LOOK.rock`, `brick`, `metal`, `copper`, `earth`. Display only. Next: look-night.

## Pickup — 2026-11-27 (look-camp-buildings)

- Huts, workbench shed, stockpile yards and fields redrawn in the concept's style with `LOOK.plank`, `LOOK.roof`, `LOOK.thatch`. Display only. Next: look-industry-buildings.

## Pickup — 2026-11-27 (look-labels)

- Names are hover or the Names layer (N), not always on: `frontierLabelEntries()` lists them; hovering a site names it on the map with the layer off. Display only. Next: look-camp-buildings.

## Pickup — 2026-11-27 (look-ground)

- Ground is sunlit: warm per-biome palette in `LOOK.ground`, sun-facing tone, faint tile seams, sand-and-shallows shores, lighter props. Display only (`canvas-art.js`, `frontier-art.js`). Next: look-labels.

## Pickup — 2026-11-27 (look-shadows)

- Soft ground shadows fall down-right under trees, buildings, poles and stockpiles, painted as one fill before the objects. Display only. Next: look-ground.

## Pickup — 2026-11-27 (look-foundation)

- Crisp canvas: buffer is 1x to 2x the fixed 1120 by 740 layout by screen density; `LOOK` palette and art sheet in `docs/context/visuals.md`. Display only. Next: look-shadows.

## Pickup — 2026-11-27 (look-machine-states)

- Machine badges show state by glyph and colour with a progress ring; hover gives the reason; a stuck machine raises an alert. Display only. Replaces Paperclip's PR #39. Next: look-foundation (`docs/context/visuals.md`).

## Pickup — 2026-11-27 (Claude resumes after the Paperclip trial)

Docs only. chef ended the Paperclip AI trial; Claude threads run the project again. Start with `AGENTS.md`, then `docs/context/STATUS.md`. Paperclip left one PR (#39, look-machine-states, unfinished) and an empty `ticket/fix-known-bugs` branch; its other fix commits never reached GitHub. Next ticket: finish look-machine-states (`docs/context/visuals.md`). Open decision: clearing land for goods wood.

## Pickup — 2026-11-26 (look-power: power on hover)

- Hovering a pole, generator, workshop, belt or pit shows a card and lights the pole squares and cables that matter; a small View panel (N, P, M, R, G) toggles names, power, machine states, routes and grid. Names are off by default.
- Cables sag and carry a pulse while the generator burns; poles have lamps; a dead pole gets a red ring and an always-on alert. Display only, no rule or save change. Notes in `docs/context/visuals.md`.

## Pickup — 2026-11-26 (operator voice 4: first-run tour and sound)

Start with `AGENTS.md`, then `docs/context/operator-voice.md`. New `tour.js` (skippable once-only tour, replay from Colony session) and `sound.js` (Web Audio clicks, radio blips, machine hum, day and night ambience, saved mute, header Sound button). Display only. `world.js` starts both only when the scripts are present. Test `tests/operator-tour-sound.js`.

**Next.** Operator voice is done. When the view panel and hover cards (#35) are on `main`, the tour's matching steps appear on their own.

## Pickup — 2026-11-26 (operator voice 3: campfire)

Start with `AGENTS.md`. chef picked "Operator voice quick wins" from the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN); its ideas are now in the roadmap backlog. Ticket 1 is built: when the crew opens a tool-kit, clear-land, camp or growth-target goal it asks the operator (radio line plus a "Crew question" card at the top of the Goals pane) with 2 or 3 answers: go ahead (its pick, started at once), another goal first, or hold off. Unanswered after a quarter day it keeps its pick, so unanswered play is identical to before. The answer is stored on the goal (`answer`) and shown beside its why. Rules in `frontier/questions.js`; new suite `tests/frontier-questions.js`. All 48 suites pass.

Ticket 2 is built: a "Pin a priority" row in the Goals pane (Food, Alloy, Timber, Power, Growth, Trade; press the pinned one to clear). The pin stands two sim days, opens its goal (growth target, replant, camp or trade) ahead of the other growth goals and ignores that goal's rest, and never outranks a shortage goal. With no work for it, the other goals carry on. The goal's answer reads "Operator pinned X first.". `frontier/questions.js` (`pinPriority`, `pinGoalKind`, `pinCard`), `pinHeld` in `goals.js`, suite `tests/frontier-pin.js`.

Ticket 3 is built (view only): idle workers (no job for 240 ticks) are drawn at a campfire near the camp, napping or chatting, and walk back when a job opens. No simulation change. See `docs/context/operator-voice.md`.

**Next.** Operator voice is done (see the tour and sound pickup above).
## Pickup — 2026-11-26 (forestry)

Start with `AGENTS.md`. Felled wood stands sometimes leave tree seeds; after the drive the `replant` goal plants them near the old stands (`frontier/forestry.js`), and each grows in 2 sim days into a 4-wood stand the crew cuts again. Drawn as seedling, sapling, young tree. New suite `tests/frontier-forestry.js`. All 48 suites pass.

**Next.** The charcoal wood feed has no save checks (see docs/context/STATUS.md); fix that before letting planted stands feed the pit. Planted stands could also count in the pressure ledger as wood on the way.

## Pickup — 2026-11-26 (context moved to docs/context)

Start with `AGENTS.md`, then `docs/context/STATUS.md`. Current state, known bugs, next steps and chef's decisions now live in `docs/context/` (one short note per system), not in AGENTS.md's old "Current state" log, which moved to `roadmap-archive.md`. Docs and CI only: no rule or save change. CI now fails a code PR that does not touch STATUS.md.

**Next.** Nothing new is scheduled; see STATUS.md.

## Pickup — 2026-11-26 (M5 ticket 5: spare hands make goods to sell)

Start with `AGENTS.md`. Ticket 5 gives the crew something to sell: once the drive is stored, spare hands run extra board and alloy batches while the wood and ore left in reach stay above a small floor, until storage holds 6 boards and 4 alloy above the reserves. That surplus is what the trade goal sells. On v5 seed 197 the crew now builds a trade post, sells 6 boards and 2 alloy for 36 credits, and later buys wood and ore with the credits when the land runs dry. On the default v7 seed 197 wood runs out after one batch, so only one board is sold. The trade goal now ranks above a growth target, and a district stuck staging with nothing to pay its kit steps aside. `tradeGoods: false` in a colony's configuration turns goods off; older suites use it. New suite `tests/frontier-trade-goods.js`.

**Next.** M5 tickets 1 to 5 are done. Wood limits goods on the default map (ore sits unused because charcoal needs wood); clearing land for goods wood would fix that, and needs a ticket from chef. The idle-label check (`stationsAtTarget`) reads the batch targets, so it already counts the goods batches.

## Pickup — 2026-11-26 (idle labels)

Start with `AGENTS.md`. Second machines were measured first and would not help: with 8 workers the bench, pit and furnace are free and at target in most idle moments, so the crew lacks demand, not slots. Idle workers now name a held slot only when it has work queued (`slotQueued`), and say "Every station has made what it was asked for." when that is true (`stationsAtTarget`). New suite `tests/frontier-idle-label.js`. All 45 suites pass.

**Next.** M5 ticket 5 (spare hands make goods to sell) gives the crew demand; when it adds extra batches, `stationsAtTarget()` should count them. After it, measure again and build a second copy only of a machine that is busy with work queued. Separately, the ambition goal never closes with a big crew (it waits for every worker to be jobless); see AGENTS.md.

## Pickup — 2026-11-26 (M5 ticket 4: failed shipments)

Start with `AGENTS.md`. Ticket 4 makes shipments fail visibly when the road to the post is closed, the crate is missing the goods, or the caravan leaves early (it now waits at most half a day past its time). Each failure puts back what it held (crate goods to storage, a carried sale back to a pile by its carrier, escrowed credits to the treasury) and names who recovers it. The M5 gate test passes. New suite `tests/frontier-trade-failures.js`.

**Next.** Ticket 5 (chef chose it 2026-11-26): spare hands make boards and alloy for the caravan while deposits last, so the crew has surplus to sell and credits for when the land runs dry.

## Pickup — 2026-11-26 (M5 ticket 3: trade goal)

Start with `AGENTS.md`. Ticket 3 adds the `trade` goal: with surplus above reserves the crew asks for a trade post, then once per caravan visit sells the surplus at the caravan's bid and buys what it needs new land for, within half of the credits held; every order says why. The space survey gains "Buy from the caravan" between clearing land and a district. On the standard seeds the reserves leave no surplus, so normal play is unchanged. New suite `tests/frontier-trade-goal.js`.

**Next.** Ticket 4, `ticket/trade-failures`: a closed route, missing stock or a caravan leaving early fails the shipment visibly, returns escrow and cargo, and names who recovers it; then the full M5 gate test.

## Pickup — 2026-11-26 (M5 ticket 2: trade post and visiting caravan)

Start with `AGENTS.md`. Ticket 2 adds the trade post and the caravan to `frontier/market.js`. `requestTradePost()` marks a post on an edge site; the crew stages 4 wood and 2 stone and builds it. The caravan then visits for a day every 3 days and posts standing orders. Colony orders placed while the post stands are filled as shipments of up to 3 that workers carry to or from the post, paid or charged when the load is handed over. Nothing in normal play asks for a post yet, so play is unchanged. New suite `tests/frontier-trade-post.js`. All 40 suites pass.

**Next.** Ticket 3, `ticket/trade-goal`: a `trade` goal that asks for the post, sells surplus above reserves to the caravan, buys what the pressure ledger says is dry when credits allow, never commits more than half the treasury, records why on each order, and appears in the space survey.

## Pickup — 2026-11-26 (fix: saves at any batch duration)

Saves made at a batch duration other than 1 now load. They used to fail once anything was built, because the save check expected batch-1 work. The fix is in `frontier/save.js` only, and play is unchanged. `tests/frontier-pace.js` now plays and saves at batch 2 and 0.5, and switches between them. The "Next" steps are unchanged; see the Pickups below.

## Pickup — 2026-11-26 (camp growth, part 2)

Start with `AGENTS.md`. While food is plentiful the crew builds a shelter near camp and a settler joins (up to 4: Wren, Tamsin, Oriel, Bram). More mouths make it dig more fields. On the default map the crew grows from 4 to 8 and the camp from 8 to 16 structures by tick ~170,000. New suite `tests/frontier-settlers.js`. All 41 suites pass.

**Next.** With 8 workers, most idle time is waiting on the single furnace, pit, bench and workshop ("X holds the operator slot"). A second furnace or pit when one is the bottleneck is the next camp-growth step; `industry` is keyed by kind and saves expect exactly two entries, so that is the first thing to change.

## Pickup — 2026-11-26 (camp growth, part 1)

Start with `AGENTS.md`. The crew used to stop at one of each building by day 2 because every building but stockpiles is a single slot and nothing asked for more. New `camp` goal in `frontier/growth.js`: with spare hands after the drive, the crew adds a stockpile when storage is under 25% free, or a field beside the farm (up to 3, +4 crops a harvest each) when it eats nearly every crop. New suite `tests/frontier-camp-growth.js`. All 40 suites pass.

**Next.** Part 2 of camp growth (chef approved 2026-11-26): shelters, and new workers arriving when food is plentiful, so more mouths drive more fields, kits and storage. Then second copies of the busy machines (furnace, pit). Workers' names are checked against `FRONTIER_CREW` in saves and events, so the crew list has to grow first.

## Pickup — 2026-11-26 (M5 ticket 1: treasury and order book)

Start with `AGENTS.md`. M5 is under way on the approved plan (https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx). Ticket 1 adds `frontier/market.js`: a treasury that starts at 0 credits, orders with escrow, matching by best price then oldest at the resting price, minimum and partial fills, cancel and expiry. Nothing in normal play places an order yet, so play is unchanged. New suite `tests/frontier-market.js`. All 39 suites pass.

**Next.** Ticket 2, `ticket/trade-post`: the crew builds a trade post on an edge site, a caravan visits every few sim days and posts standing orders, fills become shipments that workers haul to the post, and `received` goods are hauled into storage.

## Pickup — 2026-11-26 (growth choices explained)

Start with `AGENTS.md`. Pitch step 4 is built: each goal keeps the reason it opened with, and a growth goal also the wood, ore and power facts behind it. The Goals pane shows them on the open goal and in every Goal history row ("Why: ... Resources then: ... Result: ..."). Observer only: play is unchanged tick for tick. New suite `tests/frontier-growth-why.js`. All 38 suites pass.

**Next.** The growth pitch and M4 are done. Nothing is scheduled; M5 (contracts, credits, trade) needs a plan chef approves.

## Pickup — 2026-11-25 (M4 performance check)

Start with `AGENTS.md`. The M4 performance check is done: `node scenarios/frontier-perf.js --browser` loads a 2,816-tile belt with 2,700 items on a map powered by 118 stakes. Ticks under that load fell from 26 ms to 0.4 ms by keeping three answers (live poles, belt supply, blocked tiles) until something changes; normal play is about 3x faster with byte-identical saves. The belt is drawn in batches and skips tiles off screen. New suite `tests/frontier-perf.js`. All 37 suites pass.

**Next.** M4 is complete. Open: pitch step 4 (Observer); paused until chef says go.

## Pickup — 2026-11-25 (save overclaim fix)

Start with `AGENTS.md`. Fixed the known bug where v6 seed 42 saves would not load: the wood-yield goal could send a worker to a stand whose wood a pit run had already claimed, so the stand went negative and the save checker refused it. The goal now counts only unclaimed wood. New suite `tests/frontier-save-claims.js`. All 36 suites pass.

**Next.** Open: pitch step 4 (Observer) and the M4 performance check.

## Pickup — 2026-11-25 (eat on the way)

Start with `AGENTS.md`. Before the drive, a worker on a job now eats carried food once energy drops under `HUNGER_FLOOR` (8), so long first-day trips on v7 no longer end at 0 energy. Maps that never dip that low (v5 seed 197, v6 seed 4242) play exactly as before. New suite `tests/frontier-hunger.js`. All 35 suites pass.

**Next.** Open: pitch step 4 (Observer) and the M4 performance check. Known bug, not yet a ticket: v6 seed 42 gives an invalid save ("resource node") at tick 60,000.

## Pickup — 2026-11-25 (default map v7)

Start with `AGENTS.md`. The page and `new Colony()` now start on generator version 7, seed 197 (`world.js` `FRONTIER_GENERATOR_VERSION`, `simulation.js` `frontierLaunch()`). Suites that measure v5 seed 197 pass their own configuration and are unchanged; `m01` now expects version 7. On v7 seed 197 the drive is stored at tick 21,201 and the crew never runs out of land by tick 100,000. All 34 suites pass.

**Next.** The map generation upgrade is done. Open: pitch step 4 (Observer) and the M4 performance check. Known gap now visible on the default map: before the drive a worker on a long delivery does not eat carried rations and can hit 0 energy.

## Pickup — 2026-11-25 (ground art)

Start with `AGENTS.md`. Display-only map ground pass in `frontier-art.js`: the grass marks no longer repeat on a 4×4 grid (`groundHash` replaces a multiply-only hash), tiles drift in tone (`groundDrift`, `groundShade`), biome edges get a soft band of the neighbour's colour, water a shore line, and low props are scattered by biome (`GROUND_PROPS`). Per-tile results are cached once per map (`groundTiles`). No rule or save change. All 34 suites pass.

**Next.** Part of the map generation upgrade (see roadmap): switching the page default from v5 to v7 is the remaining ticket and changes first-launch timings.

## Pickup — 2026-11-25 (map generator v7)

Start with `AGENTS.md`. New Colony maps now come from generator version 7 in the new rules file `frontier/terrain.js` (loaded right after `map.js`): warped, turned gradient-noise fields for elevation, moisture and ruins, rank-equalized into steady biome shares; Poisson-disk patch centres instead of the old 8-tile grid; and patches and starter pockets that grow as irregular blobs. Versions 1–6 are frozen so old saves rebuild the same map. New suite `tests/frontier-terrain.js`. All 34 suites pass.

**Next.** `ticket/ground-art`: display-only pass on the ground (the grass marks repeat on an exact 4×4 grid because `drawFrontierGround` uses the low bits of a multiply hash; add tone variation, softer biome edges and scattered props). After that, switching the page default from v5 to v7 is on the roadmap.

## Pickup — 2026-11-25 (district open)

Start with `AGENTS.md`. Space step ticket 4 of 4: after Approve, the crew builds the waystation (`chooseWaystationWork`, `openDistrict` in `frontier/space.js`), and the district's deposits (fixed by seed and edge, `districtDeposits`) appear as nodes at its entrance. A gather there takes 1200 more work ticks for the trip (`gatherWork`), and the worker is hidden while away. On seed 197 approved at the first Ready, the waystation is up at tick 78,863, ore flows again and 7 more kits are fitted by tick 100,000; land is short 0.6% of post-drive time. New suite `tests/frontier-district-open.js`. All 33 suites pass.

**Next.** The Space step is built. Pitch step 4 (Observer) and the M4 performance check are open.

## Pickup — 2026-11-25 (district proposal)

Start with `AGENTS.md`. Space step ticket 3 of 4: when clearing land cannot give the item that ran dry, the crew proposes a new district (`proposeDistrict`, `chooseDistrictWork` in `frontier/space.js`; goal kind `district` in `goals.js`). It marks a waystation site on the nearest map edge, stages 4 wood and 6 stone there, and then waits for the operator: the Goals pane's "Expansion readiness" card has Approve and Decline (`approveDistrict`, `declineDistrict`). Decline rests the proposal 3 sim days. On seed 197 the kit is staged by tick 77,988. New suite `tests/frontier-district.js`. All 32 suites pass.

**Next.** Space ticket 4, `ticket/district-open`: build the waystation after Approve, generate the district's deposits from the seed and edge, and send workers on timed trips past the edge for ore and wood.

## Pickup — 2026-11-25 (clear land)

Start with `AGENTS.md`. Space step ticket 2 of 4: when nothing in reach can make the kits owed and the space survey recommends it, `reassessColony()` opens the `space` goal, "Clear land". Idle workers with Tools clear untouched tiles near camp (`chooseClearing`, `finishClearing` in `frontier/space.js`; the `clear` stage in `crew.js` `work()`), and each tile becomes a small deposit of its biome's item (timber 3 wood, foundry 2 ore) and wears Tools by one use. Cleared deposits are saved after the map's own and checked against the clearable tiles. On v6 seed 4242 "needs new land" waits fall from about 86% of post-drive time to 0%, and 16 kits are fitted (none before). Seed 197 is unchanged: v5 scrub has no ore. New suite `tests/frontier-clear-land.js`. All 31 suites pass.

**Next.** Space ticket 3, `ticket/district-proposal`: when clearing cannot cover the dry item, a `space` proposal stages an outpost kit (2 tool kits, 4 boards, trip food) and shows an Expansion readiness card with Approve and Decline in the Goals pane. Pass mark: seed 197 reaches "Awaiting approval" before tick 84,000; nothing opens without approval; Decline rests it three sim days.

## Pickup — 2026-11-25 (space survey)

Start with `AGENTS.md`. Space step ticket 1 of 4: new rules-side file `frontier/space.js` (loaded last, after `pressure.js`). `colony.spaceSurvey()` runs while the crew waits on "needs new land" and compares compacting the layout, clearing land within 20 tiles of camp, and proposing a district, then names the one the crew would take; the Goals pane shows it under "Running out of land" (`refreshSpace()` in `world.js`). `kitRawNeed(kits)` was split out of `kitsMakeable()` so both read the same wood and ore figures. Read-only, never saved. New suite `tests/frontier-space.js` (~30 s); `tests/m01.js` checks the block. All 30 suites pass. Design for the whole step: https://claude.ai/artifact/1HkSZ95sUyd6Vr9hd5MaX5

**Next.** Space ticket 2, `ticket/clear-land`: a worker with Tools clears one of the survey's tiles, which becomes a small deposit of its biome's item and wears Tools by one use; the space goal picks "Clear land" when the survey recommends it; cleared tiles are saved and drawn as bare ground. Pass mark: v6 seed 4242 "needs new land" under 30% of post-drive time (about 86% now). Then ticket 3 (district proposal with Approve/Decline) and ticket 4 (waystation and timed trips past the map edge).

## Pickup — 2026-11-25 (M4 brownout)

Start with `AGENTS.md`. The last M4 gate item: a brownout throttles production and recovers predictably. In `frontier/power.js`, `allocatePower()` serves the fuel belt and splitter first and then splits the rest between the workshop and the charcoal pit in proportion to demand, so an overload slows both by the same fraction (120 W asked of 100 W: both at 80%) where the pit used to stop. `generatorRefillBatches()` adds one pit batch for the generator after the drive once no charcoal is left in it or on the way and something wants power, so an emptied generator refills on its own (8 of 10 drained save points on the rich-ore test map refill, the other 2 have no wood left; `main` refilled 3). The trigger is deliberately late: an earlier one (under 2 charcoal) changed post-drive play enough on the Ore-richness-200 map that the crew met its spare-kit floors and then sat idle, which broke `frontier-fuel-line` and `frontier-pressure`. A fuelled generator also no longer reads "Underpowered" for a tick before each new charcoal. The HUD shows "work at N%" during a brownout and the generator panel lists each load's share. Save: the pit batch cap grows with charcoal burned; no new fields. New suite `tests/frontier-brownout.js`. All 29 suites pass.

**Next.** M4's two gate sentences each have a test now. The remaining M4 item is Tech direction step 5 (a few thousand belt items, measure). Pitch step 3 (Space) is the likely next feature, but it needs chef to name it as a ticket. Known gap: a worker who started a workshop kit before the fuel ran out waits at the shop until it is refilled.

## Pickup — 2026-11-25 (workshop kits)

Start with `AGENTS.md`. Pressure follow-up: after the drive, tool kits are made at the electrified workshop (`kitStation`, `fabricationWork`, `kitRunning` in `frontier/crafting.js`). A kit there takes `SHOP_KIT_WORK` (5) times the bench work and draws the workshop's 60 W, so on seed 197 power is drawn in about a third of post-drive ticks and the generator burns about 5 charcoal after the drive instead of 1. Without live power or fuel the bench makes kits. Workshop buffers gain Boards input and Tool kits output; older saves load. New suite `tests/frontier-workshop-kits.js`. All 28 suites pass.

**Next.** The pressure step is built. Running out of land is the hand-off to pitch step 3 (Space).

## Pickup — 2026-11-25 (pressure goal)

Start with `AGENTS.md`. Pressure ticket 3: met growth targets raise a spare-kit floor (`spareKitFloor`, `kitDemand` in `frontier/crafting.js`), and `reassessColony()` in `frontier/goals.js` has a `pressure` goal, "Relieve resource pressure", that opens while kits are owed and can be made and rests a sim day after it closes. When nothing in reach can make the kits, idle workers wait on "No reachable wood or ore for kits. The crew needs new land." (`resource-pressure`). `TOOL_WEAR_USES` is now 3 (chef's choice). On seed 197 post-drive Routine upkeep is about 1% (81% on main), and the ore in reach runs out around tick 57,000, so the fuel-line suites now use Ore richness 200. Also fixed: workers eat carried food mid-job after the drive, and the leg inserter respects furnace fuel pickups. New suite `tests/frontier-pressure-goal.js`. All 27 suites pass.

**Next.** The pressure step's plan is built. Power demand after the drive is still near zero; the plan's open question (kits at the powered workshop) is still open. Running out of land is the hand-off to pitch step 3 (Space).

## Pickup — 2026-11-25 (tool wear)

Start with `AGENTS.md`. Pressure ticket 2: tools wear out after the drive. The rules are in `frontier/crafting.js` (`wearTools`, `breakWornTools`, `kitShortfall`, `kitsMakeable`, `chooseToolKit`, `patchTools`, `fitToolKit`), the extra batches in `frontier/industry.js` (`kitBatches`, `plannedBatchTarget`), the hooks in `frontier/crew.js` (`work()` completions, the idle check in `step()`, the kit pickup in `decide()`), and the save checks in `frontier/save.js`. `TOOL_WEAR_USES` is 6: at the proposed 12 no set ever wore out, because each worker finishes only about 7 tool jobs before the drive and almost none after it. New suite `tests/frontier-tool-wear.js`. All 26 suites pass.

**Next.** Pressure ticket 3, the `pressure` goal in `reassessColony()` with spare-kit floors raised by met growth targets, so the demand does not fade out as it does now by about tick 70,000 on seed 197. Power demand is still near zero after the drive; the plan's open question (kits at the powered workshop) is still open.

## Pickup — 2026-11-25 (pressure ledger)

Start with `AGENTS.md`. New rules-side file `frontier/pressure.js` (loaded last, after `diagnostics.js`): `colony.pressureLedger()` returns wood, ore and power rows. Wood and ore show what the current targets still owe, what is on hand, what is left in reach, and a state; power shows load, fuel and days of runway. The Goals pane lists them under "Resource pressure" (`refreshPressure()` in `world.js`). Read-only, never saved. New suite `tests/frontier-pressure.js` (~20 s); `tests/m01.js` checks the rows. All 25 suites pass. Follow-up fix (PR #5): `pressureRunning(kind)` subtracts a batch that is already running, so its input is not shown as owed twice.

Design for the whole pressure step (pitch step 2): https://claude.ai/artifact/V7LhPhDemXbDCLZQLPrV51 . chef approved tool wear as the sink: worn Tools leave the worker's cargo and block wood and ore work until a stored Tool kit is fetched.

## Pickup — 2026-11-25 (M4.1 fuel-line diagnostics)

Start with `AGENTS.md`. New rules-side file `frontier/diagnostics.js` (loaded last, after `save.js`): `colony.fuelLineStages()` returns the pit, fuel belt, splitter, generator buffer and furnace buffer, each with a state and a one-line reason, and `FuelLineLedger` counts charcoal loaded, delivered to the generator and diverted to the furnace per colony day. The page shows both in a "Fuel line" strip under the HUD; `world.js` feeds the ledger through `ColonyFrameClock.onStep`. Nothing here changes ticks or saves; the ledger lives outside the colony and restarts after a load. New suite `tests/frontier-fuel-line.js` (~16 s); `tests/m01.js` checks the strip. All 24 suites pass. Checked in headless Chromium at 1366 and 380 px with no console errors.

**Next.** The remaining M4 gate item is a brownout that throttles production and recovers predictably; the ticket is not yet chosen. Open decision: the page still launches generator version 5 by default while New Colony offers version 6.

## Pickup — 2026-11-25 (night, radio and labels)

Three map/dock fixes, all in `world.js`, `world.css` and `frontier-art.js`; no simulation rules changed. **Night:** `drawNight()` dims the map through dusk (17:00–20:00), keeps it dark 20:00–04:00 and brightens through dawn (04:00–07:00), on the same clock as `dayClock()`. The camp, a burning generator and a working pit or furnace cut warm pools of light out of the dark; labels draw on top. **Radio:** the feed was a fixed 169 px box (the global `ul` rule), so the bottom message was cut in half. `fitRadioFeed()` now sizes it to the dock and trims it to the last whole message; older ones scroll. **Labels:** `createMapBadges()` no longer stacks clashing badges into a tower. Each badge tries its own spot, then sideways, one step up or below, with a short leader line when it moved. Camp stakes and the fuel belt are minor and are dropped when there is no room (Locate camp stake still finds them). Labels are drawn most important first. `m01`, `frontier-render` and `frontier-rotation-art` pass; checked in headless Chromium at night and noon on seed 197.

**Next.** Unchanged: M4 ticket by ticket.

## Pickup — 2026-11-25 (module split)

Start with `AGENTS.md`. `frontier.js` is now 16 files under `frontier/`: constants, map, preview, colony, gathering, hauling, construction, farming, crafting, industry, goals, idle, crew, power, belts, save. Each system file adds its methods with `frontierMixin(FrontierColony, class { ... })`. The page loads them with plain `<script>` tags in that order, and `frontier.js` loads the same list for Node. No rules changed. All 23 suites exit 0 with output byte-identical to the pre-split code (only `frontier-power`'s wall-clock ms differs). Every method's source text matches, and seeded saves match up to tick 62,000 on generators 1, 5 and 6. `tests/m01.js` now loads `FRONTIER_MODULES` and checks the script order in `index.html`. The map was not opened in a real browser. Originals are in `_backup/2026-11-25-module-split/`.

**Next.** M4, ticket by ticket. Tech direction step 3 (TypeScript + bundler) waits until the user names it. Open decision: the page still launches generator version 5 by default while New Colony offers version 6.

## Pickup — 2026-11-25 (polish pass)

Start with `AGENTS.md` in the repo root: standing rules, test timings, current state and known issues. Keep it and this section updated after every change.

All 23 suites passed before and after. Changes are in `world.js`, `world.css` and `index.html` only; no simulation rules changed. The camera frames the camp on every start and colony replacement. The clock hour and Radio day stamps now follow the day-length pace through one helper, `dayClock(tick)`. Colony goals shows day/time instead of ticks. The power HUD says "No generator yet" before one exists. Header badge reads "M4 build". Checked in headless Chrome at 1366, 1280 and 380 px with no console errors; the Sites, Goals and Radio panes render at 380 px, which closes the narrow-width item below. Originals are in `_backup/2026-11-25/`.

**Next.** Unchanged: M4 ticket by ticket. Open decision for the user: the page still launches generator version 5 by default while New Colony offers version 6.

## Pickup — 2026-11-20 (long live-build session)

The build is verified in a real browser for the first time. All 23 Node suites pass. Details are under "Audit — second live browser pass" in `roadmap-archive.md`; the short version:

**Fixed, and each checked live:** the colony no longer stalls after the drive is stored (a growth goal only opens when it has work, closes when the line is satisfied, then rests 1,200 ticks); a run autosaves to the browser every five seconds and resumes on reload with its pace and camera; pacing controls persist in the save; map labels no longer balloon on a narrow window; the HUD agrees with the crew rows; power reads "N W of M W needed"; crew progress bars sit under the job line; camp stakes sort by their post; the Radio feed deduplicates repeats and stamps each day; Locate works for every site including the generator and camp stake; the operator's Request spare hand-kit is advertised on the HUD and opens the Workshop panel.

**Checked live and working:** all nine Sites views, the Goals and Radio panes, the crew inspector, keyboard pan/zoom/Home on the map, every control has an accessible name and tab stop, the operator request cannot be delivered twice, and pacing measurably slows a batch (240 → 720 work ticks) and a day (151 → 453 ticks).

**Learned the hard way:** buying extra furnace batches for the growth goal exposed that the pit target was half the alloy batches while each batch burns one charcoal. Widening the pit target fixed conservation but changed every established timing (seven suites failed), so production targets were left untouched and the stall was solved without them. Do not raise the pit target maths without re-running `frontier-leg`, `m3a5` and `m3a6`.

**Not done:** the Sites/Goals panes were not checked below roughly 400 px width, and the crew chat the user asked for is still not a ticket.

## Pickup — 2026-11-19

Open the root `index.html` by double-click. There is no build step and no package install. Frontier is the only colony. New Colony and the page default use generator version 7. `simulation.js` still launches version 5 for the older checks. Relay Nine stays out. Do not treat any other checkout as this game.

Rules live in `frontier/*.js`, one file per system (list in `AGENTS.md`); `frontier.js` only loads them for Node. The page is `index.html`, `world.js`, and `world.css`. `simulation.js` only constructs Frontier and steps the clock. Tests are plain Node scripts.

**Done.** The forward-slash source is the baseline. The charcoal pit ticket is in and verified. The growth pitch and the user ideas backlog are written in `roadmap.md` and are not built.

**Pit, verified.** Workshop power is allocated first, the fuel belt second, the pit last. The generator stays 100 W. The pit asks for 40 W and pauses under 30 W. With wood in and the stake live, the batch advances with nobody standing on it, pauses when the output is full or the draw is under 30 W, and resumes when that clears. A worker can still make charcoal by hand when the pit has no power. Numbers are in `frontier-power.md`. On generator version 5, seed 197, the second stake covers the pit at tick 57928. The fuel belt on that same seed commissioned at tick 55273: inserter 31,28 and rollers 32,28 → 32,27 → 32,26. The drive stored at tick 13702. Version 6 camp on seed 197 is 29,22 with 42 deposits. Versions 2 through 5 stay for old saves.

**Held.** Do not build these unless a ticket names them: the farm lamp, the 7×7 line pole, and the 15×15 yard mast. The backlog at the bottom of this section is also not a ticket.

**Wood yield, verified.** One pit batch is 3 wood. When the node being cut has `remaining` below 3, `reassessColony` aims at the nearer wood node that still has at least 3 inside Manhattan 18 of camp, and one worker gathers there. Colony goals states the tile and the remaining wood. A node only outside that ring is named and the crew waits. Food and a blocked delivery still win. Ore, stone, and clay do not fire. No second camp, pit, or belt. `node tests/frontier-yield.js`.

**Ambition goal, verified.** When food, deliveries, and wood yield are all fine, `reassessColony` sets a growth target. Before six harvests the reason is “Raise food output” and the crew keeps tending the farm. After that it is “Raise alloy output”, and a worker smelts one more furnace batch from stock already on hand. Colony goals shows the reason. Food, a blocked delivery, and a short timber stand still win. `node tests/frontier-ambition.js`. Pitch steps 2–4 are not built.

**Pacing, verified.** Three tunable pacing controls are live: day length (`pace.dayLength`, base 151 sim-seconds per day), batch duration (`pace.batchDuration`, multiplier on all work ticks), and urgency (`pace.urgency`, multiplier on food margin, expansion wait, and cooldown thresholds). Defaults are 1×. Controls are in the header next to the speed selector. `node tests/frontier-pace.js`.

**Next.** M4, ticket by ticket, until the gate passes. The milestone row is still Planned. Read [06 Production](systems/06-production.md), [07 Logistics](systems/07-logistics.md), [09 Power](systems/09-power.md), [17 Automation](systems/17-automation.md), and [20 Observer](systems/20-observer.md) first. Scope still open inside that row: belts, buffers, splitters, automated machines, wider terrain, and throughput diagnostics. The fuel belt and the charcoal pit already run a line, hold a blocked output, and pause under a brownout. The gate is that whole behavior, and it is not closed. Do not build the farm lamp, the 7×7 line pole, or the 15×15 yard mast unless a ticket names them. After each ticket, update this Pickup section and the tracker in the same commit. Stop only for a design decision the user has to make. The user ideas backlog in `roadmap.md` is not a ticket.

**Checks.** From the repo root, each of these should exit 0. They did after the pit ticket. The map was not opened in a browser.

```
node tests/frontier-ambition.js
node tests/frontier-yield.js
node tests/frontier-pit.js
node tests/frontier-pace.js
node tests/frontier-biomes.js
node tests/frontier-power.js
node tests/frontier-leg.js
node tests/m01.js
node tests/frontier-continuity.js
node tests/frontier-patches.js
```

`node scenarios/frontier-idle.js --summary` prints per-worker waits. It is not part of the gate above.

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

