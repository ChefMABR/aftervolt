# Testing: commands, timings, baselines

Grep this file; read only the part you need. The rules on when to run what are in `AGENTS.md` ("Tests").

## Commands

- Full suite: `node tests/run-all.js` runs every suite in `tests/` two at a time and prints `N/<total> pass`. 122 suites, about 25 minutes (2026-11-29). Run it detached; some agent shells kill background work when a call ends or cap a call at a few minutes. If yours does, run suites one at a time in the foreground.
- One suite: `node tests/<name>.js` (exit 0 = pass).
- Do not run every suite in parallel: they time out from CPU contention, not failure.
- New suites use `tests/helpers.js` (config builder, tick runners, save checks).
- Idle report: `node scenarios/frontier-idle.js --summary`. Performance benchmark: `node scenarios/frontier-perf.js --browser`.

## Slow suites (two at a time, 2026-11-27)

`frontier-trade-goal` about 98 s; `households-beds`, `frontier-district`, `frontier-questions`, `frontier-contracts` and `m01` 65 to 75 s; `frontier-v8-saves` about 60 s; `households-gate` about 5 min; `research-gate` about 4 min; `research-early-techs` about 30 s; `process-water-works` about 100 s; `process-retort` about 65 s; `process-tar-goods` about 100 s; `process-pole-tiers` about 65 s; `process-leaching` about 70 s; `process-wash-house` about 100 s; `process-storage-cells` about 90 s; `process-gate` about 6 to 9 min (can hit the 10 min run-all timeout; re-run alone); `process-gate-chains` about 4 min; `relay-site` about 80 s; `relay-power` about 150 s; `relay-parts` about 140 s; `relay-signal` about 140 s (with the ending); `relay-gate` about 9 min, `relay-gate-maps` about 22 min, `relay-gate-taught` about 3 min; `freight-gate` about 6 to 13 min, `freight-gate-taught` about 7 to 14 min (run-all gives them longer timeouts, `LONG_MINUTES`); most others under 30 s. `frontier-sprite-sheets` can fail under `run-all` load and pass alone.

## Sets by area

- Fast smoke (under 15 s): `frontier-pace`, `frontier-rotation`, `frontier-rotation-art`, `frontier-biomes`, `frontier-terrain`, `frontier-render`.
- UI (touches `world.js`): `m01`, `frontier-render`.
- Co-op (`coop-*.js`): `coop-sync` (Node, about 2 s), `coop-page` (two Playwright pages over WebRTC, about 15 s).
- Phone touch: `hud-touch` (Playwright, iPhone size, CDP touch: pinch zoom, one-finger pan, phone layout; about 5 s).
- Production and power (pit, furnace, belt maths): `frontier-leg`, `m3a5`, `m3a6`, `frontier-pit`, `frontier-power`, `frontier-splitter`, `frontier-fuel-line`, `frontier-brownout`.
- Saves: `frontier-v8-saves` (9001 Standard, 197 Rich and 4242 Standard households) and the suite for the system you touched.

## Baselines

- Default page map: generator v8, seed 197, Standard preset. Older suites pin v5 seed 197 and `tradeGoods: false`.
- Households suites of tickets 2 to 7 (and skills) and `frontier-v8-saves` pin `requests: false`; most also `traits: false, skills: false`, later ones `candidates: false`.
- Day-30 people with households, no orders: 8 of 12 v8 and v7 maps reach 12 (197 Standard 12, Rich 12), nobody leaves; table in `households.md`.
