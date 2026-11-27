# M5.8 Households and people (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #108). Ticket 1 `food-ledger` **done 2026-11-27**; ticket 2 `food-growth` is next. One PR per ticket, in order, opt-in with `households: true` until the gate turns it on for New Colony.
- **Why:** the colony stops at 8 people and grows slowly even to that. Households makes people the long, grindy growth curve: every new mouth needs food made every day and a bed, and children cost care before they work. Specs 22 and 03, backlog "Workers".
- **Roadmap gate:** a full house blocks growth until the crew builds housing; a child grows into a worker; a trait changes a choice the observer can name.

## What we measured (2026-11-27, New Colony flags, seed 197, 12 to 16 days)

- **Food is the real growth limit, and the shelter rule cannot see it.** 4 workers eat about 2 meals a day each. The farm makes 6 crops a harvest, about 4 a day: half the diet. Berries make up the other half (v8: 55 berry meals vs 57 crop meals by day 14).
- **Stored crops stay near 0 because workers carry them.** Each worker keeps up to 2 food in hand (`frontierFood(worker) < 2` in `crew.js`), so about 10 food sits in pockets while the store reads 0 to 6. The shelter rule asks for 8 *stored* crops (`SHELTER_CROPS_PER_WORKER`), so it waits for a snapshot, not for a surplus. That is the P1 gap: an ordered shelter on day 2 waits past day 6.
- **The first field comes late** (v7 day 10, v8 day 7): it waits until the crew has eaten 90% of crops grown, but berries fill the gap, so the count lags.
- Crew size: v7 4 to 5 by day 16, v8 4 to 5 by day 14.

## Tickets (one PR each; each new building gets its art in its own ticket)

1. `food-ledger` (read only): done, see Built so far.
2. `food-growth` (fixes the P1 gap): with `households: true`, a field is dug when crops made per day fall short of meals eaten (berries and rations are filling the gap); a settler joins when the daily crop surplus covers one more person and the pantry holds a day of food. An ordered shelter's wait reason names the shortfall ("needs 2 more crops a day") and the crew digs a field toward it. Target: on v7 197 a shelter ordered on day 2 stands by day 6.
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

- Ticket 1 `food-ledger` (read only): `frontier/food-ledger.js`. `foodCounts()` reads saved counters (made: `cropsGrown()`, `harvested.Berries`; eaten: `cropMeals`, `berryMeals`, `rationMeals`); `foodLedger(eatenPerDay)` gives the pantry with pockets and days left (measured rate, else the `foodMealsPerDay()` forecast). Observer `FoodLedger` (fed every tick in `world.js`, never saved) keeps made/eaten per day; `yesterday` only for a day watched whole. Shown in the Food and runway hover cards. Test `tests/hud-food-ledger.js` (v7 197 day 2: made 8, all berries; ate 9, 7 of them rations).
- Ticket 2 reads `foodCounts()` and `foodLedger()`, never the unsaved observer window.

## Gotchas for the builder

- New worker fields (trait, skill, life stage, household id), beds, pending births and new job stages all need save checks (`saves.md`), or loads are refused.
- Names: every new name goes into `FRONTIER_NAMES`; old event logs must still validate.
- `addSettler` keeps the crew in shelter order and morale records in crew order; beds must keep that rule or move both together.
- Leaving (`stakes.md`) empties a shelter today; with beds it frees a bed, and a household loses a member.
- Many `frontier/*.js` files are CRLF; keep their line endings. `goals.js` is over budget: new rules go in `frontier/households.js` (and `people.js` for tickets 8 to 11).
