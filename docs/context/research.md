# M6 Research and the wider world (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #142); seasons moved after I1. Tickets 1 to 8 done (2026-11-27 and 28); ticket 9 `fog-scouts` is next. One PR per ticket, opt-in with `research: true` (and `fog: true` from ticket 9) until the gate turns them on for New Colony.
- **Why:** late in a run the crew has spare hands, credits and goods. Research turns that into a long, visible climb that fixes measured gaps.
- **Gate:** several workers do different stages of one project that uses up supplies and unlocks a capability, and the crew uses it to fix a measured bottleneck.
- **Original design only.** Our own tree, names, numbers and art.

## How research works

- Everything buildable today stays known (tiers 0 to 2 sum it up); only new content is locked.
- Research is physical: samples are hauled to the field lab and used up. Four stages, each a different job: Samples, Bench test, Write-up (Paper), Review on the radio.
- The operator picks in the Research pane; unpicked for half a day, the crew picks its worst bottleneck and says why. Tier 3 takes 1 to 2 lab days; I1's tier 4 about 3 to 5.

## Tickets left

9. `fog-scouts` (flag `fog`): the map beyond the start is unknown (saved as known tiles). **Field survey** unlocks a scout post; idle hands reveal tiles. The crew plans only on known ground. Art: soft fog edge (Pixi underlay and Canvas), a scout with a pack.
10. `finds`: ruins (field notes, half a write-up) and caches (scrap, fittings, seed); the caravan sells survey charts. Art: a pin and a glint.
11. `research-gate`: v8 197, v8 4242, v7 197, 30 days, research and fog on: 3 workers on stages of one project; removing a sample source pauses with a reason and restoring resumes; Drainage or Coppicing fixes its gap; radio parts and credits get spent; v8 197 idle days 21-30 at most 24%; a mid-project save loads to the same outcome. Then on for New Colony.

## Built (tickets 1 to 8)

- **Registry** (`research.js`): `RESEARCH_TECHS` `{ id, label, tier, needs, samples, work, unlocks: { buildings, recipes, abilities }, why }`; `RESEARCH_PLANNED` for unbuilt content; a content building with `learned: tech` must be locked behind it. `researchProblems()`, `tests/frontier-research.js`.
- **Locks:** `knows`, `available(id, kind)`, `researchNeed`; gates in blueprints, build menu, proposals (`buildVetoed`). `tests/research-locks.js`.
- **Supplies** (`lab-supplies.js`): Paper (loom) and Instruments (workshop), made only for `labAsks()`.
- **Field lab** (`field-lab.js`): built from `LAB_COST` once a pick exists and the workshop, kiln and glassworks stand.
- **Projects** (`projects.js`): `research.project` `{ tech, stage, held, bench, write, testers, writers, paused, reviewAt }`; a sample with no source pauses with a radio line and Locate. `tests/research-projects.js`.
- **Pane** (`research-tree.js`, `research-pane.js`) and **crew picks** (`research-picks.js`, `crewPicks: false` opts out).
- **Saves:** schema 17 `save.research` `{ known, pick, project, used }`; schema 18 adds `industry.mast` (null before). Held and used samples count in item accounting (`labSamples`).

## Ticket 8: the first techs (`first-techs.js`, `radio-mast.js`, `tests/research-first-techs.js`)

- **Drainage** (`drain`): a field's door may have water up to `DRAIN_REACH` (2) tiles off instead of beside it; the crew says it ditches the ground. `fieldWaterAccess`; `campFieldSite`, `blueprintFit` and `saveFields` use it (a drained field loads only with Drainage known).
- **Coppicing** (`coppice`): samples now Wood 6, Boards 2 (Seed 4 could not be found on v7 197). A felled planted stand regrows from its stump with no seed in `COPPICE_GROW_DAYS` (1) to `COPPICE_WOOD` (6); seeded plantings also grow to 6 in 1 day. Grove keys `sprouts` (stump growths) and `coppiced` (seeded growths at 6) let `saveNodes` sum the wood and seeds; both need Coppicing known. Planted stands stay out of the pit's wood feed, so the wood goes to goods.
- **Radio repair:** samples now Radio parts 2, Fittings 2. With the trade post and salvage bench up the crew builds `industry.mast` from `MAST_COST` (Stone 4, Clay 2, Radio parts 2). Its batch is a call: one radio part, worked only while the caravan is away, not yet called and over a quarter day off (`mastCallWanted`); it brings the caravan a day sooner (`heard` keeps the visit). After a filled contract the mast hears a second offer that visit (`mastContract`). Salvage adds batches for the mast (`mastSalvageBatches`); radio parts accounting counts the mast.
- **Measured** (30 days, New Colony with households and research): before is main, same flags. **Drainage**, v8 5150, taught day 6 (5150 never builds a lab unattended: no glassworks at 4 people): fields 1 to 3, people 4 to 6, idle 27.7% to 18.5%, goods stations start. **Coppicing**, v7 197, picked at tick 0: learned day 20.5 (before: never, paused for Seed); planted-stand wood 224 to 305, lamp oil batches 38 to 51, all wood 412 to 457. **Radio repair** taught at tick 0: mast up day 6 on v8 197 and day 12 on v7 197; caravan visits by day 30 v8 197 7 to 9 (8 calls), v7 197 5 to 7; salvage made 6 to 14 radio parts. Picked at tick 0 the v8 197 lab learns it only on day 28 (mast day 29, 1 call), so the gain needs an earlier lab.

## Scope notes

- Seasons after I1 (chef, 2026-11-27). No second biome; M6 meets v8's six through Drainage and scouts.
- I1's first ticket adds tier 4 rows (for example Water works needing Drainage, Storage cells needing Radio repair); pumps, tanks, kilns, batteries and pole tiers are born locked. The lab, stages and pane take new rows unchanged.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need a `content.js` row.
- `goals.js` is over budget: rules go in research modules and a new `frontier/scouting.js`, goal steps in `goals-steps.js`. Keep CRLF files CRLF.
