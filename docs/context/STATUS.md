# Status, updated 2026-11-27

Current state, open work and known bugs. Read this, then only the system note your ticket touches. Per-ticket history: the newest Pickups are in [docs/aftervolt/README.md](../aftervolt/README.md), older ones in [roadmap-archive.md](../aftervolt/roadmap-archive.md) (grep, never read whole).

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
| P1 Player tools | **Done 2026-11-27** (resource bar, alerts, Build menu and blueprints, build queue, gate). Always on: no flag, a run with no orders saves as before. Gate `tests/frontier-player-tools-gate.js`: v7 197 with New Colony flags, a stockpile, field and kiln ordered on day 2 stand on their tiles by day 4 (limit day 6), runway never dry, the bar shows every held item; tour step for the Build menu. The Build menu stays pinned to the screen bottom on wide screens (it used to slide off when the resource bar grew). [player-tools.md](player-tools.md) |
| M5.8 Households | Plan approved 2026-11-27. Tickets 1 to 9 done (with `households: true`: food made per day drives fields and settlers; kitchen and jetty; beds, a bunkhouse adds 4, cap 16; households keep a bed for a forecast birth; children eat half rations a parent brings home and grow into workers after 6 days; with upkeep on, roofs wear after 8 days and a leaking home pauses growth until the crew mends it; each person has a trait that changes one choice, shown on a Crew pane card; practice speeds work up to +25% and the more practised free worker takes station, farm and build work; the radio offers two candidates for each bed, the crew picks in half a day; schema 13). Next: ticket 11 `requests-focus`. [households.md](households.md) |
| Renderer (PixiJS) | **Done 2026-11-27** (R1 to R6). The WebGL map is the default (chef's RTX 3070: 83+ fps everywhere, Canvas 15 to 55); the View switch "WebGL map" or `?renderer=canvas` gives Canvas, also the no-WebGL fallback. Night badges and bubbles now dim on WebGL too. [renderer.md](renderer.md) |
| M6 to M7, O1 Off-world | Planned; order approved 2026-11-26: M5.8 Households, M6 Research, I1 Process, M6.5 Relay, I2 Freight, I3 Controls, I4 Advanced fab, M7 Polish. O1 Off-world after I4. [expansion.md](expansion.md), [offworld.md](offworld.md) |

## In flight

- Code health lane (chef, 2026-11-27): small behaviour-neutral refactors, tickets and state in [CODE_HEALTH.md](CODE_HEALTH.md). `save-split` and `goals-split` done: `fromSave` is section functions in `frontier/save*.js` (see [saves.md](saves.md)), and `reassessColony` is facts plus rank-order steps in `frontier/goals-steps.js` ([goals-ai.md](goals-ai.md)); open PRs that edit either must move their change into the matching section or step. `test-helpers` done: new suites build configs and runs with `tests/helpers.js`. Re-audited 2026-11-27 after #102 to #128: healthy, ranked tickets in CODE_HEALTH.md.
- CI (GitHub Actions) stopped running on 2026-11-27. Until it works, run the full suite locally (`node tests/run-all.js`, about 14 minutes, detached) and note the result in the PR. Codex still reviews each PR a few minutes after it opens: wait for it before merging (#117 did not and needed #119).
- Several lanes edit this file: merge `main` in just before merging. Merged remote branches remain; only chef can delete them.
- Line endings: most `frontier/*.js`, `frontier-art.js`, `canvas-art.js`, `tests/m01.js` and `tests/frontier-render.js` are CRLF; `world.js` is LF with a BOM. Do not renormalise (CODE_HEALTH ticket 9).

## Known bugs and gaps

- **Saves with the pit's wood feed fail to load.** `logistics.wood` has no save validation, so `wood-supply` gather and `wood-build` jobs are refused. Forestry keeps planted stands out of the wood feed for this reason. Fix the checks in `frontier/save.js` before planted stands may feed the pit.
- **Ambition goal never closes with 8 workers.** It waits for every worker to be jobless. Closing it on "no pit or furnace job" cut idle 51% to 44% on v7 197 but broke `frontier-brownout`, `-fuel-line`, `-settlers` and `-pressure-goal`. Needs its own ticket.
- **Idle once spare floors are met:** nothing wears if every worker has Tools and the spare-kit floor is stocked, so the crew idles.
- **More to build on v8 maps (16 days, flags on, commissioned stations plus cabin and shop):** 197 Standard 8, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4 (was 1, fixed 2026-11-27). 4242 is slow from day 4 to 12 (spirits breaks, trade, replant), not stuck. Clay has no patch beyond the pocket on some seeds.
- **Goods are wood-limited on v7 197:** about 17 ore sits unused because charcoal needs wood. Clearing land for goods wood is approved (2026-11-26) but not built.
- **v5 seed 197 with goods on** (no `tradeGoods: false`): a save at tick 58,000 fails to load with "splitter record". Suites pin goods off, so CI misses it. Needs its own fix in `frontier/save.js`.
- **An ordered shelter waits a long time on v7 197 without `households`** (8 stored crops, which the store rarely shows). With the flag it stands on day 7.3 (plan target day 6: the tool-kit rule and the camp goal's turn take the last day).
- Crew has no job about half the time with 8 workers: lack of demand, not machine slots (measured 2026-11-26).

## Next

Nothing is scheduled without chef; ask before starting any of these.

- M5.8 Households: next ticket 11 `requests-focus` ([households.md](households.md)).
- Look 2 ([art-plan.md](art-plan.md)): only the D2 sprite pilot is left; it waits on chef.
- Clear land for goods wood (approved, small M5 ticket).
- Order and content targets: [expansion.md](expansion.md). Triage of every backlog idea: `docs/aftervolt/roadmap.md`.

## Open decisions for chef

- Clear land for goods wood: approved 2026-11-26, not started.

Chef's choices are in [DECISIONS.md](DECISIONS.md).

## Baselines

- Default page map is generator v8, seed 197, Standard preset (since 2026-11-27). Older suites pin v5 seed 197 and `tradeGoods: false`.
- v8 New Colony saves: `tests/frontier-v8-saves.js` (~60 s: 9001 Standard, 197 Rich and 4242 Standard households).
- Households suites of tickets 2 to 7, `frontier-storage-jam` and `frontier-v8-saves` pin `traits: false, skills: false` (rehousing `skills: false, candidates: false`; traits and skills suites `candidates: false`). Day-30 crew, v8 197 with skills: Rich 12, Standard 12; with candidates Rich 11 plus a child, Standard 7 (Standard swings 8 to 12 on a 1-energy nudge).
- Full suite: `node tests/run-all.js`, 102 suites, about 15 minutes, run detached.
