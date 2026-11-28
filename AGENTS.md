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
6. **One vendored library: PixiJS** (chef, 2026-11-27). It lives in `vendor/` as shipped (minified UMD plus its licence), loaded by `pixi-renderer.js` only when the WebGL map is on (the default), so double-click still works. Never edit a vendored file; upgrade by replacing it and noting the version here. Any other library (GSAP, Howler.js...) needs chef's yes in `DECISIONS.md` first. Art stays renderer-free: art functions paint a 2D context, Pixi only composites.
7. Do not build anything in the "User ideas backlog" or "Pitch" sections of the roadmap unless the user names it as a ticket.

## File map (short; per-function detail in `docs/context/FILE_MAP.md`)

| Path | Owns |
| --- | --- |
| `index.html`, `world.css` | Page layout and styling |
| `world.js` | Canvas scene, camera, HUD, panes, save/load UI (display only) |
| `resource-bar.js` | Resource bar above the map: chips, hover card (display only) |
| `build-menu.js`, `build-queue.js` | Build menu under the map, ghost and blueprint outlines; the dock's Build tab (display only) |
| `alerts.js` | Alert toasts with Locate over the map and the alert feed in the Radio pane (display only) |
| `anim-clock.js` | The one animation clock: `animFrame(kind, fps, frames, offset)`, `animPhase(kind, seconds, offset)`; every moving thing uses it, still under reduced motion (display only) |
| `sprite-sheets.js` | Sprite sheets beside the code art: a `.js` sheet file with a `data:` URI image calls `registerSpriteSheet`; `item:` and `worker:` frames replace the drawn art, a missing sheet or frame falls back to it; `?sprites=off` (display only) |
| `pixi-renderer.js` | Renderer R1 to R6: the default WebGL map base (ground chunk textures, structure, worker, belt, sliding item and shadow sprites, the underlay layer, the night light map) under `#map` via PixiJS; `?renderer=canvas` or the View switch gives Canvas, also the no-WebGL fallback (display only) |
| `vendor/` | Third-party files as shipped: `pixi.min.js` (PixiJS 8.23.0, MIT) and `PIXI-LICENSE` |
| `item-art.js` | One drawn icon per item (`ITEM_ART`); add a row with every new item (display only) |
| `worker-art.js` | Workers and their poses: walk, haul, chop, mine, dig, pick, hammer, hoe, fish, stir, eat, sit, sleep; 4-frame loops from `anim-clock.js` (display only) |
| `crew-card.js` | Crew pane card: the selected worker's drawn portrait, trait and the last choice it changed (display only) |
| `child-art.js` | Children at home: play by their door, stand by a parent minding them, drawn smaller; added to the worker list so both renderers draw them (display only) |
| `machine-art.js` | Running machines move: fire flicker, sparks, smoke, flywheel, saw, arm; a loop of 8 frames from `anim-clock.js`, a `look()` per machine entry for the Pixi frame cache (display only) |
| `deposit-art.js` | Deposits look like what they hold (ore rocks, boulders, clay pit, sand ripples, scrap heap, berry bush, wild grass, reeds) and shrink as they are worked (display only) |
| `station-art.js` | Camp kitchen, fishing jetty, fishing ground, farm, field and bunkhouse art (display only) |
| `badge-art.js` | Machine-state badges: small, on the east roof corner, neighbours in one state merged with a count, dots in far view (display only) |
| `effect-art.js` | Effects: footfall dust, falling trees, build puffs, delivery sparkles; the dust storm, pit fire, cold-night frost and blight looks; drawn on `#map` in both renderers; `nightLights` (every night light source) (display only) |
| `stockpile-art.js` | Stockpile goods stacked the way they are kept (`STOCK_STYLE`: log piles, heaps, sacks, pallets, crates); a new item that should not stand as its icon adds a row (display only) |
| `life-art.js` | World life: trees sway in a rolling wind (a shear about the trunk base, no rebake), crop growth stages that ripple, birds over wide water by day, smoke from lived-in huts (display only) |
| `coast-art.js` | Shores (rounded corners, sand fillets, bank faces with foam), cliffs (rock masses, lit top edge, far-view ridges), water glints and river ripples; painted into the ground chunks for both renderers (display only) |
| `belt-art.js` | Where belt items are drawn between tiles (`beltItemPoints`) and one item's look, shared by Canvas and Pixi (display only) |
| `frontier-art.js`, `canvas-art.js` | Isometric drawing (display only) |
| `sound.js`, `tour.js` | Web Audio sound, first-run tour (display only) |
| `frontier.js` | Node entry: `FRONTIER_MODULES` load order (same as `index.html`; `tests/m01.js` checks) |
| `simulation.js` | Thin constructor and clock |
| `frontier/constants.js` | Items, costs, recipes, power table, tile geometry |
| `frontier/map.js`, `terrain.js`, `climate.js`, `mapsettings.js`, `preview.js` | Map generators v1 to v8 (v1 to v6 frozen: saves rebuild the map from the seed), v8 settings and map code, New Colony preview |
| `frontier/colony.js` | `FrontierColony` class, constructor, pace, routing, footprints, radio |
| `frontier/gathering.js`, `hauling.js`, `construction.js`, `farming.js` | Node claims, stockpiles and hauling, stockpile expansion, farms |
| `frontier/crafting.js`, `industry.js` | Workshop, tool wear and kits; pit and furnace jobs |
| `frontier/goals.js`, `goals-steps.js`, `idle.js`, `crew.js` | Goal planning (`reassessColony` facts and choices; one step per goal rank), idle report, tick loop (`decide`, `step`, `work`) |
| `frontier/power.js`, `belts.js`, `diagnostics.js`, `pressure.js`, `resource-ledger.js`, `food-ledger.js` | Power and brownout, fuel belt and splitter, read-only fuel-line, pressure, resource and food ledgers |
| `frontier/save.js`, `save-sites.js`, `save-camp.js`, `save-market.js`, `save-crew.js`, `save-checks.js`, `save-state.js` | `exportSave`; `fromSave` runs one `save<Section>(ctx)` function per rule family, in the order `fromSave` lists (the order decides which error a forged save reports; map and schema in `docs/context/saves.md`) |
| `frontier/space.js`, `growth.js`, `forestry.js`, `households.js`, `kitchen.js`, `housing.js`, `families.js`, `rehousing.js`, `people.js` | Districts and land clearing, camp growth and settlers, replanting; M5.8 food growth (fields and settlers on food a day, `households: true`), camp kitchen, fishing jetty and stew, beds and the bunkhouse, households, births and children, roof wear and rehousing, traits, skills and settler candidates |
| `frontier/blueprints.js`, `blueprint-queue.js` | Operator blueprints: fit, place, cancel, move; the camp goal and industry loop build them; the build queue, cancel with refund and the one-day hold on a vetoed crew proposal |
| `frontier/market.js`, `contracts.js` | Order book, trade post, caravan, goods; caravan contracts (opt-in) |
| `frontier/morale.js`, `stakes.js`, `questions.js` | Morale and leaving, seeded events, operator questions and pins |
| `frontier/research.js`, `lab-supplies.js`, `field-lab.js` | M6 tech registry: tech rows (tier, needs, samples, lab work, unlocks, why) and `researchProblems`; with `research: true`, `knows(tech)` and `available(id, kind)` lock new content (save section `research`) and `pickResearch` picks a project; research supplies Paper and Instruments, made only when the lab asks; the field lab, built once a project is picked |
| `frontier/content.js`, `bricks.js`, `glass.js`, `salvage.js`, `comforts.js`, `upkeep.js` | Content registry and the M5.6 opt-in content (bricks, glass, salvage, crew goods, station upkeep) |
| `tests/*.js`, `tests/run-all.js` | Plain Node suites (exit 0 = pass); runner prints `N/<total> pass`. New suites use `tests/helpers.js` (config builder, tick runners, save checks) |
| `scenarios/` | Idle report and performance benchmark |
| `docs/context/` | State, decisions, system notes, `CODE_HEALTH.md`, `FILE_MAP.md` |
| `docs/aftervolt/` | Pickup log, roadmap, archive (history only), system specs |

### Size budgets (keep files readable in a few ranges)

New code goes in a new `frontier/<system>.js` module, not into a big file. Soft limits: a `frontier/*.js` file under 700 lines, a function under 150 lines, a `docs/context/` note under 6 KB (STATUS.md under 8 KB). If a file you touch is over budget, do not make it bigger: add the new code beside it and list the split in `docs/context/CODE_HEALTH.md`. Over budget today: `world.js`, `frontier-art.js`, `frontier/market.js` (see CODE_HEALTH.md).

## Running tests

`node tests/run-all.js` runs every suite two at a time (~14 min) and prints `N/<total> pass`. CI runs the same command on every pull request. Single suite: `node tests/<name>.js`. Measured 2026-11-27, two at a time: `frontier-trade-goal` ~98 s, `households-beds`, `frontier-district`, `frontier-questions`, `frontier-contracts` and `m01` 65 to 75 s, most others under 30 s. The full set takes ~14 min that way. Do not run them all in parallel — they time out from CPU contention, not failure. Some agent shells kill background processes when a call ends or cap a call at a few minutes. If yours does, run suites one at a time in the foreground.

**While GitHub Actions is down (since 2026-11-27):** run `node tests/run-all.js` once in full on `main` after each gate ticket. For every other merge, re-run only the suites that the newly merged PRs touched, then merge main into your branch and check again. In the PR, note "CI skipped" and the local result (`N/<total> pass`). Lift this rule when Actions runs again.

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
