# 17 Material handling and factory automation

**Starts in M4. Depends on [production](06-production.md), [logistics](07-logistics.md), [power](09-power.md), and [factory control](15-factory-control.md).** Workers first build and supply stations by hand. Automation is equipment they must manufacture, install, configure, and sustain.

| Capability | Gate | New bottleneck |
| --- | --- | --- |
| Powered conveyors and chutes | Fabricated rollers, frames and drive motors | Belt capacity, corners, merges and backed-up outputs |
| Inserters and loaders | Fabricated grips, bearings, motors and controls | Reach, orientation, swing time, energy and transfer size |
| Filtered routing and buffering | Sensors, junctions and controllable feeders | Priority, starvation, throughput and buffer sizing |
| Unattended production cells | Automated feeds, power, clear outputs and configured work orders | Coupled outages, co-products and maintenance |
| Repeatable factory modules | Proven layout, verified bill of materials and construction capacity | Deployment cost and site-specific connections |

Conveyor segments declare direction, lane or slot capacity, cadence and endpoints. Inserters declare pickup/drop ports, reach, filters and transfer capacity. Their states are idle, picking, carrying, dropping, blocked and unpowered. Once picked, cargo belongs to the inserter until delivery or explicit recovery. Reserve destination capacity before pickup when possible. A stalled inserter retains its load. Resolve contention deterministically. Splitter fairness, filter precedence, and merge behavior get independent fixtures.

A machine cell can run without a worker present only when its input handling, output handling, recipe configuration, and power are in place. Agents propose upgrades using observed hauling hours, shortages and blocked time. Estimate build cost, payback in labor hours and power headroom. Keep a manual bypass where a critical line needs one. During upgrades, drain or recover items before removing equipment. Add wear and replaceable parts when upkeep introduces actionable choices.

Report realized transfers per minute, machine utilization, power shortfall, blocked ports and labor hours reclaimed. Animate direction, loads, and inserter motion from engine state. Include packed kits, installed variants and clear blocked/unpowered visuals.

Use [factory access and crossings](23-factory-access.md) for pedestrian barriers, overpasses and buried belt routing. Ship blocking equipment with an achievable remedy at the same stage.

**Accept when** agents bootstrap a powered line from manual work, configure and run it unattended across a full shift, diagnose a blocked output and recover it. Save and reload with cargo on a belt and in an inserter. Reconcile all material.
