# 14 Industrial content and progression catalog

**Author against 06, 08, 11, and 13.** Aftervolt's end-state target is a content-rich industrial sandbox. The design benchmark is the interaction of production, transport at different scales, electricity, fluid processing, research, construction templates and programmable controls described in [Factorio's official content overview](https://www.factorio.com/game/content). Aftervolt's content is original to Relay Nine. Its distinguishing layer is agents reasoning about these systems and negotiating what to do with them.

| Tier | Content families and machinery | New decisions |
| --- | --- | --- |
| 0 Salvage district | Salvage points, depot racks, hydroponics, bench, refinery, circuit press, structural and electrical parts | Handcraft vs station work, hauling vs food work, limited stock and access |
| 1 Electrified workshops | Powered fabrication, feeders, conveyors, splitters, modular storage, junctions, batteries and grow lights | Ratios, buffer sizing, power headroom, layout and expansion |
| 2 Process industry | Intakes, tanks, pumps, separators, kilns, fluid-fed reactors, filtration and reclamation | Multi-output backpressure, alternate routes, fluid capacity, waste reuse and shutdown recovery |
| 3 District networks | Canal freight, terminals, bulk silos, dispatch schedules, local drones, sensor-controlled routing and repeatable construction plans | Shipment size vs frequency, district specialization, congestion and maintenance |
| 4 Advanced fabrication | Precision fab cells, clean processing, calibration stands, metrology, high-density power storage and specialist labs | Quality and yield, alternative equipment, redundancy, coordinated science and rebuilding legacy lines |

## First authored chain for implementation

The prototype ore, alloy and circuit recipes are available for the bootstrap. Proposed additional quantities are authoring defaults. Introduce this chain in M3 with real work, machine capacity and physical delivery.

| Recipe | Inputs → outputs per batch | Where | Starting work time |
| --- | --- | --- | --- |
| Cut support stock | 2 alloy → 4 brackets | Bench | 4 s |
| Assemble lamp frame | 4 brackets + 1 alloy → 1 lamp frame | Bench | 6 s |
| Assemble lamp driver | 1 circuit + 1 alloy → 1 lamp driver | Bench | 6 s |
| Assemble grow-light kit | 1 lamp frame + 1 lamp driver → 1 kit | Bench | 8 s |
| Install grow light | 1 kit + 2 brackets → 1 commissioned grow light after placement checks and installation work | Hydroponics site | 12 s |

From zero component stock and using the prototype recipes, one installed grow light needs one circuit and six additional alloy for whole bracket, frame, and driver batches. That is eight alloy including the alloy embedded in the circuit, or twelve ore using full refinery batches. Two brackets remain. The install stage also needs a suitable mount and grid access. Light provides a benefit only when powered.

## Later route examples

- A brine separator yields process water and concentrated salts. Water feeds cooling or farming. Salts feed electrolytes. If salts storage fills, water production stops until agents export, reprocess, or expand storage.
- Insulation can come from imported resin or local crop-derived binder. The local route uses land, treated water and power. Industrial parts fabrication competes with nutrition when both draw on the same crop.
- Motor assemblies combine frames, windings and bearings. Motors serve freight machinery, pumps and later robots, so expansion competes against maintenance stock.
- A calibration instrument combines optics, precision mounts and a controller. The lab consumes reference samples and produces a verified unlock with a measurable change to manufacturing.

## Content scale and release gates

A provisional full-game planning envelope is **150–250 items, 200–350 recipes, 50–90 buildable types, and 40–70 technologies** across multiple districts. These are proposed sizing targets. Review delivery cost and count distinct useful decisions before authoring at that scale.

A chain qualifies when it has a meaningful demand source, attainable ingredients, at least one operational bottleneck, and an observable recovery path. Advanced families add alternate routes, shared intermediates, co-products, or scaling alternatives. Require at least two viable industrial strategies at district scale. The first slice deliberately uses a small subset.

Store content in versioned registries. Each entry needs stable ID, display metadata, tier, reference links, asset binding and a reason to exist. Validate references, bootstrap reachability, unlock cycles, unavailable machine capabilities, bounds and documented recycling losses. Intentional loops such as coolant recycling require a replenishment or loss rule and explicit external energy or other inputs.

**Accept when** an agent can trace an installed building to extraction and component jobs, a coupled process stops and recovers through independent co-product handling, and later content expands build choices across districts.

