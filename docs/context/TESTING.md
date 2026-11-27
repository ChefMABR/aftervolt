# Testing: commands, timings, baselines

Grep this file; read only the part you need. The rules on when to run what are in `AGENTS.md` ("Tests").

## Commands

- Full suite: `node tests/run-all.js` runs every suite in `tests/` two at a time and prints `N/<total> pass`. 102 suites, about 15 minutes (measured 2026-11-27). Run it detached; some agent shells kill background work when a call ends or cap a call at a few minutes. If yours does, run suites one at a time in the foreground.
- One suite: `node tests/<name>.js` (exit 0 = pass).
- Do not run every suite in parallel: they time out from CPU contention, not failure.
- New suites use `tests/helpers.js` (config builder, tick runners, save checks).
- Idle report: `node scenarios/frontier-idle.js --summary`. Performance benchmark: `node scenarios/frontier-perf.js --browser`.

## Slow suites (two at a time, 2026-11-27)

`frontier-trade-goal` about 98 s; `households-beds`, `frontier-district`, `frontier-questions`, `frontier-contracts` and `m01` 65 to 75 s; `frontier-v8-saves` about 60 s; most others under 30 s.

## Sets by area

- Fast smoke (under 15 s): `frontier-pace`, `frontier-rotation`, `frontier-rotation-art`, `frontier-biomes`, `frontier-terrain`, `frontier-render`.
- UI (touches `world.js`): `m01`, `frontier-render`.
- Production and power (pit, furnace, belt maths): `frontier-leg`, `m3a5`, `m3a6`, `frontier-pit`, `frontier-power`, `frontier-splitter`, `frontier-fuel-line`, `frontier-brownout`.
- Saves: `frontier-v8-saves` (9001 Standard, 197 Rich and 4242 Standard households) and the suite for the system you touched.

## Baselines

- Default page map: generator v8, seed 197, Standard preset. Older suites pin v5 seed 197 and `tradeGoods: false`.
- Households suites of tickets 2 to 7, `frontier-storage-jam` and `frontier-v8-saves` pin `traits: false, skills: false` (rehousing pins only `skills: false`).
- With traits on, Rich 197 first birth is day 28.0 (21.3 with traits off). Skills raise the day-30 crew to 12 on Rich and Standard 197 (11 and 8 with skills off).
