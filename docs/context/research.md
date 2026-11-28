# M6 Research and the wider world (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #142), seasons moved after I1. Tickets 1 `tech-registry` and 2 `research-locks` done 2026-11-27, 3 `paper-instruments` and 4 `field-lab` 2026-11-28; ticket 5 `projects` is next. One PR per ticket, in order, opt-in with `research: true` (and `fog: true` from ticket 9) until the gate turns them on for New Colony.
- **Why:** late in a run the crew has spare hands, spare credits and spare goods, and nothing to spend them on. Research turns that into a long, visible climb: the crew studies real samples at a lab, unlocks what fixes its own measured bottleneck, and the tree shows what comes next. Specs 11, 16 and 19; roadmap M6.
- **Roadmap gate:** several workers each do a different stage of one project that uses up research supplies and unlocks an industrial capability, and the crew then uses it to fix a bottleneck we measured.
- **Original design only.** Our own tree, names, numbers and art. No code, data, art or text from any other game.

## What we measured (2026-11-27, New Colony flags with households, 30 days)

| Map | Idle days 1-10 / 11-20 / 21-30 | Credits on day 30 | Left unused on day 30 |
| --- | --- | --- | --- |
| v8 197 Standard | 20% / 13% / 24% | 98 | Radio parts 6 (since day 10), Lamp oil 14, Boards 12 |
| v8 4242 Standard | 19% / 14% / 18% | 58 | Crops 30, Glass 12, Bricks 12, Lamp oil 12 |
| v7 197 | 19% / 36% / 54% | 13 | Radio parts 6, Bricks 4 |

- **Radio parts are never spent:** salvage makes 6 by day 10 and they wait for the relay (M6.5).
- **Credits pile up:** the treasury only grows after contracts, because there is little to buy.
- **Idle climbs once the camp is built** (v7 197 to 54%). Known gaps research can answer: v8 5150 stops at 4 people (no field ground: marsh and sand cannot be used), and goods are wood-limited on v7 197.

## How research works

- **Everything the crew can build today stays known.** Tiers 0 to 2 show as "known" techs that sum up today's content (hand work, camp, farming, charcoal, smelting, power, belts, workshop, fired clay, glass, salvage, goods, housing). Nothing that exists gets locked, so older suites keep their timings. Only new content is locked.
- **Research is physical.** A project needs real items brought to the field lab and used up (samples), then work at the lab. Nothing comes from a global pool.
- **A project has four stages, each a different job:** Samples (haulers bring them), Bench test (a crafter works the lab), Write-up (a second worker, uses Paper), Review (the radio reports the result; the unlock is applied once and logged). Progress is saved per stage and survives a pause or a new worker.
- **The operator picks** the next project in the Research pane. With no pick in half a day, the crew picks the one that answers its worst bottleneck and says why.
- **Grindy by tier:** a tier 3 project takes about 1 to 2 days of lab time; I1's tier 4 about 3 to 5 days, with dearer samples.

## Tickets (one PR each; each new building and item gets its art in its own ticket)

1. `tech-registry` (read only): `frontier/research.js` holds tech rows (id, tier, needs, samples, work, unlocks, why). A test refuses cycles, unknown items or buildings, a lock with no tech, and a tech that unlocks nothing. The content counts gain technologies. No behaviour change.
2. `research-locks`: with `research: true`, `knows(tech)` and `available(kind)` gate the build menu, blueprints, goals and recipes. A locked entry shows greyed with "Needs Drainage". Save gains a `research` section (schema bump); old saves start with every known tech, and a tech whose building already stands counts as known.
3. `paper-instruments`: Paper (reeds, a second loom recipe) and Instruments (glass and fittings at the workshop). Made only when the lab asks. Item art for both.
4. `field-lab`: the lab (boards, bricks, glass, 2 instruments), built when research is on and a project is picked. Art: a timber lab with glassware on the bench, a lamp at night, an instrument that turns on the animation clock, machine badges.
5. `projects`: the four stages above with different workers. Taking away a sample's source pauses Samples with a named reason and Locate; it resumes when the source returns. Event `tech-learned` on the radio.
6. `research-pane`: the tree, tiers as columns: known, can start, locked. Each node shows cost (have and need), contributors, what blocks it with Locate, and the benefit in one sentence. A Pick button. Works at phone width. CSS only (GSAP still needs chef's yes).
7. `crew-picks`: a crew question card ("Research next: Drainage or Radio repair?") with each option's reason from the pressure ledger; the crew picks after half a day. Tinkerers prefer lab work.
8. `first-techs` (tier 3, each measured before and after): **Drainage** (the crew drains marsh and levels sand beside camp into field ground; aims at v8 5150's stall at 4), **Coppicing** (planted stands regrow faster and give more wood for goods, not for the pit, because of the known wood-feed save bug), **Radio repair** (a radio mast that spends radio parts: caravans are heard a day earlier and offer one more contract).
9. `fog-scouts` (flag `fog`): the map beyond the starting area starts unknown (saved as known tiles), so the early game is unchanged. **Field survey** unlocks a scout post; idle hands walk out and reveal tiles. The crew plans gathering, patches, clearing and districts only on known ground. Art: a soft fog edge in the ground layer, a scout with a pack.
10. `finds`: scouts find ruins (field notes, worth half a write-up) and caches (a one-off stash: scrap, fittings, seed). The caravan sells survey charts that reveal an area, so credits have a use. Art: a discovery pin and a short glint.
11. `research-gate`: v8 197, v8 4242 and v7 197, 30 days, research and fog on: at least 3 workers do different stages of one project; removing a sample source pauses Samples with a named reason and restoring it resumes; Drainage or Coppicing fixes its measured gap; radio parts and credits get spent; idle on v8 197 days 21 to 30 is no higher than 24%; a save taken mid-project loads to the same outcome. Then `research` and `fog` on for New Colony.

Content after M6: about 30 items (Paper, Instruments, Field notes, Survey chart), about 29 building types (field lab, scout post, radio mast) and about 16 technologies. Content stays need-led, so the 40-item target is not chased.

## Registry (ticket 1, done)

- `frontier/research.js`: `RESEARCH_TECHS` rows `{ id, label, tier, needs, samples, work (lab days), unlocks: { buildings, recipes, abilities }, why }`. Tiers 0 to 2 (`RESEARCH_KNOWN_TIER`) are known and take no samples or work; together they unlock every `CONTENT_BUILDINGS` and `CONTENT_RECIPES` row exactly once.
- Tier 3: Drainage (ability `drain`), Coppicing (`coppice`), Radio repair (`radio-mast`), Field survey (`scout-post`). Buildings not built yet sit in `RESEARCH_PLANNED` with their ticket; the ticket that adds the content row drops the planned line. Abilities are `RESEARCH_ABILITIES`.
- `researchProblems(techs, content)` lists every fault (cycle, unknown need, sample, building, recipe or ability, a lock with no tech, a tech that unlocks nothing, today's content locked or uncovered); `tests/frontier-research.js` forges each. `contentCounts()` gains `technologies`.
- A tech may need one of its own tier; it never needs a higher one.

## Locks (ticket 2, done)

- Flag `research: true` (off unless asked for). `research.known` (tech ids, registry order) starts with every known tier, so nothing buildable today is locked; `tests/research-locks.js` forges a lock on the farm and kiln to prove each gate.
- API in `frontier/research.js`: `knows(tech)`, `available(id, kind)` (kind `building`, `recipe` or `ability`), `researchLock`, `researchNeed` ("Needs Drainage."), `researchTechs()` (the one registry read; tests patch it).
- Gates: `blueprintGate` (Build menu greys the entry with the reason), `blueprintFit` (order refused), `blueprintWhy` ("Waiting for research: ..."), `buildVetoed` (every crew proposal skips a locked kind as if vetoed) and `proposeIndustry` (no station, ordered or not). A new recipe or ability calls `available(id, "recipe")` where the crew would pick it (ticket 3 on).
- Save (schema 14): `save.research` `{ known }`, only with research on, checked last in `saveResearch`: registry ids once each in order, every known tier, every need met. Schema 13 or older starts with every known tech; on any load a tech counts as known when one of its buildings stands (`researchStands`). A research-off save must have none.

## Supplies (ticket 3, done)

- `frontier/lab-supplies.js`: Paper (loom, 3 reeds to 2) and Instruments (workshop, 1 glass and 1 fitting), in known techs (goods, workshop) because the lab needs them first. Made only for `labAsks()` (zeros until ticket 4 fills it; tickets 4 and 5 add their use to `saveLabSupplies`).
- A research loom saves `weave` and `woven { Clothing, Paper }` (sum = batches); it switches only while empty, paper first while owed (`loomReady`). Use `industryOutput(kind)`, not `INDUSTRY[kind].output`.
- Short instruments add glassworks, bench fittings, furnace and pit batches (`labBatches`, `fittingsBatchTarget`); the save allows fittings batches up to the drive's line + instruments + 2. Schema 15. `tests/lab-supplies.js` forges asks.

## Field lab (ticket 4, done)

- `research.pick` (saved, schema 16): `pickResearch(id)` takes a tech not yet known whose needs are known, says so on the radio, and returns `{ ok, reason }`; `researchPick()` is the row. Nothing calls it in play yet: the Research pane (ticket 6) and crew picks (ticket 7) will. A pick whose tech counts as known on load is cleared.
- `frontier/field-lab.js`: once a project is picked and the workshop, kiln and glassworks stand (`labBilled`), the crew marks `industry.lab` ("Field lab", in the known `workshop` tech) on open land near camp (`landSite`) and builds it from `LAB_COST` (4 boards, 4 bricks, 2 glass, 2 instruments) like any station. It never takes a batch (target 0, like the jetty); ticket 5 gives it its stages. It outlives its pick.
- `labAsks()` now asks for the instruments the lab's bill lacks (cost minus staged), so instruments are made only then. The lab's boards and bricks add bench and kiln batches (`labBillBatches`), its glass is in `labShort("Glass")` with the instruments' glass, and `tradeReserve` keeps the bill from the caravan.
- Saves: board, brick, glass and instrument accounting count what is staged at the lab; `validLab` refuses a lab with research off or with any batch, input or output; the batch caps allow one lab's bill. Schema 15 and older gain `industry.lab: null` and `research.pick: null`.
- Measured (v7 197, New Colony flags plus research, picked at tick 0): workshop, kiln and glassworks stand by tick 116,861; the lab is marked the next tick and built by 128,024. With no pick no lab and no instrument ever.
- Art: a timber lab on a stone footing with a glazed front and a bench of glassware (`station-art.js`), a lamp that lights at night (also a night light), a wind gauge on the roof that turns on the animation clock (`machine-art.js`), staged bill piles, and an idle badge naming the project.

## Scope notes

- **Seasons:** moved after I1 (chef, 2026-11-27), so winter can ask for stored fuel, water and batteries, not only food. Not in M6.
- **Second biome:** v8 already has six. M6 meets it through Drainage (marsh and sand become useful) and scouts reaching far biomes. No new biome is planned.

## Fits I1 Process next

- I1's first ticket adds its tier 4 rows (for example Water works needing Drainage, Storage cells needing Radio repair). Pumps, tanks, kilns, batteries and pole tiers are born locked when research is on.
- The lab, stages and samples are generic: I1 projects reuse them with costlier samples made by I1 chains, so the climb gets longer.
- M6 adds no pumps, tanks, kilns, batteries or poles. The Research pane takes new rows without changes.

## Gotchas for the builder

- New saved state (known techs, project stages, known tiles, scout jobs) needs save checks ([saves.md](saves.md)), or loads are refused.
- Every new item, recipe and building gets a row in `frontier/content.js` with its reason; `tests/frontier-content.js` insists on a source and a use.
- `goals.js` is over budget: rules go in `frontier/research.js` and a new `frontier/scouting.js`; goal steps go in `goals-steps.js`.
- Fog draws in the Pixi underlay layer (redrawn only when known tiles change) and in Canvas; art stays renderer-free.
- Many `frontier/*.js` files are CRLF; keep their line endings.
