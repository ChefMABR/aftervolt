# Roadmap archive

Completed M0–M3 notes, audits and old ticket write-ups, moved out of [roadmap.md](roadmap.md) on 2026-11-25 so the live roadmap stays short. Text is unchanged. Nothing here is a ticket. Current work is tracked in `roadmap.md`.

Visual work runs through each milestone. Start with legible cargo and work states in M1, make collaboration visible in M2, and give construction, power, and manufacturing distinct silhouettes and animation in M3–M4. Review the visual spec for each feature.

**First Relay Nine visual overhaul — after M2 and before the larger M3 construction pass.** Establish the finished gritty, technical cyberpunk treatment on the refinery, depot, hydroponics, a canal crossing and the workers. Review day and night lighting, subtle grain, cargo animation and the observer panels together.

**First agent-led construction — M3A.** Add the [Frontier start](systems/26-frontier-start.md) after the visual pass. The crew starts on an undeveloped site and can gather raw materials, stage supplies, establish food and build a workshop and furnace. M3B adds the powered grow-light project. M4 adds buildable automation. For interdistrict expansion, agents propose a destination and prepare a stocked, supplied project. The operator authorizes opening the district once readiness passes. The crew then builds and commissions the outpost. See [expansion and readiness](systems/19-expansion.md).

**M3A.1 completed.** New Colony offers a fixed 24 × 19 Frontier beside both Relay Nine starts. Each worker starts with a hand-tool kit, four ration portions and three free slots. The campsite has no inventory. Workers claim reachable trees, stone, clay, exposed ore and berries. The closest timber is finite. Empty berry patches recover after 900 or 1,080 ticks, and the observer shows remaining yield, claims and recovery.

The crew proposes a stockpile when it has less than 16 total carry slots free. It chooses among reachable 2 × 2 sites, keeps the footprint clear and validates continued access to resources and the exterior loading tile. Two wood and two stone are staged physically. The foundation and collision share the same footprint, and commissioning opens 24 storage slots. The observer shows the sponsor, rationale, coordinates, delivered and missing goods and trips. Workshops, furnaces and farming remain future Frontier work.

**Evidence.** `node tests/m3a1.js` reached stockpile commission at tick 765 after three trips and filled all 24 slots. It checked the eight-slot cap on every worker tick, finite timber fallback, depletion and renewal of berries, and conservation for a restore at tick 500 with a delivery in flight. A corrupted staging count was rejected. Setup, carry counts, depletion, restore and commissioning were exercised through mocked observer controls.

**Facing and depth.** Four-direction facing follows the movement segment and persists at rest and in saves. Cargo rotates with the carrier, including with reduced motion. Structures and workers share a drawing order from projected ground positions and actual footprints, with labels drawn afterward. Render-order checks passed at normal zoom while running and paused. Rasterized paused fixtures confirmed a worker disappears behind the refinery, reappears at its edge and stays visible in front while the name label remains readable. The full browser UI was not checked live.

Frontier food starts with berries and a watered farm. Orchards and forestry add multi-item harvests, physical drops and replanting as follow-on Frontier work. Fishing is a separate slice. Agents can plan against early capability prerequisites in M3A. M6 adds formal cooperative research.

**M3A.2 completed.** The crew stages six boards for a future workshop. It checks carried food and stockpile supplies, then picks a reachable 2 × 1 workbench site once four wood and two stone are available. Construction materials move from the stockpile to site staging. The bench has separate eight-slot wood input and four-slot board output. One operator reserves two wood and three output slots per batch. Haulers reserve pickup stock and delivery space, and the stockpile saves room for the six boards. Discretionary work defers to food recovery. The observer shows the objective, food reserve, staged and committed materials, current blocker, operator and buffer claims. Frontier save schema 2 preserves these states and migrates schema 1 saves.

**Evidence.** `node tests/m3a2.js` verified two unattended starts. Fresh Frontier proposed at tick 1,384 with 12/24 slots filled and stored all six boards at tick 2,837. The recorded M3A.1 save loaded at tick 2,064 with 24/24 slots filled, proposed at tick 2,065, and stored six boards at tick 4,003. Both runs matched uninterrupted play after restores during construction, crafting, and board delivery. Tests checked the operator slot, carry and buffer capacity, material conservation, food gating, and rejection of damaged saves. The observer controls were exercised through a mocked browser harness. Existing regressions and both Relay Nine scenarios passed.

**M3A.3 completed.** A 150-sim-second food forecast combines carried portions, reachable berries, farm and stockpile food, expected crops and energy-based meal demand. With less than five portions of forecast margin and at most seven carried portions, the crew can pick a reachable 2 × 2 plot beside water and stage two wood and wild seed. Planting reserves the seed for the crop. Manual watering starts the 10,800-tick grow schedule. Harvesting yields six edible portions and restores one protected seed for replanting. Workers haul crops into reserved stockpile slots or into their own packs. The observer shows the build rationale, water access, crop schedule, quantities, and current blockers. The map renders planting, growing, ripe and harvested plots.

Workers continue useful reachable work during growth. Workshop preparation resumes when the food forecast has a safe margin, and eligible workers can survey raw materials once. Workers with no useful job show the harvest countdown or stockpile capacity blocker and reconsider as conditions change. Frontier schema 3 persists the farm cycle, seed, claims, closed tiles and surveys. Earlier Frontier saves load with the authored wild seed source and no prebuilt farm.

**Evidence.** `node tests/m3a3.js` verified three berry meals through the first grow cycle, workshop surveys resuming at tick 27,416, and harvests at ticks 37,479 and 49,392 without outside deliveries. A worker waiting for the crop later harvested it. The mid-growth restore matched uninterrupted play. Closing farm access held two wood in the carrier's pack and preserved claims across save/restore. Reopening let the crew finish the farm and harvest. Observer handlers covered the forecast, waiting text, map phases, protected seed and camera focus. Existing regressions and both Relay Nine scenarios passed.

**M3A.4 completed.** Frontier stockpiles now have distinct 2 × 2 footprints, loading entrances and 24-slot inventories. Worker claims identify the pile, and the inspector shows project rationale, staged and committed materials, exact stock, pickup reservations, incoming deliveries and free slots. The crew services existing plans and buffers, then looks for reachable capacity before expanding. It considers sites after the first harvest, keeps space for crops, and limits construction to one extra pile at a time. Expansion responds to ten simulated seconds of persistent pressure or substantial walking savings. Extra piles use one wood and three stone, so the legacy settlement can build with its one remaining wood. A route closure releases pickup claims still at their source. An interrupted delivery retains cargo and its destination claim until the route reopens. Frontier saves now use schema 4 and migrate schemas 1–3.

`node tests/m3a4.js` replayed both outcomes. The temporary crunch used the existing stockpile and workbench, storing six boards by tick 4,003. The unmodified full M3A.3 save at tick 49,905 loaded with all 24 units and two completed harvests. The crew proposed stockpile 2 at tick 50,506, commissioned it after two material trips at tick 51,326, and ran concurrent hauls at tick 51,327. It stored ore and clay there by tick 51,944 and completed the third harvest at tick 61,049. Duplicate reservations were rejected. A blocked delivery held three clay and delivered after reopening. Construction, hauling and blocked-route checkpoints resumed with identical state and preserved total goods. All existing test scripts and `node scenarios/relay-nine.js` passed. The browser-handler harness selected both footprints, checked the inspector and focused the selected entrance. Live Chrome verification remains open because the localhost preview timed out.

**M3A.4.1 completed.** New Colony offers generated Frontier version 2 and a separate fixed replay. Compact, Standard, and Expansive are 40 × 30, 64 × 44, and 88 × 60 playable tiles. Wood yields are 12, 42, or 72, and stone yields are 18, 56, or 96. Abundance changes finite yield per deposit while preserving deposit positions. The preview shows the exact starting map, including shoreline, camp, deposits and reachable totals. The crew starts near two clusters of each construction material and can reach separate reserves. Placement validation checks access with the planned stockpiles, farm, bench, charcoal pit, furnace and workshop footprints occupied. The workshop budget requires 16 wood and 21 stone, covering both stockpiles, farm, bench, six boards, one charcoal batch for two furnace batches, and the remaining structure bills. The default also supplies 14 clay and 18 ore. Low wood or stone shows the specific abundance to raise and blocks starting the draft.

Restart confirms the active settings and recreates the exact starting world. New Colony previews independent draft settings. Load and Export remain in the session panel, and Cancel or Escape preserves progress and the previous pause state. Generated saves store normalized settings and regenerate their initial map with the saved generator version. Earlier fixed Frontier and Relay Nine saves retain their paths.

`node tests/m3a41.js` validated 150 seed and size combinations. Four seeds played unattended through the first stockpile, six stored boards, and first harvest by ticks 37,687, 38,821, 38,152, and 38,428. Each passed save/load, restart parity, and mid-build replay. The observer harness verified reroll, totals and invalid settings, exact preview-to-launch identity, and Escape while running and paused. A real-browser layout check at normal and narrow widths remains open. Browser automation rejected the offline file URL and the separate localhost preview timed out in Chrome and the in-app browser.

**M3A.4.2 completed.** New Colony opens directly to Frontier map setup. Generator version 3 varies water position, shoreline shape and orientation, the camp, and the distribution of deposits at a fixed map size. It finds farm banks and dry building footprints from the terrain, spaces footprints with walking aisles, and checks that the crew can reach the loading points and deposits with the planned footprints occupied. The previous generator versions and fixed scenarios remain available through Load and Restart.

At a constant seed, the 0 / 50 / 100 slider checks produced 12 / 42 / 72 wood, 18 / 56 / 94 stone, 3 / 14 / 25 clay, 3 / 18 / 33 ore, and 2 / 8 / 14 forage portions. The minimum viable budget is 16 wood, 21 stone, 6 clay, 6 ore and 4 forage portions. Setup previews low yields and identifies each slider to raise. The exact displayed map is launched on confirmation.

`node tests/m3a42.js --capture` validated 150 seed and size combinations and captured [three same-size previews](frontier-seed-previews.svg) using the setup map renderer. Each pair among seeds 1, 197 and 9001 differs by at least 100 water tiles as well as camp, deposit and farm coordinates. Those three crews stored six boards and completed a first harvest by ticks 40,127, 38,364 and 40,989. Their saves round-tripped and restarting reproduced the initial maps. The browser-handler harness covered preview launch, slider totals, reroll, cancel, restart and load. Live dialog checks at normal and narrow widths remain open because the localhost Chrome preview timed out.

**Frontier abundance follow-up.** Generator version 4 uses separate, reachable gathering tiles for surplus above the midpoint, with counts shown beside the preview. Up to the midpoint, abundance changes the starting clusters' yield and the preview markers show that yield variation. At maximum, wood rises from 42 units across three sites to 72 across eight, and stone from 56 across three sites to 94 across ten. Old saves keep their original generator. The observer harness and `node tests/m3a42.js` cover the new preview and playable supply, and a 60-map sweep checked placement at maximum abundance.

**M3A.5 completed.** Generated Frontier can commission a 2 × 2 charcoal pit (4 stone and 2 clay) and a 2 × 2 furnace (6 stone and 4 clay). The crew prioritizes food, then makes one charcoal batch from three wood and smelts two batches using six ore and two charcoal to store four alloy for the future workshop. Routes and staged materials are physical. Each station reserves one operator and two output slots per batch. Both have eight input and four output slots, and the furnace has a separate four-slot fuel buffer. The observer shows construction bills, active carriers, reservations, fuel, output, operator, progress and blockers. Frontier save schema 5 preserves industrial cargo and paid-in work and migrates earlier saves while keeping their map settings.

`node tests/m3a5.js` stored four alloy on seed 1 at standard abundance by tick 45,183, seed 197 at the launch floor of 16 wood, 21 stone, 6 clay, 6 ore and 4 forage by tick 41,725, and seed 9001 at maximum abundance with extra gathering sites by tick 6,913. The first two runs harvested crops and maintained farm access. A closed charcoal loading route left six ore waiting for fuel at tick 6,005. Reopening it restored production. Mid-fuel and mid-batch saves replayed to identical state at tick 7,489. Closing storage access filled the four-slot output at tick 6,356. Reopening it let haulers store the alloy by tick 6,646, with save parity and material conservation. The offline-script browser harness exercised operator and fuel readouts, alloy storage, map labels and station focus. Live browser visuals were not exercised for this slice.

**Frontier patch controls.** Generator version 5 splits the old abundance control into frequency, size and richness for wood, stone, clay, ore and forage, with a 25–600% range and 100% defaults. Frequency adds separate patches per map area. Size grows connected groups of gathering sites around the same centers. Richness changes yield per site without moving sites. Starter deposits and renewable starter berries retain the protected supply. Additional forage sites are finite. The preview reports achieved patch counts, sites and reachable yields and explains when land, spacing or protected build space clips placement. Earlier generators keep their original layouts.

`node tests/frontier-patches.js --capture` checks all 15 controls one at a time at 25%, 100%, and 600% on seed 197, holding map size and the other settings fixed. It reconciles the preview with connected patches, site counts and reachable yields in the launched world. The [three captured presets](frontier-patch-previews.svg) use the same preview renderer at 88 × 60. Sparse small patches have 19 sites, few large rich patches have 131, and many large patches have 1,511. In the last preset, wood reached 16 of 27 requested patches and 302 gathering sites. The unattended crew stored four alloy by tick 6,802. Restart and save/load matched. The offline-script browser harness checked the resource picker, independent settings, limit notice, exact preview launch, Restart and Load. Real-browser keyboard interaction and layout at normal and narrow widths remain open.

**Frontier idle audit.** The usual Standard version 5 map, seed 197, was measured for 84,000 ticks (1,400 simulated seconds). Before the fix, the fourth alloy reached storage at tick 7,236. The generic "Stockpile full" label hid the completed production goal for 76,279–77,213 ticks per worker, with individual stretches as long as 24,595 ticks (409.9 simulated seconds). Workers reconsidered every tick. Their eventual wake-up was usually a foraging trip as food reserves dropped. A sparse replay with nine reachable forage portions exposed a separate stall. The old industry gate required ten berries or a first harvest, but the forecast had no reason to build a farm. The version 5 gate now accepts a safe forecast backed by two reachable forage portions per worker.

Completed crews now report **Current goal complete**, keep useful food jobs available, and stop speculative gathering and surveys. Generated crews survey one representative site per material. A free farm worker tends a crop before hauling surplus. A worker with adequate energy can clear finished alloy even when the crew is deferring new production for food. An unreachable operator approach releases its slot before starting; picked-up cargo stays with its carrier.

Re-run with `node scenarios/frontier-idle.js` for per-worker intervals, start/end ticks, reconsideration spans and counts, changes in job evidence, and wake-up jobs and triggers. Use `--summary` for per-worker totals, `--sparse` for the food-gate replay, or `--blocked-route` for a fixed Frontier crop with a temporarily closed entrance. In the normal replay after the fix, Morrow, Vesper, Iona and Kite recorded 756, 794, 20 and 624 ticks of full-storage waits and 603, 399, 580 and 240 ticks of reserved-workstation waits. Their long post-production stretches report the completed goal. The forced route replay recorded 120 blocked-route ticks per worker and about 48,000 harvest-wait ticks per worker over repeated grow cycles.

The recheck bound is one simulation tick (1/60 second) after an external blocker clears for an eligible worker already at rest, with a reachable job and no higher-priority claim. The next crop was claimed on its ripening tick, 36,944. Reopening its route at tick 37,063 produced a harvest claim at tick 37,064. Reopening stockpile access also let a worker claim furnace output on the next tick. Tests use `node tests/frontier-idle.js` and `node tests/m3a5.js`.

**M3A.6 completed.** After the first six boards and four alloy are available, generated Frontier reserves a reachable 3 × 2 workshop site and stages six boards, four stone and four fittings. It forecasts two fitting batches and two further alloy for the drive assembly, so the furnace makes six alloy total. Boards, fittings and replacement kits share the workbench's single operator and bounded buffers. The workshop has its own operator and makes a single drive assembly from two alloy and two fittings. Each output must be hauled to storage. The workshop plan also secures a renewable food reserve while keeping urgent food work first. An operator can request one spare hand-tool kit in the observer. This creates additional board and alloy demand after the drive, while workers keep their starting tools. The observer reports material availability, reservations, recipe progress and blockers. Save schema 6 preserves staged goods, hauled components and paid inputs. Earlier layouts keep their original resources, so an old depleted run can still run short of supplies for the expanded recipe chain.

`node tests/m3a6.js` completed unattended drives on sparse Compact seed 197 by tick 10,458 and Expansive seed 9001 by tick 11,414. They retained farm and loading routes, kept the protected seed through three harvests, and had consumed crops by ticks 43,703 and 45,281. Mid-construction and mid-drive checkpoints replayed exactly. An M3A.5 state migrated and continued identically, and a requested spare and its mid-craft save replayed to storage at tick 15,020. The drive operator took the slot within one tick of final delivery when eligible. In a food-pressure replay, idle workers chose food work at tick 9,814 and industry resumed to store the drive by tick 12,545. The offline script harness checked the workshop map label, staging readout, goal completion and spare request. Live browser visuals remain open.

`node scenarios/frontier-idle.js --summary` reached **Current goal complete** at tick 12,418 on the Standard seed 197 replay and continued through tick 84,000. The post-goal waits remained intentional, with crop work and food replenishment waking the crew. The existing crop and loading-route wake regressions still pass.

**M3B completed.** The Food Pressure crew proposes the upgrade after two low-growth windows with staging or shortage evidence. It defers discretionary work when the food forecast has a critical gap. Agents make the reusable bench tool, generator, cable and grow-light parts at a manual bench. The grow-light mount receives the kit and two brackets as physical deliveries. A four-slot generator buffer consumes hand-pressed briquettes made from a finite dry-biomass cache with slow regrowth. The installed cable route connects the generator to Hydroponics. The 150 W generator supplies the 90 W lamp during low-growth windows only. It uses delivered watt-ticks to debit burn energy, with 9,000 usable joules per briquette and zero standby draw. Full power gives 128% growth during the low window, with partial credit from 45 W and manual 6% growth below that threshold. The project and Plan observer expose the trigger, staging, fuel, runway, and disconnected, underpowered or fuel-starved states. The Colony session panel opens Food Pressure without changing the map-first New Colony flow.

`node scenarios/relay-power.js` compares ten cycles (1,510 simulated seconds) under the same seed and settings except for upgrade availability. The second pair applies the same depletion of unclaimed rations and worker fatigue at tick 28,800. Worker time includes walking and operating while assigned to meals, growing, ration hauling, biomass collection, briquette pressing and fuel hauling. Installation and its logistics are also reported separately.

| Run | Critical shortage seconds | Ending rations | Worker seconds on food, including fuel | Worker seconds including construction |
| --- | ---: | ---: | ---: | ---: |
| Normal, manual | 0 | 4 | 1,472.3 | 1,472.3 |
| Normal, powered | 0 | 2 | 1,277.7 | 1,471.1 |
| Ration shock, manual | 144.47 | 5 | 1,522.6 | 1,522.6 |
| Ration shock, powered | 5.45 | 5 | 1,312.5 | 1,505.9 |

`node tests/m3b.js` observed the proposal at tick 16,740, full connection at 27,292 and first power at 28,620. The powered comparison burned eight briquettes and delivered 65,520 J. Mid-install and mid-burn snapshots at ticks 22,390 and 30,120 replayed identically, and altered fuel or energy was rejected. Closing a cable tile stopped supply and draw. A 60 W input reduced growth and 30 W left it at the manual rate. Closing the manual bench kept the connected system from replenishing fuel. It exhausted at tick 43,440 and recovered through manual collection, pressing and hauling by tick 46,740 after reopening. The offline script harness exercised challenge launch, generator inventory, power and fuel readouts, and growth. Live browser visuals remain open.

**First continuous Frontier goal loop.** Storing the first drive assembly archives the workshop project and starts colony reassessment. Harvest and access events and stock thresholds trigger evaluation. A 120-tick fallback catches changes without an event. The crew compares reachable food or forage, current delivery capacity, a storage project, and routine upkeep. Low food takes priority. A delivery can take a different reachable stockpile only after reserving room for the entire cargo. Otherwise the worker holds the goods. Storage expansion requires live output waiting for capacity for 600 ticks, with no reserved withdrawal expected to make room, materials available, and a reachable site. Only one storage project can be committed at a time, with a 30-sim-second cooldown afterward. Food recovery has a 10-sim-second cooldown that urgent hunger can override. The observer shows the current choice, initial and latest evidence, alternatives, and recent outcomes. Frontier saves use schema 7 for the active goal and bounded decision history, and older saves retain their material and map state.

`node tests/frontier-continuity.js` branched three matched Standard seed 197 runs at the completed workshop, then let the crew respond unattended. A controlled food drawdown opened replenishment at tick 12,419 and closed it at 13,636. A physically accounted full stockpile stalled ripe crop output at tick 19,409. The crew considered existing storage for 600 ticks, proposed one new stockpile at 20,009, and delivered crops there before closing the goal at 20,770. A subsequent food constraint in that run recovered at tick 21,118. A branch of the expanded run closed a stockpile route during transit. The worker rerouted three crops at tick 32,222 and delivered them at 32,558. The stable run reached four harvests by tick 54,156, preserved its seed and kept one stockpile without speculative raw extraction. Active food, active construction, and rerouted cargo snapshots replayed identically. Import rechecked physical material accounting.

`node scenarios/frontier-idle.js --summary` reached the workshop milestone at tick 12,418 and ran through tick 84,000. Workers reported **Routine upkeep** through the long stable intervals, with actual blockers and follow-on work distinguished. The offline observer harness covers the current goal, alternatives, and completed workshop history. Live browser visuals remain open.

**First in-game observer HUD.** The map now sits below four clickable indicators for food runway, colony goals, assigned work and urgent blockers. A single inspector switches between Crew, Sites, Goals and Radio. The Colony session controls sit in the header alongside pause and speed. Frontier farm output and stockpile tables expose physical stock, pickup reservations, available units and incoming cargo. Farm links focus the carrier, destination or colony goal. Food Pressure retains its power and fuel details under Goals, with links to Hydroponics and staged generator inventory. The HUD reads existing simulation state.

The offline observer harness runs the continuous-goal crop backpressure fixture. It opens a six-crop farm buffer from the blocker, inspects the 24-of-24 stockpile, checks the bottleneck decision and completed workshop history, then follows a live cargo carrier through Plan to the receiving reservation. Navigation leaves the save identical. The harness also opens Food Pressure from Colony session and follows the goal indicator to the powered grow light, verifying 90 W supplied and requested, fuel runway, and Hydroponics growth. Desktop and narrow live-browser layout checks remain open. The isolated loopback preview timed out in desktop Chrome and the in-app browser.

### Follow-on M3 verification

Keep the [Frontier](systems/26-frontier-start.md) and [industrial progression](systems/25-industrial-progression.md) recipes aligned. The manual furnace burns charcoal directly. The first electrical generator uses briquettes made by hand from biomass. Treat these as distinct fuel routes with explicit compatibility. Schedule the first miner after the workshop and a reachable fuel supply, and verify its net benefit under sustained ore demand. Apples, fishing and renewable forestry remain follow-on content. Tune sustained food supply before making it a prerequisite for longer industrial play.

Live browser checks remain open for the newest Frontier flows. Verify offline New Colony, build and farm inspection, save/restore, and map readability at normal zoom before calling the Frontier loop complete. Pilot the [industrial sprites](systems/12-visuals.md#industrial-sprite-direction) with the stockpile and furnace at their real footprints.

After the Frontier loop is stable, prototype [player participation](systems/27-player-participation.md) through a radio request and a contribution the crew can accept and use. Expand partnership with the economy and district authorization. Keep resident play as a later option to evaluate.

The [observer interface spec](systems/20-observer.md) ties M0.3 diagnostics to an M1 depot and cargo inspector, M2 decision inspection, and deeper statistics as systems ship. Each new system should expose live status, location, blockers and useful history through the observer.

M2 includes a live plan diagram and linked peer-message timeline. Demonstrate a help request, a cross-agent commitment, and a replan after a route fails. See [live planning and communication](systems/20-observer.md#live-planning-and-communication).

Alongside M2.3, add the playable [food-pressure scenario](systems/24-challenges.md). Preserve the steady regression baseline. In M3, use recurring food pressure to motivate the grow light and measure whether the build improves reliability.

For M2.3, verify the existing one-operator behavior at starter production stations and show slot contention when it affects a plan. Track operator slots separately from loading access. See [production](systems/06-production.md).

Use [industrial progression](systems/25-industrial-progression.md) for the M3 manual-tool and fuel chain, starter generator and powered grow light. Add the first comparable manual and automated production routes in M4. Measure labor freed after fuel supply and hauling, and verify the crew can recover from a fuel outage.

**M2.1 completed.** The 60-sim-second forecast compares each worker's next unclaimed meal against free depot stock, dated haul commitments, and a reachable active crop batch. It estimates need from energy and working drain, and supply from current effort, four-way route length, and remaining work. These are planning estimates. Only collected and delivered portions become usable depot stock. Workers compare hauling, growing, and an emergency request. The planner checks available peers before requesting emergency aid for a critical gap. When a food route closes, the carrier can return the cargo to reserved space at Hydroponics or hold it until the route is usable.

The worker inspector shows recorded evidence, rejected alternatives, intent, and completion or supersession. Schema 6 saves the latest eight food decisions per worker and the return leg of a haul. Earlier saves start with empty decision history.

**Evidence.** Run `node tests/m21.js`. Reachable stock fed both hungry workers by tick 1,193. With no surplus, the crew grew and hauled food and fed both by tick 2,118. Closing the depot entrance after pickup superseded the haul at tick 179, moved the space reservation to Hydroponics, and preserved and returned all six rations across save/restore. A separate critical shortage produced a fulfilled emergency request. M0, M1.1, M1.2 and the inspector handler checks passed. On the new baseline, 44 circuits reached the depot in three simulated days and worker meals were 6/6/7/7. The 600-second auto/food/circuits runs stored 60/61/63 circuits. The M0 emergency fixture now starts at 30 energy so it reliably tests emergency behavior even with local planning.

**M2.2 completed.** A forecaster can ask a named peer to haul rations when that peer can arrive sooner. The peer checks active work, route reachability and energy before accepting. Acceptance reserves the source and destination through the existing haul ledger. A pending request expires after 60 ticks. Refusal, cancellation, completed delivery and cargo recovery have timestamped messages. A route closure cancels the original commitment, supersedes the requester’s plan and lets the carrier return or hold the rations under the existing rules. The requester can replan at the next decision. Schema 7 persists requests, plan and haul links, commitments and recent messages. The worker observer links to both parties and focuses the haul on the map.

**Evidence.** Run `node tests/m22.js`. Morrow asked Kite at tick 1, and the uninterrupted delivery completed at tick 195. Two peers competing for the same six rations produced one accepted commitment. Tests covered refusal for work, energy and route, an unanswered request expiring during movement, and cancellation releasing claims. With the route closed after pickup, all six rations survived save/restore and recovery. Morrow subsequently completed a replacement haul. The existing scenarios and regression checks passed, and the mocked observer handlers verified both worker links, the job link, and read-only inspection.

**M2.3 completed.** The optional worker Plan tab follows observations, alternatives, the chosen plan, steps and outcomes. Live and pinned decisions have a text mode and links to peer messages, both workers, the haul, and predecessor or replacement decisions. A slot-blocked grow alternative names the holder. The engine claims the single operator slot before debiting inputs. Haulers can use the station entrance while the operator works.

Choose **New Colony → Food Pressure** to play the challenge. The steady start remains the default. Food Pressure begins with four depot rations and targets eight during each preparation window. Hydroponics runs at 6% growth from simulated second 24 through the start of second 128 of each 151-second cycle. Forecasts price the low-growth interval into both proposed and already assigned crop batches. The pressure panel shows preparation, stock, growth and the measured outcome. A window counts as averted when early staging was needed to meet ration claims and no ticks with critical unmet demand or emergency deliveries occurred. Schema 8 saves the scenario and pressure counters. Generator and grow-light work remain in M3.

**Evidence.** Run `node tests/m23.js`. The crew staged six rations, made seven meal claims and averted the first shortage at tick 7,680. The otherwise identical control with early preparation disabled recorded 1,349 shortage ticks. Mid-window restore reproduced the result. Tests also covered station contention, loading beside an active operator, the M2.2 handoff and blocked-route cargo recovery, and the existing deterministic replays. The mocked observer checks verified scenario selection, the averted status, named slot holder, linked supersession and replacement, text mode and read-only history. The browser view was not checked live.

**M2.3.1 visual pass completed.** The refinery, depot, Hydroponics, crossing and workers use the [Relay Nine art sheet](relay-nine-art.md). World art, wear and grain are cached separately from operational lights, activity and screen-space labels. The selected route and carried item show the current delivery destination. Pickups, deliveries and returns emit tick-stamped transfer notices. The last transfer stays available in the worker inspector. Workers and stations can be selected from the map, and the map controls link to Inventory and Plan. Both offline starts and their saved configurations remain supported. Generator and grow-light mechanics stay in M3.

**Evidence.** Food Pressure captures show daylight at tick 1,320 (09:00) and night at tick 6,348 (22:00), with the map paused at normal zoom. Cargo, destinations, transfer notices, crossing, and practical work lights were inspected in both. A 480 px night capture and a 1.25× crop checked narrow and zoomed readability. The PNGs replay the game's Canvas drawing commands through an offline raster harness. Browser-handler tests exercised Food Pressure, map selection, Inventory, Plan, pickup and delivery at 4×, daylight/night, and frozen frames while paused. The full browser view and browser frame rate were not measured. All M0–M2 checks and both deterministic Relay Nine scenarios pass.

After M0.3, use [world setup](systems/21-world-setup.md) for restart and new-colony controls. In M4 add generated-map settings and preview. Keep the active seed and settings visible in the observer and attached to saves and scenario reports. Stage animation as described in the [visual spec](systems/12-visuals.md#animation-milestones).

**M0.3.1 session controls completed.** Restart recreates the initial colony with its active settings. New Colony starts with the active seed and offers an edit or reroll. Both dialogs freeze ticks and offer JSON export before replacement. Relay Nine is fixed terrain. The seed changes city window lighting and ore-yard decoration only. Schema 3 preserves and validates the terrain ID, generator version and seed. Schemas 1 and 2 use the original seed of 197. Scenario reports include the active configuration. Generated-map controls and previews remain scheduled for M4.

**Evidence.** The browser-handler harness verified both cancel paths, export before replacement, custom-seed restart parity, invalid seed rejection, and restore of a progressed colony with its saved configuration. The fixed-tick and save/restore regression tests and both Relay Nine scenarios passed. Native browser dialogs and clipboard were exercised through mocks.

World delivery follows the [biome and generation spec](systems/16-biomes.md). In M1, render and navigate the authored Relay Nine tile map. In M4, generate a neighboring district and test shared borders and reachability over multiple seeds. In M6, demonstrate an expansion across two biomes with distinct industrial tradeoffs. Each shipped biome includes its terrain art pack and transition checks.

Start M1 with [M1.1 building boundaries and station access](systems/02-world.md#m11--building-boundaries-and-station-access). Physical transfers will use the walkable entrances and loading points defined in this ticket.

**M1.1 completed.** The simulation and renderer use shared footprints, entrances, and canal terrain. Workers use four-way routes to station entrances. Route fields rebuild after closures. An unreachable job releases its claim on the next tick and refunds any input already deducted from the depot. The map shows selected-worker routes and distinguishes a blocked entrance from a disconnected route. Schema 4 stores closures and movement segments. Older saves snap workers to nearby walkable tile centers and revalidate existing jobs without debiting inputs again.

**Evidence.** Run `node tests/m11.js` for the refinery detour (five steps versus three through the footprint), canal bridge routing, closure and refund, reopening, and legacy migration. M0 regressions and both scenario replays pass with the new routes. The 600-second auto/food/circuits baselines are now 104/88/98 circuits, with eight meals per worker in all three. Earlier M0 figures below document the straight-line prototype. Rasterized isometric checks showed the detour ending on the entrance and the blocked-entrance highlight and tooltip. The local live browser preview timed out.

**M1.2 completed.** Station buffers and depot stock are location-specific. Workers reserve source stock and destination space as one claim, collect at the source entrance, carry up to six units, and unload at the destination entrance. Closing a route before pickup releases both reservations. After pickup the worker retains the cargo and destination reservation, and retries when navigation allows delivery again. Jobs claim only station-local inputs and retain enough buffer capacity for outputs or cancelled inputs. The inventory inspector shows stock, reservations, free quantities, incoming commitments and free space for each location. The selected worker shows owned reservations, carried cargo and the route or access issue. Schema 5 persists inventories, claims and cargo. Older shared stock migrates to the depot and existing work keeps its committed inputs.

**Evidence.** Run `node tests/m12.js`. With starter ore and alloy removed, the first circuit reached the depot at tick 1,735 after ordered ore, alloy and circuit handoffs. Competing workers could not double-reserve stock or capacity. A closure after pickup at tick 193 retained three ore through save/restore and delivered them at tick 534 after reopening. The three-day run finished with 47 circuits stored and 7/7/7/6 meals. M0, M1.1 and both scenario replays pass. The current 600-second auto/food/circuits tests finish with 63/66/70 circuits in depot storage. The mocked browser handlers verified reservation, incoming space and cargo display. The live retry was blocked because browser automation disallows the offline file URL.

For each new gameplay constraint, verify at least one discoverable, achievable remedy at the tier where it appears. Start with aisles and detours in M1. Introduce pedestrian-blocking belts in M4 with viable routing and staged crossings. See [factory access and crossings](systems/23-factory-access.md) for placement, overpasses, underground belts and recovery scenarios.

## Next ticket — split frontier.js into modules (decided 2026-11-25)

chef decided the tech direction on 2026-11-25. The full order is in `AGENTS.md` under "Tech direction". Stay on JavaScript. Split the code first, then TypeScript plus a bundler (a build step is now allowed), then PixiJS sprites when the visuals become the priority. Reconsider an engine only if the M4 performance check fails.

This ticket: split `frontier.js` (~250 KB) into one file per system. No behaviour change: every suite must pass with identical ticks. Simulation files must not touch the DOM or canvas. Until the bundler ticket, load the modules with plain `<script>` tags so double-clicking `index.html` still works. Update the tests' loaders and the file map in `AGENTS.md`.

**Done 2026-11-25.** 16 files under `frontier/`, loaded by `<script>` tags in `index.html` and by `frontier.js` for Node. All 23 suites exit 0 with output byte-identical to the pre-split code; method sources and seeded saves to tick 62,000 match. `tests/m01.js` checks the page script order. File list in `AGENTS.md`.

## Next ticket — first Frontier conveyor for M4

Frontier is the only colony. Colony Session offers New Colony, Restart, Load and Export. Relay Nine, Food Pressure, and the grow-light power chain have been removed from the runtime. Old Relay Nine saves are rejected. The observer HUD has shipped. Live desktop and narrow-width checks remain open.

The power bridge is in the runtime: charcoal fuel, a 100 W generator, tier-1 camp stakes, workshop load only while a batch runs, fuel exhaustion, and hand recovery. Numbers are in `frontier-power.md`. Node checks `tests/frontier-power.js`, `tests/m01.js`, `tests/frontier-continuity.js`, and `tests/frontier-patches.js` passed on 2026-11-19. The map was not opened in a browser.

The first conveyor is one fuel leg on that same grid. On seed 197 the furnace output never fills, and the generator is the haul that stalls: charcoal sits while the buffer is short. The crew keeps hauling that fuel by hand through the stockpile jam. After four farm harvests, and only once the drive is already stored, the two spare fittings become one inserter and one belt (1 fitting each, placed as a single bill of 2). On seed 197 that leg commissioned at tick 55273: inserter at 31,28, rollers at 32,28 then 32,27 then the generator entrance 32,26, all inside the live 5×5 stake square. It draws 20 W only while it is moving charcoal, and it holds cargo below 10 W. A free charcoal reached the belt in 31 ticks. Rollers stay walkable, so the crew still crosses them. A full generator buffer leaves the charcoal visible on the belt; cutting power stops the belt and hand hauling still starts. Save and reload kept the belt and inserter cargo. No second leg, splitter, lamp, or later pole tier. Node checks `tests/frontier-leg.js`, `tests/frontier-power.js`, `tests/m01.js`, and `tests/frontier-continuity.js` each exited 0 on 2026-11-19. The map was not opened in a browser.

Leave that fuel leg as the only automated delivery. Do not add a second belt until a later ticket names a new bottleneck.

## Next ticket — Frontier biome map generator

Generator versions 2 through 5 place a lake, a camp, and resource patches by seeded dice rolls and frequency, size, and richness sliders. Patches are not tied to a biome. Spec 16 already asks for elevation, drainage, wetness, and resources that belong to a biome. That generator is not in the runtime. This ticket adds it.

Generator version 6 is in the New Colony preview. The approved pitch is the placement rule. Versions 2 through 5 are unchanged, including seed 197. The fields are elevation, moisture, and industrial disturbance, sampled about 16 tiles across. Silt gardens (low and wet) hold clay, berries, and the farm bank. Timber verge (middle and wet) holds wood. Brine flats (dry ground, not the lake) hold stone. Foundry ruins (ruined middle ground) hold ore. On seed 197 the camp is at 29,22, with 42 deposits, and the starter ring covers at least 16 wood, 21 stone, 6 clay, 6 ore, and 4 berries. Frequency, size, and richness still cannot leave those biomes. The preview paints a biome on every tile. The same seed rebuilds the same map and deposit ids, and the save records generator version 6. Node checks `tests/frontier-biomes.js`, `tests/frontier-power.js`, `tests/frontier-leg.js`, `tests/m01.js`, `tests/frontier-continuity.js`, and `tests/frontier-patches.js` each exited 0 on 2026-11-19. The map was not opened in a browser.

## Next ticket — the charcoal pit runs alone

The user asked for the next ticket on 2026-11-19 and did not have one to name. This is it. Generator version 6 and the fuel belt stay as they are. No lamp. No longer pole. No splitter.

The hole in M4 is that every batch still needs a person standing at the station. The workshop’s only job is the one drive assembly, and that is already stored, so it is the wrong machine to automate. The named bottleneck is the charcoal pit: the fuel belt can move charcoal only after someone has stood there and made it.

Let the pit run one batch with nobody on it when wood is in, the output has room, a recipe is set, and the stake square is powered. A short wood belt is allowed for that feed. Charcoal still leaves on the existing fuel leg. If the generator buffer is full, the charcoal stays visible and the pit waits. If the draw falls under the pit’s floor, the batch pauses and a worker can still make charcoal by hand. Write the pit’s watts into `frontier-power.md` before the code uses them. Workshop 60 W plus the belt’s 20 W already uses most of the 100 W generator, so the pit must be the load that pauses first. Do not invent a second drive or a second furnace to keep the crew busy.

**Done.** On seed 197 the second camp stake covers the pit. With three wood in and the stake live, the batch runs with nobody on it, keeps its paid wood when the output is full or the draw falls under 30 W, and continues when that clears. Workshop 60 W and the belt’s 20 W stay ahead of the pit, so the pit is the load that waits. A worker still makes a batch by hand when the pit has no power. `node tests/frontier-pit.js`, `tests/frontier-biomes.js`, `tests/frontier-power.js`, `tests/frontier-leg.js`, `tests/m01.js`, `tests/frontier-continuity.js`, and `tests/frontier-patches.js` each exited 0. The map was not opened in a browser.

## Next ticket — wood yield after the pit

The user agreed on 2026-11-19 to keep going. This starts only after the pit ticket above is in and its tests pass. The pit is the consumer. A finished pit with a full timber patch is not a new goal.

Each deposit already stores `remaining`. One pit batch is 3 wood. When the wood node the crew is working has `remaining` below 3, and another wood node still has at least 3, the colony goal becomes that next node, the nearer one first. The crew gathers there. The observer states the tile and the remaining wood.

When no wood node inside Manhattan 18 of camp still has 3 wood, and a wood node outside that ring does, the goal becomes a proposal: name that farther node and wait. Do not place a second camp, a second pit, or a second belt for this ticket. Food still outranks this goal. Ore, stone, and clay use the same check later. They do not fire in this ticket.

**Done.** `reassessColony` treats the wood node a worker is cutting as short when `remaining` is below 3. The goal names the nearer stand that still has at least 3, inside Manhattan 18 of camp, and one worker gathers it. Colony goals states the tile and the remaining wood. A stand only outside that ring is named and the crew waits. Food and a blocked delivery still come first. No second camp, pit, or belt is placed for this goal. `node tests/frontier-yield.js` plus the pit suite exited 0. The map was not opened in a browser.

## Next ticket — splitter on the fuel belt

The user asked to keep going on 2026-11-19. The fuel leg already carries charcoal from the pit to the generator. The furnace is the second consumer on the same line and still needs a hand haul. This ticket adds one diverter plate on the existing belt so charcoal also reaches the furnace.

The splitter is a plate on the existing belt, not a new belt. It costs no fittings: it is a divert point on the rollers the leg already paid for. The crew places it only after the pit is covered by a live stake and has run at least one batch, so the belt has charcoal to divert. Its watts are 5 W, with a floor of 0 W, so it is the last load to draw. It takes charcoal off the belt at its tile and drops it into the furnace buffer, and leaves the rest to travel on to the generator. It draws only while the furnace has room and the belt is carrying charcoal. A commissioned splitter also raises the charcoal pit's batch target so the belt keeps being fed.

**Done.** `chooseSplitterWork` proposes a diverter plate on the fuel leg once the pit is covered and has run a batch. `advanceSplitter` moves one charcoal from the belt tile into the furnace buffer when the splitter has power and the furnace has room. `splitterPowerDemand` draws 5 W only when the furnace is short and the belt carries charcoal. `legCanPull` keeps the belt moving while a commissioned splitter needs charcoal for the furnace. A commissioned splitter adds four batches to the pit target. Save schema keeps the splitter tile, status, work, divert work and diverted count. `node tests/frontier-splitter.js` commissioned the splitter at tick 60621 and diverted one charcoal to the furnace; `node tests/frontier-leg.js`, `tests/frontier-power.js`, `tests/frontier-pit.js`, `tests/m01.js`, `tests/frontier-continuity.js` and `tests/m3a6.js` each exited 0. The map was not opened in a browser. No second belt.

## Next ticket — turning buildings to fit the site

The user asked on 2026-11-19 to let the crew turn a building when the south-facing spot does not fit. A building's footprint is its width by depth in tiles. Facing south keeps that rectangle as-is. Facing west or east turns it a quarter turn, so a 3 by 2 workshop covers 2 by 3 tiles. Facing north turns it half way. The entrance always sits on the edge the building faces.

Turning is a fallback, not a preference. The crew still tries south first across every candidate tile and only turns a building when no south-facing site works. That keeps every earlier layout and timing unchanged. A save records each site's facing as 0 to 3 for south, west, north, east. An older save without a facing loads as south.

**Done.** `FRONTIER_ORIENTATIONS` names the four facings. `frontierFootprint` and `frontierEntrance` return the tiles and the entrance for a facing. `chooseFootprint` tries south first and falls back to west, north and east. Every site records its facing when built, and `fromSave` fills south into older saves. The art builds each structure in its own frame, so a turned building draws its walls, detail and entrance on its own tiles. `node tests/frontier-rotation.js` checks the facing maths, the south fallback, and the save round trip. `node tests/frontier-rotation-art.js` runs the drawing code headlessly and checks each facing paints the same footprint and screen area. All 22 suites exited 0. The map was not opened in a browser.

**Visual bug fixed.** The first in-game look showed the stockpile's ground pad and its plank lines offset from its tiles, so blocks spilled past the square. The frame's rectangle helper measured whole tiles instead of the local rectangle, so any sub-tile rectangle came back one tile big and its lines started a tile early. It now maps the rectangle's two opposite corners straight through the frame. A turned frame also swaps which world axis each local axis runs along, so a 3 by 2 workshop really does cover 2 by 3 tiles. `tests/frontier-rotation-art.js` now checks that a full-footprint rectangle equals the frame's own box for all four footprint sizes and all four facings, and that sub-tile rectangles keep their exact size and stay inside the footprint. That check failed against the old code and passes now.

**Doors followed the turn.** The entrance pad was drawn at one fixed corner, so on west, north and east it sat away from the doorway. Each structure now asks its frame for the footprint tile next to its entrance and draws the pad there. The farm, generator, stockpile, workbench, machine and workshop all draw their ground plate, pad and detail in their own frame, and their depth-sort bounds come from the frame's footprint box. `tests/frontier-rotation-art.js` checks that the pad sits on the tile next to the doorway for all four facings. A headless draw of the farm, generator and machine in each facing paints inside its footprint.

**Two more visual bugs fixed.** A camp stake standing in front of a workshop's corner used to draw on the workshop's roof, because structures sorted by one depth value for the whole rectangle. A 1 by 1 in front of a 3 by 2 corner could sort at or behind the building. Structures now sort by the front edge each shares with the other's screen column, so a stake in front draws in front and a stake behind stays behind. Labels also anchored on each structure's first tile, so a 3 by 2 workshop's label sat a tile and a half off its building and crowded its neighbours. Labels now hang over the structure's centre. `tests/frontier-rotation-art.js` checks both against the real comparator and the real centre maths, and both checks fail against the old code.

**Render harness.** `tests/frontier-render.js` runs the real object layer and label layer against a recording canvas. It builds a colony to a commissioned workshop with stakes, checks that a stake in front of a workshop sorts after it and that the drawing uses that comparator, and checks every structure label hangs over its own footprint rather than its top-left corner. It is a headless harness, not a live browser check. The live desktop and narrow-width browser checks remain open.

**Labels now sit on their own roof.** A badge hangs above its anchor, so an anchor set below a building's roof floated the label over the building behind it. In the screenshot the Generator label sat on the camp stake and the Workshop label on the charcoal pit. Each label height now matches its structure's roof: the pit and furnace differ because the furnace stack is taller, and the workshop sits high enough to clear the pit beside it. `tests/frontier-render.js` reads the label heights back from the drawing code and checks each badge clears its own roof, does not cover a neighbouring structure, and still hangs over its own footprint.

## Audit — second live browser pass (2026-11-20, long build session)

Continued the browser audit and fixed five more defects. All 23 suites pass after each change.

**The colony stalled after the drive.** With the workshop built and its drive stored, `decide()` ended every search at `if (this.workshop) { … return; }`, and the growth goal was a label with no work behind it that never closed. The node idle report measured it: 58,000–61,000 ticks per worker in `follow-on-goal`. In the browser all four workers read "Raise food output" while the HUD said 0/4 assigned. The growth goal now only opens when it has work to stand behind (a station short of its target, or a ripe crop), closes as soon as the line is satisfied, and then rests for `AMBITION_REST` (1,200 ticks) so it cannot churn; a starved goal gives up after `AMBITION_PATIENCE_TICKS`. A built workshop no longer ends the work search, so the crew keeps hauling crops and fittings and gathers food when needed. Verified live past the old stall point: harvests continued 4 → 5 with the crew picking up work as it appeared.

**Labels ballooned on a narrow window.** `mapLabelScale` divided the 1120 px backing store by the CSS display width, so at 465 px every map label drew 2.4× and crowded the title and each other. It now follows the camera zoom, capped at 1.6.

**The HUD contradicted the crew rows.** The header said "0/4 workers assigned" while every row showed a task, and "waiting on the colony goal" while every row said "Routine upkeep" (the decision is always set, so an open *active* goal is the real test). It now reads "N/M workers on a job", "waiting on the colony goal" or "on routine upkeep" to match.

**Power read backwards.** The header showed "100/0 W"; it now reads "100 W of 0 W needed", matching the generator panel.

**`rawSpace` threw on a stockpile with no inventory.** A pile that is still being supplied has no `inventory`, and reading it stopped the whole tick. It now returns 0 room.

**A conservation hole in the pit target, found and reverted.** Attempting to buy extra alloy batches for the growth goal exposed that the pit target was half the alloy batches while each furnace batch burns one charcoal. Widening the pit target fixed the balance but changed every established timing (seven suites failed), so production targets were restored unchanged and the growth goal was solved without touching them. `tests/frontier-leg.js` and `tests/m3a5.js` pass on the original maths.

**Tests updated to the new behaviour.** `tests/m01.js`, `tests/frontier-continuity.js` and `tests/frontier-idle.js` asserted the crew was always on a growth goal and that its history began with the workshop. They now accept either a growth goal or honest upkeep, and check that the workshop entry is still recorded.

**Operator request verified live.** In the Workshop site panel, Request spare hand-tool kit sends once, sets `spareRequested`, disables the button, and a second click changes nothing — spec 04's "duplicated clicks cannot deliver twice". The button lives in the Workshop site view, so it is only reachable after opening that location, which is correct but easy to miss.

**Keyboard and radio verified live.** The map canvas takes focus (`tabindex="0"`), pans with the arrow keys, zooms with `+`/`-`, and returns home with Home, checked with real trusted key presses. Every visible control has an accessible name and a tab stop (32 controls, none unlabelled). The Radio feed used to fill with 35 copies of one line, because `say()` pushed every message and nothing deduplicated. Consecutive identical lines now merge with a `×N` count, each entry records its tick and shows the day, and the feed refreshes when the count changes (it used to only rebuild when the top message changed).

**Live Sites pane verified for every location.** In the browser, each of the nine locations (farm, stockpile, workbench, charcoal pit, furnace, workshop, generator, camp stake, resource nodes) was selected through the Location picker and rendered its panel with zero console errors. Each Locate button moves the camera to that site. Locating a camp stake needed a tile fallback, because a stake sits on one tile rather than having a footprint entrance.

## Audit — live browser pass (2026-11-20)

Ran the game in a real browser (local static server) as a player for the first time: start a colony, let it run to ~12k ticks, reload, resume. All 23 node suites pass. Four defects found and fixed; each was invisible to the node tests because they exercise the drawing and save code headlessly.

**A run no longer dies with the tab.** The page used to build a fresh seed-197 colony on every load and keep nothing, so closing or reloading lost the run. The colony now saves to browser storage every five seconds and on page hide, and resumes on the next load with the camp framed by the camera. The Colony session menu gains Resume saved and Clear saved. `Colony.fromSave` takes the saved JSON text, not a parsed object: passing an object threw "not valid JSON" and the resume returned null.

**The autosave never fired at first.** `frame(now)` is handed a page-load timestamp while the save timer stored a wall-clock time, so the difference was always negative. Both sides now use `Date.now()`.

**Pacing belongs to the run.** The day length, batch duration and urgency dropdowns wrote private fields on the colony that no save carried. A new `setPace()` writes them into `configuration.pace`, so an exported save, a resumed run and the Active settings string all show the same pace, and the dropdowns are set from the colony when it loads.

**Crew rows no longer collide.** A fixed 110px progress bar sharing the 1fr job column wrapped onto its own line and drew over the next worker. The bar now sits in a `.bar` block under the job name at the full column width.

**A camp stake sorts by its post.** The stake's depth box was its whole tile, so a stake standing on the near edge of a stockpile or workshop floor could sort behind the building and disappear. Its box is now the post on the far half of the tile.

Test harness: the `m01` stub's `innerHTML` setter now keeps the visible text, the way a browser does, so a check can read the crew cell after the game writes it as HTML.

Not checked: narrow widths and the Sites, Goals and Radio tabs were only read, not driven, in this pass.

## Observer HUD implementation notes

Before M4, consolidate the in-game observer around the live map using [observer UI](systems/20-observer.md), [visual direction](systems/12-visuals.md), and [continuous colony goals](systems/28-continuous-colony.md). Use existing simulation data. Show food runway, colony goal, active work, and urgent blockers. Link each overview item to a map entity and a contextual inspector. Preserve exact inventory and reservation counts, worker Plan and peer messages, Colony goals and Goal history, and Food Pressure power details. Keep camera and simulation controls and Colony Session easy to find.

Start with index.html, world.js and world.css. Frontier rules and save state are in frontier.js. simulation.js only launches Frontier and steps the frame clock. Keep the offline script entry point and existing Frontier save and generator compatibility. Leave new mechanics for M4. The sprite pilot remains open in the visual spec.

Verify the drill-down from Frontier crop backpressure to the farm, carrier or stockpile, and goal rationale. Verify the Fuel and Power view in Food Pressure. Test map selection, keyboard navigation and normal and narrow browser layouts. Existing live browser checks for Frontier setup and visuals remain open until exercised in a real browser. Use the mocked harness for regression coverage and label it as such.

Useful checks from the workspace root:

- `node tests/frontier-continuity.js` — post-workshop goals and recovery.
- `node scenarios/frontier-idle.js --summary` — per-worker waits and wake reasons.
- `node tests/frontier-patches.js` — generated patch controls and compatibility.
- `node tests/m01.js` — offline browser-handler harness.

## Automation and expansion progression

The first [continuous colony goals](systems/28-continuous-colony.md) pass is implemented in Frontier with food and logistics responses. Add fuel, maintenance, population and district goals with their corresponding systems. Completing a project prompts reassessment of current needs and opportunities.

Track [population and housing](systems/22-population.md) alongside construction and expansion. Add housing capacity after M3, then implement household growth once survival and construction are stable. Use M6 to test whether a second district can support its residents as well as its production. Record food, space and care constraints in the observer.

Keep the early factory manual so agents have a reason to invest in equipment. M4 adds the first [automated production cell](systems/17-automation.md), including powered belts, inserters, and a complete input/output path. M6 prepares agents to [survey and commission an outpost](systems/19-expansion.md) with starter transport and reserve supplies. I2 adds [fueled and electrified vehicles, canal freight, and robots](systems/18-transport-and-robotics.md). Gate each capability behind working recipes, infrastructure and logistics so unlocks create substantial build projects.

For the automation scenario, run a manually fed cell, measure hauling hours, build an automated version, and compare sustained throughput and labor freed. For expansion, demonstrate a second biome supplying a material used at home, then interrupt that route and measure how both districts recover.

## Industrial content beyond the starter milestones

M3 implements the [grow-light bill of materials](systems/14-industrial-content.md) as the first end-to-end build. Record the component jobs, delivery, installation and powered benefit in the completion evidence. Use the same contracts to build toward the proposed full-game catalog.

| ID | Status | Depends on | Scope and completion evidence |
| --- | --- | --- | --- |
| I1 | Planned | M3–M4 | Extend the [resource economy](systems/13-resources.md) into process industry. Demonstrate finite sources, fluid capacity, alternate routes, and a co-product blockage the crew can diagnose and resolve. |
| I2 | Planned | I1, M5–M6 | Extend [factory control](systems/15-factory-control.md) into district freight, sensor controls and repeatable builds. Demonstrate a multi-district network with a real freight bottleneck and an independently viable recovery route. |
| I3 | Planned | I2, M6 | Deliver advanced fabrication and deepen the catalog. Demonstrate at least two viable district-scale industrial strategies, with distinct tradeoffs and repeatable late-game demand. Track content counts alongside scenario coverage. |

## Scenario suite

- **Relay Nine baseline** runs four workers across mining, refining, circuits and rations. Record durations, output, meals and idle causes.
- **Food collapse** begins with zero edible stock and a temporary farm interruption. Watch critical needs, rerouting, requests and recovery.
- **Blocked line** fills press output and then frees storage. Measure upstream slowdown and recovery.
- **Interrupted build** cancels a partly supplied project and reloads mid-haul. Account for every material unit.
- **Brownout** creates competing load and checks priority, minimum service and restart.
- **Partial trade** matches one order against multiple counterparties and expires remaining quantities.
- **Science bottleneck** removes one input or contributor and checks that progress resumes when restored.
- **Long run** runs seeded workloads for at least 30 sim days. Track stalled jobs, unmet needs, inventory growth, queue sizes, step cost and memory. Establish a measured hardware budget before increasing population.

## M0 implementation

The header build version in the root `index.html` identifies the latest completed roadmap ticket. Update it when a ticket ships, for example from M0.1 to M0.2.

**M0.1 completed.** The engine advances one 60 Hz tick per step and derives time from its tick count. Operator commands target the next tick by default. Commands at that tick run before worker updates in submission order. Ration delivery applies only to the active request it was queued against. Worker updates retain their existing order, recipes, and energy rates.

The browser draws in `requestAnimationFrame` and accumulates ticks at 1x, 2x, or 4x. Pause freezes ticks and defers queued commands until resume. Resuming or changing speed starts measuring elapsed time from the next frame. Hiding the tab clears fractional carry and suspends stepping until visible. A long visible frame runs at most 30 ticks, drops excess whole-tick debt, and shows Simulation slowed. Direct `file://` launch still loads the same local scripts in the same order.

**Evidence.** Run `node tests/m01.js`. Two frame schedules reached identical colony state at tick 722 with the same shortage and commands. Duplicate delivery commands produced one shipment. The 600-second baseline reproduced 96, 98, and 103 circuits for auto, food, and circuits priorities, with eight meals per worker in all three runs. The headless browser-handler harness exercised pause/resume, speed, queued radio and delivery, catch-up status, and hidden-tab resume. Live Chrome verification was blocked because the computer-use tool could not verify the local page URL.

**M0.2 completed.** The Colony save panel exports and imports local JSON with schema and content version 1. Saves retain the tick, worker positions and energy, practice and meals, active jobs and remaining work, depot stock, radio history, operator priority, ration request and cooldown, and queued commands with their sequence counter. The prototype has no gameplay RNG. Static sites and recipes come from the matching content version. Import validates a fresh colony before swapping it in, and resets browser frame timing. Pause, speed, and camera are session controls.

**Evidence.** `node tests/m02.js` exported at tick 180 during active work with a pending ration shipment and priority change. Original and restored runs produced identical JSON at tick 1200 after applying the same additional command. Malformed JSON, unsupported versions, invalid inventory and jobs, and corrupt command records were rejected. `node tests/m01.js` also exercised the browser handlers with a mocked DOM and Canvas, including export contents, invalid import leaving the live colony intact, successful replacement, and pause and speed after restore. Manual browser verification was not performed for M0.2.

**M0.3 completed.** Run `node scenarios/relay-nine.js` for two JSON reports. Both fixtures run to tick 36,000 (600 simulated seconds). The shortage starts with zero rations and all four workers at 45 energy. Hydroponics stays available under the existing rules. The request appears at tick 1. Eight rations arrive at tick 180, and a second delivery command at that tick is rejected because the request has already been fulfilled.

| Scenario | Produced (ore / alloy / circuits / rations) | Consumed (same order) | Ending stock (same order) | Meals per worker |
| --- | --- | --- | --- | --- |
| Baseline | 360 / 238 / 96 / 36 | 360 / 194 / 0 / 32 | 3 / 46 / 96 / 7 | 8 |
| Ration shortage | 348 / 228 / 99 / 36 | 345 / 200 / 0 / 36 | 6 / 30 / 99 / 8 | 9 |

**Evidence.** Each report matched a repeat run and a run restored during active work (tick 18,000 for baseline and tick 120 for shortage). The shortage checkpoint retained the active request, prior outcomes, and pending delivery commands. Every item reconciled as starting stock plus produced and delivered minus consumed. The command also checks legacy migration and bounded event history. The M0.1 and M0.2 regression checks passed.

**Observer data.** `Colony.getDiagnostics()` returns a detached snapshot with tick units, item counters, worker completions, per-worker idle ticks, command outcome totals, and the latest 128 typed command/request events. Event IDs increase within a run. Inputs count as consumed when a job takes them from the depot, including in-progress jobs. Deliveries are tracked separately from production. Idle reasons count only ticks where a worker could take no job, so a ration request can occur without ration-related idle time. Schema 2 saves carry the counters and history. Schema 1 saves load with diagnostic coverage starting at the restored tick, while meals and completed jobs retain lifetime totals.

## AGENTS.md "Current state" log, moved 2026-11-26

These per-ticket notes used to sit in AGENTS.md. History only: grep, do not read whole. Current state now lives in `docs/context/`.

### Current state — 2026-11-26 (M5 ticket 5: spare hands make goods to sell)

- **Ticket 5 built (`frontier/market.js`, targets in `frontier/industry.js`).** Once the drive is stored, while the crew has spare hands (nothing urgent or blocked, food margin at least 5, no goal open except a growth target or trade) and the wood and ore left in reach after what is owed are at least `GOODS_FLOOR` (6 wood, 3 ore), goods open (`updateTradeGoods`, run with each goal reassessment). The bench and furnace (and the pit, for the furnace's charcoal) then run extra batches (`goodsBatches`) until storage holds `TRADE_STOCK` (6 boards, 4 alloy, the caravan's bid sizes) above the trade reserves. Boards need wood; alloy needs ore and wood for its charcoal. The first time goods open the camp says so on the radio; the Market summary says "Spare hands are making boards and alloy to sell." and the routine-work choice names it. `boardBatchTarget(goods)` / `industryBatchTarget(kind, goods)` take `false` to leave goods out; `kitBatches` now shares `boardsMade`, `alloyMade` and `fuelMade`.
- **The crew now trades in normal play.** The trade goal (post and orders) ranks above an open growth target, which steps aside ("Set aside: there are goods to sell to the caravan first."). A district still staging steps aside when buying from the caravan covers the shortfall, and pauses when nothing in storage or reach pays the rest of its kit (it used to hold the crew forever once wood ran out).
- **Measured, 200,000 ticks.** v5 seed 197: goods open at the drive (13,702), post built 26,063, first sale 31,634 (6 boards and 2 alloy for 36 credits, then 2 boards for 8), goods close by about 60,000 as deposits run low, and the credits buy wood and ore from 104,615. Crew 6 (8 on main: the goods use deposits the camp later lacks). v7 seed 197 (page default): goods open 20,945 but wood runs out after one board batch; post 32,020, one board sold for 4 credits, crew 8. v6 seed 4242: too little wood at the drive, nothing to sell, crew 8.
- **Settings.** A colony configured with `tradeGoods: false` never makes goods (saved with the configuration). Older suites that pin play on v5 seed 197 use it: `m01` (two colonies), `m3a6`, `frontier-brownout`, `-continuity`, `-district`, `-district-open`, `-fuel-line`, `-growth-why`, `-pressure-goal`, `-space`, `-trade-goal`, `-trade-post`.
- Save: `market.goods` (`open` {Boards, Alloy} booleans, `batches` {bench, furnace, charcoal} counts; older saves load closed with 0). A batch counts as goods when it starts while the target without goods would not have run it (`countGoodsBatch`); the bench and industry batch caps add those counts. Schema version unchanged.
- Tests: new `tests/frontier-trade-goods.js` (~25 s). Updated: `m01` (Market summary goods line). 46 suites.

**Next.** M5 tickets 1 to 5 are done. On the page default map (v7 197) wood, not ore, limits goods: about 17 ore sits unused because charcoal needs wood. Letting the crew clear land for goods wood, or burning less wood per charcoal, would make the caravan matter there; that needs a ticket from chef.

Earlier, idle labels (no second machines yet):

- **Checked: single machine slots are not the bottleneck.** Sampled every second from tick 100,000 to 200,000 on v7 197, v7 9001 and v6 4242 with 8 workers: about half the crew had no job, but in those moments the bench, pit and furnace were free and at their batch target 80-90% of the time, and busy with work still queued under 5%. The workshop was busy about half the time on replacement kits, and kits kept up. The crew is idle for want of demand, so a second furnace or pit would sit empty. chef chose (2026-11-26) to fix the label now and leave second machines until M5 trade adds demand.
- **Built: honest idle labels** (`waitStatus`, `frontier/goals.js`). An idle worker names a held slot ("X holds the operator slot") only when `slotQueued(holder)` says that station has more work queued than the batch on it. `stationsAtTarget()` is true when every commissioned bench, pit and furnace met its target and no kit is owed; then routine upkeep and an open ambition goal append `STATIONS_AT_TARGET` ("Every station has made what it was asked for."). On v7 197 ticks 100,000-200,000 the held-slot label fell from ~1,700 idle samples to ~150. No rule change: only labels.
- **Seen, not changed:** the ambition goal closes only when no worker has any job, which a crew of 8 never reaches, so "Raise alloy output." stays open for good. Closing it when no worker is on a pit or furnace job cut idle from 51% to 44% on v7 197 (the met target raises the spare-kit floor, so more kits are made), but broke `frontier-brownout`, `frontier-fuel-line`, `frontier-settlers`, and `frontier-pressure-goal` (a save refused with "fabrication batch"). Worth its own ticket.
- Tests: new `tests/frontier-idle-label.js` (~7 s). 45 suites.

Earlier, M5 ticket 4 (failed shipments; M5 gate):

- **Ticket 4 built (`frontier/market.js`).** A shipment fails, visibly, for one of three causes (`SHIPMENT_FAILURES`): `route`, a load waiting for a carrier has no route between the depot (sales) or any pile (purchases) and the post, checked every 60 ticks only while a load waits (`checkShipmentRoutes`); `stock`, the crate no longer holds a sale's goods when its carrier comes (`pickupShipment`); `caravan`, the caravan breaks camp before the load is handed over. The caravan now waits at most `CARAVAN_GRACE` (0.5 sim day) past its time for loads still owed to it, and the operator can send it off at once (`caravanLeave()`).
- **Recovery (`failShipment`).** A sale still at the depot goes back from the crate to storage (`uncrate`, shared with order release); a sale on the road is carried back to the emptiest pile by its carrier (new job `trade-return`, an `INTO_PILE` purpose); a purchase not yet picked up returns its escrowed credits. A purchase already picked up is the colony's and is hauled in as usual. Each failed shipment keeps `cause`, `reason`, `recovery` and `recoveredBy` ("Camp" or the carrier), a `shipment-failed` event and a radio line; its fill ends `failed`. The Market section lists the last three failures with reason and recovery; the trade goal's outcome names failed loads.
- **M5 gate met** (`tests/frontier-trade-failures.js`): a 12-ore buy fills 9, the remainder is cancelled and its 15 credits return, the 9 ore settle with escrow at 0; a closed road, a caravan leaving with a board on the road or a load at the post, and missing stock each fail visibly with the recovery named.
- **Normal play unchanged** (nothing trades on the standard seeds yet).
- Save: failed shipments in `shipped` (cause, reason matching the cause, recovery, recoveredBy from the roster or "Camp"); fill status `failed`, and `failed: true` on a fill still shipping; `trade-return` jobs; event `shipment-failed` (worker optional). Schema version unchanged.
- Tests: new `tests/frontier-trade-failures.js` (~6 s). 44 suites.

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
- **M5 started.** Plan approved by chef 2026-11-26 (all three recommendations): https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx . A visiting caravan is the counterparty; the crew trades on its own within a budget and the operator can cancel any colony order; the colony starts with 0 credits. Four tickets: market rules (this one), trade post and caravan, the crew trades for a reason, failure paths.
- **Ticket 1 built: `frontier/market.js` (loaded last).** `colony.market` holds the treasury, escrowed credits, `earned` and `spent` (always `treasury + escrow === earned - spent`), the open orders, the last 24 closed orders (`done`) and fills, the trade crate (items set aside for colony sell orders), `received` (bought items waiting to be hauled in, ticket 2) and cumulative `imported` / `exported`. `placeOrder({ owner, side, item, quantity, price, minFill, expires, why })` escrows on placement (a colony sell sets the items aside from storage, a colony buy moves `quantity x price` from the treasury), matches the other side's open orders by best price then oldest at the resting order's price with minimum fills, and settles each fill at once (delivery is at the depot until ticket 2). `cancelOrder(id)` and expiry (`advanceMarket()`, every tick, nothing while the book is empty) release what is left. Tradeable: wood, stone, ore, boards, alloy, tool kits (`MARKET_ITEMS`).
- **Nothing places orders yet** (the caravan arrives in ticket 2), so play is unchanged: v5 197, v6 4242 and v7 197 to 84,000 ticks give saves identical to `main` apart from the new `market` block.
- Observer: a Market section in the Goals pane (hidden until the colony has traded or holds an order) shows the treasury, escrow, earned and spent, the open orders with a Cancel order button on colony orders, and recent trades (`refreshMarket` in `world.js`).
- Save: top-level `market` (older saves load with an empty one), checked for the treasury identity, order fields, ids, open-order expiry, and escrow matching the open colony orders. The material, board, alloy and tool-kit accounting adds `marketHeld(item)` (crate + received + exported - imported). New events `order-placed`, `order-filled`, `order-cancelled`, `order-expired` (no worker). Schema version unchanged.
- Tests: new `tests/frontier-market.js` (~5 s), including the M5 gate's first half (a partial fill settles once; the cancelled remainder returns every item; an expired buy returns its credits). Updated: `m01` (Market section and Cancel button). 39 suites.

Earlier, growth choices explained:

- **Pitch step 4 built: the observer shows why each growth choice was made.** chef said "continue" after the M4 performance check. When a goal opens, `reassessColony()` (`frontier/goals.js`, inside `setDecision`) stores the reason it opened with as `why` on the goal, and for a growth goal (`GROWTH_GOALS` in `constants.js`: ambition, wood-yield, pressure, space, district) also `basis`, a one-line summary of wood, ore and power from the pressure ledger (`growthBasis()`, e.g. "Wood 5 owed, 0 on hand, 49 in reach (needs gathering). Ore 3 owed, ... Power no load, 1 charcoal held."). Both go into the goal history when it closes.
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

- **The page now opens on generator version 7, seed 197** (`FRONTIER_GENERATOR_VERSION` in `world.js`, and `frontierLaunch()` in `simulation.js`, which `new Colony()` uses with no arguments). chef asked to keep building after the v7 and ground-art tickets; this was the roadmap's next map ticket.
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

- **New Colony now builds maps with generator version 7** (`frontier/terrain.js`), chosen by chef 2026-11-25 because v5 and v6 spawned things in visible patterns. Causes found: v5 and v6 put every field patch centre on one 8-tile grid; every patch grew by the same fixed-order flood, so all were the same T or line of 3–4 sites; v6 biomes were one octave of value noise on a 16-tile lattice (blocky blobs, staircase edges); the camp was always near the centre; the v5 lake is one oval.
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
- **`TOOL_WEAR_USES` is now 3 (chef chose this, 2026-11-25).** At 6, making a kit wore out less than one more set, so demand faded by about tick 32,000 even with the floors. At 3 the chain keeps going until the deposits in reach run dry.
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

## Pickup log archive (moved 2026-11-27)

Pickups moved out of `docs/aftervolt/README.md` to keep the handoff short. Text unchanged, newest first. Grep by ticket name.

## Pickup — 2026-11-27 (pixi-belts)

Renderer R4 done (display only). Belt items slide between tiles in both renderers: `beltItemPoints` and `fuelLegDrains` in the new `belt-art.js` (Look 2 B4's sliding; rollers and the inserter arm are left). Pixi bakes the belt pieces without cargo and pools one item sprite per item. Fixed the R3 gap: `world.js` `canvasMapUnderlay` is a `mapUnderlay` seam, and under Pixi the grid, routes, supply squares and closed tiles draw in a layer between the ground and the sprites. Details in docs/context/renderer.md. Next: R5 `pixi-night`.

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

## Pickup - 2026-11-27 (contract-delivery)

- M5.7 ticket 2: an accepted contract reserves its goods (`contractOwed`, in `tradeReserve`) so the bench and furnace make them and ordinary sales skip them; on the due visit the crew sells exactly that many into a caravan bid at the contract price and the contract closes `filled` (paid) or `failed`. Code `frontier/contracts.js`, `frontier/market.js` (`advanceCaravan` calls `advanceContract`), test `tests/frontier-contracts.js`. Next: ticket 3 `contract-gate`.

## Pickup — 2026-11-27 (mapgen-v8-resources)

- Map generator v8 ticket 3: `terrain.js` takes optional `rules` ({ start, trees }) from `climate.js`; v7 passes none and is unchanged. Camps are chosen so every starter pocket sits inside the `start` radius; patches beyond it get richer (to about 5x) and wider with distance, only 30% lie within `2 x start`, shapes come from `terrainMaskGrow` (noise mask, no random calls), and `trees` scales Wood patches. Fingerprints for v8 197 and 4242 were re-pinned in `tests/frontier-climate.js`; new test `tests/frontier-resources.js`. Next: ticket 4 `mapgen-v8-cliffs-rivers`. Details: `docs/context/map-generation.md`.

## Pickup — 2026-11-27 (salvage)

- M5.6 ticket 4: with `salvage: true`, three scrap piles sit in the foundry ruins near camp (`frontier/salvage.js`, item `Scrap`, finite), and once the furnace runs the crew builds a salvage bench (industry kind `salvage`, Scrap 3 in, Radio parts 2 out, no fuel) and makes 3 batches. Nothing spends radio parts yet (the relay arc, M6.5, will). Saves are schema 11; `tests/frontier-salvage.js`. Opt-in like bricks and glass, so the page and older suites are unchanged until ticket 7.
- M5.6 ticket 5: with `comforts: true` (and glass on), reed beds grow on the shore (`frontier/comforts.js`, item `Reeds`), and once the glassworks fires the crew builds a joinery, a loom and a lamp press (industry kinds `joinery`, `loom`, `press`; Furniture, Clothing and Lamp oil). The camp uses what they make straight from a stockpile (`advanceComforts`): furniture once per worker, clothes that wear out in 3 sim days, lamps (1 glass each, one per two workers) that burn oil every night. With stakes on each comfort lifts morale (`moraleComforts`). Saves are schema 12 with `save.comforts`; `tests/frontier-comforts.js`. Next: ticket 6 `upgrades-upkeep`.

## Pickup — 2026-11-27 (mapgen-v8-cliffs-rivers)

- Map generator v8 ticket 4: `reliefApply` (`frontier/climate.js`) lays rivers (downhill to lakes) and elevation-contour cliffs with gaps after everything else; nodes, sites and camp do not move. Cliffs are biome `cliff`, `map.cliff(x, y)`, impassable (`surface` "cliff", `walkable` needs "land"); every port and deposit stays reachable. Next is ticket 5 `mapgen-setup-ui`. Test: `tests/frontier-relief.js`.

## Pickup — 2026-11-27 (plan: P1 Player tools, docs only)

- chef asked for a better resource HUD and blueprints the crew builds when it can. Plan and 5 tickets in `docs/context/player-tools.md`, slotted after M5.7 `contract-gate`, waiting for chef's approval. I3 keeps saved layouts, copy and paste and robots. chef also asked for item art (items drawn as what they are, also in stockpiles): a display-only lane slot beside P1 in `docs/context/visuals.md`; the visual audit thread writes its tickets. No code changed.


## Pickup — 2026-11-27 (mapgen-setup-ui)

- Map generator v8 ticket 5: New Colony gets a World generator select (Classic v7 default, New world v8 preview) with presets, grouped sliders, a map code box and a Show resources preview toggle. Display only; `world.js` builds the controls, `preview.js` takes `{ resources }`. The active settings line shows the map code. Checks in `tests/m01.js`. Next: ticket 6 `mapgen-large-maps`.

## Pickup — 2026-11-27 (mapgen-large-maps)

- Map generator v8 ticket 6: `large` (128 x 88) and `huge` (192 x 132) sizes (`FRONTIER_SIZES`, `MAPGEN_SIZES`, New world only in the setup dialog). `terrain.js` camp search scans just the start radius (huge build 1.6 s to 1.1 s, maps unchanged). `frontier-art.js` caches ground floors in 12 x 12 tile chunk canvases on maps of 10,000+ tiles (panning huge at zoom 0.3: about 105 ms to 17 ms). Benchmark `scenarios/frontier-large-maps.js [--browser]`, test `tests/frontier-large-maps.js`. Next: ticket 7 `mapgen-gate`. Notes: [map-generation.md](../context/map-generation.md).

## Pickup — 2026-11-27 (visual-audit)

Docs only. Headless audit of v7 and v8 at several zooms, times and camp sizes; Look 2 plan with 13 display-only tickets and the AI sprite generator research in `docs/context/art-plan.md`. Waiting on chef's approval; first ticket `art-item-icons`.

## Pickup — 2026-11-27 (mapgen-gate)

- Map generator v8 ticket 7: `tests/frontier-mapgen-gate.js` (80 maps, workshop reached, richness by distance, perf) and v8 becomes the default (`world.js` page start and dialog, `tests/m01.js`). `terrain.js`: v8 asks for at least 2 patches per resource (one beyond the pocket) and, from attempt 3, camps only on well-connected land. Open: Sparse stalls on 7 of 20 seeds, and v8 4242 builds few More to build types (STATUS.md).

## Pickup — 2026-11-27 (more-gate)

- M5.6 ticket 7: New Colony starts with bricks, glass, salvage, comforts and upkeep on (`MORE_TO_BUILD` in `world.js`, page start and both setup configurations). Gate `tests/frontier-more-gate.js` (v7 197, 16 days, stakes on, against the plain colony): 7 new building types built by the crew, idle 34.7% to 26.0%. M5.6 is done.

## Pickup — 2026-11-27 (art-item-icons)

- Look 2 A1: `item-art.js` draws every item as its own shape (24 icons), used for stockpile goods, carried and staged goods, hover cards and the Inventory table. Display only, no rule or save change. Test `tests/frontier-item-art.js`; the art test loaders now include `item-art.js`. Next: B1 `art-anim-clock`. Notes: [art-plan.md](../context/art-plan.md).

## Pickup — 2026-11-27 (art-anim-clock)

- Look 2 B1: `anim-clock.js` (loads before `item-art.js`; `world.js` `render()` calls `animClock.tick()`). `animFrame`/`animPhase` give every later motion ticket one shared, reduced-motion-aware clock. No visible change. Test `tests/frontier-anim-clock.js`; `tests/m01.js` loads it. Perf scenario reports clock cost. Next: A2 `art-stockpiles`.

## Pickup — 2026-11-27 (hud-alerts)

P1 ticket 2 done (display only, no rule or save change). `alerts.js`: `AlertLog` raises one alert each for a crew question, contract offer, event forecast, blocked fuel-line stage, and settler arrival or leaving; toasts with Locate and a link over the map, last 30 in the Radio pane. Test `tests/hud-alerts.js`; `tests/m01.js` loads it. Next: `blueprint-orders` (ticket 3).


## Pickup — 2026-11-27 (early-stall)

- Two v8 early stalls fixed in the crew planner, not the map. Sparse: rations carried blocked the farm while thin berries blocked industry, so the crew idled to tick ~45k; v8 now plants when margin or berries are thin and starts industry once a crop is in (`farming.js`, `industry.js`). v8 4242 More to build: a cold night burned the generator's charcoal and the drive waited forever; a starved batch now asks the pit for a refill before the drive is stored (`power.js`). Tests: new `frontier-early-stall`, gate Sparse line 60,000 to 20,000.


## Pickup — 2026-11-27 (pixi-trial)

- Docs only. PixiJS spike (commit `20cdf75`, not merged; copy in project files `pixi-spike/`) bakes the code-drawn art into WebGL textures; panning JS cost 3 to 9 times lower, file:// blocks PNG textures. Recommendation and R1 to R6 tickets in [renderer.md](../context/renderer.md); Look 2 paused after B1 until chef decides.


## Pickup — 2026-11-27 (hud-resource-bar)

P1 ticket 1 done (display only, no save change). `frontier/resource-ledger.js`: `resourceLedger()` (stored + carried + machine buffers per item, state from the pressure ledger and food forecast), `foodRunway()` in days, and observer-side `ResourceRateLedger` (hourly samples, trend over the last sim day, "seen" items). `resource-bar.js` draws the bar from `refresh()`; chips use `itemIconHtml`, pulse on change (CSS, off under reduced motion). `tests/hud-resources.js`; `tests/m01.js` loads `resource-bar.js`. Not built: made/used per day split (needs production counters). Next: `hud-alerts`.

## M5.8 Households: built so far, full notes for tickets 1 to 11 (moved 2026-11-27)

Moved from `docs/context/households.md` to keep that note short. Text unchanged.

- Ticket 1 `food-ledger` (read only): `frontier/food-ledger.js`, `foodCounts()`, `foodLedger(eatenPerDay)`, observer `FoodLedger` for the Food hover cards. Test `tests/hud-food-ledger.js`.
- Ticket 2 `food-growth`: `frontier/households.js`. `cropsPerDay()` at the harvest rhythm (`HOUSEHOLD_FARM_TURNAROUND`); a field is dug when crops a day fall short of meals for the crew plus one; a shelter waits for that surplus and a day in the pantry (`householdShelterWait`). Storage grows at half free, fields keep the next stockpile's bill, harvest hauls leave a quarter free. Test `tests/households-food-growth.js`.
- Ticket 3 `kitchen-fishery` (schema 13): `frontier/kitchen.js`. Fish and Stew; a kitchen (2 crops or 2 fish plus 1 wood make 3 stew) once all 3 fields stand and food is short; a jetty opens 2 fishing grounds. `mealsPerDay()` feeds the shelter rule. Test `tests/households-kitchen.js`.
- Ticket 4 `beds-bunkhouse` (no schema bump): `frontier/housing.js`. Beds: huts 4, shelter or cabin 1, bunkhouse 4 (`BUNKHOUSE_COST` 4 boards, 4 bricks, 2 glass, 4 furniture; needs bricks, glass, comforts; 2 at most, after all 4 shelters), cap 16. A finished home is empty beds (`occupants`, `settler`, `vacantSince` on the shelter, `beds[]` on a bunkhouse); a settler walks in from the nearest map edge (`ARRIVAL_WALK` 40, job stage `arrive`) to the first free bed when food allows, one at a time. Housing is built only when every bed is taken; `housingWait()` names it. Bunk names `BUNK_SETTLERS`, `BUNK_NEWCOMERS`; the next bunkhouse's bill is kept from the caravan and made by its stations (`housingOwed`, `housingBatches`); a wanted stockpile needs an open slot (`expansionSiteOpen`). Test `tests/households-beds.js` (~80 s). Day-16 crew: Rich 8, Standard 7, Sparse 6, 9001 6, 4242 6, Islands 5.
- Ticket 5 `households`: `frontier/families.js`. Two settlers in cabin or bunkhouse beds pair up (`formHousehold`, seeded by the household's number). After `HOUSEHOLD_SETTLE_DAYS` (0.5), a household with both members, a free bed, the farm and food for one more keeps that bed and the birth is forecast (`householdExpectWait` names why not), applied once at its due tick (`BIRTH_DAYS` 2). Kept beds and children's beds are not free (`heldBeds`); children and pending births count as people (`peopleCount`). 2 children a household, names `FRONTIER_CHILDREN`. A leaver leaves the household; the rest and any birth stay. Test `tests/households-births.js` (~20 s): Rich 197 pairs up day 18.4, a settler outside the household leaves, Pip is born day 20.9. Left alone, Rich and Standard 197 pair up but have no free bed by day 28-30 (bunkhouse 2 waits on food). Also fixed: wood-yield trips overfilling the main stockpile, and leavers keeping their clothes.
- Ticket 6 `children` (families.js, no schema bump): a child record is `{ child, slot, bornTick, fedTick, meals, grownTick }` (a ticket 5 save's 3-key child loads as just fed). Half rations: a child is hungry `CHILD_MEAL_DAYS` (0.8) after a meal; a parent then takes a `care` job (`chooseCare`, in `decide` after fire work): fetch food if empty-handed, walk to the child's door, `CHILD_CARE_WORK` ticks, the child eats one food from the parent's hands, counted in the usual meal counters plus `child.meals`. After `CHILD_GROW_DAYS` (6) the child grows into a worker named `FRONTIER_CHILDREN[child]` (bed record `settler` is the child's name; `addSettler` takes it), with hand tools, at their bed's door. A pending birth always stays to its day; food and housing rules already count it. Art `child-art.js`: children play by their door (stand, hop, trot to a free tile, sit), stand by a parent on a care job, smaller with hair and a tunic in their colour; `frontierDrawWorkers` adds them, so both renderers sort them with the crew. Test `tests/households-children.js` (~35 s): Rich 197, Pip born day 20.9, 6 meals, grown day 26.9, crew 12. Traits for grown children come with ticket 8.
- Ticket 7 `rehousing` (`frontier/rehousing.js`, households and upkeep both on, no schema bump): a home's roof (shelter, cabin, bunkhouse; not the founders' huts) wears `ROOF_WEAR_DAYS` (8) after it was built, made a cabin or mended. While it leaks its people sleep at the campfire (morale "shelter" reason, pull -15), and `householdShelterWait` returns the "Rehousing: ..." reason first, so no settler walks in, no birth is forecast and no new home is planned (fields still are). Boards (`repairCost()`) leave a stockpile like a station repair and count as one, so a mend can bring the carpentry shop (`advanceRehousing`; owed via `roofBoardsOwed`), then one worker mends the roof at the door (job `roof`, `ROOF_MEND_WORK` 180, after care in `decide`). `rehousingCard()` feeds the Crew pane line (`#crew-rehousing`, Locate) and a sticky "Rehousing" alert. Test `tests/households-rehousing.js` (~22 s): Rich 197 shelter 1 leaks day 14.32, mended 14.39; with no boards it waits about half a day for the bench. Over 30 days on Rich 197 homes leak about 0.7 days in all.
- Ticket 8 `traits` (`frontier/people.js`, no save change): a person's trait is fixed by their name, `FRONTIER_TRAIT_ORDER[index in FRONTIER_NAMES % 4]` (founders Morrow Homebody, Vesper Hardy, Iona Tinkerer, Kite Early riser; a grown child has their own). Each changes one choice: Homebody leaves a stocking, trade or station-input trip to a node more than `HOMEBODY_REACH` (26) tiles from camp while another worker is free (`homebodySkips`, in `chooseGather`); Hardy has no cold-night morale pull (`hardyColdNight`, in `moraleEvent(worker)`); Tinkerer leaves clearing and planting to a free worker (`tinkererSkipsField`, in `decide`); Early riser on Lift spirits breaks only below `EARLY_RISER_BREAK` (45) (`earlyRiserWorks`, in `liftSpirits`). `traitWhy(worker)` is the observer's why ("Kite is an Early riser, so they kept working..."), from `traitNotes` (display only, not saved). `traits: false` turns them off (older households suites pin it). Crew pane card `crew-card.js`: portrait, trait, line, why. Test `tests/households-traits.js` (~50 s): on Rich 197 every trait changes a choice by day 28. Traits that added work (Tinkerer before farm work) overworked the crew ("no break") and stalled growth, so a trait now only hands work to a free worker.
- Ticket 9 `skills` (`frontier/people.js`, no schema bump): `worker.skills[family]` is days of practice in gather (gather, clear), haul (the walk with a delivery), build (build, roof), craft (craft, fabricate, process) and farm (plant, water, harvest, replant), capped at `SKILL_FULL_DAYS` (gather 1, haul 10, build 0.25, craft 2, farm 0.25: about a month of a usual mix fills hauling). `skilledEffort` and `haulEffort` (crew.js `step`) add practice and speed the work by up to `SKILL_BONUS` (25%). `skilledChoice(worker, family, choose)` wraps the farm, bench, workshop, station, camp and expansion choices in `decide`: on even ticks, a free worker later in the order with energy 48+ and `SKILL_HANDOFF` (5 points) more bonus takes it; the hand-off they take is the observer's why (`skillNotes`, display only). Crew card line `#crew-skills` (`skillsCard`). Every worker gets `skills: {}` at creation so a load keeps key order; a ticket 8 save loads with none. `skills: false` turns it off. Test `tests/households-skills.js` (~25 s): Rich 197 first hand-off day 5.96 (Vesper leaves craft work to Iona, +9%). Day 30 crew Rich 12, Standard 12 (skills off 11 and 8).

- 9 `skills` (full note, moved 2026-11-27): 9 `skills`: people.js; `worker.skills[family]` is practice days (gather, haul, build, craft, farm), capped at `SKILL_FULL_DAYS`, speeding work up to +25% (`skilledEffort`, `haulEffort` in crew.js `step`). `skilledChoice` wraps the farm, bench, workshop, station, camp and expansion choices: on even ticks a free, later worker 5 points more skilled takes it (`skillNotes` is display only). Workers get `skills: {}` at creation so a load keeps key order. The Crew card shows skills even with traits off. `skills: false`. `tests/households-skills.js` (~25 s): Rich 197 first hand-off day 5.96; day-30 crew Rich 12, Standard 12 (11 and 8 off).
- 10 `settler-candidates` (2026-11-27): 10 `settler-candidates`: people.js; the next bed (free, or the first of a home going up) asks on the crew question card (kind `candidate`): its own entry or its `FRONTIER_CANDIDATES` entry (other trait), each with a best skill (from the name) they arrive fully practised in. Unanswered in `CANDIDATE_DAYS` (0.5) the crew picks the skill it is least practised at; pick at `continuity.questions.candidate`. Needs traits; `candidates: false` (traits, skills, rehousing suites pin it). `tests/households-candidates.js` (~25 s). Day-30 crew: Rich 197 11 plus a child (12 off); Standard 197 7 (12 off), but Standard is chaotic: a 1-energy nudge on day 8 with candidates off gives 8. Candidates are only asked while nothing else is (`questions.open` and `pending` empty), outside the goal-question rest; the open question keeps `slot` and `k`; bed checks accept either name (`bedNameFits`); the arrival walk does not hold the next question. Asking only once a bed stood cut Rich day-30 crew to 8, so the next bed is asked ahead while its home goes up.
- Ticket 10 `settler-candidates`: people.js; the next bed asks (question kind `candidate`): its own entry or its `FRONTIER_CANDIDATES` entry (other trait), each arriving fully practised in a best skill; unanswered in half a day the crew picks; pick at `continuity.questions.candidate`. `candidates: false`. Day-30 crew: Rich 197 11 plus a child, Standard 7 (12 and 12 off; Standard is chaotic, a 1-energy nudge gives 8).
- Ticket 11 `requests-focus` (2026-11-27): people.js. Focus (households on): `setFocus(name, family|null)` from the Crew pane focus row (`refreshCrewFocus` in crew-card.js, called by `refreshCrewCard`), `FOCUS_FAMILIES` haul, craft (Stations: furnace, kiln, workshop), farm, build. In `skilledChoice`, `focusSkips` leaves other station, farm and build work to a free worker with no other focus (so a hauling focus keeps them on supply runs), `focusDefers` hands the work on even ticks to a free focused worker later in the order; a focused worker skips skill hand-offs of their own work. Operator focus stands until cleared. Requests (households and stakes on, `requests: false` off): `advanceRequests` once a sim minute from `advanceHousing`, after `offerCandidates`, every `REQUEST_GAP_DAYS` (2) when the radio is free and no bed waits for a candidate; the one who asked longest ago with a want goes, wants rotate dayoff, job, lamp. Day off: stretch over 0.3 day and someone else free; quarter-day break. Job: most practised focus family (skills on), a half-day focus. Lamp: comforts on and the press built, at most 4; adds to `lampCap`, lit when camp lamps burn. Yes +`REQUEST_LIFT` (10), no -`REQUEST_DECLINE` (5); unanswered the crew says yes (no to a day off while half the crew rests). State `continuity.requests` {next, asked, last, focus, lamps}, checked by `validRequests`; an open request by `validRequestQuestion`. A leaver drops their lamp and focus (`dropRequests`). Day-30 people on 8 v8 maps (197, 9001, 4242, 5150; Rich and Standard): 65 with requests off, 52 with them on, both for the first version (a request a day, a day off with nobody free, a one-day job focus) and this gentler one. No map grew. A single granted quarter day off on day 2 moves one map by up to 6, so much of it is chaos, but the gate should check it.

## Pickup log, last entries (moved from docs/aftervolt/README.md 2026-11-28, up to #145)

These are the last Pickups. Each PR now adds one line to `docs/context/LOG.md` instead.

### Pickup — 2026-11-28 (paper-instruments)

M6 Research ticket 3 done, schema 15. New `frontier/lab-supplies.js`: Paper (the loom's second weave, from reeds) and Instruments (1 glass and 1 fitting at the workshop), made only when `labAsks()` asks, which it does not until the field lab (ticket 4), so no run changes. Research looms save a `weave` and `woven` counts; the glassworks, bench fittings, furnace and pit add batches when instruments are short. Item art for both. `tests/lab-supplies.js` forges asks. Next: `field-lab`.

### Pickup — 2026-11-27 (research-locks)

M6 Research ticket 2 done, opt-in `research: true`, schema 14. `frontier/research.js` gains `knows(tech)`, `available(id, kind)` and `researchNeed`; the Build menu greys a locked kind with "Needs <tech>.", blueprints refuse it, crew proposals skip it (`buildVetoed`) and `proposeIndustry` never makes it. Every tier 0 to 2 tech starts known, so nothing buildable today is locked. `save.research { known }` loads last; older saves start with every known tech and a standing building's tech counts as known. `tests/research-locks.js` forges a lock on the farm and kiln. Next: `paper-instruments`.

### Pickup — 2026-11-27 (tech-registry)

M6 Research ticket 1 done, no behaviour change, no flag, no save change. New `frontier/research.js` (loaded last): 18 tech rows, 14 known (tiers 0 to 2 sum up every building and recipe today, so nothing is locked) and 4 tier 3 (Drainage, Coppicing, Radio repair, Field survey) with samples of existing items and 1 to 2 lab days. `researchProblems` and `tests/frontier-research.js` refuse cycles, unknown items or buildings, a lock with no tech and a tech that unlocks nothing. `contentCounts()` gains `technologies`. Next: `research-locks`.

### Pickup — 2026-11-27 (research-plan)

Docs only: the M6 Research plan in [docs/context/research.md](../context/research.md), approved by chef 2026-11-27 (seasons move after I1). Measured on New Colony with households (30 days): radio parts and credits go unspent and idle climbs late (v7 197 to 54%). 11 tickets: tech registry, locks, paper and instruments, field lab, four-stage projects, Research pane, crew picks, first techs (Drainage, Coppicing, Radio repair), fog and scouts, finds, gate. Next: ticket 1 `tech-registry`.

### Pickup — 2026-11-27 (households-gate)

Households ticket 12, the gate, done; New Colony now plays with `households: true` (`MORE_TO_BUILD` in `world.js`), saves keep their flags. The day-30 drops came from the "no break" stretch having no ceiling: with households on (`morale.js`) the crew rests in turns, a stretch counts at most a day and a break starts a new one. Growth stalls fixed in `households.js` (`growthKitWait`, `spareKitsWait`, `shelterReady`, `campRush`, `housingShort` for land clearing in `space.js`); `freeHand` in `people.js`. Gate `tests/households-gate.js` (~5 min). v7 197 idle rises with the bigger crew (STATUS Known bugs).

### Pickup — 2026-11-27 (requests-focus)

Households ticket 11 done, with `households: true` (requests also need stakes; turn off with `requests: false`), no schema bump. In `frontier/people.js`: the Crew pane focus row (`crew-card.js` `refreshCrewFocus`) keeps a worker to hauling, stations, farm or building; requests every 2 days on the crew question card (kind `request`): a quarter day off, half a day on their best work, or a lamp of their own; yes +10 morale, no -5, the crew says yes unanswered. Saved at `continuity.requests`. Older households suites pin `requests: false`. Day-30 people dropped on 4 of 8 v8 maps (see households.md); ticket 12 gate is next.

### Pickup — 2026-11-27 (settler-candidates)

Households ticket 10 done, with `households: true` and traits on (turn off with `candidates: false`), no schema bump. In `frontier/people.js`: the next bed (free, or the first of a home going up) asks on the crew question card which of two people comes, the bed's own entry or its new `FRONTIER_CANDIDATES` entry (36 names appended to `FRONTIER_NAMES`, other trait), each with a best skill they arrive fully practised in. No answer in half a day: the crew picks the skill it is least practised at. Bed checks accept either name (`bedNameFits`). Test `tests/households-candidates.js`. Next: ticket 11 `requests-focus`.

### Pickup — 2026-11-27 (skills)

Households ticket 9 done, with `households: true` (turn off with `skills: false`), no schema bump. In `frontier/people.js`: each worker's practice (days of work) in gather, haul, build, craft and farm speeds that work up to +25%, saved on the worker; on even ticks a worker leaves station, farm or build work to a free, more practised worker later in the order. Crew card shows skills and the last hand-off. Older households suites pin `skills: false`. Test `tests/households-skills.js`. Next: ticket 10 `settler-candidates`.

### Pickup — 2026-11-27 (traits)

Households ticket 8 done, with `households: true` (turn off with `traits: false`), no save change. New `frontier/people.js` (after `rehousing.js`): one trait per person from their name (Homebody, Hardy, Tinkerer, Early riser), each changing one choice; `traitWhy` is the observer's why. New display file `crew-card.js` (after `build-queue.js`): Crew pane card with a drawn portrait. Older households suites pin `traits: false`. Test `tests/households-traits.js`. Next: ticket 9 `skills`.

### Pickup — 2026-11-27 (build-menu-visible)

chef saw the Build menu "disappear randomly". It was never hidden mid-game: on wide screens the map column is pinned at the top and the menu sits under the map, so when the resource bar above gains or loses a row the menu slides past the bottom edge (the wheel zooms the map, so it could not be scrolled back). Fix: `world.css` pins `.build-menu` to the screen bottom above 850 px (`.world` now `overflow:clip`, which sticky needs). `build-menu.js` keeps the bar shown at game start, greyed, with "Nothing to order yet" and the reason. Display only.

### Pickup — 2026-11-27 (rehousing)

Households ticket 7 done, needs `households: true` and `upkeep: true`, no schema bump. New `frontier/rehousing.js` (after `families.js` in `FRONTIER_MODULES` and `index.html`): home roofs wear 8 days after they are built or mended; a leaking home's people sleep at the campfire (morale reason), growth pauses on a "Rehousing" reason, the Crew pane line and a sticky alert have Locate, the boards come from a stockpile and one worker mends the roof at the door (job `roof`). Saved as `save.rehousing`. Test `tests/households-rehousing.js`. Next: ticket 8 `traits`.

### Pickup — 2026-11-27 (fuel-haul-save)

v8 4242 Standard households saves at day 6.07 failed "industry haul": a furnace fuel haul carries up to `FURNACE_FUEL` (4) charcoal, but the industry branch of `saveJobStage` (frontier/save-crew.js) capped every industry haul at 3. Fuel hauls now allow 4. `FURNACE_FUEL` is exported from `frontier.js`; `tests/frontier-v8-saves.js` adds the 4242 run, a save with a full fuel haul and a forged count of 5.
### Pickup — 2026-11-27 (children)

Households ticket 6 done, opt-in `households: true`, no schema bump. In `frontier/families.js`: a child eats half rations (hungry 0.8 days after a meal) that a parent brings home on a short `care` job, and grows into a worker with their own name in the bed they grew up in after 6 days (`grownTick`). New display file `child-art.js` (after `worker-art.js`): children play by their door on both renderers. Test `tests/households-children.js`. Next: ticket 7 `rehousing`.

### Pickup — 2026-11-27 (v8-saves)

Two v8 New Colony save-load bugs fixed. `saveWorkshop` (frontier/save-sites.js) now checks the workshop with `frontierFootprint(tile, 3, 2, orientation)`, so a turned workshop (2 x 3) no longer reads as overlapping its neighbour ("workshop footprint", 9001 Standard from day 1). `stockpileFree` (frontier/hauling.js) counts wood-yield trips into the main stockpile, so other hauls stop filling it while one is out ("stockpile storage", 197 Rich households day 13.8); the load check `storage overclaimed` still leaves them out so older saves load. New suite `tests/frontier-v8-saves.js`.
### Pickup — 2026-11-27 (code-health re-audit)

Audit after #102 to #128: full suite 97/97 locally (CI down), healthy. Two live save bugs on v8 New Colony runs (9001 Standard "workshop footprint", 197 Rich households "stockpile storage"); `work` in `crew.js` is 328 lines; ranked tickets A to G in `docs/context/CODE_HEALTH.md`. Removed unused `buildActive` (`build-menu.js`).

### Pickup — 2026-11-27 (households)

Households ticket 5 done, opt-in `households: true`, no schema bump. New `frontier/families.js` (after `housing.js` in `FRONTIER_MODULES` and `index.html`): two settlers in cabin or bunkhouse beds pair into a household (seeded, stable `household-N`); a settled household with a free bed and food for one more keeps the bed, the radio forecasts the birth, and it is applied once at its due tick (`save.households`). Children and pending births count as people; a child is only a name holding a bed until ticket 6. Test `tests/households-births.js`. Next: ticket 6 `children`.

### Pickup — 2026-11-27 (art-sprite-cache)

Look 2 D1 done (display only, infrastructure). New `sprite-sheets.js` (after `anim-clock.js` in `index.html` and the art test lists). A sprite sheet is a `.js` file whose `data:` URI image (file:// blocks PNG files in WebGL) and frame table (rect, strip count, anchor, scale) go to `registerSpriteSheet`. `item:<item>` frames replace the drawn item icon everywhere it shows, `worker:<action>[:<facing>]` frames replace a worker's body; anything missing, broken or off its image falls back to the code art for that key. WebGL rebakes when a sheet loads or `?sprites=off` is used. No sheet ships yet (`SPRITE_SHEET_FILES` is empty), so nothing looks different. Test `tests/frontier-sprite-sheets.js` (Node registry plus a file:// browser check on both renderers). Next: D2 pilot, waits on chef (generator, and a folder for sheet files).

### Pickup — 2026-11-27 (art-world-life)

Look 2 B5 done (display only). New `life-art.js` (after `coast-art.js` in `index.html` and the art test lists). Trees sway in a wind that rolls across the map in gusts (harder in a dust storm); the renderers shear the tree about its trunk base (Canvas transform, WebGL sprite skew), so it costs no texture bakes. Crops show their stage (furrow, sown, sprout, leafy, tall, heading, ripe, stubble) and tall ones ripple row by row; farms and fields got a `look()` for the WebGL frame cache. Flocks circle over wide water by day. Only a hut someone lives in smokes: a thin wisp by day, puffs from dusk (smoke code moved out of `frontier-art.js`, now on the animation clock). All still under reduced motion, also switched mid-game. Test `tests/frontier-life-art.js`, sway check in `tests/renderer-pixi.js`. Screenshots and GIFs: project files `look2-growth/`. Next: D1 `art-sprite-cache`.

### Pickup — 2026-11-27 (storage-jam)

Fix, with or without `households`: once homes and stations covered the map's 3 or 4 expansion slots, storage could never grow, and a store full of goods with no wood or stone left the logistics goal waiting for storage to free up for good, with the camp goal behind it. `stockpileSite(demand)` in `frontier/construction.js` falls back to open land within `SHELTER_RADIUS` of camp (up to `CAMP_PILE_EXTRA` 3 more piles than slots); the logistics budget counts deposits, and any stockpile gathers its own bill. Saves accept a crew pile near camp off the slots. Test `tests/frontier-storage-jam.js`. Next: households ticket 5.

### Pickup — 2026-11-27 (art-coasts-cliffs)

Look 2 C2 done (display only). New `coast-art.js` (after `effect-art.js` in `index.html` and the art test lists). Shores: a land corner with water on both sides is rounded, a water corner with land on both sides gets a sand fillet, so stair-stepped coasts and river bends read as curves; where land stands in front of the lower water a sand bank face with a foam line replaces the dark gap. Cliffs are rock masses with columns, a stratum, moss and a sunlit top edge, and a ridge shares its sides; far view draws them as lit ridges. Water and far-view ground have no tile seams. Rivers ripple toward their lake. All in the ground bake, so Canvas and WebGL match. `frontier-art.js` shrank (drawCliff and glints moved). Test `tests/frontier-coast-art.js`. Screenshots: project files `look2-coasts/`. Next: B5 `art-world-life`.

### Pickup — 2026-11-27 (beds-bunkhouse)

Households ticket 4 done, opt-in `households: true`, no schema bump. New `frontier/housing.js` (after `kitchen.js` in `FRONTIER_MODULES` and `index.html`): housing is beds (huts 4, shelter 1, bunkhouse 4, cap 16); a finished home is saved empty beds and a settler walks in from the map edge (job stage `arrive`) when food allows; full housing names its reason; the bunkhouse (boards, bricks, glass, furniture) follows the 4 shelters, its bill kept from the caravan and made by its stations; orderable in the Build menu. A wanted stockpile with no open expansion slot no longer blocks camp growth (households only). Bunkhouse art in `station-art.js`. Test `tests/households-beds.js`. Crew at day 16 up on 4 of 6 v8 maps (households.md). Screenshots: project files `households-beds/`. Next: ticket 5 `households`.

### Pickup — 2026-11-27 (art-effects)

Look 2 C1 done (display only). New `effect-art.js` (after `badge-art.js` in `index.html`, `tests/m01.js` and `frontier-render.js`); `render()` calls `drawMapEffects()` after the objects and before the night, on `#map` in both renderers. From new `colony.events` entries and worker steps: footfall dust, a chopped-out tree tips over away from the cutter and lands in dust, a finished building puffs with chips, drop-offs sparkle. From the stakes state: dust storm haze and blowing streaks, pit fire flames, smoke and embers (plus a night light in `nightLights`), frost on a cold night (harsher if the huts were cold), blight browning plants in `drawFrontierFarm`. Nothing spawns under reduced motion. Test `tests/frontier-effect-art.js`. Screenshots: project files `look2-effects/`. Next: C2 `art-coasts-cliffs`.

### Pickup — 2026-11-27 (art-badges)

Look 2 C3 done (display only). New `badge-art.js` (after `station-art.js` in `index.html` and the art test lists): `drawMachineBadge` moved here from `frontier-art.js`; `drawPowerOverlay` now calls `drawMachineBadges()`. Badges are about 6.5 px on screen at any zoom, sit on the east roof corner below the peak (chimneys and smoke stay visible), neighbours in one state with no batch merge into one badge with a count chip and pips, and far view shows a 2 px dot per machine. Still drawn on `#map` before the night, so they dim in Canvas and WebGL. Test `tests/frontier-badge-art.js`. Screenshots: project files `look2-badges/`. Next: C1 `art-effects`.

### Pickup — 2026-11-27 (art-worker-actions)

Look 2 B2 done (display only). New `worker-art.js` (after `canvas-art.js` in `index.html`, `tests/m01.js`, `frontier-render.js` and `frontier-campfire.js`): `drawWorker` and the worker palette moved here; `workerAction(worker)` shows chop (trees, clearing), mine (ore, stone, scrap), dig (clay, sand, pit fire), pick (berries, reeds, seeds, survey, harvest), hammer (build, bench, workshop, machines), hoe (plant, water, replant), fish, stir (kitchen), haul (load in both arms), eat (a moment after a meal), and sit or sleep at the campfire (`campfireNaps` in `frontier-art.js`). Work poses show only at the job tile. Pixi `workerLook` keys textures by pose and frame. Test `tests/frontier-worker-art.js`. Screenshots: project files `look2-poses/`. Next: C3 `art-badges`.

### Pickup — 2026-11-27 (kitchen-fishery)

Households ticket 3 done, opt-in `households: true`, schema 13 (Fish and Stew in every inventory, `kitchen` and `jetty` industry slots). New `frontier/kitchen.js` (after `households.js` in `FRONTIER_MODULES` and `index.html`): once all fields stand and food is short, a camp kitchen cooks 2 crops or 2 fish with 1 wood into 3 stew; a fishing jetty then opens two fishing grounds on the shore. Workers eat stew first; `mealsPerDay()` feeds the shelter rule. Station batch sizes now come from `industryBatchIn/Out`, `industryOutputCap` and `industryFuelItem`. Art for both buildings, fishing grounds, Fish and Stew. Test `tests/households-kitchen.js`. Crew growth now waits on the camp goal's turn, not food (households.md). Follow-up #119 (review findings): older households saves gain the fishing grounds and `stewMeals` on load; the kitchen, jetty and fishing ground art moved to `station-art.js`. Next: ticket 4 `beds-bunkhouse`.

### Pickup — 2026-11-27 (art-deposits)

Look 2 A3 done (display only). New `deposit-art.js` (after `machine-art.js` in `index.html` and the art test sandboxes): `drawDeposit(node)` gives ore (angular rocks, rust veins, glints), stone (boulders), clay (dug pit and cut bank), sand (ripples and a heap), scrap (rusted heap), berries (bush with berries), wild seed (grass heads) and reeds (stalks with heads) their own shapes; pieces and size follow `remaining / capacity`; worked-out ore, stone and scrap leave a scar, renewable kinds show a bare form. `frontierNodeHeight` uses `depositHeight`; far-view blocks shrink too. Trees are unchanged. Pixi needs no change (node entries rebake on `watch`). Test `tests/frontier-deposit-art.js`. Screenshots: project files `look2-deposits/`. Next: B2 `art-worker-actions`.

### Pickup — 2026-11-27 (pixi-default)

Renderer R6 done (display only): the WebGL map is the default (`chooseRenderer`: only a remembered or `?renderer=canvas` keeps Canvas; no WebGL falls back). chef's RTX 3070 run is in docs/context/renderer.md and DECISIONS.md. Fixed the R5 gap: under Pixi `mapNight` is `drawOverlayNight`, which darkens `#map`'s badges and bubbles with the night mask (`source-atop`); `overlayNightDim` is gone. Parity shots in project files `pixi-default/`. The renderer plan is complete.

### Pickup — 2026-11-27 (food-growth)

Households ticket 2 done, opt-in `households: true` (no save change beyond the flag). New `frontier/households.js` (last in `FRONTIER_MODULES` and `index.html`): fields are dug when crops a day fall short of meals for the crew plus one, and a shelter waits for that surplus and a day in the pantry; the wait names the shortfall. With the flag storage grows at half free and big harvests leave a quarter of slots free. Test `tests/households-food-growth.js`. Sweep and gaps in docs/context/households.md. Next: ticket 3 `kitchen-fishery`.

### Pickup — 2026-11-27 (art-machines-working)

Look 2 B3 done (display only). New `machine-art.js` (after `stockpile-art.js` in `index.html` and the art test sandboxes): running machines move in an 8-frame loop from `animFrame` (fire, sparks, smoke, flywheel, saw, shuttle, beam, grinder arm), slow at half speed, stalled ones show embers and a rest pose. Machine entries carry a `look()`; `pixi-renderer.js` keeps up to 16 baked looks per record and swaps them, so a loop bakes once. Tests: `tests/frontier-machine-art.js`, a frame-cache check in `tests/renderer-pixi.js`. Screenshots and GIFs: project files `look2-machines/`. Next: A3 `art-deposits`.

### Pickup — 2026-11-27 (pixi-night)

Renderer R5 done (display only). Night is a `mapNight` seam in `world.js`; under Pixi it is a light map (wash render texture with `erase` pools, `add` glows) above the sprites, built from the same `nightLights` and `NIGHT_*` constants as Canvas. Overlays on `#map` (status badges, bubbles) stay bright at night under Pixi; glints dim. Fixed a Pixi crash when crew sit at the campfire. Details in docs/context/renderer.md. Next: R6 `pixi-default` after chef's GPU run.

### Pickup — 2026-11-27 (food-ledger)

Households ticket 1 done (read only, no flag). New `frontier/food-ledger.js` (in `FRONTIER_MODULES` and `index.html` after `resource-ledger.js`): `foodLedger()` counts the pantry with pockets and days left; observer `FoodLedger` (fed every tick in `world.js`, never saved) keeps made vs eaten per day by item. Food chip and runway hover cards show them. Test `tests/hud-food-ledger.js`. Next: ticket 2 `food-growth`.

### Pickup — 2026-11-27 (goals-split)

- Code health ticket 5: `reassessColony` (~490 lines) is now `goalsFacts`, `goalsChoices` and `goalsHelpers` in `frontier/goals.js`, then 16 rank-order steps in the new `frontier/goals-steps.js` (added to `FRONTIER_MODULES` and `index.html`); each step returns true once it decides. Bodies moved verbatim. Behaviour-neutral: 10 colonies over 20 days, with random operator answers and pins, give identical saves at every 1,000 ticks. Next code-health ticket: `test-helpers`.

### Pickup — 2026-11-27 (households-plan)

M5.8 Households plan written in [households.md](../context/households.md): 12 tickets, opt-in `households: true`. Measured the ordered-shelter gap: the farm makes half the diet and workers carry the crops, so stored crops never reach 8; tickets 1 `food-ledger` and 2 `food-growth` fix it. Approved by chef 2026-11-27 as written; no code. Next: ticket 1 `food-ledger`.

### Pickup — 2026-11-27 (art-stockpiles)

Look 2 A2 done (display only). New `stockpile-art.js` (after `canvas-art.js` in `index.html` and the art test sandboxes): stockpile goods stand in five bays clear of the drop-off pad, stacked by `STOCK_STYLE` (log pile, heap, sacks, pallet, crates, else rising icons) and taller with the count; `drawFrontierStockpile` calls `drawStockpileGoods`. Pixi bakes it unchanged. `tests/frontier-render.js` checks styles and growth. Screenshots: project files `look2-stockpiles/`. Next: B3 `art-machines-working`.

### Pickup — 2026-11-27 (player-tools-gate)

P1 ticket 5 done, so P1 Player tools is done. `tests/frontier-player-tools-gate.js` (stockpile, field and kiln ordered on day 2 on v7 197 with New Colony flags, built by day 6, runway never dry, resource bar shows every held item, round trip) and a "Build menu" tour step in `tour.js`. An ordered shelter waits for crops past day 6 on this map (known gap). Next in the order: M5.8 Households, which needs a plan chef approves. Notes in [player-tools.md](../context/player-tools.md).

### Pickup — 2026-11-27 (save-split)

- Code health ticket 4: `fromSave` (~1,140 lines) is now `saveContext` plus 28 `save<Section>(ctx)` calls in `frontier/save.js`; sections moved verbatim into `save-sites.js`, `save-camp.js`, `save-market.js`, `save-crew.js`, `save-checks.js`, `save-state.js` (added to `FRONTIER_MODULES` and `index.html`). Behaviour-neutral: 21,000 mutated saves load or fail with identical results. Next code-health ticket: `goals-split`.

### Pickup — 2026-11-27 (pixi-objects)

Renderer R3 done (display only; `pixi-renderer.js`, a split of `drawFrontierObjects` into `frontierObjectList` plus `frontierDrawWorkers`, a `pose` argument on `drawWorker`, `drawFuelLegBelt`/`drawFuelLegHead` split out of `drawFrontierFuelLeg`, and a `mapObjects` seam in `world.js`; Canvas output is unchanged). With the WebGL map on, structures, workers, shadows and the fuel belt are sprites from the existing art, ordered by `groundDrawOrder`; ground and structure bakes share a 6 ms per-frame budget (stale textures keep showing, missing ones wait). Details and numbers in docs/context/renderer.md. Next: R4 `pixi-belts`; Look 2 A2 can start once R3 is merged. Follow-up (review findings): the belt no longer vanishes when its head is off screen, and every baked ground texture is uploaded at bake time (prefetched chunks were freed before first upload).

### Pickup — 2026-11-27 (blueprint-queue)

P1 ticket 4 done. `frontier/blueprint-queue.js` (`buildQueue`, `cancelBuild` with refund, one-day hold `buildVetoes` on a vetoed crew proposal, saved only while it lasts), new blueprint kinds in `frontier/blueprints.js` (cabin and carpentry shop as one-click upgrades, kiln, glassworks, salvage, joinery, loom, lamp press taken by the industry loop through `takeStationOrder`), `build-queue.js` (dock Build tab). Save checks for an ordered kiln or glassworks skip the chain rule; `glassworksWanted` needs a shelter. Tests `tests/frontier-blueprint-queue.js`, `tests/hud-build-queue.js`. Next: `player-tools-gate`. Notes in [player-tools.md](../context/player-tools.md).

### Pickup — 2026-11-27 (pixi-ground)

Renderer R2 done (display only, `pixi-renderer.js` and its test only). With the WebGL map on, ground chunks (12 by 12 tiles) are baked once by the existing art functions into a floor texture and a props-and-cliffs texture, canvases freed after upload, least-recently-shown cells dropped past 48M pixels, rebaked on a map, chunk-scale or far-view change. Panning only moves the world container; the 2D terrain layer is not redrawn. Same pixels as Canvas (mean difference 0.01 on v8 197). Headless render() JS time, Canvas to Pixi: standard pan 12.6 to 1.1 ms, zoom 0.4 17.2 to 0.6, huge zoom 0.3 13.0 to 0.9 (p95 21 to 13: a bake on entering new chunks). Next: R3 `pixi-objects`.

### Pickup — 2026-11-27 (dead-code)

- Code health ticket 3: removed `fireLost` (`frontier/stakes.js`) and `cabinFor` (`frontier/bricks.js`), both never called. A scan of method names in `frontier/` and `world.js` found no other unused name. Behaviour-neutral; full suite 78/78 pass locally (CI down). Ticket 4 `save-split` next, after chef's go.

### Pickup — 2026-11-27 (pixi-seam)

Renderer R1 done (display only). `vendor/pixi.min.js` loaded on demand by `pixi-renderer.js`; `world.js` `render()` draws its base through `mapBase` (Canvas or Pixi under `#map`). View switch "WebGL map (trial)" or `?renderer=pixi`; Canvas default and fallback. Also fixed a reload crash: resuming an autosave threw before `alerts` was declared. Test `tests/renderer-pixi.js`. Next: R2 `pixi-ground`.

### Pickup — 2026-11-27 (blueprint-orders)

P1 ticket 3 done: `frontier/blueprints.js` (place, cancel, move, fit with reasons, plan into the camp goal), `build-menu.js` (menu, ghost, outlines), optional `save.blueprints`, `tests/frontier-blueprints.js`. Shelter blueprints wait for food rather than standing empty. Next: `blueprint-queue` (Build pane, states, crew proposals, cabin and M5.6 kinds). Details: docs/context/player-tools.md.

### Pickup — 2026-11-27 (art-anim-clock)

- Look 2 B1: `anim-clock.js` (loads before `item-art.js`; `world.js` `render()` calls `animClock.tick()`). `animFrame`/`animPhase` give every later motion ticket one shared, reduced-motion-aware clock. No visible change. Test `tests/frontier-anim-clock.js`; `tests/m01.js` loads it. Perf scenario reports clock cost. Next: A2 `art-stockpiles`.

### Pickup — 2026-11-27 (mapgen-gate)

- Map generator v8 ticket 7: `tests/frontier-mapgen-gate.js` (80 maps, workshop reached, richness by distance, perf) and v8 becomes the default (`world.js` page start and dialog, `tests/m01.js`). `terrain.js`: v8 asks for at least 2 patches per resource (one beyond the pocket) and, from attempt 3, camps only on well-connected land. Open: Sparse stalls on 7 of 20 seeds, and v8 4242 builds few More to build types (STATUS.md).

### Pickup — 2026-11-27 (more-gate)

- M5.6 ticket 7: New Colony starts with bricks, glass, salvage, comforts and upkeep on (`MORE_TO_BUILD` in `world.js`, page start and both setup configurations). Gate `tests/frontier-more-gate.js` (v7 197, 16 days, stakes on, against the plain colony): 7 new building types built by the crew, idle 34.7% to 26.0%. M5.6 is done.

### Pickup — 2026-11-27 (art-item-icons)

- Look 2 A1: `item-art.js` draws every item as its own shape (24 icons), used for stockpile goods, carried and staged goods, hover cards and the Inventory table. Display only, no rule or save change. Test `tests/frontier-item-art.js`; the art test loaders now include `item-art.js`. Next: B1 `art-anim-clock`. Notes: [art-plan.md](../context/art-plan.md).

## Roadmap ticket sections (moved from roadmap.md 2026-11-27)

### Old roadmap ticket — camp growth (chef approved 2026-11-26, "do both, bottleneck first")

chef saw the crew build one of each building and stop. Part 1 (done 2026-11-26): the `camp` goal builds a stockpile when storage runs low and fields beside the farm when the crew eats nearly every crop (`node tests/frontier-camp-growth.js`). Part 2 (done 2026-11-26): shelters, and a settler joins with each while food is plentiful (`node tests/frontier-settlers.js`). Next: a second furnace or pit when one is the bottleneck.

### Old roadmap tickets — Operator voice (chef picked 2026-11-26)

From the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN), built beside M5 as small tickets, one at a time. Gate: on the default map the crew asks at least one real question per sim day after the drive, and the player's answer shows in the Goals pane.

1. **`ticket/crew-questions` (done 2026-11-26):** crew questions on a card with 2 or 3 answers, the crew's pick recommended, and a deadline (a quarter sim day). Asked when a tool-kit, clear-land, camp or growth-target goal opens (after 120 ticks, so goals that close at once are not asked about), and once a day by midday as a check-in on a long goal or, on a quiet day, whether to start a resting goal early. At most one open question, a quarter day apart. Answers: go ahead; another goal first (steers the crew to that kind for half a sim day); hold off (rests that kind half a day, camp a day). The answer is kept on the goal as `answer` and shown beside its why. Evidence: `node tests/frontier-questions.js` (v7 seed 197: a question every sim day from the drive, day 2, to day 13; unanswered saves identical to before to 200,000 ticks).
2. **Pin a priority:** pick from food, alloy, timber, power, growth, trade; the pin becomes a goal ranked below emergencies, with the reason "Operator asked", and says why it can't yet when it can't.
3. **Idle crew at the campfire:** idle workers gather at a campfire and chat or nap instead of standing still.
4. **First-run tour and sound:** a five-step first-run tour, and a basic Web Audio sound pass with a mute.

### Old roadmap tickets — M5 credits, orders and trade (approved 2026-11-26)

Plan: https://claude.ai/artifact/MJPQiUk2PAvaKKR1F8bzKx . chef chose a visiting caravan as the counterparty, the crew trading on its own within a budget (the operator can cancel any colony order), and 0 starting credits. Spec: [10 Economy](systems/10-economy.md).

1. **`ticket/market-orders` (done 2026-11-26):** treasury and order book in `frontier/market.js`: escrow on placement, best price then oldest at the resting price, minimum and partial fills, cancel and expiry release escrow, saved and checked. Evidence: `node tests/frontier-market.js`.
2. **`ticket/trade-post` (done 2026-11-26):** a trade post on an edge site, built from 4 wood and 2 stone; a caravan camps there for a day every 3 days with standing orders; fills at the post become shipments of up to 3 (accepted, in transit, settled) hauled by workers and paid when handed over; bought goods hauled into a pile. Cancelled and failed shipments are ticket 4. Evidence: `node tests/frontier-trade-post.js`.
3. **`ticket/trade-goal` (done 2026-11-26):** a `trade` goal: sell surplus above target reserves, buy what the pressure ledger says is dry when credits allow, never sell essential reserves, at most half the treasury committed; each order records why; the space survey compares trade with clearing land and a district. Evidence: `node tests/frontier-trade-goal.js`.
4. **`ticket/trade-failures` (done 2026-11-26):** a closed route, missing stock or a caravan leaving early fails the shipment visibly, returns escrow and cargo, and names who recovers it. The caravan waits at most half a day for loads owed. Evidence: `node tests/frontier-trade-failures.js` (the full M5 gate).
5. **`ticket/trade-goods` (done 2026-11-26):** spare hands make boards and alloy to sell to the caravan while deposits last, so the crew has surplus to trade and credits to buy with once the land runs dry. Evidence: `node tests/frontier-trade-goods.js` (v5 seed 197 sells 36 credits of goods with no help, then buys wood and ore).

### Old roadmap ticket — M4 performance check (done 2026-11-25)

**Done 2026-11-25.** Tech direction step 5: a few thousand belt items on the map, measured. `node scenarios/frontier-perf.js --browser` (2,816-tile belt, 2,700 charcoal, 118 stakes). After three kept answers and batched belt drawing: 0.38 ms a tick mean (was 26 ms), 60 fps at zoom 1 and about 30-37 fps fully zoomed out in headless software rendering. No engine change; faster drawing is Tech direction step 4 (PixiJS). Evidence: `node tests/frontier-perf.js`.

### Old roadmap tickets — map generation upgrade (approved 2026-11-25)

chef asked for better map generation: features spawned in visible patterns. Plan approved 2026-11-25, New Colony only for now.

1. **`ticket/map-terrain-v7` (done 2026-11-25):** generator version 7 in `frontier/terrain.js` for New Colony. Evidence: `node tests/frontier-terrain.js` (frozen v5/v6 fingerprints, no grid residue, varied patch shapes, starter floors in reach, save round-trip).
2. **`ticket/ground-art` (done 2026-11-25):** display only. Fix the 4×4 repeating grass marks in `drawFrontierGround`, add per-tile tone variation, soften biome edges, scatter props (trees, rocks, reeds, rubble) by hash. No rule or save change.
3. **`ticket/default-v7` (done 2026-11-25): switch the page default from v5 seed 197 to v7.** Changes every first-launch timing; suites that rely on v5 seed 197 must pin v5 explicitly and the baselines must be re-measured.

### Old roadmap ticket — M4 brownout throttle and recovery (done 2026-11-25)

**Done 2026-11-25.** The last M4 gate sentence, "A brownout throttles production and recovers predictably", now has a test: `node tests/frontier-brownout.js`. An overload shares the generator's 100 W (fuel belt and splitter first, then the workshop and pit in proportion), so production slows by the allocated fraction and returns to full speed the tick the load fits; an emptied generator gets a refill pit batch and recovers on its own. Spec followed: [09 Power](systems/09-power.md) ("a demand spike reduces work by the allocated fraction, and supply recovery resumes production predictably"). Still open in M4: the performance check (Tech direction step 5 in `AGENTS.md`).

### Old roadmap ticket — M4.1 throughput diagnostics for the fuel line (done 2026-11-25)

**Done 2026-11-25.** The Fuel line strip under the HUD names each stage with its state and shows charcoal moved per day; see `frontier/diagnostics.js` and `node tests/frontier-fuel-line.js`. The counts are observer-side and restart after a load. No next ticket is chosen yet; the remaining M4 gate item is the brownout throttle-and-recover check.

The module split and the earlier M4 pieces (fuel belt, automated charcoal pit, wood yield, splitter, turned buildings, pacing) are done; their write-ups are in the archive. This is the first remaining item in the M4 row: throughput diagnostics.

The M4 gate says a line "exposes a blocked output, and recovers when the blockage clears." The line already blocks and recovers (the pit holds its paid wood when the output is full; the generator pauses the pit under 30 W). What is missing is the observer showing it. Scope: in the observer HUD, name each automated stage on the fuel line (pit, fuel belt, splitter, generator buffer, furnace buffer) with its state (running, waiting for input, output full, unpowered) and a per-day count of charcoal moved, so a player can see where the line is stuck without reading the radio log.

Rules for this ticket: read-only diagnostics, no change to ticks or saves, no new belts or machines. Add a Node test that blocks the line and checks the reported state and the recovery. Specs to read first: [17 Automation](systems/17-automation.md) and [20 Observer](systems/20-observer.md). chef may replace this with a different first ticket; if so, edit this section in the same pull request.

## M6 Research ticket 11 notes (research-gate, 2026-11-28)

- **Measured** (30 days, households, crew picks) (people / idle days 21-30 / learned; off, research, research and fog): v8 197 12 / 23.8%, 12 / 18.1% Radio repair day 26.8, 12 / 17.7% Radio repair day 23.4; v8 4242 8 / 17.9%, 8 / 13.9%, 8 / 15.0% Radio repair day 27.5; v7 197 12 / 53.9%, 12 / 57.6% all four by day 26.6, 12 / 72.4% all four by day 25.5. 4242 is 8 with research off too (bunkhouse bill), so research and finds do not cost it people.
- The "v8 4242 people 10 to 8 with finds" seen after PR #155 compared against a fog-only run; with households on and research off 4242 also stops at 8, so it is the bunkhouse bill, not research. Runs are deterministic (repeat gives the same numbers).

## M6 Research ticket 8 notes (moved from docs/context/research.md, 2026-11-28)

- **Drainage** (`drain`): a field's door may be up to `DRAIN_REACH` (2) tiles from water (`fieldWaterAccess`; a drained field loads only with Drainage known).
- **Coppicing** (`coppice`, samples Wood 6, Boards 2; schema 17 projects migrate in `migrateFirstTechSamples`): a felled planted stand regrows from its stump in `COPPICE_GROW_DAYS` (1) to `COPPICE_WOOD` (6); grove keys `sprouts` and `coppiced` need it known.
- **Radio repair** (samples Radio parts 2, Fittings 2): `industry.mast` (`MAST_COST`) once the trade post and salvage bench stand; a call spends a radio part while the caravan is away (`mastCallWanted`) and brings it a day sooner; after a filled contract it hears a second offer (`mastContract`).
- **Measured** (30 days, households, research): Drainage taught day 6, v8 5150 people 4 to 6, idle 27.7 to 18.5%. Coppicing on v7 197: planted-stand wood 224 to 305. Radio repair at tick 0: v8 197 caravan visits 7 to 9.
- Ticket 9 **Art:** a three-step haze in the underlay hides deposits; a timber lookout; a scout with a pack and staff.
- Ticket 9 **Measured** (30 days; off / fog / fog with Field survey day 10): people v8 197 11 / 8 / 11, v8 4242 8 / 10 / 11, v7 197 12 / 12 / 12; idle days 21-30 18.1 / 25.1 / 19.4%, 13.9 / 18.0 / 15.8%, 57.6 / 61.3 / 40.9%.

## M5.6 More to build tickets (moved from docs/context/expansion.md, 2026-11-28) (approved 2026-11-26)

1. `content-registry`: one registry of items, recipes and buildings (id, tier, why it exists); a test for reachability and counts. No behaviour change.
2. `clay-bricks` (done 2026-11-27): brick kiln (Clay 3 in, 2 Bricks out, no fuel) near camp once a shelter stands; clay banks silt back after 6,000 ticks (the "clay pit"); 4 bricks upgrade a shelter to a cabin in place (`frontier/bricks.js`). Opt-in with `bricks: true` like Stakes, so the page and older suites are unchanged until ticket 7. A cabin lifts its settler's morale with stakes on.
3. `sand-glass` (done 2026-11-27): three sand bars on the shore near camp, a glassworks (Sand 3 in, Glass 2 out, no fuel) once the kiln fires, and glass for each cabin's windows (a cabin now costs 4 bricks and 2 glass). Opt-in with `glass: true` on top of `bricks: true`. Lamps are left for `crew-goods` (ticket 5), which needs glass too.
4. `salvage` (done 2026-11-27): three scrap piles in the foundry ruins near camp (finite); a salvage bench (Scrap 3 in, 2 Radio parts out, no fuel) once the furnace runs, 3 batches (`frontier/salvage.js`). Opt-in with `salvage: true`. The relay arc uses the parts.
5. `crew-goods` (done 2026-11-27, `frontier/comforts.js`): opt-in with `comforts: true` on top of `glass: true`. Three reed beds on the shore (they grow back); once the glassworks fires the crew builds a joinery (Wood 3 in, Furniture 2 out), a loom (Reeds 3 in, Clothing 2 out) and a lamp press (Wood 3 in, Lamp oil 2 out); each costs wood or reeds plus clay, no stone (stone runs out on v7 197). Goods are used straight from a stockpile, no job: one furniture per worker once, one set of clothes per worker that wears out after 3 sim days (lasting demand), a lamp (1 glass) for every two workers that burns 1 oil each night from dusk. With stakes on, each comfort pulls a worker's morale up (`COMFORT_PULL`). State is `save.comforts` (schema 12); `tests/frontier-comforts.js`.
6. `upgrades-upkeep` (done 2026-11-27, `frontier/upkeep.js`): opt-in with `upkeep: true`. The kiln, glassworks, salvage bench, joinery, loom and lamp press wear out after 6 batches and stop until repaired (3 boards from a stockpile, then 300 ticks down; the pit and furnace never wear, so the power chain is untouched). Once a station has worn, the workbench upgrades in place to a carpentry shop (6 boards, no stone) and repairs cost 1 board. Repairs and the shop draw boards straight from a stockpile like the comforts (no walking job); `upkeep.boards` joins the board accounting and the bench makes the boards owed (`upkeepBoardsNeeded`). Saved as `save.upkeep`, no schema bump.
7. `more-to-build-gate` (done 2026-11-27, `tests/frontier-more-gate.js`): on v7 seed 197 the crew builds at least 5 new building types on its own (7 in 16 days) and idle falls (34.7% to 26.0%; the 50% baseline is older, camp growth since lowered it). `world.js` `MORE_TO_BUILD` turns bricks, glass, salvage, comforts and upkeep on for New Colony; saves and every older suite keep their own flags.

Stakes and this lane each hold one open ticket branch (the AGENTS.md limit is 2). Both touch `goals.js`: merge `main` in before each merge.
