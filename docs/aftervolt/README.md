# Aftervolt systems handoff

Aftervolt is an original colony observer. The live colony is Frontier, an undeveloped map where the crew chooses its own goals and builds a settlement. The operator observes and can answer requests. The simulation runs locally on Windows. Relay Nine is no longer part of the simulation.

The long-term experience is watching the crew discover a problem, propose different responses, commit resources, coordinate work, and explain the outcome. Factory depth comes from material flows, spatial constraints, machines, recipes, rates, and tradeoffs. Start with four agents and one district, then expand when their needs generate reasons to do so.

## Pickup log

Newest six entries are kept here. Older Pickups were moved to [roadmap-archive.md](roadmap-archive.md#pickup-log-archive-moved-2026-11-27) on 2026-11-27 (grep it; never read whole).

## Pickup — 2026-11-27 (dead-code)

- Code health ticket 3: removed `fireLost` (`frontier/stakes.js`) and `cabinFor` (`frontier/bricks.js`), both never called. A scan of method names in `frontier/` and `world.js` found no other unused name. Behaviour-neutral; full suite 76/76 pass locally (CI down). Ticket 4 `save-split` next, after chef's go.

## Pickup — 2026-11-27 (hud-alerts)

P1 ticket 2 done (display only, no rule or save change). `alerts.js`: `AlertLog` raises one alert each for a crew question, contract offer, event forecast, blocked fuel-line stage, and settler arrival or leaving; toasts with Locate and a link over the map, last 30 in the Radio pane. Test `tests/hud-alerts.js`; `tests/m01.js` loads it. Next: `blueprint-orders` (ticket 3).

## Pickup — 2026-11-27 (early-stall)

- Two v8 early stalls fixed in the crew planner, not the map. Sparse: rations carried blocked the farm while thin berries blocked industry, so the crew idled to tick ~45k; v8 now plants when margin or berries are thin and starts industry once a crop is in (`farming.js`, `industry.js`). v8 4242 More to build: a cold night burned the generator's charcoal and the drive waited forever; a starved batch now asks the pit for a refill before the drive is stored (`power.js`). Tests: new `frontier-early-stall`, gate Sparse line 60,000 to 20,000.

## Pickup — 2026-11-27 (pixi-trial)

- Docs only. PixiJS spike (branch `claude/project-thread-7lid3u`, commit `20cdf75`, not merged) bakes the code-drawn art into WebGL textures; panning JS cost 3 to 9 times lower, file:// blocks PNG textures. Recommendation and R1 to R6 tickets in [renderer.md](../context/renderer.md); Look 2 paused after B1 until chef decides.

## Pickup — 2026-11-27 (hud-resource-bar)

P1 ticket 1 done (display only, no save change). `frontier/resource-ledger.js`: `resourceLedger()` (stored + carried + machine buffers per item, state from the pressure ledger and food forecast), `foodRunway()` in days, and observer-side `ResourceRateLedger` (hourly samples, trend over the last sim day, "seen" items). `resource-bar.js` draws the bar from `refresh()`; chips use `itemIconHtml`, pulse on change (CSS, off under reduced motion). `tests/hud-resources.js`; `tests/m01.js` loads `resource-bar.js`. Not built: made/used per day split (needs production counters). Next: `hud-alerts`.

## Pickup — 2026-11-27 (art-anim-clock)

- Look 2 B1: `anim-clock.js` (loads before `item-art.js`; `world.js` `render()` calls `animClock.tick()`). `animFrame`/`animPhase` give every later motion ticket one shared, reduced-motion-aware clock. No visible change. Test `tests/frontier-anim-clock.js`; `tests/m01.js` loads it. Perf scenario reports clock cost. Next: A2 `art-stockpiles`.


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

