# 07 Storage, reservations, hauling, and belts

**Start in M1. Depends on 01 and 02.** Add bounded tile-linked storage at the depot, stations and workers. Store quantities by item key; define filters and capacity rules. Expose available, reserved, in transit and incoming counts without counting a unit twice.

A transfer job records source, destination, item, quantity, claim owner, expiry and state. Atomically reserve source units and destination space. Pickup moves goods into a worker inventory and dropoff transfers them into the destination. Release unneeded reservations on cancellation. Goods already in transit return to available storage, reroute, or stay in explicit recoverable cargo. Expired claims, blocked routes, and invalid endpoints produce visible reasons. Require available + reserved stock to reconcile with on-hand stock. Incoming capacity is a claim, not physical inventory.

Generate supply requests from low/high buffer bands and publish reachable pickup options. Score urgency, travel, available capacity and batching gains. Prevent workers from repeatedly moving the same material between competing stores through hysteresis and destination filters.

In M4, belts use discrete units or fixed slots with a movement cadence and explicit insertion/extraction ports. Resolve moves against a step snapshot with stable contention rules. Define splitter priority and round-robin behavior; blocked branches back up. Extend the same delivery contract to later transport methods.

**Accept when** competing haulers cannot double-pick the same stack, cancellation preserves cargo, and a stopped output visibly propagates upstream.

