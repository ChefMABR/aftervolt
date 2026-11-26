# Status — updated 2026-11-27 (Claude resumes after the Paperclip trial)

chef trialled Paperclip AI on 2026-11-26 and ended the trial on 2026-11-27; Claude threads run the project again under `AGENTS.md`. Everything needed to continue is in the repo: this file, `AGENTS.md`, the system notes and `DECISIONS.md`. Plan links point to claude.ai documents; the substance of each plan is in the system notes.

## Milestones

| M | State |
| --- | --- |
| M0–M3 | Done (kernel, hauling, food, Frontier start, workshop, continuous goals) |
| M4 | Done 2026-11-25: belts, fuel line, brownout, diagnostics, perf check (0.38 ms a tick under 2,700 belt items) |
| Growth pitch | Done: ambition, pressure, space (district), observer "why" |
| Camp growth | Done: fields, stockpiles, shelters, settlers (crew 4 to 8) |
| Forestry | Done 2026-11-26 (#30): felled stands leave seeds, the `replant` goal plants them, they regrow into 4-wood stands |
| M5 | Plan tickets 1–5 done, gate met (market, post and caravan, trade goal, failed shipments, goods) |
| Operator voice | Done 2026-11-26: #28 crew questions, #33 pin a priority, campfire for idle crew (view only), first-run tour and Web Audio sound |
| M5.5 Stakes | Done 2026-11-27: morale, effects, settlers leaving, cold night, dust storm / pit fire / blight, and the gate (`tests/frontier-stakes-gate.js`). New Colony plays with stakes on |
| M5.6 More to build | Started 2026-11-27 beside Stakes: tickets 1 `content-registry` and 2 `clay-bricks` done (`frontier/content.js`: 16 items, 8 recipes, 17 buildings; brick kiln and cabin behind `bricks: true`). Next: ticket 3 `sand-glass`. |
| Map gen v8, O1 Off-world | Proposed 2026-11-26, awaiting chef: v8 lane beside M5.7/M5.8 ([map-generation.md](map-generation.md)); O1 Off-world after I4, placement approved ([offworld.md](offworld.md)) |
| M5.7 to M7 | Order approved 2026-11-26: M5.7 Contracts, M5.8 Households and people, M6 Research and world, I1 Process industry, M6.5 The relay, I2 Freight and vehicles, I3 Controls and robots, I4 Advanced fabrication, M7 Polish. See [expansion.md](expansion.md) |

## In flight (check `git branch -r` and the PR list; this goes stale fast)

- PR #39 (Paperclip's thin look-machine-states) is replaced by the finished ticket and closed.
- `ticket/fix-known-bugs` on GitHub is identical to `main`. Paperclip's fix commits for it (b4f35b0, f5fad5f, its "MAB-6") were never pushed; they exist only on chef's PC, if at all. Nothing from them is in the repo.
- Many merged `claude/project-thread-*` and `ticket/*` branches are still on GitHub (including the one from #35). Check each against the merged PR list, then delete them.
- If several agents work at once, they all touch AGENTS.md and the Pickup: merge `main` in and resolve conflicts before merging.
- Files `frontier/*.js`, `frontier-art.js`, `canvas-art.js`, `tests/m01.js` and `tests/frontier-render.js` mostly use CRLF line endings (`world.js` is LF with a BOM). Use an editor that keeps them; a rewrite that normalises line endings makes whole-file conflicts.

## Known bugs and gaps

- **Saves with the pit's wood feed fail to load.** `logistics.wood` has no save validation, so `wood-supply` gather and `wood-build` jobs are refused. Forestry keeps planted stands out of the wood feed for this reason. Fix the checks in `frontier/save.js` before planted stands may feed the pit.
- **Ambition goal never closes with 8 workers** (it waits for every worker to be jobless). Closing it on "no pit or furnace job" cut idle 51% to 44% on v7 197 but broke `frontier-brownout`, `-fuel-line`, `-settlers`, `-pressure-goal` (a save refused with "fabrication batch"). Needs its own ticket.
- **Idle once spare floors are met:** nothing wears if every worker has Tools and the spare-kit floor is stocked, so the crew idles.
- **Goods are wood-limited on the default map** (v7 197): about 17 ore sits unused because charcoal needs wood. Clearing land for goods wood is approved (2026-11-26), not built.
- **v5 seed 197 with goods on (no `tradeGoods: false`): a save at tick 58,000 (day 6.4) fails to load with "splitter record".** Same on `main` before Stakes ticket 2; suites pin goods off so CI misses it. Needs its own fix in `frontier/save.js`.
- Crew has no job about half the time with 8 workers: lack of demand, not machine slots (measured 2026-11-26).

## Next (nothing is scheduled without chef; ask chef before starting anything below)

Approved order (chef, 2026-11-26; chef wants every dropped plan back, more buildings and items first): M5.5 Stakes with M5.6 More to build as a lane beside it, then M5.7 Contracts, M5.8 Households and people, M6, I1, M6.5, I2, I3, I4, M7. Milestones, content targets and the M5.6 ticket sketch: [expansion.md](expansion.md). Next M5.6 ticket: `sand-glass` (ticket 3). Every backlog idea has a home milestone (triage table in `docs/aftervolt/roadmap.md`).


Visual "Look" step: style and mood chosen 2026-11-26, display-only tickets in a lane beside Operator voice. Ticket 1 look-power done 2026-11-26: hover card, view panel (Names off by default), supply squares, sagging cables with a pulse, pole lamps, dead-pole alert. Ticket 2 look-machine-states done 2026-11-27: state badges with a progress ring and glyph, a reason per machine on hover, and an always-on alert (even with the state layer hidden) for a blocked or unpowered machine. Ticket 3 look-foundation done 2026-11-27: crisp canvas (buffer follows screen density, 1x to 2x), `LOOK` palette, art sheet. Ticket 4 look-shadows done 2026-11-27: soft down-right ground shadows under trees, buildings, poles and stockpiles. Ticket 5 look-ground done 2026-11-27: sunlit warm biome ground, sun-facing tone, sand-and-shallows shores. Ticket 6 look-labels done 2026-11-27: names stay off by default; hovering a site names it on the map, and the Names layer (N) names everything. Ticket 7 look-camp-buildings done 2026-11-27: huts, workbench shed, stockpile yards and fields redrawn. Ticket 8 look-industry-buildings done 2026-11-27: pit, furnace, generator and workshop redrawn. Ticket 9 look-night done 2026-11-27: shadows fade at dusk, hut windows and lamplight pools at night. Ticket 10 look-hud done 2026-11-27: pace selects moved into the Colony session menu, one thin overview strip, one-row fuel line. Ticket 11 look-workers done 2026-11-27: workers redrawn as small figures with a skin head, a cap in their own colour, a slate tunic, trousers and a back pack. Ticket 12 look-motion done 2026-11-27: water glints wink on the lakes and hut chimneys smoke from dusk to dawn; both stand still under prefers-reduced-motion. Ticket 13 look-map-views done 2026-11-27: far view when zoomed out (no props, flat blocks, cables and coverage stay) and a New Colony preview in the map's palette. **The Look step is done.** Follow-up look-trade done 2026-11-27: the trade post is a market stall (awning, counter, lantern, a wagon while the caravan camps) and the fuel belt a timber-railed conveyor with an inserter lamp; both glow at night and flatten in the far view. Only the optional sprite pilot is left and needs chef. See [visuals.md](visuals.md). Deselect worker done 2026-11-27 (display only, `world.js`): a Close button on the worker card, Esc, a click on empty ground, or a second click on the selected worker clears the selection (`crewSelected`); the card then says "No worker selected" and the map shows no route or badge. Test: `tests/frontier-deselect.js`.

Stakes (M5.5, plan in [stakes.md](stakes.md)): ticket 1 (read-only morale ledger in the Crew pane) and ticket 2 stakes-morale-effects done 2026-11-27: with `stakes: true` morale is saved, moves with meals, hunger, rest and long stretches without a break, slows a low worker to 85% at worst, and opens a "Lift spirits" goal (eat or rest by the fire in turns). Stakes is off unless a configuration asks (older suites and saves unchanged); the page's New Colony asks since ticket 6. Ticket 3 stakes-leaving done 2026-11-27: with stakes on, a settler Miserable for a day asks the operator ("thinking of leaving", answers: let them decide, or half a day off), and leaves a day later if still Miserable; founders never leave; an empty shelter takes a newcomer after a day once food is plentiful (`tests/frontier-leaving.js`). Ticket 4 stakes-events done 2026-11-27: with stakes on, the seed alone sets the cold nights (day 2, then every 2 to 4 days). Half a day before dusk the radio and the Goals pane forecast one; the pit burns extra batches to have charcoal (the huts burn 1 per 2 workers at dusk), and charcoal held for the night stays at the pit while the generator and furnace have fuel. A cold night (no charcoal) pulls every worker's morale until dawn; a warm one lifts it a little. Without a commissioned pit a night passes unmarked. v7 197 over 11 days: nights 2, 4 and 11 cold, 7 and 9 warm. Test: `tests/frontier-events.js`. Ticket 5 stakes-more-events done 2026-11-27: with stakes on, three more seeded events. A dust storm (forecast half a day ahead, only once a caravan post or district exists) closes new caravan shipments and district gathering for a quarter day. A pit fire has no warning: while a batch burns, the batch is lost and the pit stops until the first free worker puts it out (one trip). Blight is forecast half a day before the harvest it hits and halves that harvest. v7 197: blight on harvest 3 (day 4.4) and 7, fire days 5 and 11, storm day 9. Test: `tests/frontier-more-events.js`. Ticket 6 stakes-gate done 2026-11-27: `tests/frontier-stakes-gate.js` plays v7 197 for 16 days with stakes on, against a control with the four responses switched off (no extra charcoal for the cold night, none held back, nobody puts out the fire, no Lift spirits break). The crew meets 13 events (first on day 2.6, never more than 3 days between), puts every fire out at once, ends Content (morale 79) and gets 3 warm nights; the control gets 0 warm nights and 6 cold ones, and its pit burns for 10 of 16 days. **Stakes is now on by default for New Colony** (`world.js` page start and setup dialog); saves keep the setting in their configuration, so existing saves and every older suite stay as they were. Events do not touch morale beyond the cold night; blight and storm have no player response yet (the caravan could sell food: a later ticket).

M5.6 More to build (chef chose to start it now, 2026-11-26): ticket 1 content registry done 2026-11-27 (no behaviour change). Ticket 2 clay-bricks done 2026-11-27: with `bricks: true` the crew builds a brick kiln near camp once a shelter stands (Clay in, Bricks out, no fuel), clay banks silt back so clay is slow, not gone, and 4 bricks upgrade a shelter to a cabin in place (brick walls and chimney; with stakes on the settler's morale rises). Off by default until ticket 7; `tests/frontier-bricks.js`. Saves are schema 9 (see [saves.md](saves.md)). On v7 197 the first cabin lands about tick 79,500 and the second after shelter 2. Add a row to `frontier/content.js` with every new item, recipe or building; `tests/frontier-content.js` pins the counts. Plan and ticket sketch: [expansion.md](expansion.md).

## Open decisions for chef

- Map generator v8 plan and its lane placement: proposed 2026-11-26, awaiting approval. O1 Off-world stays late (after I4), chef 2026-11-26.

- Clear land for goods wood: approved 2026-11-26 as a small M5 ticket, not started.
- M5.5 Stakes plan: approved, choices answered 2026-11-26; all 6 tickets built (see above).

## Baselines worth knowing

- Default page map is generator v7, seed 197. Older suites pin v5 seed 197 and `tradeGoods: false`.
- Full suite: `node tests/run-all.js`, 60 suites, about 10 minutes, runs in CI.
