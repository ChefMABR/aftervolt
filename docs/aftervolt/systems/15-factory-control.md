# 15 Factory control, blueprints, and industrial scale

**Prototype in M4. Expand after M6 alongside the content catalog.** Let agents create and operate repeatable factories through observable configuration.

- **Machine scheduling.** Distinguish a configured recipe from a queued production order. Config changes finish, cancel or drain work under explicit policy. A bounded production target accounts for free and incoming stock, including reserved demand. Apply high/low bands to avoid chattering.
- **Programmable controls.** Publish typed signals from inventories, pumps, generators and shipments. First support threshold rules for enable/disable, switch route, and request hauling. Evaluate a tick snapshot, then apply validated actions at the next control interval. Give scarce devices explicit priority and safe defaults for missing signals. Later support composable arithmetic, timers and routing rules with evaluation limits.
- **Repeatable construction.** A blueprint stores relative footprints, orientation, internal connections, recipe configuration and a bill of materials. Preview placement and path access against local terrain. Freeze the applied revision, then instantiate an ordinary construction project. Track blocked and partial placements and allow resumable phases.
- **Transport at scale.** Compare local hauling, continuous conveyors, bulk canal freight, and later drones. Model route capacity, pickup and unloading slots, cargo ownership, missed schedules and waiting time. Preserve shipment identity across mode changes and cancellation.
- **Throughput planning.** Calculate demand backwards from target outputs using recipe vectors and yields. Round up batches and report unavoidable surplus. Convert work/cycle time into machine counts and check transport and power against capacity. Start with acyclic subgraphs. For recycling and coupled recipes, plan bounded batches with explicit net sources, sinks and output caps. Show predicted and realized rates separately.
- **Agent operation.** Compare completing a manual job, increasing capacity, or changing control settings based on demand and measured blocked time. Submit bounded proposals through the same command layer as other construction and configuration actions.

**Accept when** two instances of a blueprint use separate inventories and work orders, a storage threshold pauses its upstream machine and resumes with hysteresis, and a bulk route can feed two independently operating districts.

