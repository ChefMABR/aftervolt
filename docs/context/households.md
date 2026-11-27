# M5.8 Households and people (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #108). Tickets 1 `food-ledger`, 2 `food-growth`, 3 `kitchen-fishery` and 4 `beds-bunkhouse` **done 2026-11-27**; ticket 5 `households` is next. One PR per ticket, in order, opt-in with `households: true` until the gate turns it on for New Colony.
- **Why:** the colony stops at 8 people and grows slowly even to that. Households makes people the long, grindy growth curve: every new mouth needs food made every day and a bed, and children cost care before they work. Specs 22 and 03, backlog "Workers".
- **Roadmap gate:** a full house blocks growth until the crew builds housing; a child grows into a worker; a trait changes a choice the observer can name.

## Tickets (one PR each; each new building gets its art in its own ticket)

1. `food-ledger` (read only): done, see Built so far.
2. `food-growth`: done, see Built so far.
3. `kitchen-fishery`: done, see Built so far.
4. `beds-bunkhouse` (done, see Built so far): housing becomes beds. Founders' huts 4, a shelter or cabin 1, a bunkhouse 4 (boards, bricks, glass and 4 furniture). A settler walks in from the map edge when a bed is free and food allows, so an empty bed is a saved state. Full housing blocks growth with a named reason. Cap 16 people in this milestone.
5. `households`: two adults in a cabin or bunkhouse may form a household (seeded, named "Wren and Corin"), saved with stable ids. A household with a reserved bed and a food forecast that holds may expect a child; the pending birth is forecast on the radio and saved with its tick, and applied exactly once.
6. `children`: a child is a dependent: a bed, half rations, care work for a parent (a short job at home), drawn smaller. After 6 sim days they become a worker with their own name and trait. If food or beds fail while a birth is pending, it stays, and the crew puts food and shelter first.
7. `rehousing`: homes join upkeep (a roof wears and needs boards). An unrepaired home's people sleep at the campfire (morale reason), growth pauses, the Crew pane shows "rehousing" with Locate, and the crew fixes it.
8. `traits`: one trait per worker, each changing one named choice (for example Homebody avoids far trips, Hardy shrugs off a cold night, Tinkerer prefers station work, Early riser takes fewer breaks). The observer's "why" names the trait. Crew pane card with a code-drawn portrait.
9. `skills`: practice per job family (gather, haul, build, craft, farm) speeds that work, up to +25%, saved; when two workers are free, the skilled one takes the job.
10. `settler-candidates`: when a bed is ready, the radio offers two candidates (name, trait, best skill) on a crew question card; with no answer in half a day, the crew picks.
11. `requests-focus`: a worker sometimes asks for something (a lamp, a day off, a job they like) and granting it lifts morale; the operator can ask a worker to keep a focus (hauling, the furnace) from the Crew pane.
12. `households-gate`: v7 197 and v8 197 with New Colony flags, 30 sim days: an ordered shelter on day 2 stands by day 6; a full house blocks growth until the crew builds housing; a child is born and becomes a worker; a trait changes a choice the observer names; idle does not rise above today's; crew reaches at least 12; a save taken during a pending birth loads to the same outcome with no duplicate people or beds. Then `households` on for New Colony.

Content after M5.8: about 26 items, about 26 building types (kitchen, jetty, bunkhouse added). Content stays need-led, so the 32-item target is not chased.

## Built so far

- Ticket 1 `food-ledger` (read only): `frontier/food-ledger.js`, `foodCounts()`, `foodLedger(eatenPerDay)`, observer `FoodLedger` for the Food hover cards. Test `tests/hud-food-ledger.js`.
- Ticket 2 `food-growth`: `frontier/households.js`. `cropsPerDay()` at the harvest rhythm (`HOUSEHOLD_FARM_TURNAROUND`); a field is dug when crops a day fall short of meals for the crew plus one; a shelter waits for that surplus and a day in the pantry (`householdShelterWait`). Storage grows at half free, fields keep the next stockpile's bill, harvest hauls leave a quarter free. Test `tests/households-food-growth.js`.
- Ticket 3 `kitchen-fishery` (schema 13): `frontier/kitchen.js`. Fish and Stew; a kitchen (2 crops or 2 fish plus 1 wood make 3 stew) once all 3 fields stand and food is short; a jetty opens 2 fishing grounds. `mealsPerDay()` feeds the shelter rule. Test `tests/households-kitchen.js`.
- Ticket 4 `beds-bunkhouse` (`households: true`, no schema bump): `frontier/housing.js`. Beds: founders' huts 4, a shelter or cabin 1, a bunkhouse 4 (`BUNKHOUSE_COST` 4 boards, 4 bricks, 2 glass, 4 furniture; needs bricks, glass and comforts on; 2 at most, only once all 4 shelters stand), so 16 people at most. A finished home is empty beds (`occupants`, `settler`, `vacantSince` on the shelter, `beds[]` on a bunkhouse); a settler walks in from the nearest map edge (at most `ARRIVAL_WALK` 40 tiles, job stage `arrive`) to the first free bed when food allows and no kit is owed, one at a time. Housing is built only when every bed is taken; `housingWait()` names it ("Every bed is taken: 8 people in 8 beds. A bunkhouse needs ..."), shown on the Grow the camp choice. Bunk beds have their own names (`BUNK_SETTLERS`, `BUNK_NEWCOMERS`). The next bunkhouse's bill is kept from the caravan and its stations make what is missing (`housingOwed`, `housingBatches`). Fix found on the way: a stockpile the camp wanted with every expansion slot covered (homes and stations sit on them) blocked every later camp building for good; with households it is wanted only while a slot is open (`expansionSiteOpen`). Bunkhouse orderable from the Build menu. Test `tests/households-beds.js` (~80 s).
- Ticket 4 measured (16 days, crew at day 16, main to this ticket): v8 197 Rich 6 to 8, Standard 5 to 7, Islands 5 to 5, Sparse 5 to 6, 9001 6 to 6, 4242 5 to 6. No natural run reaches a bunkhouse in 16 days; the test finishes the shelters from stores, then the crew makes the bill, builds it and a ninth settler walks in.
- **Gaps left:** Islands stays at 5 (camp goal turns). A storage jam with no stone or wood in store parks the logistics goal ("wait for storage to free up") and blocks the camp goal (seen in the test when the kiln's cabin bricks filled storage); needs its own ticket. The fish forecast assumes about 7 fish a day; measured catch is about 5.

## Gotchas for the builder

- New worker fields (trait, skill, life stage, household id), beds, pending births and new job stages all need save checks (`saves.md`), or loads are refused.
- Names: every new name goes into `FRONTIER_NAMES`; old event logs must still validate.
- `addSettler(site, slot, arriving)` keeps the crew in bed-slot order (founders, shelters, bunk beds) and morale records in crew order; `bedOf(worker)` (not `shelterOf`) tells a settler from a founder.
- Leaving (`stakes.md`) frees the bed (any home); with households on the next settler walks in to it (no refill delay). Ticket 5: a household loses a member.
- `households.js` reads only saved state; keep it that way so a load decides the same (the test plays a day-4 save on to day 8 and compares).
- `industryBatchIn/Out(kind)`, `industryOutputCap(kind)` and `industryFuelItem(kind)` (constants.js) give a station's batch sizes (default 3 in, 2 out, buffer 4, charcoal); use them, not the literal 3 and 2. `industryInput(kind)` is the kitchen's pot item.
- Nodes load by position (`saveNodes`): a ticket that adds constructor nodes for a flag must also splice them into older saves made with that flag (the schema 13 migration does this for the fishing grounds; `tests/households-kitchen.js` loads such a save).
- Many `frontier/*.js` files are CRLF; keep their line endings. `goals.js` is over budget: new rules go in `frontier/households.js` (and `people.js` for tickets 8 to 11).
