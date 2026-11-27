# Code health (audited 2026-11-27)

Goal (chef): files clean and organised, easy for agents, token efficient, refactored. Rule: every refactor is behaviour-neutral (same fingerprints, full suite identical), one small PR each, merged fast. Tick a ticket off here in its PR; replace stale lines.

## Findings

- Biggest files: `world.js` 2,160 lines / 110 KB (85 functions, lines up to 885 chars), `frontier-art.js` 1,509 / 80 KB, `frontier/save.js` was 1,158 / 100 KB (split 2026-11-27, now 7 files of 80 to 370 lines), `frontier/goals.js` was 621 / 44 KB (split 2026-11-27: `goals.js` 367 and `goals-steps.js` 369 lines), `frontier/market.js` 723 / 39 KB, `frontier/map.js` 656 (frozen, leave alone).
- The two giant functions are gone: `fromSave` (was ~1,140 lines, ticket 4) and `reassessColony` (was ~490 lines, ticket 5) are now short lists of named steps. Largest `frontier/` rules function left: `goalsFacts` (116 lines).
- Dead code: none left after ticket 3 (`fireLost`, `cabinFor` removed 2026-11-27). A repo-wide scan of method names found no others.
- Flags: `stakes`, `bricks`, `glass`, `salvage`, `contracts` are opt-in until their gate tickets. Not dead; when a gate flips the flag on, delete the off branch in that ticket.
- Tests: 8.6k lines of plain suites; each repeats its own setup (`require`, `Colony`, `configuration`). A shared `tests/helpers.js` would cut tokens, but touching 60 suites conflicts with every lane: do it only for new suites first.
- Docs: `AGENTS.md` was 19 KB (file map rows up to 1.2 KB); now short map + `FILE_MAP.md`. `STATUS.md` 13.7 KB, with Look/Stakes/M5.6 paragraphs that duplicate `visuals.md`, `stakes.md`, `expansion.md`. `docs/aftervolt/README.md` (53 KB Pickup log) and `roadmap-archive.md` (127 KB) are history: never read whole, candidates to trim.
- Line endings: most `frontier/*.js` are CRLF, `world.js` is LF with a BOM. Do not renormalise (whole-file conflicts for every lane). Handle in a quiet window, with `.gitattributes`.

## Refactor tickets (priority order; each behaviour-neutral)

| # | Ticket | State |
| --- | --- | --- |
| 1 | `docs-slim`: short AGENTS.md map, FILE_MAP.md, size budgets, this file | done (#80) |
| 2 | `status-trim`: STATUS.md to under 8 KB; move detail to system notes | done 2026-11-27 (4.5 KB) |
| 3 | `dead-code`: remove or use `fireLost`, `cabinFor`; re-run the unused-name scan | done 2026-11-27: both removed; a scan of 395 methods in `frontier/` and `world.js` found no other unused name |
| 4 | `save-split`: break `fromSave` into per-section validators in new `frontier/save-*.js` files (inventory, industry, market, stakes, ...); same errors, same order | done 2026-11-27: `fromSave` is a list of 28 `save<Section>(ctx)` calls over a shared `ctx`; sections moved verbatim into `save-sites/camp/market/crew/checks/state.js`; 21,000 mutated saves give identical results before and after; largest function 102 lines |
| 5 | `goals-split`: break `reassessColony` into named steps (`goalsFood`, `goalsWorkshop`, ...) in `goals.js` plus new files | done 2026-11-27: `reassessColony` is `goalsFacts`, `goalsChoices`, `goalsHelpers` (in `goals.js`) then 16 rank-order steps in `goals-steps.js` that return true once they decide; bodies moved verbatim; 10 colonies (v5 to v8, flags, random operator answers and pins) give identical saves every 1,000 ticks over 20 days |
| 6 | `test-helpers`: `tests/helpers.js` (colony builder, tick runner); use in new suites, port old ones only when touched | done 2026-11-27: `NEW_COLONY`, `frontierConfig`, `dayTicks`, `runTo`, `runUntil`, `roundTrip`, `forge`; `run-all.js` skips it; ported `households-kitchen`, `households-food-growth`, `hud-food-ledger`, `frontier-storage-jam` (same configs byte for byte, same output) |
| 7 | `world-split`: carve `world.js` into `ui-*.js` files (hud, panes, save-load UI), loaded from `index.html` and checked by `m01` | todo (conflicts with HUD/visual lanes: wait for a quiet window). Look 2 C1 moved `nightLights` to `effect-art.js` |
| 8 | `art-split`: `frontier-art.js` by building family (camp, industry, power, belts, workers); R4's belt-item code is already in `belt-art.js`, shores, cliffs and water motion in `coast-art.js` (Look 2 C2), the kitchen and jetty frames, fishing grounds and (Look 2 C1) `drawFrontierFarm` in `station-art.js` | todo (same wait) |
| 9 | `line-endings`: `.gitattributes` and one normalising commit while no PR is open | todo (needs a quiet window) |
| 10 | `docs-history`: trim Pickup in `docs/aftervolt/README.md` to the newest six; the rest moved to `roadmap-archive.md` | done 2026-11-27 |

## How to check a refactor is neutral

`node tests/run-all.js` passes with the same suite count, and the seed 197 fingerprints inside the suites are unchanged. For `save-split`, also load every fixture in `tests/fixtures/` and compare error strings for a few corrupted saves.
