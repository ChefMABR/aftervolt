# Expansion plan: every dropped plan back on the roadmap

- **Status:** written 2026-11-26, order **approved by chef 2026-11-26**; M5.6 starts now beside Stakes, one ticket at a time, ticket 1 `content-registry` built 2026-11-27. Later milestones still get their own ticket plan that chef approves before code.
- **Why:** chef saw the short roadmap and said "i want all of it. especially more buildings and items so they can do more" (2026-11-26). The industry tracks, vehicles, controls, batteries, households and the content target had dropped out of the tracker (they lived only in `roadmap-archive.md` and the specs). Full inventory: https://claude.ai/artifact/NLyCfF4rC1mBQBhpeTVf6A
- **Rule kept:** content is need-led. A new building or item lands only with a demand the crew can see (a goal, a shortage, a goods order), so more content means more work, not more idle. Each chain gets an off switch (like `tradeGoods: false`) so older suites keep their timings.

## Content today and the targets

Today: 16 items (`FRONTIER_ITEMS`), about 15 building types. Spec 14's full-game envelope: 150 to 250 items, 200 to 350 recipes, 50 to 90 building types, 40 to 70 technologies. Counts are tracked by the registry (`frontier/content.js`): 18 items, 9 recipes, 18 building types today.

| After | Items | Building types | Technologies |
| --- | --- | --- | --- |
| M5.6 More to build | ~30 | ~22 | 0 |
| M5.8 Households | ~32 | ~26 | 0 |
| M6 Research | ~40 | ~30 | ~15 |
| I1 Process industry | ~60 | ~38 | ~25 |
| I2 Freight and vehicles | ~85 | ~48 | ~35 |
| I3 Controls and robots | ~110 | ~58 | ~45 |
| I4 Advanced fabrication | 150+ | 60 to 90 | 40 to 70 |

## Proposed order (buildings and items pulled as early as sensible)

| # | Milestone | What it adds | Sources |
| --- | --- | --- | --- |
| 1 | **M5.5 Stakes** (in progress, unchanged) | Morale, settlers leaving, seeded events | [stakes.md](stakes.md) |
| 1 | **M5.6 More to build** (a lane beside Stakes, one ticket at a time) | Content registry, new chains from the map (clay to bricks, sand to glass, ruin salvage to radio parts), goods the crew uses (furniture, clothing, lamp oil), upgrades instead of copies (shelter to cabin, bench to carpentry shop), slow upkeep that needs repair | spec 14, brainstorm "Production" |
| 2 | **M5.7 Contracts** | Caravan contracts ("8 alloy in 3 days for 40 credits"), spend the treasury (ration drop, spare part, survey), caravans with personalities, clear land for goods wood | M5 plan, brainstorm |
| 2b | **P1 Player tools** (done 2026-11-27) | Resource bar, alerts with Locate, build menu with blueprints the crew builds when it can, build queue; an Item art lane beside it (items drawn as what they are) | [player-tools.md](player-tools.md), [visuals.md](visuals.md) |
| 3 | **M5.8 Households and people** | Bunkhouse and denser housing, households, births, dependents who grow into workers, rehousing; traits, skills, choosing between settler candidates, personal requests, worker focus | [households.md](households.md) (approved 2026-11-27), spec 22, spec 03 |
| 4 | **M6 Research and the wider world** | Tech graph, science lab, visible tech tree, player picks projects, tiers that lock content; fog and scouts finding ruins, second biome (seasons move after I1). Plan: [research.md](research.md) (approved 2026-11-27) | spec 11, spec 16, spec 19 |
| 5 | **I1 Process industry and power storage** | Water intake, pumps, pipes, tanks, separators, kilns, the first fluid chain, co-product backpressure the crew fixes; batteries; pole tiers 2 and 3, belt manifold. Plan: [process.md](process.md) (2026-11-28) | specs 09, 13, 14, held pitches |
| 6 | **M6.5 The relay** | Restore the relay in 3 or 4 stages (power, parts, signal) using I1 parts, milestones list, scenarios with a result screen, colony charts, ending, endless play after | brainstorm, spec 24 |
| 7 | **I2 Freight and vehicles** | Handcart, roads, ground cargo vehicle with fuel, second district grown into a camp linked by road, canal barges and terminals, crossings and bridges (factory access) | specs 18, 19, 23 |
| 8 | **I3 Controls, blueprints and robots** | Machine scheduling, threshold signals, standing policies, advanced blueprints (saved layouts, copy and paste, area deconstruct and upgrade planners; simple placed blueprints move to P1), cargo and construction robots that build blueprints, with chargers and docks | specs 15, 18 |
| 9 | **I4 Advanced fabrication** | Precision cells, calibration, metrology, high-density power storage; two viable district strategies; the 150-250 item scale | spec 14 (old I3) |
| 10 | **O1 Off-world** (late game, placement approved 2026-11-26) | Launch pad and lander, an outpost world made by the v8 generator, volunteers, scheduled cargo both ways | [offworld.md](offworld.md) |
| 11 | **M7 Memory and polish** | Richer memory, optional local model adapter, resident role, operator chat and worker chat, peer trade, sandbox add and remove, settings, save slots, difficulty | old M7, backlog |

Map generator v8 lane (approved 2026-11-26): beside M5.7 and M5.8, one ticket at a time, done before M6. Tickets in [map-generation.md](map-generation.md).

Display-only "Look 2" lane, beside any milestone: thought bubbles, construction stages, sparks and moving belts, crops growing, overlays (reach, traffic, idle), mini-map, follow camera, one card style. (The event feed with Locate moves to P1.) Each new building gets its art in the ticket that adds it.

Old I1 to I3 are I1, I2 + I3 (split: freight first, then controls and robots) and I4 here.

## M5.6 More to build: tickets (approved 2026-11-26)

1. `content-registry`: one registry of items, recipes and buildings (id, tier, why it exists); a test for reachability and counts. No behaviour change.
2. `clay-bricks` (done 2026-11-27): brick kiln (Clay 3 in, 2 Bricks out, no fuel) near camp once a shelter stands; clay banks silt back after 6,000 ticks (the "clay pit"); 4 bricks upgrade a shelter to a cabin in place (`frontier/bricks.js`). Opt-in with `bricks: true` like Stakes, so the page and older suites are unchanged until ticket 7. A cabin lifts its settler's morale with stakes on.
3. `sand-glass` (done 2026-11-27): three sand bars on the shore near camp, a glassworks (Sand 3 in, Glass 2 out, no fuel) once the kiln fires, and glass for each cabin's windows (a cabin now costs 4 bricks and 2 glass). Opt-in with `glass: true` on top of `bricks: true`. Lamps are left for `crew-goods` (ticket 5), which needs glass too.
4. `salvage` (done 2026-11-27): three scrap piles in the foundry ruins near camp (finite); a salvage bench (Scrap 3 in, 2 Radio parts out, no fuel) once the furnace runs, 3 batches (`frontier/salvage.js`). Opt-in with `salvage: true`. The relay arc uses the parts.
5. `crew-goods` (done 2026-11-27, `frontier/comforts.js`): opt-in with `comforts: true` on top of `glass: true`. Three reed beds on the shore (they grow back); once the glassworks fires the crew builds a joinery (Wood 3 in, Furniture 2 out), a loom (Reeds 3 in, Clothing 2 out) and a lamp press (Wood 3 in, Lamp oil 2 out); each costs wood or reeds plus clay, no stone (stone runs out on v7 197). Goods are used straight from a stockpile, no job: one furniture per worker once, one set of clothes per worker that wears out after 3 sim days (lasting demand), a lamp (1 glass) for every two workers that burns 1 oil each night from dusk. With stakes on, each comfort pulls a worker's morale up (`COMFORT_PULL`). State is `save.comforts` (schema 12); `tests/frontier-comforts.js`.
6. `upgrades-upkeep` (done 2026-11-27, `frontier/upkeep.js`): opt-in with `upkeep: true`. The kiln, glassworks, salvage bench, joinery, loom and lamp press wear out after 6 batches and stop until repaired (3 boards from a stockpile, then 300 ticks down; the pit and furnace never wear, so the power chain is untouched). Once a station has worn, the workbench upgrades in place to a carpentry shop (6 boards, no stone) and repairs cost 1 board. Repairs and the shop draw boards straight from a stockpile like the comforts (no walking job); `upkeep.boards` joins the board accounting and the bench makes the boards owed (`upkeepBoardsNeeded`). Saved as `save.upkeep`, no schema bump.
7. `more-to-build-gate` (done 2026-11-27, `tests/frontier-more-gate.js`): on v7 seed 197 the crew builds at least 5 new building types on its own (7 in 16 days) and idle falls (34.7% to 26.0%; the 50% baseline is older, camp growth since lowered it). `world.js` `MORE_TO_BUILD` turns bricks, glass, salvage, comforts and upkeep on for New Colony; saves and every older suite keep their own flags.

Stakes and this lane each hold one open ticket branch (the AGENTS.md limit is 2). Both touch `goals.js`: merge `main` in before each merge.
