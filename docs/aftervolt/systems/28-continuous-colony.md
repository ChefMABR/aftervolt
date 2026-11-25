# 28 Continuous colony goals and open-ended growth

The colony has no final victory state. Completing a board target, workshop or outpost closes a project and changes what the colony can do next. Survival, upkeep, coordination, and opportunity assessment continue. The world can reach periods of stability. Agents can work on worthwhile improvements or show what they are waiting for without filling storage or building duplicates to stay busy.

## Goals the crew can generate

| Goal family | Evidence | Possible responses as capabilities unlock |
| --- | --- | --- |
| Keep the colony supplied | Forecast food, fuel or spare capacity below target | Replenish reserves, change schedules, expand farms or secure a fallback supplier |
| Improve the factory | Repeated blocked time, high hauling effort, or demand above throughput | Change priorities, move storage closer, duplicate a bottleneck station, or automate material flow |
| Maintain what exists | Wear, breakdowns or recurring supply outages | Repair equipment, make spares, reserve fuel, or add redundant supply |
| Grow the workforce | Persistent unmet labor demand, suitable land, food and care capacity | Propose housing, increase food output, support voluntary household growth, or redistribute work |
| Expand the district network | Depleting deposits, scarce land, missing inputs, or a promising trade route | Survey, compare local upgrade and trade options, stage an outpost kit, and request operator authorization |
| Develop capabilities | A persistent problem that current tools solve poorly | Compare known prerequisites, build enabling equipment, and later run cooperative research |

Agents generate candidates from observed evidence and eligible capabilities. Examples include producing a replacement tool after one is lost, adding a stockpile after sustained congestion, and preparing a second farm when projected demand exceeds output. Reflect individual priorities and let proposals, peer commitments and shared resource claims coordinate work. Use thresholds, cooldowns and a project budget to prevent oscillation and speculative overbuilding. Compare expected benefit against labor, materials, serviced land, ongoing demand and risk. Resume or replace interrupted goals as conditions change.

When a project finishes, release commitments, update capability and inventory evidence, and reassess on the next planning interval. Reassess when harvests arrive, a route changes, stock crosses a threshold, a new capability is commissioned, or the operator responds. A periodic bounded check catches missed changes. Keep critical needs above discretionary projects.

## Operator role and real limits

Use the [expansion readiness rules](19-expansion.md). Agents propose a destination and prepare supplies. Operator authorization opens each new district. While waiting, agents can maintain services, pursue viable local improvements, or update the proposal. A finite map can run short of land or materials. Expose that constraint and use trade, reconfiguration, renewable sources or an authorized new district when available. Record goals that are viable, blocked by current world conditions, awaiting operator approval, or unavailable because the required mechanic has not shipped.

The observer shows active and candidate colony goals, why a goal matters now, expected operational cost and benefit, prerequisites, and what changed after completion. Retain individual agent decision and handoff links. Distinguish a completed project from the state of the colony as a whole.

## Delivery order

- **First pass implemented:** Frontier reassesses after the workshop and can replenish food, reroute cargo, or add storage after sustained crop backpressure. See the [roadmap](../roadmap.md) for save, material accounting and repeatability evidence. The next HUD pass makes these goals easier to follow.
- **M4–M5:** Add fuel reserves, process reliability, maintenance and trade goals when the corresponding actions become available.
- **With housing and M6 expansion:** Add population and district objectives, readiness and operator authorization. Test across multiple growth and expansion cycles.

**Accept when** the same planning system runs after the first workshop, two contrasting worlds justify different follow-on goals, and the crew takes useful action when a new constraint appears. Verify long-run food and material accounting and bounded project counts. In a stable run, verify the observer explains why no improvement is currently worth starting. Later, verify growth can continue through multiple authorized districts with a sustainable workforce and supply network.
