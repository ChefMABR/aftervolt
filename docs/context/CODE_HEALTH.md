# Code health (audited 2026-11-27, re-checked after #102 to #128)

Goal (chef): files clean and organised, easy for agents, token efficient, refactored. Rule: every refactor is behaviour-neutral (same fingerprints, full suite identical), one small PR each, merged fast. Tick a ticket off here in its PR; replace stale lines.

## Verdict (2026-11-27, `main` at bfb051b)

Healthy, with two live save bugs. Full suite 97/97 pass locally (14 m 23 s, two at a time on 4 cores; CI is down). No flaky failure in the run. Dead code: one unused function (`buildActive`, removed in this audit). The top issues, in order: saves that fail to load on v8 maps (ticket A), `work` in `crew.js` (328 lines, the one live rules function over budget, ticket B), and `world.js` / `frontier-art.js` still growing (tickets 7, 8).

## Findings

- **Saves (bugs, not refactors).** New Colony flags, 16 days, save and load every 2,000 ticks: v8 9001 Standard fails "workshop footprint" on every save from tick 10,000 (with or without `households`). Likely cause: `saveWorkshop` in `frontier/save-sites.js` checks a fixed 3 x 2 footprint and ignores the workshop's `orientation` (this one is rotated, orientation 1). v8 197 Rich with `households` fails "stockpile storage" from tick 126,000 (without `households` it loads). The suites pin v5/v7 and no suite saves a v8 New Colony run, so CI cannot see either.
- **Sizes.** `world.js` 2,222 lines / 114 KB (+62 since the first audit), `frontier-art.js` 1,510 / 84 KB, `pixi-renderer.js` 889 / 42 KB, `frontier/market.js` 723 (only `frontier/` file over 700), `frontier/map.js` 656 (frozen). Functions over 150 lines: `work` in `frontier/crew.js` 328 (324 at the first audit, which missed it), `layTerrainFrontier` (`terrain.js`, 262) and `layBiomeFrontier` (`map.js`, 221) are frozen generators: leave them. `createSound` 162. Next: `goalsFacts` 119, `refreshFrontier` 114 (`world.js`), `updateObjects` 121 (`pixi-renderer.js`).
- **Duplication.** `map.js` vs `terrain.js` (about 80 lines) is on purpose (v6 frozen, v7 copy). Real: `plantSites` in `forestry.js` and `spaceClearTiles` in `space.js` build the same reserved-tile set (nodes, footprints, site margins, camp), and `choosePlanting` and the clear-land chooser share the same nearest-by-route loop (ticket C).
- **Flaky tests.** Five suites assert wall-clock budgets: `frontier-perf`, `frontier-large-maps`, `frontier-mapgen-gate`, `frontier-climate`, `frontier-terrain`. They pass two at a time but can fail when more suites run at once (the #117 flake). Ticket D.
- **Runner.** `tests/run-all.js` starts `m01`, `frontier-ambition` and `m3a6` first, but today's slowest are `frontier-trade-goal` 98 s, `households-beds` 75 s, `frontier-district` 74 s, `frontier-questions` 73 s, `frontier-contracts` 71 s (m01 66 s). They now run late, so the full run takes about 14 minutes, not 10. Ticket E.
- **Docs.** 11 of 21 `docs/context/` notes are over the 6 KB budget: `visuals.md` 15 KB, `renderer.md` 14.7, `stakes.md` 11.9, `art-plan.md` 11.8, `map-generation.md` 11.5, `expansion.md` 8.7, `households.md` 8.4, `player-tools.md` 7.1, `saves.md` 6.4, `DECISIONS.md` 6.4 (`FILE_MAP.md` exempt). Ticket F. Fixed in this audit: STATUS.md back under 8 KB, `comforts.js` and `upkeep.js` added to the AGENTS.md map, stale lines in `docs/context/README.md`, test timings in AGENTS.md.
- **Flags** (`stakes`, `bricks`, `glass`, `salvage`, `contracts`, `households`) are opt-in, not dead: a gate that turns one on for good deletes its off branch.
- **Line endings.** Most `frontier/*.js` are CRLF, `world.js` is LF with a BOM. Do not renormalise outside ticket 9.

## Open tickets (ranked)

| Rank | Ticket | What | Size |
| --- | --- | --- | --- |
| A | `save-v8-fixes` | Fix the 9001 Standard workshop footprint check (use `frontierFootprint` with the saved orientation) and the 197 Rich households "stockpile storage" failure; add a suite that plays v8 New Colony configs (Standard 9001, Rich 197) 16 days and loads a save every 2,000 ticks | bug fix, sonnet/opus |
| B | `crew-work-split` | Break `work` (`frontier/crew.js`, 328 lines) into one function per job stage, like goals-split; bodies verbatim | refactor, opus |
| C | `reserved-tiles` | One `reservedTiles()` and one `nearestByRoute(worker, options)` for forestry and space; same results | small refactor |
| D | `timing-budgets` | Timing asserts take the best of 3 runs, or honour `AFTERVOLT_SLOW=1` to widen budgets, so parallel runs do not flake | small, tests |
| E | `runner-order` | Update `SLOW_FIRST` in `tests/run-all.js` to today's slowest five (or order by the last run's times) | trivial, tests |
| 7 | `world-split` | Carve `world.js` into `ui-*.js` files (hud, panes, save/load UI, setup dialog), loaded from `index.html` and checked by `m01` | quiet window |
| 8 | `art-split` | `frontier-art.js` by building family (camp, industry, power, belts, workers); belt items, coasts, stations, life already moved out | quiet window |
| F | `docs-trim` | Bring the 10 notes above to under 6 KB: move ticket history to `roadmap-archive.md`, keep rules and gotchas | haiku |
| G | `pixi-split` | `pixi-renderer.js` (889 lines): move `updateObjects` and the night light map into their own files | when renderer work resumes |
| 9 | `line-endings` | `.gitattributes` and one normalising commit while no PR is open | quiet window |

Done: 1 `docs-slim` (#80), 2 `status-trim`, 3 `dead-code` (#99), 4 `save-split` (#105: `fromSave` is 28 `save<Section>(ctx)` calls), 5 `goals-split` (#109: `reassessColony` is facts plus 16 steps), 6 `test-helpers` (#128: new suites use `tests/helpers.js`), 10 `docs-history`.

## How to check a refactor is neutral

`node tests/run-all.js` passes with the same suite count, and the seed 197 fingerprints inside the suites are unchanged. For split tickets, also play about 10 colonies (v5 to v8, flags on, random operator answers) 20 days and compare `exportSave` hashes every 1,000 ticks before and after; for save code, compare error strings over a few thousand mutated saves.
