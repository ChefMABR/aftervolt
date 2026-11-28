# Roadmap and implementation tracker

This file is the plan: scope, dependencies and the gate for each milestone. Which milestones are done, in flight or next lives only in [docs/context/STATUS.md](../context/STATUS.md). Ideas that are not tickets yet are in [docs/context/BACKLOG.md](../context/BACKLOG.md). The prototype is the starting point. Estimates, thresholds and balance values in the specs are proposed tuning defaults.

| ID | Depends on | Coding scope | Completion evidence |
| --- | --- | --- | --- |
| M0 | Prototype | Fixed ticks, typed commands, deterministic ordering, snapshots, replay fixtures, diagnostics | Fixed-tick parity and save/replay checks pass. Direct launch remains in place and browser control handlers pass in the headless harness. |
| M1 | M0 | Spatial inventories, physical hauling, claims and walkable station access | Ore travels to the refinery, alloy to the press, and circuits to the depot. The baseline fed the crew for three sim days. Transfer accounting holds during interruption and reload. |
| M2 | M1 | Food forecasts, peer commitments, live Plan view, Food Pressure start and initial art pass | Agents compare food responses, coordinate deliveries and replan after a route closes. Early preparation averts a shortage. See the implementation notes for verification limits. |
| M3 | M2 | Frontier startup, workshop and continuous goals. Relay Nine fuel-powered construction. | Frontier builds a working workshop and responds to further needs. The Relay Nine grow light improves reliability under a matched ration shock. See implementation notes for verification limits. |
| M4 | M3 | Belts, buffers, splitters, automated machines, wider terrain and throughput diagnostics | A physical production line runs, exposes a blocked output, and recovers when the blockage clears. A brownout throttles production and recovers predictably. |
| M5 | M4 | Example contracts, district credits, local orders, trade, escrow and external delivery | A buyer and seller settle a partial trade, then cancel the remainder and recover all unused escrow. A disrupted shipment has a visible recovery path. |
| M5.5 | M5 | Morale per worker, settlers who leave, seeded forecast events with a way back | A crew that responds to an event or low morale does measurably better than one that does not, and the observer shows why. |
| M5.6 | M5 | More to build: content registry, clay to bricks, sand to glass, ruin salvage, goods the crew uses, upgrades and upkeep | On v7 seed 197 the crew builds at least 5 new building types on its own and idle time with 8 workers falls. |
| M5.7 | M5 | Caravan contracts, spending the treasury, caravan personalities, clearing land for goods wood | The crew accepts and fills a contract on time and the credits change what it builds next. |
| P1 | M5.7 | Player tools: resource bar, alerts with Locate, build menu, blueprints the crew builds when it can, build queue | On v7 seed 197 three blueprints placed on day 2 are all built by day 6 without starving, and a run with none saves as `main`. |
| M5.8 | M5.5, M5.6 | Households and people: bunkhouse, households, births, dependents, rehousing, traits, skills, settler candidates | A full bunkhouse blocks growth until the crew builds housing; a dependent grows into a worker; a trait changes a choice the observer can name. |
| M6 | M5 | Cooperative research, science lab, visible tech tree and tiers, player-picked projects, scouts and fog, seasons, second biome, need-led expansion | Multiple agents contribute to a project that consumes research supplies and unlocks an industrial capability. Agents use the capability to address a measured bottleneck. |
| I1 | M6 | Process industry and power storage: water, pumps, tanks, separators, kilns, a fluid chain with co-products, batteries, pole tiers 2 and 3 | Finite sources, fluid capacity and a co-product blockage the crew diagnoses and resolves; a battery carries a brownout. |
| M6.5 | M6, I1 | The relay: restore it in 3 or 4 stages, milestones, scenarios with a result screen, ending and endless play | The default map reaches the ending through research, trade and growth, and play continues after it. |
| I2 | I1, M6 | Freight and vehicles: handcart, roads, fuelled cargo vehicle, a second camp linked by road, canal freight, crossings and bridges | A fuelled vehicle moves a physical shipment between districts and recovers from a fuel shortage and a closed route. |
| I3 | I2 | Controls, advanced blueprints and robots: machine scheduling, threshold signals, standing policies, saved layouts and copy and paste (simple blueprints are P1), cargo and construction robots | A threshold rule changes a route without a worker; a robot builds a placed blueprint and recovers through dock contention and reload. |
| I4 | I3 | Advanced fabrication and the 150 to 250 item catalogue | At least two viable district-scale strategies with distinct tradeoffs and repeatable late-game demand. |
| M7 | M6 | Richer memory and optional local language model adapter, district-scale balance, art and accessibility polish, resident role, chat, sandbox, settings and save slots | Model-disabled play completes the scenario. Invalid or stale model suggestions leave state valid. Larger district meets measured performance and remains inspectable. |

**Order (approved by chef 2026-11-26; P1 approved 2026-11-27):** M5.5 with M5.6 beside it, then M5.7, P1, M5.8, M6, I1, M6.5, I2, I3, I4, M7. A display-only Look 2 lane can run beside any of them. Targets and ticket sketch: [expansion.md](../context/expansion.md).

**Archive.** Completed M0–M3 notes, audits and old ticket write-ups are in [roadmap-archive.md](roadmap-archive.md). Grep it when a ticket needs history; never read it whole. Old ticket sections from this file moved there on 2026-11-27.

## Decisions to revisit with evidence

| Topic | Working direction | Review at |
| --- | --- | --- |
| Agent cognition | Local scored goals and bounded planning first. Optional language generation later. | M2 behavior review, M7 adapter |
| Player authority | Agents propose construction and districts. The player can help as a district partner and authorizes district openings once readiness passes. A resident role is an optional later prototype. | Frontier partner loop and M6 expansion |
| Ownership | Shared starter inventory. Introduce district credits and explicit owners with escrow. | M5 |
| Clock | 151 simulated seconds per day initially, preserving the current display pace. | M2 farm and nutrition balance |
| Runtime | Browser Canvas and plain JS on Windows. Benchmark before choosing desktop packaging or new tooling. | M4 performance review |
| Visual production | Original procedural and AI-generated assets coordinated through an asset manifest. | Every visual review |

When starting a ticket, record scope, dependencies and acceptance evidence in the system note in `docs/context/`. Record progress and known bugs in STATUS.md, not here.

