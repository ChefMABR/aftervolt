# 24 Colony challenges, pressure, and recovery

The normal colony needs reasons to plan, cooperate, build and expand. Simulate pressures through the world's actual constraints. Keep a stable workshop fixture for regression checks and add a progression scenario designed to create recurring decisions during ordinary play.

## First challenge — reliable food

Start the progression scenario with enough depot rations for the crew to prepare. Give starter hydroponics finite batch yield, a visible growth schedule, and a recurring low-output window. Daylight or a finite reachable grow input can drive that window. Choose the simplest dependency available in M2 and use the same forecast and production rules that normal agents see. Set the window and starting reserve so a crew that ignores the forecast falls short, while a crew that schedules and hauls an extra batch or stages stock ahead of time can recover. Emergency shipments remain the operator's backup.

In M2, test and tune a temporary remedy that uses real worker time and competes with refining or hauling other goods. A persistent pattern of narrow reserves or missed production then gives M3 agents a reason to propose the grow light. The commissioned, powered light must improve the low-output window enough to measurably reduce shortage risk and free worker time under the same starting conditions. Record the resource and power cost. Keep the existing steady scenario and forced-shortage fixture for their distinct regression roles.

## Expanding the pressure model

| Pressure | Warning evidence | Remedies available at that tier |
| --- | --- | --- |
| Ration runway falls | Free portions, meal demand, crop yield, delivery time | Stage meals, grow and haul early, request emergency rations |
| Near deposit depletes | Known remaining yield and consumption trend | Recover scrap, change priorities, survey reachable sources or import when trade is available |
| Buffers or access choke a line | Repeated starvation, blocked output, route delays | Change scheduling or layout, increase buffer capacity, add automation or crossings when unlocked |
| Growth outstrips local support | Housing, food and utility forecasts | Defer growth, increase capacity, propose expansion for operator approval |

Define each challenge with a cause, inspection signal, warning lead time, consequences, and executable remedies. Validate that agents can discover a remedy and reach its materials before the deadline. Progress from temporary responses to capital improvements that make the colony more resilient. Simulate consequences in stock, energy, uptime and workload. Any later incidents use seeded timing or explicit scenario events, with readable causes and recoverable outcomes. Let difficulty presets tune starting reserves, resource availability and recovery margins when world settings support them.

## Observer and delivery

Show trigger, forecast horizon, severity, affected locations, feasible responses and recovery in the observer. Link it to the agents' plan graph and the relevant inventory or production view. A shortage forecast should be visible early enough to watch agents respond.

After M2.2 and alongside M2.3, add a playable food-pressure scenario before the visual overhaul. Use it as the live planning demonstration and keep it available from New Colony once scenario selection is supported. M3 connects recurring pressure to construction. Review balance before making it the default start.

**Accept when** the food-risk forecast arises without editing a save, a scenario run with timely agent action recovers where a no-response control falls short, and the observer makes the cause and response visible. In M3, compare equivalent runs with and without the commissioned upgrade. Measure shortage duration, ending rations and worker time spent on emergency recovery.
