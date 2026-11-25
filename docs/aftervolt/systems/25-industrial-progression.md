# 25 Industrial progression, tools, fuel, and operating costs

The crew should feel the difference between surviving by hand and operating a factory. Each major upgrade relieves a measured constraint and introduces a new dependency or operating decision. The net gain must be visible. Agents can delay an upgrade when its supply chain is unreliable, and every new dependency needs a remedy available at that stage.

## Capability ladder

| Stage | What the crew builds | What it improves | What the crew now manages |
| --- | --- | --- | --- |
| Manual workshop | Hand tools, workbench, stock racks and handcart | Makes first components without a grid | Worker energy, meals, walking time, tool availability and slow batches |
| Fuel-powered workshop | Briquette press, fuel store, starter generator, wiring and grow light | Stabilizes crops and gives the crew a source of machine power | Fuel acquisition, local stock, generator uptime and competition for watts |
| Electrified production | Powered fabricator, motorized conveyors, inserters and buffers | Sustained output with fewer manual transfers | Load spikes, jams, buffer sizing, spare parts and access |
| Process industry | Wood or biomass preprocessing, tanks, pumps and refinery equipment | Denser fuels and advanced materials | Co-products, fluid storage, transport, competing feedstock uses and restart sequences |
| District-scale industry | Freight terminals, chargers, robot docks and modular power | More capacity and access to distant resources | Fleet fuel and charging, reserves, maintenance and shipment lead times |

## First playable power and crafting chain

These recipes are proposed M3 tuning defaults. Keep the grow-light kit and installation recipes in the [industrial catalog](14-industrial-content.md). Define stable IDs and ship only the dependencies needed by the slice.

| Batch | Inputs → outputs | Capability | Work |
| --- | --- | --- | --- |
| Cut support stock | 2 alloy → 4 brackets | Manual bench | 4 work s |
| Assemble bench tool | 2 brackets + 1 alloy → 1 bench tool | Manual bench, basic hand-work | 6 work s |
| Recover dry biomass | 1 unit drawn from a reachable dry-biomass cache → 1 dry biomass | Manual collection | 3 work s |
| Press fuel | 3 dry biomass → 2 briquettes | Manual bench with bench tool | 6 work s |
| Assemble alternator | 2 alloy + 1 circuit → 1 alternator | Manual bench with bench tool | 8 work s |
| Assemble starter generator kit | 1 alternator + 4 brackets → 1 generator kit | Manual bench with bench tool | 10 work s |
| Install starter generator | 1 generator kit → 1 commissioned generator | Valid footprint and reachable work tile | 12 work s |
| Make a cable segment | 1 alloy → 2 packed cable segments | Manual bench with bench tool | 4 work s |

Apply the existing energy and effort rules to manual work. Give strenuous jobs explicit drain values and observable work speeds during tuning. Tool requirements reserve a reusable tool for the duration of work. Return it on completion or cancellation. Add durability and repair later when the crew has parts and a working replacement recipe.

Put the starter biomass cache and bench on reachable ground. The cache is finite and sized to commission and test the first generator. For sustained operation, provide a low-rate manual source such as a reachable regrowing biomass plot. Keep starter crops and basic fabrication viable during a total outage, so the first fuel and replacement components can be made with the grid down. Install cables and the grow-light kit through normal construction. Require physical fuel deliveries rather than deducting from a global pool.

## Operating model

- **Fuel is inventory and electricity is delivered power.** Store fuel energy per item and active burn energy separately. A generator consumes physical fuel at its input and converts chemical energy to electrical energy using its efficiency. For a starting balance fixture, one 18 kJ briquette at 50% efficiency provides 9 kJ of usable electrical energy. At 150 W delivered, that is 60 simulated seconds.
- **Consumption follows load.** Begin with demand-following output up to rated power, with no idle draw in the first slice. Deduct delivered watts × tick duration from the electrical energy budget. Pause burns at no demand and persist active fuel energy across save/restore. Later fuels and machines can add startup costs, idle loss and different fuel compatibility.
- **Power has a network.** Use the power spec for connected components, allocation and brownouts. For the fixture, a 150 W generator can supply a 90 W grow light and has 60 W spare. Add a competing load in a scenario to verify prioritization. Show physically disconnected, fuel-starved, and underpowered as separate states.
- **Machines replace or amplify labor.** M4 should provide at least one manual and powered recipe route to the same component. A powered route consumes feedstock and electricity and can run unattended when its handling is configured. Compare realized throughput, worker energy and fuel spent using measured work under equivalent demand, including time spent hauling fuel.
- **Agents plan a fuel runway.** Forecast from fuel on hand, committed and incoming shipments, current burn energy and expected load. Weigh postponing a build, rerouting fuel, reducing load, or investing in a better supply chain. Keep reserves for critical consumers and a manual recovery path.

The observer shows the dependency chain from source and recipe to tool, equipment, installation, fuel buffer and load. It explains why an upgrade was chosen and what recurring work it created or removed.

**Accept when** agents can build, fuel and connect the starter generator from manual capabilities, the powered light measurably improves the food-pressure scenario, and fuel exhaustion triggers a visible loss of service that the crew can recover from without electricity. Verify energy accounting and save/restore mid-burn. In M4, demonstrate that the powered route can save net worker time after including fuel and logistics labor.
