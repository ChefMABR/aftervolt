# 23 Factory access, crossings, and recoverable constraints

Every gameplay constraint needs at least one solution the crew can discover and execute with reachable tools and supplies at that stage. Preserve meaningful tradeoffs in space, materials, time and throughput. Surface the blocker before the crew commits to a layout, and give them a recovery path when circumstances change.

| Constraint | Early solution | Later upgrade |
| --- | --- | --- |
| Solid footprint interrupts a worker route | Route around it, rotate or relocate the building, or reserve a pedestrian aisle | Raised walkway where terrain and span permit |
| Conveyor divides a yard | Leave an aisle around its end, reroute the belt, or hand-haul across a gap | Worker overpass or covered belt segment with a walkable surface above |
| Canal cuts access to supplies | Use an existing crossing, stage stock on the reachable side, or build an available bridge from accessible land | Freight terminal and canal transport |
| A new crossing needs parts normally delivered through its blocked route | Deliver parts before closing access, use reachable stock, retain a bypass, or dismantle a reachable segment to reopen the route | Redundant routes and staged construction blueprints |

## Rules for construction and navigation

- Track occupancy by tile and layer. Extend the single-layer M1 map in M4 to represent surface paths, elevated walkways, and buried belt segments. Ramps or stairs create explicit pedestrian links. Buried belt endpoints create cargo links with a span limit and clearance rules. They never add pedestrian links themselves.
- Give surface conveyors an explicit crossing rule. Introduce pedestrian-blocking conveyors alongside a viable routing or crossing option, using authored aisles for the first layouts. Keep belt flow and worker routes independent. Show both layers in the observer and render entrances, ramps and portals where the links actually are.
- Preview placement and every construction phase against reachable work tiles, housing and food routes, and station access, including the ability to reach and build the crossing itself. Schedule bridge or underpass work before closing the alternate route. Refuse ordinary placements that strand people or block essential services when no executable mitigation is staged.
- Expose the blocked edge, disconnected endpoints, and candidate remedies to agents. Compare detour time, throughput, space and build costs. Let the crew reroute, phase the project, recover reachable equipment, or suspend an unnecessary expansion. Show the chosen remedy and why in the observer.

**Accept when** two valid starting layouts lead agents to choose different fixes for the same conveyor-access problem, a crossing can be supplied and completed before the detour closes, and removing it exposes a viable recovery. Verify that an underground belt carries cargo under a working surface path and an overpass carries workers over a running belt without mixing their routes.
