# M6 Research and the wider world (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #142); seasons moved after I1. Tickets 1 to 10 done (2026-11-27 and 28); ticket 11 `research-gate` is next. One PR per ticket, opt-in with `research: true` (and `fog: true` from ticket 9) until the gate turns them on for New Colony.
- **Why:** late in a run the crew has spare hands, credits and goods; research turns them into a long climb that fixes measured gaps.
- **Gate:** several workers do different stages of one project that uses up supplies and unlocks a capability, and the crew uses it to fix a measured bottleneck.
- **Original design only.**

## How research works

- Everything buildable today stays known (tiers 0 to 2 sum it up); only new content is locked.
- Research is physical: samples are hauled to the field lab and used up. Four stages, each a different job: Samples, Bench test, Write-up (Paper), Review on the radio.
- The operator picks in the Research pane; unpicked for half a day, the crew picks its worst bottleneck.

## Tickets left

11. `research-gate`: v8 197, v8 4242, v7 197, 30 days, research and fog on: 3 workers on stages of one project; removing a sample source pauses with a reason and restoring resumes; Drainage or Coppicing fixes its gap; radio parts and credits get spent; v8 197 idle days 21-30 at most 24%; a mid-project save loads to the same outcome. Then on for New Colony.

## Built (tickets 1 to 7)

- **Registry** (`research.js`): `RESEARCH_TECHS` `{ id, label, tier, needs, samples, work, unlocks: { buildings, recipes, abilities }, why }`; `RESEARCH_PLANNED` for unbuilt content; a content building with `learned: tech` must be locked behind it. `researchProblems()`.
- **Locks:** `knows`, `available(id, kind)`, `researchNeed`; gates in blueprints, build menu, proposals (`buildVetoed`).
- **Supplies** (`lab-supplies.js`): Paper (loom) and Instruments (workshop), made only for `labAsks()`.
- **Field lab** (`field-lab.js`): built from `LAB_COST` once a pick exists and the workshop, kiln and glassworks stand.
- **Projects** (`projects.js`): `research.project` `{ tech, stage, held, bench, write, testers, writers, paused, reviewAt }`; a sample with no source pauses with a radio line and Locate. `tests/research-projects.js`.
- **Pane** (`research-tree.js`, `research-pane.js`), **crew picks** (`research-picks.js`; `crewPicks: false`).
- **Saves:** schema 17 `save.research` `{ known, pick, project, used }`; 18 adds `industry.mast`, 19 `industry.scout` and, with fog, `save.fog` `{ known }`, 20 `save.finds`. Held and used samples count in item accounting (`labSamples`).

## Ticket 8: the first techs (`first-techs.js`, `radio-mast.js`, `tests/research-first-techs.js`)

- Drainage (`DRAIN_REACH` 2 from water), Coppicing (stumps regrow, `COPPICE_GROW_DAYS` 1, `COPPICE_WOOD` 6), Radio repair (`industry.mast` spends a radio part to call the caravan a day sooner and hears a second contract offer). Full notes, and ticket 9's art and numbers, in `roadmap-archive.md` (grep "ticket 8 notes").

## Ticket 9: fog and scouts (`scouting.js`, `fog-art.js`, `tests/research-fog-scouts.js`)

- **Fog** (`fog: true`): known at the start, a disc of `FOG_START` (14) round camp and the camp plan's sites; each worker sees `FOG_WALK` (5) round them at the end of every step. Saved as `save.fog.known` (a bit a tile, base64).
- **Known ground only:** `nodeOpen` (gathering), `chooseFootprint` (every building site but the map edge's road-in sites), clearing and planting tiles, blueprints ("not scouted"). The pressure ledger still counts every deposit.
- **Nothing locked:** when every deposit of an item is out of sight (`scoutNeeds`), one free worker walks to the nearest edge of known ground and looks round (`SCOUT_SIGHT` 6). Job `{ stage: "scout", purpose, tile, work }`, event `scouted`.
- **Scout post** (`industry.scout`, `SCOUT_COST` Wood 6, Stone 2): Field survey known and the furnace up. Idle hands scout from it, `SCOUT_CAP` (2) at once, seeing `SCOUT_POST_SIGHT` (8), until all walkable ground is known.

## Ticket 10: finds (`finds.js`, `finds-art.js` pin, crate and glint, broken wall; `tests/research-finds.js`)

- **Placed** once per map in the fog, within 42 tiles of camp, 9 apart (`findSites`): 4 caches and, with research, 3 ruins (foundry first).
- **Caches:** one-off deposit nodes (`cache: true`, last): fittings 4 and 3, seed 4, scrap 6 (seed without salvage). Once the lab stands, a free worker carries fittings or scrap in (purpose `cache`); seed is planted like wild seed; samples and salvage take from them. Not a scout need.
- **Ruins:** once the lab stands, a free worker searches one in sight (stage `scout`, purpose `ruin`, outside `SCOUT_CAP`; one find trip at a time). Its field notes do half a write-up once the paper is in, one set per project (`useFieldNotes`).
- **Survey charts:** one per camped caravan visit, `CHART_PRICE` (6) credits within half of those held, when an item has no known source or (lab up) a find is hidden; reveals `CHART_SIGHT` (7).
- **Saves:** `save.finds` `{ placed, searched, notes, charts }` (schema 19 fog saves: `placed: false`, no finds). Events `ruin-searched`, `chart-bought`.
- **Measured** (30 days, households, research, fog; main / finds): people v8 197 8 / 11, v8 4242 10 / 8, v7 197 12 / 12; credits on charts 12 to 18 a run (main spent 0 to 6); all ruins searched, notes in 1 to 3 write-ups. Trips before the lab cost v8 197 six lab days, hence the lab rule.

## Scope notes

- Seasons after I1 (chef, 2026-11-27). No second biome; M6 meets v8's six through Drainage and scouts.
- I1's first ticket adds tier 4 rows (Water works needing Drainage, Storage cells needing Radio repair); pumps, tanks, kilns, batteries and pole tiers are born locked. The lab, stages and pane take new rows as they are.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need a `content.js` row.
- `goals.js` is over budget: rules go in research modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF.
