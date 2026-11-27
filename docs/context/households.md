# M5.8 Households and people (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #108). Tickets 1 `food-ledger` and 2 `food-growth` **done 2026-11-27**; ticket 3 `kitchen-fishery` is next. One PR per ticket, in order, opt-in with `households: true` until the gate turns it on for New Colony.
- **Why:** the colony stops at 8 people and grows slowly even to that. Households makes people the long, grindy growth curve: every new mouth needs food made every day and a bed, and children cost care before they work. Specs 22 and 03, backlog "Workers".
- **Roadmap gate:** a full house blocks growth until the crew builds housing; a child grows into a worker; a trait changes a choice the observer can name.

## What we measured (2026-11-27, New Colony flags, seed 197)

- Before ticket 2: the farm made about 4 crops a day (6 a harvest, one harvest every 1.37 days), half the diet; berries the rest. Workers carry up to 2 food each, so the store read 0 to 6 and the 8-stored-crops shelter rule waited for a snapshot. First field v7 day 10.7, v8 day 6.7.
- One person eats about 1.9 meals a day measured, 2.4 forecast (`mealsPerPerson`, everyone working).

## Tickets (one PR each; each new building gets its art in its own ticket)

1. `food-ledger` (read only): done, see Built so far.
2. `food-growth`: done, see Built so far.
3. `kitchen-fishery`: a camp kitchen (Crops 2 and Wood 1 in, 3 Stew out; one stew is one meal) stretches the harvest, and a fishing jetty on the shore (Fish, regrows like reeds) feeds it. Built when fields are capped and the ledger is short. New items Fish and Stew; smoke and steam drawn on the anim clock.
4. `beds-bunkhouse`: housing becomes beds. Founders' huts 4, a shelter or cabin 1, a bunkhouse 4 (boards, bricks, glass and 4 furniture). A settler walks in from the map edge when a bed is free and food allows, so an empty bed is a saved state. Full housing blocks growth with a named reason. Cap 16 people in this milestone.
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

- Ticket 1 `food-ledger` (read only): `frontier/food-ledger.js`. `foodCounts()` (saved counters), `foodLedger(eatenPerDay)` (pantry with pockets, days left); observer `FoodLedger` (never saved) keeps made/eaten per day for the Food hover cards. Test `tests/hud-food-ledger.js`.
- Ticket 2 `food-growth` (`households: true`, in `colony.configuration`; no new save state): `frontier/households.js`. `cropsPerDay()` is the farm plus commissioned fields at the harvest rhythm (grow time plus `HOUSEHOLD_FARM_TURNAROUND` 1,600 ticks). A field is dug when crops a day fall short of `mealsPerPerson()` for the crew plus one (no harvest-count or eaten-share wait); its why names the ordered shelter and the shortfall. A shelter (crew pick or order) waits for that surplus and a pantry (`foodLedger().total` plus a harvest due within half a day) holding a day for the bigger crew; the wait reads "the crew needs N more crops a day". Side rules with the flag, both needed against storage jams: the camp adds a stockpile under half free (not a quarter) before fields, and fields keep the next stockpile's bill (`householdAffordable`); crops hauled from the farm leave a quarter of slots free (`householdCropRoom`), the rest waits at the farm. Test `tests/households-food-growth.js` (~28 s).
- Measured, first shelter day off to on (shelter ordered day 2, 16 days): v7 197 12.2 to 7.3 (crew pick 7.5); v7 9001 none to 9.6; v8 197 Standard 8.8 to 7.8, Rich 6.6 to 6.5, Islands 8.3 to 7.6, Sparse 14.8 to 12.3; v8 9001 12.4 to 11.6; v8 4242 13.3 to none (its third field waits on the camp goal's turn). Idle within 3 points; food never dry. The plan's day-6 target is missed on v7 197 by the tool-kit rule and the camp goal's turn after the fields stand on day 5.3.
- **Gap left for ticket 3:** 3 fields make about 13 crops a day, enough for 5 people at the forecast, so with the flag the crew stops at 5 (Rich and Islands reached 6 by day 16 without it). The kitchen and fishery lift this.

## Gotchas for the builder

- New worker fields (trait, skill, life stage, household id), beds, pending births and new job stages all need save checks (`saves.md`), or loads are refused.
- Names: every new name goes into `FRONTIER_NAMES`; old event logs must still validate.
- `addSettler` keeps the crew in shelter order and morale records in crew order; beds must keep that rule or move both together.
- Leaving (`stakes.md`) empties a shelter today; with beds it frees a bed, and a household loses a member.
- `households.js` reads only saved state; keep it that way so a load decides the same (the test plays a day-4 save on to day 8 and compares).
- Many `frontier/*.js` files are CRLF; keep their line endings. `goals.js` is over budget: new rules go in `frontier/households.js` (and `people.js` for tickets 8 to 11).
