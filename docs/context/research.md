# M6 Research and the wider world (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #142); seasons moved after I1. Tickets 1 to 9 done (2026-11-27 and 28); ticket 10 `finds` is next. One PR per ticket, opt-in with `research: true` (and `fog: true` from ticket 9) until the gate turns them on for New Colony.
- **Why:** late in a run the crew has spare hands, credits and goods. Research turns that into a long, visible climb that fixes measured gaps.
- **Gate:** several workers do different stages of one project that uses up supplies and unlocks a capability, and the crew uses it to fix a measured bottleneck.
- **Original design only.**

## How research works

- Everything buildable today stays known (tiers 0 to 2 sum it up); only new content is locked.
- Research is physical: samples are hauled to the field lab and used up. Four stages, each a different job: Samples, Bench test, Write-up (Paper), Review on the radio.
- The operator picks in the Research pane; unpicked for half a day, the crew picks its worst bottleneck and says why.

## Tickets left

10. `finds`: ruins (field notes, half a write-up) and caches (scrap, fittings, seed); the caravan sells survey charts. Art: a pin and a glint.
11. `research-gate`: v8 197, v8 4242, v7 197, 30 days, research and fog on: 3 workers on stages of one project; removing a sample source pauses with a reason and restoring resumes; Drainage or Coppicing fixes its gap; radio parts and credits get spent; v8 197 idle days 21-30 at most 24%; a mid-project save loads to the same outcome. Then on for New Colony.

## Built (tickets 1 to 9)

- **Registry** (`research.js`): `RESEARCH_TECHS` `{ id, label, tier, needs, samples, work, unlocks: { buildings, recipes, abilities }, why }`; `RESEARCH_PLANNED` for unbuilt content; a content building with `learned: tech` must be locked behind it. `researchProblems()`, `tests/frontier-research.js`.
- **Locks:** `knows`, `available(id, kind)`, `researchNeed`; gates in blueprints, build menu, proposals (`buildVetoed`). `tests/research-locks.js`.
- **Supplies** (`lab-supplies.js`): Paper (loom) and Instruments (workshop), made only for `labAsks()`.
- **Field lab** (`field-lab.js`): built from `LAB_COST` once a pick exists and the workshop, kiln and glassworks stand.
- **Projects** (`projects.js`): `research.project` `{ tech, stage, held, bench, write, testers, writers, paused, reviewAt }`; a sample with no source pauses with a radio line and Locate. `tests/research-projects.js`.
- **Pane** (`research-tree.js`, `research-pane.js`) and **crew picks** (`research-picks.js`, `crewPicks: false` opts out).
- **Saves:** schema 17 `save.research` `{ known, pick, project, used }`; schema 18 adds `industry.mast`, 19 `industry.scout` (null before) and, with fog on, `save.fog` `{ known }`. Held and used samples count in item accounting (`labSamples`).

## Ticket 8: the first techs (`first-techs.js`, `radio-mast.js`, `tests/research-first-techs.js`)

- **Drainage** (`drain`): a field's door may be up to `DRAIN_REACH` (2) tiles from water (`fieldWaterAccess`; a drained field loads only with Drainage known).
- **Coppicing** (`coppice`, samples Wood 6, Boards 2; schema 17 projects migrate in `migrateFirstTechSamples`): a felled planted stand regrows from its stump in `COPPICE_GROW_DAYS` (1) to `COPPICE_WOOD` (6); grove keys `sprouts` and `coppiced` need it known.
- **Radio repair** (samples Radio parts 2, Fittings 2): `industry.mast` (`MAST_COST`) once the trade post and salvage bench stand; a call spends a radio part while the caravan is away (`mastCallWanted`) and brings it a day sooner; after a filled contract it hears a second offer (`mastContract`).
- **Measured** (30 days, households and research; before is main): Drainage taught day 6 on v8 5150: people 4 to 6, idle 27.7% to 18.5%. Coppicing on v7 197 learned day 20.5: planted-stand wood 224 to 305. Radio repair taught at tick 0: v8 197 caravan visits 7 to 9 (8 calls); picked at tick 0 the lab learns it only on day 28.

## Ticket 9: fog and scouts (`scouting.js`, `fog-art.js`, `tests/research-fog-scouts.js`)

- **Fog** (`fog: true`): known at the start, a disc of `FOG_START` (14) round camp and the camp plan's sites; each worker sees `FOG_WALK` (5) round them at the end of every step. Saved as `save.fog.known` (a bit a tile, base64).
- **Known ground only:** `nodeOpen` (gathering), `chooseFootprint` (every building site but the map edge's road-in sites), clearing and planting tiles, blueprints ("not scouted"). The pressure ledger still counts every deposit.
- **Nothing locked:** when every deposit of an item is out of sight (`scoutNeeds`), one free worker walks to the nearest edge of the known ground and looks round (`SCOUT_SIGHT` 6). Job `{ stage: "scout", purpose, tile, work }`, event `scouted`, a radio line on finds.
- **Scout post** (`industry.scout`, `SCOUT_COST` Wood 6, Stone 2): Field survey known and the furnace up. Idle hands scout from it, `SCOUT_CAP` (2) at once, seeing `SCOUT_POST_SIGHT` (8), until all walkable ground is known.
- **Art:** a three-step haze in the underlay (both renderers) hides deposits; a timber lookout; a scout with a pack and staff.
- **Measured** (30 days, households and research; off / fog / fog with Field survey taught day 10): people v8 197 11 / 8 / 11, v8 4242 8 / 10 / 11, v7 197 12 / 12 / 12; idle days 21-30 18.1 / 25.1 / 19.4%, 13.9 / 18.0 / 15.8%, 57.6 / 61.3 / 40.9%. Fog alone costs v8 197 6.5 days looking for wood.

## Scope notes

- Seasons after I1 (chef, 2026-11-27). No second biome; M6 meets v8's six through Drainage and scouts.
- I1's first ticket adds tier 4 rows (for example Water works needing Drainage, Storage cells needing Radio repair); pumps, tanks, kilns, batteries and pole tiers are born locked. The lab, stages and pane take new rows unchanged.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need a `content.js` row.
- `goals.js` is over budget: rules go in research modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF.
