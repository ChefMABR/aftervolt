# Aftervolt systems handoff

Aftervolt is an original colony observer. The live colony is Frontier, an undeveloped map where the crew chooses its own goals and builds a settlement. The operator observes and can answer requests. The simulation runs locally on Windows. Relay Nine is no longer part of the simulation.

The long-term experience is watching the crew discover a problem, propose different responses, commit resources, coordinate work, and explain the outcome. Factory depth comes from material flows, spatial constraints, machines, recipes, rates, and tradeoffs. Start with four agents and one district, then expand when their needs generate reasons to do so.

## Pickup log

Newest six entries are kept here. Older Pickups were moved to [roadmap-archive.md](roadmap-archive.md#pickup-log-archive-moved-2026-11-27) on 2026-11-27 (grep it; never read whole).

## Pickup — 2026-11-27 (pixi-ground)

Renderer R2 done (display only, `pixi-renderer.js` and its test only). With the WebGL map on, ground chunks (12 by 12 tiles) are baked once by the existing art functions into a floor texture and a props-and-cliffs texture, canvases freed after upload, least-recently-shown cells dropped past 48M pixels, rebaked on a map, chunk-scale or far-view change. Panning only moves the world container; the 2D terrain layer is not redrawn. Same pixels as Canvas (mean difference 0.01 on v8 197). Headless render() JS time, Canvas to Pixi: standard pan 12.6 to 1.1 ms, zoom 0.4 17.2 to 0.6, huge zoom 0.3 13.0 to 0.9 (p95 21 to 13: a bake on entering new chunks). Next: R3 `pixi-objects`.

## Pickup — 2026-11-27 (pixi-seam)

Renderer R1 done (display only). `vendor/pixi.min.js` loaded on demand by `pixi-renderer.js`; `world.js` `render()` draws its base through `mapBase` (Canvas or Pixi under `#map`). View switch "WebGL map (trial)" or `?renderer=pixi`; Canvas default and fallback. Also fixed a reload crash: resuming an autosave threw before `alerts` was declared. Test `tests/renderer-pixi.js`. Next: R2 `pixi-ground`.
## Pickup — 2026-11-27 (blueprint-orders)

P1 ticket 3 done: `frontier/blueprints.js` (place, cancel, move, fit with reasons, plan into the camp goal), `build-menu.js` (menu, ghost, outlines), optional `save.blueprints`, `tests/frontier-blueprints.js`. Shelter blueprints wait for food rather than standing empty. Next: `blueprint-queue` (Build pane, states, crew proposals, cabin and M5.6 kinds). Details: docs/context/player-tools.md.

## Pickup — 2026-11-27 (hud-alerts)

P1 ticket 2 done (display only, no rule or save change). `alerts.js`: `AlertLog` raises one alert each for a crew question, contract offer, event forecast, blocked fuel-line stage, and settler arrival or leaving; toasts with Locate and a link over the map, last 30 in the Radio pane. Test `tests/hud-alerts.js`; `tests/m01.js` loads it. Next: `blueprint-orders` (ticket 3).

## Pickup — 2026-11-27 (early-stall)

- Two v8 early stalls fixed in the crew planner, not the map. Sparse: rations carried blocked the farm while thin berries blocked industry, so the crew idled to tick ~45k; v8 now plants when margin or berries are thin and starts industry once a crop is in (`farming.js`, `industry.js`). v8 4242 More to build: a cold night burned the generator's charcoal and the drive waited forever; a starved batch now asks the pit for a refill before the drive is stored (`power.js`). Tests: new `frontier-early-stall`, gate Sparse line 60,000 to 20,000.

## Pickup — 2026-11-27 (pixi-trial)

- Docs only. PixiJS spike (commit `20cdf75`, not merged; copy in project files `pixi-spike/`) bakes the code-drawn art into WebGL textures; panning JS cost 3 to 9 times lower, file:// blocks PNG textures. Recommendation and R1 to R6 tickets in [renderer.md](../context/renderer.md); Look 2 paused after B1 until chef decides.

## Pickup — 2026-11-27 (hud-resource-bar)

P1 ticket 1 done (display only, no save change). `frontier/resource-ledger.js`: `resourceLedger()` (stored + carried + machine buffers per item, state from the pressure ledger and food forecast), `foodRunway()` in days, and observer-side `ResourceRateLedger` (hourly samples, trend over the last sim day, "seen" items). `resource-bar.js` draws the bar from `refresh()`; chips use `itemIconHtml`, pulse on change (CSS, off under reduced motion). `tests/hud-resources.js`; `tests/m01.js` loads `resource-bar.js`. Not built: made/used per day split (needs production counters). Next: `hud-alerts`.

## Pickup — 2026-11-27 (art-anim-clock)

- Look 2 B1: `anim-clock.js` (loads before `item-art.js`; `world.js` `render()` calls `animClock.tick()`). `animFrame`/`animPhase` give every later motion ticket one shared, reduced-motion-aware clock. No visible change. Test `tests/frontier-anim-clock.js`; `tests/m01.js` loads it. Perf scenario reports clock cost. Next: A2 `art-stockpiles`.

## Pickup — 2026-11-27 (mapgen-gate)

- Map generator v8 ticket 7: `tests/frontier-mapgen-gate.js` (80 maps, workshop reached, richness by distance, perf) and v8 becomes the default (`world.js` page start and dialog, `tests/m01.js`). `terrain.js`: v8 asks for at least 2 patches per resource (one beyond the pocket) and, from attempt 3, camps only on well-connected land. Open: Sparse stalls on 7 of 20 seeds, and v8 4242 builds few More to build types (STATUS.md).

## Pickup — 2026-11-27 (more-gate)

- M5.6 ticket 7: New Colony starts with bricks, glass, salvage, comforts and upkeep on (`MORE_TO_BUILD` in `world.js`, page start and both setup configurations). Gate `tests/frontier-more-gate.js` (v7 197, 16 days, stakes on, against the plain colony): 7 new building types built by the crew, idle 34.7% to 26.0%. M5.6 is done.

## Pickup — 2026-11-27 (art-item-icons)

- Look 2 A1: `item-art.js` draws every item as its own shape (24 icons), used for stockpile goods, carried and staged goods, hover cards and the Inventory table. Display only, no rule or save change. Test `tests/frontier-item-art.js`; the art test loaders now include `item-art.js`. Next: B1 `art-anim-clock`. Notes: [art-plan.md](../context/art-plan.md).

## Pickup — 2026-11-27 (visual-audit)

Docs only. Headless audit of v7 and v8 at several zooms, times and camp sizes; Look 2 plan with 13 display-only tickets and the AI sprite generator research in `docs/context/art-plan.md`. Waiting on chef's approval; first ticket `art-item-icons`.

## Pickup — 2026-11-27 (mapgen-large-maps)

- Map generator v8 ticket 6: `large` (128 x 88) and `huge` (192 x 132) sizes (`FRONTIER_SIZES`, `MAPGEN_SIZES`, New world only in the setup dialog). `terrain.js` camp search scans just the start radius (huge build 1.6 s to 1.1 s, maps unchanged). `frontier-art.js` caches ground floors in 12 x 12 tile chunk canvases on maps of 10,000+ tiles (panning huge at zoom 0.3: about 105 ms to 17 ms). Benchmark `scenarios/frontier-large-maps.js [--browser]`, test `tests/frontier-large-maps.js`. Next: ticket 7 `mapgen-gate`. Notes: [map-generation.md](../context/map-generation.md).

## Pickup — 2026-11-27 (plan: P1 Player tools, docs only)

- chef asked for a better resource HUD and blueprints the crew builds when it can. Plan and 5 tickets in `docs/context/player-tools.md`, slotted after M5.7 `contract-gate`, approved by chef 2026-11-27 as written; next ticket `hud-resource-bar`. I3 keeps saved layouts, copy and paste and robots. chef also asked for item art (items drawn as what they are, also in stockpiles): a display-only lane slot beside P1 in `docs/context/visuals.md`; the visual audit thread writes its tickets. No code changed.

## Pickup — 2026-11-27 (mapgen-setup-ui)

- Map generator v8 ticket 5: New Colony gets a World generator select (Classic v7 default, New world v8 preview) with presets, grouped sliders, a map code box and a Show resources preview toggle. Display only; `world.js` builds the controls, `preview.js` takes `{ resources }`. The active settings line shows the map code. Checks in `tests/m01.js`. Next: ticket 6 `mapgen-large-maps`.

## Pickup — 2026-11-27 (mapgen-v8-cliffs-rivers)

- Map generator v8 ticket 4: `reliefApply` (`frontier/climate.js`) lays rivers (downhill to lakes) and elevation-contour cliffs with gaps after everything else; nodes, sites and camp do not move. Cliffs are biome `cliff`, `map.cliff(x, y)`, impassable (`surface` "cliff", `walkable` needs "land"); every port and deposit stays reachable. Next is ticket 5 `mapgen-setup-ui`. Test: `tests/frontier-relief.js`.

## Pickup — 2026-11-27 (salvage)

- M5.6 ticket 4: with `salvage: true`, three scrap piles sit in the foundry ruins near camp (`frontier/salvage.js`, item `Scrap`, finite), and once the furnace runs the crew builds a salvage bench (industry kind `salvage`, Scrap 3 in, Radio parts 2 out, no fuel) and makes 3 batches. Nothing spends radio parts yet (the relay arc, M6.5, will). Saves are schema 11; `tests/frontier-salvage.js`. Opt-in like bricks and glass, so the page and older suites are unchanged until ticket 7.
- M5.6 ticket 5: with `comforts: true` (and glass on), reed beds grow on the shore (`frontier/comforts.js`, item `Reeds`), and once the glassworks fires the crew builds a joinery, a loom and a lamp press (industry kinds `joinery`, `loom`, `press`; Furniture, Clothing and Lamp oil). The camp uses what they make straight from a stockpile (`advanceComforts`): furniture once per worker, clothes that wear out in 3 sim days, lamps (1 glass each, one per two workers) that burn oil every night. With stakes on each comfort lifts morale (`moraleComforts`). Saves are schema 12 with `save.comforts`; `tests/frontier-comforts.js`. Next: ticket 6 `upgrades-upkeep`.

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

