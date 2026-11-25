# 20 Observer interface, statistics, and decision inspection

The observer is Aftervolt's main interface. Make it possible to see what is happening, where it is happening, why it happened, and how it has changed. Start with diagnostics in M0.3 and expose each new system in the UI as it ships.

## Screen structure

- **Live world map.** Keep the isometric district central. Select workers, buildings, depots, vehicles, and deposits directly or search by name, item, or ID. Offer layers for material flow, reservations and deliveries, shortages, power, traffic, and construction. A row in any panel can focus its world location. Keep labels legible by zoom level and offer pinning to follow an entity.
- **Overview.** Show food runway, production and consumption rates, available power, stalled work, and urgent requests. Scope views to colony, district, or selected entity. Surface meaningful changes and allow drill-down from every aggregate.
- **Inspector.** Show the selected entity's current state, relationships, and recent events. Use contextual tabs for inventory, activity, and history where those views have data. Preserve map position when moving from a machine to its supplier or from a worker to their destination.
- **Statistics and history.** Provide sortable tables, time-range filters, trend charts with units, and the option to pin or compare a few metrics. Allow pause and inspection without advancing simulation time. Link chart events to the affected entities.

Use the existing cyberpunk art direction with durable contrast, clear typography, and restrained color for state. Keep detailed controls in dockable or collapsible panels and preserve room to watch the colony. Pair color with labels and icons. Support keyboard focus, reduced motion, and usable layouts at narrow widths. Review the [visual direction](12-visuals.md).

## What the observer can inspect

| View | Live data and explanation |
| --- | --- |
| Depot and storage | Exact per-item on-hand, reserved, and available amounts. Show incoming and outgoing commitments, cargo currently in transit, free capacity and filters. Link each claim to its job or project and show recent transfers with source and destination. |
| Agents | Current goal, task, route, needs, skills, commitments and next step. Show observed evidence, candidate plans considered, score contributions or proposal source, the chosen action and its outcome. Capture why a plan was abandoned and what changed. |
| Production | Configured recipe, per-batch inputs and outputs, work remaining, feed and output buffers, nominal and realized rates, power allocated, utilization and blocked time by cause. Link missing inputs to the last known upstream constraint. |
| Logistics | Cargo, origin, destination, owner, route, status, arrival estimate, delays and bottlenecks. Inspect belts, inserters, vehicles and robots as their milestones land. |
| Resources and districts | Known deposits, surveyed quantity and age, extraction rate, projected depletion, inbound supply and site constraints. Identify operator-visible facts separately from what the selected agent knew when it acted. |
| Utilities, economy and progression | Grid supply, demand and brownouts. Credits, prices and escrow. Project materials delivered and still needed. Research stages, contributors and blockers. |

## Live planning and communication

Add a **Plan** view to the agent inspector in M2. Show the selected agent's current goal as a small live diagram. Connect the observations that triggered it to candidate plans, the chosen plan, its active steps and dependencies, and the outcome. Cross-agent handoffs are links to the relevant request, commitment, and other agent. Show the step states queued, active, blocked, completed, and superseded. Attach compact decision summaries and evidence to nodes. For LLM-assisted decisions in M7, use recorded proposals, validation results, and summaries.

Keep a synchronized communication timeline for the selected agent or project. Show sender, recipients, message, simulated time and linked action. Distinguish observations, requests, offers, agreements, and reported outcomes. Clicking a handoff can focus the recipient or its destination on the map. Start with actual peer messages and selected district-radio events.

Update the graph from recorded events as simulation time advances. Keep node positions stable during updates. Allow live follow, pause, and inspection of an earlier decision without changing the simulation. Collapse finished branches and provide an equivalent text view. Share stable plan, step, message, and commitment IDs with the [autonomy spec](03-agents.md) and the [social spec](04-social.md). Build the graph lazily when the panel is open.

**M2 scenario:** A worker forecasts a ration shortage, compares growing and hauling, requests help, and receives an acceptance. The diagram shows the agreed handoff and the active tasks. Block a delivery route and verify the timeline and diagram show the previous plan being superseded and the replacement going active. Check that pausing or reviewing history leaves live state intact.

## Data contract

Read authoritative state through read-only snapshots and typed events with stable IDs, tick, cause and source. Separate current inventory from sampled history. Depot on-hand = available + reserved under the logistics accounting rules. Incoming and carried units are separate commitments and locations. Count physical units once in colony totals, and expose in-transit and work-in-progress locations when reconciling those totals. Define what each rate includes and display the averaging window. Label estimates and stale observations.

Capture compact decision records at meaningful choices, including the facts available at that tick, selected intent, alternatives evaluated, and completion or failure reason. For model-assisted choices, show the accepted proposal and its structured justification or validation result. Display these as decision evidence and summaries. Record rejections and fallback decisions where useful.

Maintain bounded local history with recent event detail and aggregated older samples. Refresh panels separately from the render loop, index by entity and event type, and virtualize long lists. Coordinate retention, save/load and headless reporting with the [simulation kernel](01-kernel.md). Mark gaps in recorded history.

## Delivery order

- **M0.3:** Establish production, meals, idle causes and command outcomes as repeatable diagnostics. Define event IDs, simulated-time units and the first counters.
- **M1:** Ship the location-aware inventory and cargo inspector with map focus and per-depot counts. Show why the next transfer has or has not happened.
- **M2:** Add agent decision inspection and linked radio events. Compare two seeded scenarios with identical crew and orders but different resources or access. Demonstrate a changed decision with evidence from each run.
- **M3 onward:** Add project, power, machine, freight, trade and research views as each system lands. Add trends and comparisons as data accumulates.

**Accept when** the observer can trace a drop in circuit output to a specific blocked or starved station, inspect how many units are held at the upstream depot and who claimed them, follow the resulting shipment, and see the evidence behind the worker's next decision. Verify that stock totals reconcile after pickup, delivery and reload and that opening panels leaves simulation outcomes unchanged.
