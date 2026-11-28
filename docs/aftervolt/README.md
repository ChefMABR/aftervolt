# Aftervolt systems handoff

Aftervolt is an original colony observer. The live colony is Frontier, an undeveloped map where the crew chooses its own goals and builds a settlement. The operator observes and can answer requests. The simulation runs locally on Windows. Relay Nine is no longer part of the simulation.

The long-term experience is watching the crew discover a problem, propose different responses, commit resources, coordinate work, and explain the outcome. Factory depth comes from material flows, spatial constraints, machines, recipes, rates, and tradeoffs. Start with four agents and one district, then expand when their needs generate reasons to do so.

Progress and history: one line per merged PR in [docs/context/LOG.md](../context/LOG.md); current state in [docs/context/STATUS.md](../context/STATUS.md). The old Pickup notes are in [roadmap-archive.md](roadmap-archive.md) (grep it; never read whole).

## Read in this order

1. [Roadmap and tracker](roadmap.md) gives the implementation sequence, acceptance gates, and open decisions.
2. [Simulation kernel](systems/01-kernel.md) and [world and navigation](systems/02-world.md) define runtime contracts.
3. Read the system spec named in the milestone before coding. Dependencies live in the tracker; state lives only in [STATUS.md](../context/STATUS.md).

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

