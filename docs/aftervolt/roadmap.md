# Roadmap and implementation tracker

Current state, bugs and next steps: [docs/context/STATUS.md](../context/STATUS.md). All milestones are open. The prototype is the starting point. Estimates, thresholds and balance values in the specs are proposed tuning defaults.

| ID | Status | Depends on | Coding scope | Completion evidence |
| --- | --- | --- | --- | --- |
| M0 | Complete (M0.1–M0.3) | Prototype | Fixed ticks, typed commands, deterministic ordering, snapshots, replay fixtures, diagnostics | Fixed-tick parity and save/replay checks pass. Direct launch remains in place and browser control handlers pass in the headless harness. |
| M1 | Complete (M1.1–M1.2) | M0 | Spatial inventories, physical hauling, claims and walkable station access | Ore travels to the refinery, alloy to the press, and circuits to the depot. The baseline fed the crew for three sim days. Transfer accounting holds during interruption and reload. |
| M2 | Complete (M2.1–M2.3.1) | M1 | Food forecasts, peer commitments, live Plan view, Food Pressure start and initial art pass | Agents compare food responses, coordinate deliveries and replan after a route closes. Early preparation averts a shortage. See the implementation notes for verification limits. |
| M3 | Complete through M3B and the first continuity pass | M2 | Frontier startup, workshop and continuous goals. Relay Nine fuel-powered construction. | Frontier builds a working workshop and responds to further needs. The Relay Nine grow light improves reliability under a matched ration shock. See implementation notes for verification limits. |
| M4 | Complete (2026-11-25), including the performance check | M3 | Belts, buffers, splitters, automated machines, wider terrain and throughput diagnostics | A physical production line runs, exposes a blocked output, and recovers when the blockage clears. A brownout throttles production and recovers predictably. |
| M5 | Plan tickets 1 to 5 built and the gate met (2026-11-26); contracts not scheduled | M4 | Example contracts, district credits, local orders, trade, escrow and external delivery | A buyer and seller settle a partial trade, then cancel the remainder and recover all unused escrow. A disrupted shipment has a visible recovery path. |
| M5.5 | In progress: ticket 1 of 6 done ([stakes.md](../context/stakes.md)) | M5 | Morale per worker, settlers who leave, seeded forecast events with a way back | A crew that responds to an event or low morale does measurably better than one that does not, and the observer shows why. |
| M5.6 | Approved 2026-11-26, starting now as a lane beside M5.5 ([expansion.md](../context/expansion.md)) | M5 | More to build: content registry, clay to bricks, sand to glass, ruin salvage, goods the crew uses, upgrades and upkeep | On v7 seed 197 the crew builds at least 5 new building types on its own and idle time with 8 workers falls. |
| M5.7 | Proposed | M5 | Caravan contracts, spending the treasury, caravan personalities, clearing land for goods wood | The crew accepts and fills a contract on time and the credits change what it builds next. |
| P1 | Done 2026-11-27, gate `tests/frontier-player-tools-gate.js` ([player-tools.md](../context/player-tools.md)) | M5.7 | Player tools: resource bar, alerts with Locate, build menu, blueprints the crew builds when it can, build queue | On v7 seed 197 three blueprints placed on day 2 are all built by day 6 without starving, and a run with none saves as `main`. |
| M5.8 | Proposed | M5.5, M5.6 | Households and people: bunkhouse, households, births, dependents, rehousing, traits, skills, settler candidates | A full bunkhouse blocks growth until the crew builds housing; a dependent grows into a worker; a trait changes a choice the observer can name. |
| M6 | Planned, needs a plan chef approves | M5 | Cooperative research, science lab, visible tech tree and tiers, player-picked projects, scouts and fog, seasons, second biome, need-led expansion | Multiple agents contribute to a project that consumes research supplies and unlocks an industrial capability. Agents use the capability to address a measured bottleneck. |
| I1 | Proposed (back from the archive) | M6 | Process industry and power storage: water, pumps, tanks, separators, kilns, a fluid chain with co-products, batteries, pole tiers 2 and 3 | Finite sources, fluid capacity and a co-product blockage the crew diagnoses and resolves; a battery carries a brownout. |
| M6.5 | Proposed | M6, I1 | The relay: restore it in 3 or 4 stages, milestones, scenarios with a result screen, ending and endless play | The default map reaches the ending through research, trade and growth, and play continues after it. |
| I2 | Proposed (back from the archive) | I1, M6 | Freight and vehicles: handcart, roads, fuelled cargo vehicle, a second camp linked by road, canal freight, crossings and bridges | A fuelled vehicle moves a physical shipment between districts and recovers from a fuel shortage and a closed route. |
| I3 | Proposed (back from the archive) | I2 | Controls, advanced blueprints and robots: machine scheduling, threshold signals, standing policies, saved layouts and copy and paste (simple blueprints are P1), cargo and construction robots | A threshold rule changes a route without a worker; a robot builds a placed blueprint and recovers through dock contention and reload. |
| I4 | Proposed (old I3) | I3 | Advanced fabrication and the 150 to 250 item catalogue | At least two viable district-scale strategies with distinct tradeoffs and repeatable late-game demand. |
| M7 | Planned | M6 | Richer memory and optional local language model adapter, district-scale balance, art and accessibility polish, resident role, chat, sandbox, settings and save slots | Model-disabled play completes the scenario. Invalid or stale model suggestions leave state valid. Larger district meets measured performance and remains inspectable. |

**Order (approved by chef 2026-11-26; P1 approved 2026-11-27):** M5.5 with M5.6 beside it, then M5.7, P1, M5.8, M6, I1, M6.5, I2, I3, I4, M7. A display-only Look 2 lane can run beside any of them. Targets and ticket sketch: [expansion.md](../context/expansion.md).

**Archive.** Completed M0–M3 notes, audits and old ticket write-ups are in [roadmap-archive.md](roadmap-archive.md). Search it with `grep -n` when a ticket needs history. Do not read it whole.

## Current ticket — camp growth (chef approved 2026-11-26, "do both, bottleneck first")

chef saw the crew build one of each building and stop. Part 1 (done 2026-11-26): the `camp` goal builds a stockpile when storage runs low and fields beside the farm when the crew eats nearly every crop (`node tests/frontier-camp-growth.js`). Part 2 (done 2026-11-26): shelters, and a settler joins with each while food is plentiful (`node tests/frontier-settlers.js`). Next: a second furnace or pit when one is the bottleneck.

## Current tickets — Operator voice (chef picked 2026-11-26)

From the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN), built beside M5 as small tickets, one at a time. Gate: on the default map the crew asks at least one real question per sim day after the drive, and the player's answer shows in the Goals pane.

1. **`ticket/crew-questions` (done 2026-11-26):** crew questions on a card with 2 or 3 answers, the crew's pick recommended, and a deadline (a quarter sim day). Asked when a tool-kit, clear-land, camp or growth-target goal opens (after 120 ticks, so goals that close at once are not asked about), and once a day by midday as a check-in on a long goal or, on a quiet day, whether to start a resting goal early. At most one open question, a quarter day apart. Answers: go ahead; another goal first (steers the crew to that kind for half a sim day); hold off (rests that kind half a day, camp a day). The answer is kept on the goal as `answer` and shown beside its why. Evidence: `node tests/frontier-questions.js` (v7 seed 197: a question every sim day from the drive, day 2, to day 13; unanswered saves identical to before to 200,000 ticks).
2. **Pin a priority:** pick from food, alloy, timber, power, growth, trade; the pin becomes a goal ranked below emergencies, with the reason "Operator asked", and says why it can't yet when it can't.
3. **Idle crew at the campfire:** idle workers gather at a campfire and chat or nap instead of standing still.
4. **First-run tour and sound:** a five-step first-run tour, and a basic Web Audio sound pass with a mute.

## Current tickets — M5 credits, orders and trade (approved 2026-11-26)

Plan: https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx . Brandon chose a visiting caravan as the counterparty, the crew trading on its own within a budget (the operator can cancel any colony order), and 0 starting credits. Spec: [10 Economy](systems/10-economy.md).

1. **`ticket/market-orders` (done 2026-11-26):** treasury and order book in `frontier/market.js`: escrow on placement, best price then oldest at the resting price, minimum and partial fills, cancel and expiry release escrow, saved and checked. Evidence: `node tests/frontier-market.js`.
2. **`ticket/trade-post` (done 2026-11-26):** a trade post on an edge site, built from 4 wood and 2 stone; a caravan camps there for a day every 3 days with standing orders; fills at the post become shipments of up to 3 (accepted, in transit, settled) hauled by workers and paid when handed over; bought goods hauled into a pile. Cancelled and failed shipments are ticket 4. Evidence: `node tests/frontier-trade-post.js`.
3. **`ticket/trade-goal` (done 2026-11-26):** a `trade` goal: sell surplus above target reserves, buy what the pressure ledger says is dry when credits allow, never sell essential reserves, at most half the treasury committed; each order records why; the space survey compares trade with clearing land and a district. Evidence: `node tests/frontier-trade-goal.js`.
4. **`ticket/trade-failures` (done 2026-11-26):** a closed route, missing stock or a caravan leaving early fails the shipment visibly, returns escrow and cargo, and names who recovers it. The caravan waits at most half a day for loads owed. Evidence: `node tests/frontier-trade-failures.js` (the full M5 gate).
5. **`ticket/trade-goods` (done 2026-11-26):** spare hands make boards and alloy to sell to the caravan while deposits last, so the crew has surplus to trade and credits to buy with once the land runs dry. Evidence: `node tests/frontier-trade-goods.js` (v5 seed 197 sells 36 credits of goods with no help, then buys wood and ore).

## Earlier ticket — M4 performance check (done 2026-11-25)

**Done 2026-11-25.** Tech direction step 5: a few thousand belt items on the map, measured. `node scenarios/frontier-perf.js --browser` (2,816-tile belt, 2,700 charcoal, 118 stakes). After three kept answers and batched belt drawing: 0.38 ms a tick mean (was 26 ms), 60 fps at zoom 1 and about 30-37 fps fully zoomed out in headless software rendering. No engine change; faster drawing is Tech direction step 4 (PixiJS). Evidence: `node tests/frontier-perf.js`.

## Earlier tickets — map generation upgrade (approved 2026-11-25)

Brandon asked for better map generation: features spawned in visible patterns. Plan approved 2026-11-25, New Colony only for now.

1. **`ticket/map-terrain-v7` (done 2026-11-25):** generator version 7 in `frontier/terrain.js` for New Colony. Evidence: `node tests/frontier-terrain.js` (frozen v5/v6 fingerprints, no grid residue, varied patch shapes, starter floors in reach, save round-trip).
2. **`ticket/ground-art` (done 2026-11-25):** display only. Fix the 4×4 repeating grass marks in `drawFrontierGround`, add per-tile tone variation, soften biome edges, scatter props (trees, rocks, reeds, rubble) by hash. No rule or save change.
3. **`ticket/default-v7` (done 2026-11-25): switch the page default from v5 seed 197 to v7.** Changes every first-launch timing; suites that rely on v5 seed 197 must pin v5 explicitly and the baselines must be re-measured.

## Earlier ticket — M4 brownout throttle and recovery (done 2026-11-25)

**Done 2026-11-25.** The last M4 gate sentence, "A brownout throttles production and recovers predictably", now has a test: `node tests/frontier-brownout.js`. An overload shares the generator's 100 W (fuel belt and splitter first, then the workshop and pit in proportion), so production slows by the allocated fraction and returns to full speed the tick the load fits; an emptied generator gets a refill pit batch and recovers on its own. Spec followed: [09 Power](systems/09-power.md) ("a demand spike reduces work by the allocated fraction, and supply recovery resumes production predictably"). Still open in M4: the performance check (Tech direction step 5 in `AGENTS.md`).

## Earlier ticket — M4.1 throughput diagnostics for the fuel line (done 2026-11-25)

**Done 2026-11-25.** The Fuel line strip under the HUD names each stage with its state and shows charcoal moved per day; see `frontier/diagnostics.js` and `node tests/frontier-fuel-line.js`. The counts are observer-side and restart after a load. No next ticket is chosen yet; the remaining M4 gate item is the brownout throttle-and-recover check.

The module split and the earlier M4 pieces (fuel belt, automated charcoal pit, wood yield, splitter, turned buildings, pacing) are done; their write-ups are in the archive. This is the first remaining item in the M4 row: throughput diagnostics.

The M4 gate says a line "exposes a blocked output, and recovers when the blockage clears." The line already blocks and recovers (the pit holds its paid wood when the output is full; the generator pauses the pit under 30 W). What is missing is the observer showing it. Scope: in the observer HUD, name each automated stage on the fuel line (pit, fuel belt, splitter, generator buffer, furnace buffer) with its state (running, waiting for input, output full, unpowered) and a per-day count of charcoal moved, so a player can see where the line is stuck without reading the radio log.

Rules for this ticket: read-only diagnostics, no change to ticks or saves, no new belts or machines. Add a Node test that blocks the line and checks the reported state and the recovery. Specs to read first: [17 Automation](systems/17-automation.md) and [20 Observer](systems/20-observer.md). Brandon may replace this with a different first ticket; if so, edit this section in the same pull request.

## Pitch — need-led growth when idle (brainstorming, not scheduled)

User brainstorming. Not a scheduled ticket. Nothing in this pitch is in the runtime. Open for more ideas.

Today the crew falls back to routine upkeep after the workshop. `reassessColony` only fires on food, a jammed delivery, or a full stockpile.

1. **Ambition.** When nothing is wrong, the crew picks a measurable growth target, such as double food output or faster alloy, instead of building at random. **Built.** `reassessColony` chooses “Raise food output” until six harvests, then “Raise alloy output”, and Colony goals shows that reason. Food, a blocked delivery, and a short timber stand still come first. One extra furnace batch is allowed only while the alloy target is the goal. `node tests/frontier-ambition.js`.
2. **Pressure.** That growth creates resource pressure in wood, ore, and power, which fires further triggers. The wood-yield ticket is in. **Ticket 1 of 3 built (2026-11-25):** the read-only pressure ledger (`frontier/pressure.js`, `node tests/frontier-pressure.js`) shows wood, ore and power owed, on hand and in reach in the Goals pane. Approved design: tool wear as the sink (worn Tools block wood and ore work until a kit is fetched), then a `pressure` goal. **Ticket 2 built (2026-11-25):** tool wear (`node tests/frontier-tool-wear.js`); on seed 197 post-drive Routine upkeep drops from about 81% to 63-67%. **Ticket 3 built (2026-11-25):** the pressure goal and spare-kit floors (`node tests/frontier-pressure-goal.js`), with `TOOL_WEAR_USES` at 3; on seed 197 post-drive Routine upkeep is about 1%, and the crew waits on "needs new land" once the ore in reach is gone. **Follow-up (2026-11-25):** post-drive kits are made at the powered workshop (`node tests/frontier-workshop-kits.js`), so power is drawn in about a third of post-drive ticks on seed 197 and the generator burns about 5 charcoal instead of 1.
3. **Space.** When room runs out, the crew chooses between compacting the layout, clearing land (timber verge, brine flats), or proposing a new district. A new district ties into M6 expansion and needs operator approval. **Approved plan (2026-11-25):** four tickets, survey, clear land, district proposal, open the district (https://claude.ai/artifact/1HkSZ95sUyd6Vr9hd5MaX5). **Ticket 1 built (2026-11-25):** the read-only space survey (`frontier/space.js`, `node tests/frontier-space.js`): seed 4242 runs out of wood and would clear timber verge; seed 197 runs out of ore, which v5 scrub cannot give, so it would propose a district. **Ticket 2 built (2026-11-25):** clearing land (`node tests/frontier-clear-land.js`): on seed 4242 "needs new land" falls from about 86% of post-drive time to 0%, with 16 tiles cleared and 16 kits fitted. **Ticket 3 built (2026-11-25):** the district proposal (`node tests/frontier-district.js`): seed 197 stages a waystation kit on the south edge and waits for the operator's Approve or Decline. **Ticket 4 built (2026-11-25):** opening the district (`node tests/frontier-district-open.js`): after Approve the crew builds the waystation and makes timed trips past the edge; on seed 197 ore flows again and land is short 0.6% of post-drive time.
4. **Observer.** The observer shows why each growth choice was made. **Built (2026-11-26):** each goal keeps the reason it opened with (`why`), and a growth goal the wood, ore and power facts behind it (`basis`); the Goals pane shows both on the open goal and in each Goal history row (`node tests/frontier-growth-why.js`). Observer only.

The user approved building this plan after the wood-yield ticket: ambition first, then the rest only when a later ticket names it. Food still outranks ambition. Do not build the lamp, the 7×7 line pole, or the 15×15 yard mast for this pitch.

## User ideas backlog (brainstorming, not scheduled)

The user named these while the pit work was in flight. They are not tickets. Do not build one unless a later message names it. Add new ideas here instead of starting them.

**Triage (2026-11-26, chef: "i want all of it").** Every idea below and in the growth brainstorm now has a home milestone. It is still not a ticket until that milestone's plan is approved. Already built: day and night lighting, power overlay and hover cards, campfire, slimmer HUD, first-run tour and sound, pace selects in the session menu.

| Home | Ideas |
| --- | --- |
| M5.5 Stakes | Warmth (cold night), weather overlay for dust, event feed with Locate |
| M5.6 More to build | New chains (sand to glass, clay to bricks, ruin salvage to radio parts), goods the crew consumes (furniture, clothing, lamp oil; also comfort as a need), upgrades instead of copies, upkeep and slow decay |
| M5.7 Contracts | Caravan contracts, spend the treasury (ration drop, spare part, survey), caravans with personalities and reputation, clear land for goods wood |
| M5.8 Households and people | Traits that change a choice (with a portrait), skills that improve with practice, friendships and quarrels, choose between two settler candidates, personal worker requests, ask a worker to keep a focus, self-organizing crew by personality |
| M6 Research and world | Visible tech tree and locked content, player picks research, fog and scouts that find ruins and caches, seasons |
| I1 Process industry | Batteries, water and utilities, pole tiers 2 and 3, belt manifold, 60-tick inserter (held pitches) |
| M6.5 The relay | Colony milestones with the day reached, scenarios with a start, target and result screen, colony charts, ending |
| I2 Freight and vehicles | Second district grows into a camp linked by a road, overpasses, covered belts and bridges |
| Item art lane (display only, beside P1) | Each item drawn as what it is (stone cobbles, berry clusters, logs, ingots...) as an icon, in stockpiles, carried and as deposits; plan in [visuals.md](../context/visuals.md) |
| P1 Player tools | Resource bar, event feed with Locate, blueprints the operator places for the next field, shelter or stockpile, build queue |
| I3 Controls and robots | Standing policies (ration size, work day, trade budget, spare kits, settlers may join), saved blueprint layouts, copy and paste |
| M7 Polish | Resident (take over a worker), operator chat and worker chat, peer-to-peer trade, add and remove workers, sandbox add and remove, named save slots, settings panel, difficulty presets (none for now, chef 2026-11-26), keyboard shortcuts and narrow-window checks, pixel-art gallery |
| Look 2 lane (display only) | Thought bubbles, construction stages, sparks, moving belts and growing crops, overlays (reach, traffic, idle), mini-map, follow camera, skip to next event, one card style for every crew question |
| Still on hold | Extra-worker bonus, idle tax, farm lamp (creative-director pitches) |

**Map and terrain control.** Add/remove buildings, belts, and deposits from the observer (sandbox add and remove). Removals return or drop the cargo that was inside.

**Save and load.** Export and Load are one JSON file. Named save slots in the session menu, with tick and seed visible, and a load that does not destroy the slot it came from. Schema checks stay as they are.

**Workers.** Add and remove workers. Each worker gets a trait that changes a choice, strengths and weaknesses, a portrait/avatar customization, and a readable reason for what they do. Four named people already share one rule set; [Agent autonomy](systems/03-agents.md) already asks for traits. Do not add a trait until a ticket names the choice it changes.

**Pacing.** 1×, 2× and 4× already skip frames. The colony's own pace should be tunable: how fast a day passes, how long a batch takes, and how soon a need becomes urgent, without changing the 60 Hz tick. The working clock note is 151 simulated seconds per day. Keep that until a ticket replaces it.

**Research and tiers.** M6 is the gate for cooperative research. The tiers should be visible before they are playable: what the crew knows, what it cannot build yet, and which shortage would make the next tier matter. Researching costs things or needs a science lab. Certain items are locked until progression states are hit. Use [research](systems/11-research.md). Do not unlock a recipe from this backlog.

**HUD and UI.** The four indicators and the Crew, Sites, Goals, and Radio inspector have shipped. Keep the HUD explaining the current goal, blocker, and power draw in one glance, including on a narrow window. Live desktop and narrow-width checks are still open. Use [observer UI](systems/20-observer.md).

**Chat.** Radio is the log of crew lines and operator requests. A chat the operator can read and answer in, separate from ambient lines. Workers should also chat with each other, and that chat should trigger different actions. The request is still resolved once. Use [social and radio](systems/04-social.md).

**Pixel-art gallery.** A gallery of the shipped sheets outside the running map: workers, buildings, cargo, biomes. Workers can eventually produce pixel art as a job, and have an art gallery. They can choose to buy/sell/trade between workers. [Relay Nine art](relay-nine-art.md) and the Frontier preview SVGs are the current sources. The sprite pilot in the visual spec stays open.

**Self-organizing colony.** The crew should want jobs and organize themselves and work together like a colony without operator instruction. The operator provides tools, recipes, buildings, and items; they do whatever they like. Many goals, goals change, goals depend on each individual personality/trait/strengths. This is the aim of [continuous colony goals](systems/28-continuous-colony.md) and is not yet built.

**Trade between workers.** M5 covers a buyer, a seller, and escrow for district trade. Peer-to-peer buying/selling/trading between workers is not yet scoped.

**From the growth brainstorm (2026-11-26).** Full doc: https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN . Not tickets unless named. Its suggested slotting: Operator voice now (see Current tickets), caravan contracts as an M5 ticket 5, a new M5.5 Stakes, M6 research picked by the player, a new M6.5 relay arc with an ending.
- *Talk and steer:* standing policies (ration size, work day length, trade budget, spare kits, whether settlers may join); ask a worker to keep a focus (hauling, the furnace).
- *Shape:* choose caravan contracts ("8 alloy in 3 days for 40 credits"; the best fix for the idle crew); spend the treasury on a ration drop, spare part, survey or blueprint; place blueprints for the next field, shelter or stockpile; pick the next research project.
- *Join:* take over one worker (or an operator avatar) as a resident who works by the same rules.
- *Player goals:* scenarios with a start, target and result screen; colony milestones with the day each was reached; personal requests from workers that raise morale.
- *Stakes (missing):* morale per worker (hunger, cold, overwork, no shelter), a settler who leaves when it stays bad, a soft fail at 0 crew; seeded, forecast events (dust storm closes routes, cold nights burn charcoal, pit fire, breakdown, blight, collapsing stand); needs beyond food (warmth, rest, comfort); difficulty presets.
- *Direction (missing):* restore the old relay in 3 or 4 stages (power, parts, signal) that need research, trade and growth, ending in a finish screen and endless play; a visible tech tree.
- *People:* skills that improve with practice; friendships and quarrels that change shared work; choose between two settler candidates.
- *Production:* new chains from the map (sand to glass, clay to bricks, ruin salvage to radio parts); upgrades instead of copies; upkeep and slow decay; goods people consume (furniture, clothing, lamp oil).
- *World:* day, night and seasons; fog and scouts that find ruins and caches; caravans with personalities and reputation; districts that grow into second camps linked by a road.
- *Visual and UX:* thought bubbles over workers; night lighting and weather overlays; construction stages; small animations (smoke, sparks, moving belts, crops growing); an event feed with Locate buttons; overlays (power, reach, traffic, idle); colony charts; a mini-map; a follow camera; skip to next event; one card style for every crew question; fewer words and more icons in the HUD; keyboard shortcuts; named save slots and a settings panel.

**Own engine.** The live game is plain JS and Canvas, opened by double-clicking `index.html`, with Node for tests. Aftervolt on an engine it owns is a later goal. Superseded 2026-11-25: stay on JavaScript and allow a build step after the module split. Reconsider an engine only if the M4 performance check fails. See `AGENTS.md`, Tech direction.


## Decisions to revisit with evidence

| Topic | Working direction | Review at |
| --- | --- | --- |
| Agent cognition | Local scored goals and bounded planning first. Optional language generation later. | M2 behavior review, M7 adapter |
| Player authority | Agents propose construction and districts. The player can help as a district partner and authorizes district openings once readiness passes. A resident role is an optional later prototype. | Frontier partner loop and M6 expansion |
| Ownership | Shared starter inventory. Introduce district credits and explicit owners with escrow. | M5 |
| Clock | 151 simulated seconds per day initially, preserving the current display pace. | M2 farm and nutrition balance |
| Runtime | Browser Canvas and plain JS on Windows. Benchmark before choosing desktop packaging or new tooling. | M4 performance review |
| Visual production | Original procedural and AI-generated assets coordinated through an asset manifest. | Every visual review |

When starting a ticket, record scope, dependencies, and acceptance evidence here or in the relevant spec. Mark it done after recording the scenario run or browser verification and any deviations. Keep known bugs and changes to the milestone gate visible.

