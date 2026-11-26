# Status — updated 2026-11-26

## Milestones

| M | State |
| --- | --- |
| M0–M3 | Done (kernel, hauling, food, Frontier start, workshop, continuous goals) |
| M4 | Done 2026-11-25: belts, fuel line, brownout, diagnostics, perf check (0.38 ms a tick under 2,700 belt items) |
| Growth pitch | Done: ambition, pressure, space (district), observer "why" |
| Camp growth | Done: fields, stockpiles, shelters, settlers (crew 4 to 8) |
| Forestry | Done 2026-11-26 (#30): felled stands leave seeds, the `replant` goal plants them, they regrow into 4-wood stands |
| M5 | Plan tickets 1–5 done, gate met (market, post and caravan, trade goal, failed shipments, goods) |
| Operator voice | Ticket 1 done (#28): crew questions with a recommended answer and a deadline. Next: pin a priority |
| M6, M7 | Planned: research and tiers; memory, model adapter, polish. M6 needs a plan chef approves |

## In flight (check `git branch -r` and the PR list; this goes stale fast)

- Many threads touch AGENTS.md and the Pickup at once: merge `main` in and resolve conflicts before merging.

## Known bugs and gaps

- **Saves with the pit's wood feed fail to load.** `logistics.wood` has no save validation, so `wood-supply` gather and `wood-build` jobs are refused. Forestry keeps planted stands out of the wood feed for this reason. Fix the checks in `frontier/save.js` before planted stands may feed the pit.
- **Ambition goal never closes with 8 workers** (it waits for every worker to be jobless). Closing it on "no pit or furnace job" cut idle 51% to 44% on v7 197 but broke `frontier-brownout`, `-fuel-line`, `-settlers`, `-pressure-goal` (a save refused with "fabrication batch"). Needs its own ticket.
- **Idle once spare floors are met:** nothing wears if every worker has Tools and the spare-kit floor is stocked, so the crew idles.
- **Goods are wood-limited on the default map** (v7 197): about 17 ore sits unused because charcoal needs wood. Clearing land for goods wood needs chef's go-ahead.
- Crew has no job about half the time with 8 workers: lack of demand, not machine slots (measured 2026-11-26).

## Next (nothing is scheduled without chef)

Chosen order from the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN): Operator voice quick wins (pin a priority, campfire idle, tour and sound), caravan contracts, M5.5 Stakes (morale, events), M6 research, M6.5 relay arc and ending. Not built: second district, compacting the layout, worker traits, save slots.

Visual "Look" step: style and mood chosen 2026-11-26, display-only tickets in a lane beside Operator voice. Ticket 1 look-power done 2026-11-26: hover card, view panel (Names off by default), supply squares, sagging cables with a pulse, pole lamps, dead-pole alert. Next: look-machine-states. See [visuals.md](visuals.md).

## Baselines worth knowing

- Default page map is generator v7, seed 197. Older suites pin v5 seed 197 and `tradeGoods: false`.
- Full suite: `node tests/run-all.js`, 48 suites, about 10 minutes, runs in CI.
