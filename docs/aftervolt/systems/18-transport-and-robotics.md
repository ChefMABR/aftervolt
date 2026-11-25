# 18 Vehicles, fuel and robotics

**Start with manual hauling in M1 and belt handling in M4. Add vehicles and robots through I2.** Use the [logistics](07-logistics.md) transfer contract for every mode, with real source cargo, ownership, loading, arrival and unloading. A shipment can change modes through an explicit transfer at a terminal.

| Mode | Best use | Infrastructure and constraints |
| --- | --- | --- |
| Worker carries or handcart | Startup, short runs, emergency fallback | Time, energy, routes and walkable access |
| Conveyor | Continuous local flow | Fixed route, loaders, power, port capacity |
| Ground cargo vehicle | Flexible jobs between industrial sites | Road access, depots, service parts, fuel or charging |
| Canal freight | High-volume flows between districts | Navigable water, terminals, loading time and schedules |
| Cargo and construction robots | Flexible delivery or building inside service coverage | Workshops, controllers, actuators, batteries, docking, charging and replacement parts |

Vehicles have cargo capacity, compatible paths, loading ports, dispatch state, usable energy, and service state. Before departure, budget travel, waiting, unloading, and a return or refueling leg with reserve. Idle fuel use is a vehicle property. Dispatch can select fixed schedules or fulfillment jobs. Failed routes, queues, unavailable terminals and breakdowns create recoverable state and a new logistics decision.

Fuel is manufactured, imported or delivered through inventory. Early liquid fuel can come from a process-industry recipe and move in tanks or canisters. Track volume and usable energy separately with explicit conversion and capacity. Electrified vehicles and robots use stored energy and draw grid power while charging. Compare supply reliability, range, capacity and uptime. Stage an emergency recovery for stranded cargo and avoid designs that require fully operational freight to obtain the first fuel or charger.

Robots are manufactured independently of the workers. Use a shared dispatch pool for bounded delivery and construction tasks. Check payload, destination, coverage, energy and charger availability before assignment. A construction robot executes approved project jobs and accounts for kits and labor. Workers still decide what to build and which needs take precedence. Add congestion and dock queues before increasing fleet size. A grid outage should park or strand units predictably, preserve cargo and offer recovery.

Provide vehicle and robot silhouettes, cargo and docking animation, a route overlay, charge/fuel indicators and visible waiting states. Include sound and light variation where it helps an observer follow operations.

**Accept when** a fueled vehicle moves a physical shipment between districts, a robot completes work from a project or delivery queue, and both systems recover predictably through fuel shortage, dock contention, interruption and reload.
