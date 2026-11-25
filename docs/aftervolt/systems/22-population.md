# 22 Population growth and housing

Population growth is an industrial and survival decision. More residents can eventually staff farms, run shifts, maintain freight and open outposts. Housing takes serviced land, construction materials and labor. Dependents use food and housing before they can work.

## Housing and capacity

Residential building definitions declare bed capacity, footprint, construction cost and habitability requirements. Only commissioned, habitable housing contributes capacity. Start with a bunkhouse and later add denser residences with higher construction and utility costs. Each district tracks usable, occupied, reserved and available beds. Reserve a bed for each incoming resident or pending birth. Assign housing through stable resident and building IDs. Prevent competing households or projects from claiming the same space.

Housing capacity gates planned growth and settlement. If demolition, damage or lost habitability leaves residents over capacity, pause new growth there and expose a rehousing problem. Existing residents remain in the simulation. Allow temporary shelter or relocation if reachable. Require a relocation plan before ordinary demolition of occupied housing.

## Households and reproduction

Eligible adult residents may independently form or join households. A birth requires a willing household, a reserved bed, and a reasonable forecast of food and care capacity. Model this through abstract household events with a cooldown and a delayed arrival. Residents have persistent IDs and life stages. A dependent occupies a bed, consumes age-appropriate rations and creates care work. After a configurable maturation period, they enter the workforce with their own traits and experience. Tune times against the simulation clock and progression pace.

Validate capacity and supplies when initiating growth. If conditions deteriorate during a pending birth, preserve the commitment and prioritize food, care and shelter recovery. Persist pending events and their scheduled ticks. Use seeded randomness for any probabilistic outcomes and apply each arrival exactly once. Plan long-run population balance, including aging and workforce replacement, after the first playable growth loop.

## Agent planning and observer

Forecast residents and active workers separately. Compare projected ration production, stored food, available beds, care workload, build costs and reliable delivery capacity. An agent may propose housing, farm expansion, density upgrades or relocation. Growing too soon can reduce available labor while increasing demand. Housing can compete directly with workshops and farms for buildable land.

Show population, workers, dependents, beds by building and district, forecast growth, food demand, care obligations and the reasons births or growth proposals are deferred. Link each constraint to the relevant map location or resident view. Test whether agents respond to tight space differently from tight food supply.

## Delivery

Introduce housing definitions, capacity and the inspector after M3 construction. Add reproduction, care, maturation and agent-led growth proposals after the M2 survival and M3 construction loops are stable. Exercise relocation and district population planning with M6 expansion. This sequence is a proposed implementation order.

**Accept when** a full bunkhouse blocks new growth, agents can commission housing and improve food reserves to unlock it, a dependent consumes rations and matures into a worker, and a lost building creates a recoverable rehousing problem. Save before a pending birth and verify that restore produces the same outcome without duplicate residents or bed claims.
