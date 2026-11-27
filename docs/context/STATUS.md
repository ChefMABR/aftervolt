# Status, updated 2026-11-27

Current state, open work and known bugs. Read this, then only the system note your ticket touches. Per-ticket history: the newest Pickups are in [docs/aftervolt/README.md](../aftervolt/README.md), older ones in [roadmap-archive.md](../aftervolt/roadmap-archive.md) (grep, never read whole). Plan links point to claude.ai documents; their substance is in the system notes.

## Milestones

| M | State |
| --- | --- |
| M0–M4 | Done: kernel, hauling, food, Frontier start, workshop, goals, belts, fuel line, brownout, perf |
| Growth pitch, camp growth, forestry | Done (forestry #30: felled stands regrow). [forestry.md](forestry.md), [camp-growth.md](camp-growth.md) |
| M5 trade | Plan tickets 1–5 done. [trade-m5.md](trade-m5.md) |
| Operator voice | Done 2026-11-26. [operator-voice.md](operator-voice.md) |
| Look (visuals) | Done 2026-11-27. Only the optional sprite pilot is left, and needs chef. [visuals.md](visuals.md) |
| M5.5 Stakes | Done 2026-11-27, gate `tests/frontier-stakes-gate.js`. On by default for New Colony. [stakes.md](stakes.md) |
| M5.6 More to build | **Done 2026-11-27** (7 tickets: content registry, clay bricks, sand glass, salvage, crew goods, upgrades and upkeep, gate; 24 items, 13 recipes, 23 buildings). New Colony plays with `bricks`, `glass`, `salvage`, `comforts` and `upkeep` on (`MORE_TO_BUILD` in `world.js`); saves keep their own flags. Gate `tests/frontier-more-gate.js`: v7 197, 16 days, 7 new building types built by the crew, idle 34.7% to 26.0%. [expansion.md](expansion.md) |
| M5.7 Contracts | Done 2026-11-27: all 3 tickets; New Colony plays with `contracts: true`; gate `tests/frontier-contracts-gate.js`. [contracts.md](contracts.md) |
| Map generator v8 | **Done 2026-11-27** (7 tickets: settings, climate, resources, cliffs and rivers, setup UI, large and huge sizes, gate). **v8 is the New Colony default** (page start and dialog, Standard preset, seed 197); Classic v7 stays selectable and saves keep their version. The gate (`tests/frontier-mapgen-gate.js`, 80 maps) has every preset's workshop by tick 20,000 since the early-stall fix (2026-11-27, `tests/frontier-early-stall.js`). [map-generation.md](map-generation.md) |
| P1 Player tools | **Done 2026-11-27** (resource bar, alerts, Build menu and blueprints, build queue, gate). Always on: no flag, a run with no orders saves as before. Gate `tests/frontier-player-tools-gate.js`: v7 197 with New Colony flags, a stockpile, field and kiln ordered on day 2 stand on their tiles by day 4 (limit day 6), runway never dry, the bar shows every held item; tour step for the Build menu. [player-tools.md](player-tools.md) |
| M5.8 Households | Plan approved 2026-11-27. Ticket 1 `food-ledger` done (Food hover: made vs eaten, pantry with pockets); ticket 2 `food-growth` next: [households.md](households.md) |
| M6 to M7, O1 Off-world | Planned; order approved 2026-11-26: M5.8 Households, M6 Research, I1 Process, M6.5 Relay, I2 Freight, I3 Controls, I4 Advanced fab, M7 Polish. O1 Off-world after I4. [expansion.md](expansion.md), [offworld.md](offworld.md) |

## In flight

- Code health lane (chef, 2026-11-27): small behaviour-neutral refactors, tickets and state in [CODE_HEALTH.md](CODE_HEALTH.md). `save-split` and `goals-split` done: `fromSave` is section functions in `frontier/save*.js` (see [saves.md](saves.md)), and `reassessColony` is facts plus rank-order steps in `frontier/goals-steps.js` ([goals-ai.md](goals-ai.md)); open PRs that edit either must move their change into the matching section or step. Next: `test-helpers`.
- Several lanes edit this file: merge `main` in right before merging, and keep PRs small.
- CI (GitHub Actions) stopped running on 2026-11-27. Until it works, run the full suite locally (`node tests/run-all.js`, about 10 minutes; run it detached) and note the result in the PR.
- Remote branches: many merged `claude/project-thread-*` and `ticket/*` branches remain. Threads cannot delete branches; chef does.
- Line endings: most `frontier/*.js`, `frontier-art.js`, `canvas-art.js`, `tests/m01.js` and `tests/frontier-render.js` are CRLF; `world.js` is LF with a BOM. Do not renormalise (CODE_HEALTH ticket 9).

## Known bugs and gaps

- **Saves with the pit's wood feed fail to load.** `logistics.wood` has no save validation, so `wood-supply` gather and `wood-build` jobs are refused. Forestry keeps planted stands out of the wood feed for this reason. Fix the checks in `frontier/save.js` before planted stands may feed the pit.
- **Ambition goal never closes with 8 workers.** It waits for every worker to be jobless. Closing it on "no pit or furnace job" cut idle 51% to 44% on v7 197 but broke `frontier-brownout`, `-fuel-line`, `-settlers` and `-pressure-goal`. Needs its own ticket.
- **Idle once spare floors are met:** nothing wears if every worker has Tools and the spare-kit floor is stocked, so the crew idles.
- **More to build on v8 maps (16 days, flags on, commissioned stations plus cabin and shop):** 197 Standard 8, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4 (was 1, fixed 2026-11-27). 4242 is slow from day 4 to 12 (spirits breaks, trade, replant), not stuck. Clay has no patch beyond the pocket on some seeds.
- **Goods are wood-limited on v7 197:** about 17 ore sits unused because charcoal needs wood. Clearing land for goods wood is approved (2026-11-26) but not built.
- **v5 seed 197 with goods on** (no `tradeGoods: false`): a save at tick 58,000 fails to load with "splitter record". Suites pin goods off, so CI misses it. Needs its own fix in `frontier/save.js`.
- **An ordered shelter waits a long time on v7 197 (New Colony flags):** it waits for 8 stored crops (approved rule), and stored crops stay at 0 to 6 through day 6, so the gate orders a kiln instead. Cause (measured 2026-11-27): the farm makes about half the diet, berries the rest, and workers carry up to 2 food each, so the store reads near 0. Households ticket 2 `food-growth` fixes it.
- Crew has no job about half the time with 8 workers: lack of demand, not machine slots (measured 2026-11-26).

## Next

- **Renderer: PixiJS in stages** (chef chose 2026-11-27, [renderer.md](renderer.md)). R1 `pixi-seam`, R2 `pixi-ground`, R3 `pixi-objects`, R4 `pixi-belts` and R5 `pixi-night` done: View switch "WebGL map (trial)" or `?renderer=pixi`, Canvas default and fallback; ground, structures, workers, shadows and belt are sprites (panning JS 15 to 4 ms standard, 19 to 3 ms huge, headless); belt items slide in both renderers; the grid, routes and supply squares sit under the sprites; the night is a WebGL light map (status badges and bubbles stay bright above it). Next R6 `pixi-default` (needs chef's GPU run); Look 2 continues beside it (A2 done).

Nothing is scheduled without chef; ask before starting any of these.

- M5.8 Households is next in the approved order. Plan with 12 tickets in [households.md](households.md), approved 2026-11-27; ticket 1 done, next ticket 2 `food-growth` (fixes the ordered-shelter gap above).
- Look 2 ([art-plan.md](art-plan.md)) approved 2026-11-27: A1, B1 and A2 done, next B3. Waiting on chef to connect an AI sprite generator (PixelLab recommended) for the D2 pilot.
- Clear land for goods wood (approved, small M5 ticket).
- Order and content targets: [expansion.md](expansion.md). Triage of every backlog idea: `docs/aftervolt/roadmap.md`.

Look 2 ticket A1 `art-item-icons` done 2026-11-27 (display only): `item-art.js` draws all 24 items as their own shape (log, stone, clay, ore with glints, berry basket, planks, sacks, ingot, gear, bricks, sand, glass, scrap, circuit board, reeds, chair, cloth, flask...). Add a row to `ITEM_ART` with every new item (`tests/frontier-item-art.js` fails without it). B1 `art-anim-clock` done 2026-11-27 (`anim-clock.js`: `animFrame(kind, fps, frames, offset)` whole frames and `animPhase(kind, seconds, offset)` smooth 0..1, one instant per drawn frame, still pose under reduced motion; new motion code calls these, not `Date.now()` or `colony.time`). A2 `art-stockpiles` done 2026-11-27 (`stockpile-art.js`: wood as a log pile, stone, ore, clay, sand and scrap as heaps, seed and charcoal as sacks, boards, bricks and alloy on pallets, made goods in crates, the rest as rising icons; every stack grows with its count; Canvas and Pixi alike). Next in Look 2: B3 `art-machines-working`, see [art-plan.md](art-plan.md).

## Open decisions for chef

- Clear land for goods wood: approved 2026-11-26, not started.

Chef's choices are in [DECISIONS.md](DECISIONS.md).

## Baselines

- Default page map is generator v8, seed 197, Standard preset (since 2026-11-27). Older suites pin v5 seed 197 and `tradeGoods: false`.
- Full suite: `node tests/run-all.js`, 84 suites, about 10 minutes (run it detached; the tool timeout is shorter).
