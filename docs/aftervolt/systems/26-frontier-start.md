# 26 Frontier start, resource gathering, and the first workshop

**M3A precedes the powered M3 build.** Add a playable Frontier start with an undeveloped landscape and no depot, refinery, workshop or grid. Keep Relay Nine and Food Pressure as existing starts. Begin with an authored frontier fixture. M4 can generate equivalent starts from seeds using the same bootstrap validation.

## Starting conditions

Four workers arrive with basic hand-tool kits, four carried ration portions each, and a common campsite marker with no inventory. The marker gives them a meeting and planning location. A worker has eight cargo slots, including one per ration or tool kit. A tool is necessary for some work and occupies a slot even while in use. No worker begins with construction materials. Validate that workers can reach starter resources and have an accessible footprint for the first storage and production buildings before starting the scenario.

| Source | Manual gathering | Later improvement |
| --- | --- | --- |
| Trees and brush | Collect fallen wood by hand. Fell reachable trees with a hand tool. Trees have finite yield. | Replanting and forestry jobs renew supply on a growth schedule. |
| Loose stone and clay | Pick up stone, gather clay from reachable banks | Quarry or excavator increases throughput and needs a larger footprint and power. |
| Exposed ore seam | Chip ore at a walkable face with a hand tool | Build a miner on the deposit. It draws from the same finite node and adds output and fuel or power needs. |
| Biomass | Collect dry brush or turn wood into charcoal | Press briquettes for the starter generator and use efficient processing later. |
| Edible plants and water | Forage finite patches and use a reachable water collection tile | Establish farm plots and eventually hydroponics with a dependable water chain. |

Provide forage as a reachable bridge to farming, including a reserve route if the closest patch is depleted. Water uses portable containers when that mechanic is introduced. The first plot can use a declared adjacent water source and manual watering time, with the source exposed in the inspector.

## Food and renewable supply

| Source | Starting behavior | Planning tradeoff |
| --- | --- | --- |
| Berries | Gather ripe portions from discoverable bushes. Each bush has a limited harvest and recovers on a visible schedule. | Quick food nearby, with periods when the patch has nothing ripe. |
| Apples | Harvest ripe fruit from standing orchard trees. Felling yields wood and any remaining ripe fruit once, then removes future harvests. | Keep an orchard for recurring food or cut it for urgent construction and fuel. |
| Fish | Craft a simple fishing kit at the bench. Fish from reachable banks with a known stock limit and recovery rate. | A second food route where water is accessible, with labor, equipment and depletion costs. |
| Farm crops | Collect starter seed from wild plants, build a watered plot, plant, tend and harvest. Retain part of the harvest for seed or process seed through a simple defined recipe. | More predictable yields in exchange for land, water, labor and lead time. |

Use one nourishment model for all food. Give each edible item a per-unit meal value so the forecast can compare fish, fruit and crops against ration demand. Define any preparation requirements in the recipe data. Expose near-term edible supply separately from future harvests and protected seed stock.

Saplings are a limited physical item. Initially obtain them by collecting from suitable mature trees on a recovery schedule. Planting consumes a sapling and reserves a viable tile. Planted trees mature through visible stages and later replenish the food or timber supply. Track orchard and timber varieties separately. Agents can reserve mature seed trees, dedicate land to replanting, and keep a reachable fallback source of saplings so clearing one stand does not end forestry. Validate seed and sapling recovery on each generated Frontier map.

### Harvest yields and item drops

Define yields per node type and action. Picking an orchard tree transfers its ripe apples and keeps it standing. Felling it yields timber, any ripe fruit still on it, and a sapling if one is currently available. A timber tree can yield wood and a sapling. Treat ripe fruit and available saplings as tracked stock so prior picking or collection reduces what felling can yield. Test a deterministic example of four wood, two ripe apples and one available sapling. Clear the tree and produce the yield exactly once.

Use a recoverable item pile at the reachable work tile for goods the worker leaves behind. Workers can take only what fits, and later collection uses normal cargo and source claims. Piles need a stable ID, location and exact counts in the observer and saves. Test partial pickup, competing collectors, a closed route and restore after felling. Reconcile each item across standing nodes, ground piles, worker packs, storage, consumption and planting.

Let the crew choose whether to eat apples, reserve them for meals, or store them. Compare immediate wood demand with future orchard yield before felling. Keep or plant scarce saplings based on future food and timber needs, and use timber for committed construction or fuel. Show choices and uncollected drops in the observer.

M3A.3 ships berries and a basic farm. Add apples, multi-item harvests, ground pickup and replanting as follow-on Frontier content alongside forestry. Fishing is a separate slice. Verify that protecting an orchard can solve food risk on one layout and that farming or fishing is a better investment where fruit is scarce.

## What agents know about advancement

Agents can inspect currently known capabilities, discovered prerequisites, estimates of labor and resources, and expected benefits. Give the early tiers an explicit capability graph that distinguishes owning knowledge from having the tools, fuel or buildings to use it. The manual bench, furnace and workshop are capability milestones. Later the generator and powered fabrication require their own materials and operating supply. Formal cooperative science arrives in M6 through [research and industrial tiers](11-research.md).

When comparing projects, agents can see that a furnace enables alloy and that a workshop enables a miner. They should choose what to pursue based on the current bottleneck. Hazards and resource locations still require observation or reports. The observer shows available capabilities, missing prerequisites, agent proposals, and the next feasible steps toward a selected capability. See [industrial progression](25-industrial-progression.md).

## Starter content and footprints

These are proposed tuning values. One tile is the shared ground scale. All sizes exclude any required exterior interaction tile.

| Building or site | Footprint | Starter requirement | Capacity or role |
| --- | --- | --- | --- |
| Stockpile | 2×2 | 2 wood and 2 stone | 24 cargo slots, choose a filter or mixed goods |
| Workbench | 2×1 | 4 wood and 2 stone | 8 input and 4 output slots, one operator |
| Charcoal pit | 2×2 | 4 stone and 2 clay | 8 input and 4 output slots, one operator |
| Stone furnace | 2×2 | 6 stone and 4 clay | 8 input, 4 fuel and 4 output slots, one operator |
| Farm plot | 2×2 | 2 wood, one reachable water source and one seed packet | One crop batch and 6 output slots |
| Workshop | 3×2 | 6 boards, 4 stone and 4 metal fittings | 12 input and 8 output slots, one operator, advanced tool and miner fabrication |
| Starter miner | 2×2 | Crafted miner kit, intended ore footprint and reachable loading tile | 6 output slots, manual input feed for fuel if configured as a direct-fuel machine |

Store each item as an integer quantity with a declared cargo slot cost. Start with one slot per listed unit for predictable capacity. Allow a project to receive its bill of materials in several visits through dedicated site staging. Builders should never have to carry an entire structure at once. When a station or stockpile fills, agents can use its contents, reserve downstream space, change priorities, add storage, or stop gathering that input.

## First recipe chains

### M3A.2 — Move beyond the full stockpile

The M3A.1 crew can commission a stockpile and gather into its free space. Add a persistent next goal so a full stockpile can prompt production. Give it an explicit demand for boards, such as staging the board requirement for the future workshop. Compare existing board stock, available wood, food runway and reachable bench sites. Use the stocked materials for a workbench project, run the timber recipe, and reserve the boards for progression. Do not require a completely full stockpile before proposing the bench. Pause discretionary production when food needs attention or the board target is met.

Keep the bench input and output physically separate from the stockpile. Reserve space before transporting wood or taking finished boards. If raw stock occupies all shared slots, use wood and stone from storage for the project and use existing building buffers or staged material to make room. Show the next objective, required materials, active work, and blocked reason. Preserve site materials, operator claims, and work in progress across saves.

Verify an uninterrupted fresh Frontier run commissions a bench and crafts and stores boards. Include a start from an already-full M3A.1 stockpile and prove that the crew can progress without operator intervention. Leave farming, charcoal, and smelting to the following Frontier slices.

| Route | Starting batch | Work location |
| --- | --- | --- |
| Gather supplies and feed the crew | One forage yield → edible portions. Use seeds gathered alongside edible plants to plant the first crop. | Resource tile or farm plot |
| Process timber | 2 wood → 3 boards | Workbench |
| Produce charcoal | 3 wood → 2 charcoal | Charcoal pit |
| Smelt metal | 3 ore + 1 charcoal → 2 alloy | Stone furnace |
| Make fittings | 2 alloy → 4 metal fittings | Workbench |
| Replace hand tools | 1 alloy + 1 board → 1 hand-tool kit | Workbench |
| Fabricate drive components | 2 alloy + 2 metal fittings → 1 drive assembly | Workshop |
| Assemble miner kit | 1 drive assembly + 4 metal fittings + 2 boards → 1 miner kit | Workshop |

Simple construction and hand gathering are available from the start. Build the bench and furnace from raw resources, without requiring products made in either building. Treat charcoal pit wood as its sole consumed input for the starter batch. For the miner, use the fuel model in [industrial progression](25-industrial-progression.md). Manual mining stays viable if fuel is unavailable. Introduce belts and powered inserters later. Keep the original Relay Nine scenario recipe data available for its regression fixtures.

## Agent decisions, space, and presentation

Generate goals from food runway, stock space, accessible deposits and repeated effort. Workers can scout from reachable terrain, share known resource facts, reserve a footprint, and expand a build order into gathering, crafting, hauling and install jobs. Replan when a node depletes, a storage buffer fills or a candidate footprint cuts off a route. Compare the labor saved by a miner with its material cost, fuel and operating workload. Food and access can justify a different build sequence on a different start. Validate alternate layouts without requiring a single scripted order.

Render footprints from shared definition data. Keep a worker smaller than a doorway and visibly smaller than a furnace or workshop. Match foundations, collision, interaction tiles and sprite anchors. Distinguish vertical art overhang from ground occupancy. Show resource density and depletion, felled trees, carried material and staged parts at construction sites. Review a size comparison sheet and normal-zoom day/night views with workers beside each building.

**Accept when** a fresh frontier run reaches a stockpile, renewable food, workbench, furnace and working workshop without operator deliveries. A second scenario should make deposits, food, or build space different enough to justify a different early priority. Verify an overfull buffer or exhausted node causes a visible replan, that workers can build using multiple delivery trips without exceeding personal capacity, and that the first miner is useful under sustained ore demand after accounting for fuel. Preserve the offline launch and prior scenarios.
