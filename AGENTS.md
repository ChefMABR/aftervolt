# AGENTS.md — read this first

Any AI agent (Paperclip AI, Claude, Copilot, Codex, Cursor, ChatGPT) picking up Aftervolt starts here. `CLAUDE.md` and `.github/copilot-instructions.md` are thin pointers to this file (other tools may add their own; keep them pointers), so rules live in one place.

## Read order (stop as soon as you have what the ticket needs)

1. This file (rules, file map).
2. `docs/context/STATUS.md`: state, open PRs, known bugs, next steps (about 35 lines).
3. The one note in `docs/context/` for your system (index in `docs/context/README.md`). `DECISIONS.md` only if a choice looks open.
4. Source files: `grep -n` first, read a range. `docs/aftervolt/roadmap-archive.md` and `docs/aftervolt/systems/*` only when a ticket names them.

## Who updates what

| File | Updated by | When |
| --- | --- | --- |
| `docs/context/STATUS.md` | the agent that changes behaviour, known bugs or next steps | in the same PR, every PR that changes code |
| `docs/context/<system>.md` | the agent that touches that system | same PR; replace stale lines |
| `docs/context/DECISIONS.md` | whoever hears a choice from chef | the same turn, with the date |
| `docs/aftervolt/README.md` Pickup | the ticket's agent | same PR, a few lines |
| `AGENTS.md` | rarely: only for rule or file-map changes | same PR |

CI fails a PR that changes code without touching `docs/context/STATUS.md`.

## Security: never commit

Secrets, API keys, tokens, passwords, `.env*`, private keys, certificates, personal data (emails, names beyond "chef"), save files from real play, or machine paths. `.gitignore` covers the common names; check `git status` before every commit and never `git add -A` blind. Docs must not contain credentials either. If a secret lands in a commit, tell chef at once; do not just delete it in a later commit. CI scans for obvious secret patterns.

## Standing rules (from chef, the owner)

1. **Read `docs/context/` first, and update it in the same PR.** Start with `docs/context/STATUS.md` (state, open PRs, known bugs, next steps), then only the system note your ticket touches. Before you finish, update STATUS.md and that note, and add to `DECISIONS.md` if chef chose something. Replace stale lines; do not append history. Another agent must be able to continue cold from these files, not from a chat. Add the dated Pickup in `docs/aftervolt/README.md` too, kept to a few lines.
2. **Work context- and token-efficiently.**
   - The rules are split into `frontier/*.js` (50–700 lines each). Open only the system file the ticket touches, and `grep -n` inside the big ones (`save.js`, `map.js`, `belts.js`, `crew.js`) before reading a range. Do not read `docs/aftervolt/roadmap.md` (~80 KB) whole: `grep -n` the heading, then read only that range.
   - `roadmap.md` is now short (tracker, current ticket, backlog). Read it whole. Old write-ups and audits are in `docs/aftervolt/roadmap-archive.md` (~70 KB): `grep -n` it, never read it whole.
   - Read a system spec in `docs/aftervolt/systems/` only when the ticket names it.
   - Run only the suites your change touches; run the full set before calling a ticket done.
3. **Stop only for a design decision the user must make.** Otherwise keep going ticket by ticket.
4. **Tech direction (decided 2026-11-25, see below).** Stay on JavaScript. A build step is now allowed, but only once the file split is done and the TypeScript/bundler ticket names it. Until then the game still opens by double-clicking `index.html`. No second runtime or engine.
5. **Git is the backup.** Do not create `_backup/` folders; the history on GitHub is the safety net (see "Git rules" below).
6. Do not build anything in the "User ideas backlog" or "Pitch" sections of the roadmap unless the user names it as a ticket.

## File map

| File | What it owns |
| --- | --- |
| `index.html`, `world.css` | Page layout and styling |
| `world.js` | Canvas scene, camera, HUD, inspector panes, save/load UI |
| `sound.js`, `tour.js` | Operator voice 4: Web Audio sound with saved mute (`soundMix`, `createSound`, `startSound`) and the first-run tour (`TOUR_STEPS`, `startTour`). Display only; `world.js` starts them. |
| `frontier.js` | Node entry only: lists `FRONTIER_MODULES` and loads them in one shared scope for `require("./frontier")`. No rules here. |
| `frontier/*.js` | Simulation rules, loaded in this order (same order as the `<script>` tags in `index.html`; `tests/m01.js` checks): |
| `frontier/constants.js` | Items, costs, recipes, power table, tile geometry helpers |
| `frontier/map.js` | Seeded map generators (fixed v1, v2–v4, v5 patches, v6 biomes). Frozen: a save rebuilds its map from the seed, so these must not change. |
| `frontier/terrain.js` | Map generator v7 (New Colony): warped gradient noise (`terrainFbm`, `terrainWarped`), rank-equalized biome shares (`terrainBiomes`), Poisson-disk patch centres (`terrainPoissonDisk`) and irregular patch shapes (`terrainGrow`). No trig or `Math.random` on this path, so every engine builds the same map. |
| `frontier/preview.js` | `paintFrontierPreview` for the New Colony preview (draws only on a canvas context it is handed) |
| `frontier/colony.js` | `FrontierColony` class fields, constructor, pace, terrain, routing, footprints, radio; `frontierMixin` helper |
| `frontier/gathering.js` | Node claims, gather choice |
| `frontier/hauling.js` | Stockpiles, stock claims, haul assignment, follow-on outputs |
| `frontier/construction.js` | Stockpile expansion |
| `frontier/farming.js` | Farm plots, farm work, food pickup, farm view |
| `frontier/crafting.js` | Carpentry bench, workshop, fabrication, tool wear and replacement kits (`wearTools`, `breakWornTools`, `kitShortfall`, `kitsMakeable`, `chooseToolKit`, `patchTools`), spare-kit floors (`spareKitFloor`, `kitDemand`) |
| `frontier/industry.js` | Charcoal pit / stone furnace jobs, batch targets, fuel hauls |
| `frontier/goals.js` | `reassessColony` (including the `pressure` goal and `pressureWhy`), goal completion, workshop surveys, wait status; each goal's `why` and growth `basis` (`growthBasis`) |
| `frontier/idle.js` | Idle trace and idle report |
| `frontier/crew.js` | Tick loop: `decide`, `step`, `advance`, `work` |
| `frontier/power.js` | Generator, poles, coverage, power settlement, brownout sharing (`allocatePower`) and generator refill batches (`generatorRefillBatches`) |
| `frontier/belts.js` | Fuel leg, inserter, splitter, wood feed, pit automation |
| `frontier/save.js` | `exportSave` / `fromSave` validation |
| `frontier/diagnostics.js` | Read-only fuel-line diagnostics: `fuelLineStages()` (pit, belt, splitter, generator and furnace buffers) and the observer-side `FuelLineLedger` that counts charcoal moved per day. Changes no state and is never saved. |
| `frontier/space.js` | Read-only space survey: `spaceSurvey()` runs while the crew waits on "needs new land" and compares compacting the layout (`spaceCompact`), clearing land near camp (`spaceClear`, `spaceClearTiles`) and proposing a district, naming the one the crew would take; the survey itself changes no state. Since ticket 2 it also holds land clearing: `chooseClearing` (a worker with Tools takes the nearest tile whose biome gives a short item) and `finishClearing` (the tile becomes a `cleared-x-y` deposit and Tools wear by one use). Since ticket 3, the district proposal: `spaceEdgeSites`, `proposeDistrict`, `chooseDistrictWork`, `approveDistrict` / `declineDistrict` (operator commands) and `districtCard`. Since ticket 4, opening it: `chooseWaystationWork`, `openDistrict`, `districtDeposits` (fixed by seed and edge), `gatherWork` and `workerAway`. |
| `frontier/market.js` | M5 market: treasury, order book with escrow, matching, fills, cancel and expiry (`placeOrder`, `cancelOrder`, `advanceMarket`, `marketHeld`, `marketView`). Since ticket 2, the trade post and caravan: `requestTradePost`, `chooseTradeWork`, `commissionTradePost`, `advanceCaravan`, and shipments (`chooseShipment`, `pickupShipment`, `deliverShipment`, `finishShipment`). Since ticket 3, the trade goal: `tradeReserve`, `tradeSurplus`, `tradeBudget`, `tradePlan`, `placeTradeOrders`, `tradeOutcome`, and `spaceTrade` (the space survey's "Buy from the caravan" option). Since ticket 4, failed shipments: `failShipment`, `checkShipmentRoutes`, `caravanLeave` / `departCaravan`, `uncrate`. Since ticket 5, trade goods: `updateTradeGoods`, `goodsBatches`, `countGoodsBatch` (`TRADE_STOCK`, `GOODS_FLOOR`) |
| `frontier/growth.js` | Camp growth: `campPlan` (what the camp is short of: a stockpile when under 25% of slots are free, a field when the crew eats nearly every crop and the store is low), `proposeCamp`, `campFieldSite`, `chooseCampWork`, `finishCampBuilding`, `fieldYield`, `cropsGrown`, `campSite`; since part 2, shelters (`campShelterSite`) and settlers (`addSettler`). The `camp` goal that opens it is in `goals.js`. |
| `frontier/forestry.js` | Forestry: felled stands leave tree seeds (`treeSeedsFrom`, `keepTreeSeeds`, `colony.forestry`), `plantSites`, `plantGround`, `forestryPlan` (the replant goal's reason), `choosePlanting` / `finishPlanting` (job stage `replant`), `advanceForestry`, `groveStage`, `forestryLine`. The `replant` goal is in `goals.js`. |
| `frontier/questions.js` | Operator voice: crew questions (`askAboutGoal`, `askDaily`, `advanceQuestions`, `answerQuestion`, `questionCard`), the hold and steer an answer sets (`questionHeld`, `takeSteer`), pins (`pinPriority`, `pinGoalKind`, `pinCard`, `ambitionWhy`), and their save check (`validQuestions`). Loaded last. |
| `frontier/pressure.js` | Read-only resource pressure ledger: `pressureLedger()` reports wood, ore and power, each with what is owed to known targets, what is on hand, what is left in reach (or the power runway in days), and a state. Changes no state and is never saved. |
| `frontier/morale.js` | Stakes morale. `moraleLedger()` gives each worker a score (start 70), food/rest/shelter reasons and a state (Content, Low, Miserable), shown in the Crew pane. With stakes off it is a read-only preview. With `stakes: true` (ticket 2): saved records (`moraleRecords`), `advanceMorale`, `moraleMeal`, `moraleEffort` (slow-down), and the Lift spirits goal's plan and work (`spiritsPlan`, `liftSpirits`). Ticket 3, leaving: `advanceLeaving` (a Miserable settler asks, then leaves; founders never), `askLeaving`, `giveDayOff`, `settlerLeaves`, `refillShelter`, and who lives where (`settlerEntry`, `shelterSettler`, `shelterOf`, `vacantShelter`). |
| `frontier/stakes.js` | Stakes events (ticket 4, only with `stakes: true`): the seeded schedule (`coldNightDays`), forecast and cold night (`advanceStakes`, `stakesForecast`, `pitSpare`, `coldReserve`, `coldNightBatches`, `moraleEvent`), saved as `save.stakes` `{ handled, current, burned }`. Charcoal the huts burn is counted in the save's charcoal accounting. Ticket 5 adds the dust storm, pit fire and blight under `save.stakes.more` (`eventDays`, `advanceStorm`, `advanceFire`, `chooseFireWork` / `finishFire`, `advanceBlight`, `blightHit`, `stormOn`, `pitOnFire`, `moreForecasts`). |
| `frontier/climate.js` | Map generator v8 (ticket 2): `generateClimateFrontier` (`generatorVersion: 8`, opt-in), `climateFields` (ranked elevation, moisture, temperature, ruin), `climateBiomes` (water by coverage slider, dry sand, marsh and the four resource biomes). Layout reuses `generateTerrainFrontier` in `terrain.js` through a biome hook. Ticket 4: `reliefApply` lays cliffs (biome `cliff`, `map.cliff`) and rivers last, keeping the camp's reach. |
| `frontier/mapsettings.js` | Map generator v8 settings (ticket 1): `mapgenSettings` (validated object: seed, size, terrain sliders, per-resource patch sliders), `mapgenPreset`, `mapCode` / `parseMapCode` (shareable `AV8-` code). Saved as optional `configuration.mapSettings`. No terrain yet. |
| `frontier/salvage.js` | M5.6 ticket 4 (only with `salvage: true`): `scrapPiles` / `scrapNodes` (scrap in the foundry biome near camp), `salvageWanted`, `salvageSite`, `salvageBatchTarget`; the bench is industry kind `salvage` (Scrap in, Radio parts out). |
| `frontier/comforts.js` | M5.6 ticket 5 (only with `comforts: true`, which needs glass): `reedBeds` / `reedNodes`, the joinery, loom and lamp press (industry kinds `joinery`, `loom`, `press`), `comfortBatchTarget`, and `advanceComforts` (furniture, clothes that wear out, lamps that burn oil at dusk, taken straight from a stockpile), `moraleComforts` (a morale reason). State in `colony.comforts`, saved as `save.comforts`. |
| `frontier/content.js` | M5.6 content registry: `CONTENT_ITEMS`, `CONTENT_RECIPES`, `CONTENT_BUILDINGS` (id, tier, cost, why it exists) read from the rule constants, and `contentCounts()`. Changes no rules; `tests/frontier-content.js` checks reachability and pins counts. Loaded last; every new item, recipe or building adds a row. |
| `frontier/contracts.js` | M5.7 caravan contracts (only with `contracts: true`): `offerContract` on each caravan visit, operator `acceptContract` / `declineContract`, `settleContracts` at departure, `contractCard`, and the save check `validContracts`. State in `market.contracts`. Plan: `docs/context/contracts.md`. |
| `frontier-art.js`, `canvas-art.js` | Isometric drawing |
| `simulation.js` | Thin constructor + clock |
| `tests/*.js` | Plain Node suites (exit 0 = pass) |
| `tests/run-all.js` | Runs every suite two at a time; one line per suite, then `N/<total> pass`; exits non-zero on any failure |
| `.github/workflows/tests.yml` | CI: runs `tests/run-all.js` on every pull request and every push to main |
| `scenarios/frontier-idle.js` | Idle-time report (`--summary`) |
| `scenarios/frontier-perf.js` | M4 performance benchmark: a 2,816-tile belt with up to 2,700 items; sim tick timings, and real frame timings with `--browser` (Playwright) |
| `docs/context/` | Current state, decisions and per-system notes. Read STATUS.md first; update in every PR |
| `docs/aftervolt/README.md` | Systems handoff, dated Pickup notes |
| `docs/aftervolt/roadmap.md` | Milestone tracker, current ticket, backlog and pitch, open decisions |
| `docs/aftervolt/roadmap-archive.md` | Completed M0–M3 notes, audits and old ticket write-ups (history only) |

## Running tests

`node tests/run-all.js` runs all 67 suites two at a time (~10 min) and prints `N/67 pass`. CI runs the same command on every pull request. Single suite: `node tests/<name>.js`. Measured 2026-11-25 on 2 cores, two at a time: `m01` ~125 s, `frontier-ambition` ~80 s, `m3a6` ~65 s, every other suite under 20 s. The full set takes ~8 min that way. Do not run them all in parallel — they time out from CPU contention, not failure. Some agent shells kill background processes when a call ends or cap a call at a few minutes. If yours does, run suites one at a time in the foreground.

Fast smoke set (< 15 s): `frontier-pace`, `frontier-rotation`, `frontier-rotation-art`, `frontier-biomes`, `frontier-terrain` (~7 s), `frontier-render`.
UI set (touches `world.js`): `m01`, `frontier-render`.
Production/power set (touches pit, furnace, belt maths): `frontier-leg`, `m3a5`, `m3a6`, `frontier-pit`, `frontier-power`, `frontier-splitter`, `frontier-fuel-line` (~16 s), `frontier-brownout` (~12 s).

## Current state

Current state, open work and decisions live in **`docs/context/`**: read [STATUS.md](docs/context/STATUS.md) first, then only the system note your ticket touches (map generation, goals-ai, camp-growth, trade-m5, operator-voice, forestry, saves). Per-ticket history is in `docs/aftervolt/roadmap-archive.md` (grep, never read whole).

## Where the code lives — GitHub is the main copy

- **GitHub (`kinkyrascal/aftervolt`, private) is the main copy.** The OneDrive folder "Factorio style ai world" is retired for agent edits: do not edit it, do not copy files back into it. chef plays the game from a local clone.
- Work from a fresh clone of the repo. Anything not merged to `main` on GitHub does not exist.

## Git rules

1. **`main` is the only permanent branch and always works.** All suites pass on it. Never push to `main`; it changes only by merging a pull request.
2. **One branch per ticket,** named `ticket/<short-name>` (for example `ticket/m4-belt-load`). **At most 2 ticket branches open at once.** Finish or close one before opening a third.
3. **One pull request per ticket,** with a plain-English summary chef can read without code knowledge: what changed, what the player will notice, and the CI result.
4. **Squash merge only.** Each ticket becomes one commit on `main`.
5. **Delete the branch after merge.**
6. **No stray files and no new top-level folders.** Do not add scratch files, screenshots, logs, backups or test output. Anything new goes in an existing folder (`frontier/`, `tests/`, `docs/aftervolt/`, `scenarios/`). A new top-level folder needs chef's approval.
7. **Before ending a session,** list open branches and pull requests (`git branch -r`, `gh pr list`), then clean up: merge-ready work gets a pull request, abandoned branches are deleted, and the handoff notes say what is still open.
8. Keep `docs/context/` (STATUS.md and the system note) current inside the ticket's own pull request, and add a short Pickup in `docs/aftervolt/README.md`.

## Saving usage

- **Fresh session per ticket.** Start a new agent session for each ticket; do not carry a long conversation across tickets. State lives in `docs/context/`, not in chat history.
- **Grep, don't read big files whole.** `grep -n` for the function or heading, then read only that range (this applies to `roadmap.md`, `save.js`, `map.js`, `belts.js`, `crew.js`, `world.js`).
- **Use `tests/run-all.js` and the CI result** instead of re-running suites by hand. Run only the suites the change touches while working; let `run-all.js` / CI be the full check, and do not re-run a suite that CI already passed.
- **Avoid screenshots** unless the layout itself is the point of the ticket. Prefer the DOM/canvas test suites and text output.
- **Use smaller or cheaper models for routine tickets** (doc moves, small fixes, test additions). Save the largest models for design-heavy or cross-system tickets.

## Tech direction — decided by chef 2026-11-25

Do these in order. Each step is its own ticket. All tests must pass after each one.

1. **Done 2026-11-25. Split `frontier.js` into modules**, one file per system (see File map). Same ticks, same test output.
2. **Keep simulation and drawing separate.** Rules files must not touch the DOM or canvas, so the simulation could move to another engine later without a rewrite.
3. **TypeScript plus a bundler (build step allowed).** Do this only after the split. The built game must still open offline from one file or folder with no server.
4. **PixiJS (GPU sprite renderer)** replaces the Canvas drawing when the visuals become the priority (around M4–M5), together with a sprite-art pipeline (AI-generated sprites, Blender renders or bought isometric packs).
5. **Done 2026-11-25. M4 performance check:** put a few thousand belt items on the map and measure. Reconsider an engine (Godot) only if this fails. It passed after three kept answers and batched belt drawing (see Current state); no engine change.

Rejected for now: rewriting in Godot, Unity, Unreal or Rust. That would redo ~400 KB of working code and all the tests to get back to today.

## Known issues / open decisions

See "Known bugs and gaps" in `docs/context/STATUS.md`. Decisions are in `docs/context/DECISIONS.md`.

## Next

See "Next" in `docs/context/STATUS.md`. Nothing is scheduled without chef.
