# M5.8 Households and people (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #108). Tickets 1 `food-ledger`, 2 `food-growth`, 3 `kitchen-fishery`, 4 `beds-bunkhouse`, 5 `households`, 6 `children`, 7 `rehousing`, 8 `traits` and 9 `skills` **done 2026-11-27**; ticket 10 `settler-candidates` is next. One PR per ticket, in order, opt-in with `households: true` until the gate turns it on for New Colony.
- **Why:** the colony stops at 8 people and grows slowly even to that. Households makes people the long, grindy growth curve: every new mouth needs food made every day and a bed, and children cost care before they work. Specs 22 and 03, backlog "Workers".
- **Roadmap gate:** a full house blocks growth until the crew builds housing; a child grows into a worker; a trait changes a choice the observer can name.

## Tickets (one PR each; each new building gets its art in its own ticket)

1. `food-ledger` (read only): done, see Built so far.
2. `food-growth`: done, see Built so far.
3. `kitchen-fishery`: done, see Built so far.
4. `beds-bunkhouse`: done, see Built so far.
5. `households`: done, see Built so far.
6. `children`: done, see Built so far.
7. `rehousing`: done, see Built so far.
8. `traits`: done, see Built so far.
9. `skills`: done, see Built so far.
10. `settler-candidates`: when a bed is ready, the radio offers two candidates (name, trait, best skill) on a crew question card; with no answer in half a day, the crew picks.
11. `requests-focus`: a worker sometimes asks for something (a lamp, a day off, a job they like) and granting it lifts morale; the operator can ask a worker to keep a focus (hauling, the furnace) from the Crew pane.
12. `households-gate`: v7 197 and v8 197 with New Colony flags, 30 sim days: an ordered shelter on day 2 stands by day 6; a full house blocks growth until the crew builds housing; a child is born and becomes a worker; a trait changes a choice the observer names; idle does not rise above today's; crew reaches at least 12; a save taken during a pending birth loads to the same outcome with no duplicate people or beds. Then `households` on for New Colony.

Content after M5.8: about 26 items, about 26 building types (kitchen, jetty, bunkhouse added). Content stays need-led, so the 32-item target is not chased.

## Built so far

Full per-ticket notes are in `docs/aftervolt/roadmap-archive.md` (grep "M5.8 Households: built so far"). Here is the one-line map:

- 1 `food-ledger`: `frontier/food-ledger.js`, read only; `foodLedger(eatenPerDay)` feeds the Food hover cards. `tests/hud-food-ledger.js`.
- 2 `food-growth`: `frontier/households.js`; a field when crops a day fall short of the crew plus one; a shelter waits for that surplus (`householdShelterWait`). `tests/households-food-growth.js`.
- 3 `kitchen-fishery` (schema 13): `frontier/kitchen.js`; Fish, Stew, kitchen, jetty with 2 fishing grounds; `mealsPerDay()`. The schema 13 migration splices fishing-ground nodes into older saves. `tests/households-kitchen.js`.
- 4 `beds-bunkhouse`: `frontier/housing.js`; beds (huts 4, shelter or cabin 1, bunkhouse 4, cap 16), settlers walk in from the map edge (`arrive`), housing only when every bed is taken (`housingWait`). `tests/households-beds.js` (~80 s).
- 5 `households`: `frontier/families.js`; settlers in cabin or bunk beds pair up, a household keeps a bed for a birth due in `BIRTH_DAYS` (2); `heldBeds`, `peopleCount`. `tests/households-births.js`.
- 6 `children`: families.js; a parent's `care` job brings half rations home; a child grows into a worker after `CHILD_GROW_DAYS` (6); art `child-art.js`. `tests/households-children.js`.
- 7 `rehousing` (with upkeep): `frontier/rehousing.js`; roofs wear after `ROOF_WEAR_DAYS` (8), a leak pauses growth, boards and a `roof` job mend it; `rehousingCard()` on the Crew pane. `tests/households-rehousing.js`.
- 8 `traits`: `frontier/people.js`; trait = `FRONTIER_TRAIT_ORDER[name index % 4]`, not saved; each changes one choice and only hands work to a free worker; `traitWhy`; Crew card `crew-card.js`; `traits: false`. `tests/households-traits.js`.
- 9 `skills`: people.js; `worker.skills[family]` is practice days (gather, haul, build, craft, farm), capped at `SKILL_FULL_DAYS`, speeding work up to +25% (`skilledEffort`, `haulEffort` in crew.js `step`). `skilledChoice` wraps the farm, bench, workshop, station, camp and expansion choices: on even ticks a free, later worker 5 points more skilled takes it (`skillNotes` is display only). Workers get `skills: {}` at creation so a load keeps key order. The Crew card shows skills even with traits off. `skills: false`. `tests/households-skills.js` (~25 s): Rich 197 first hand-off day 5.96; day-30 crew Rich 12, Standard 12 (11 and 8 off).
- **Gaps left:** left alone, v8 197 makes no baby by day 30 (bunkhouse 2 waits on food), so the gate needs food to grow. Islands stays at 5 (camp goal turns). (The storage jam with every slot covered and no stone or wood in store is fixed: [camp-growth.md](camp-growth.md).) The fish forecast assumes about 7 fish a day; measured catch is about 5.

## Gotchas for the builder

- New worker fields (trait, skill, life stage, household id), beds, pending births and new job stages all need save checks (`saves.md`), or loads are refused.
- Names: every new name goes into `FRONTIER_NAMES`; old event logs must still validate. Appending names shifts no trait (trait = index mod 4), but inserting one in the middle reshuffles every later trait.
- `addSettler(site, slot, arriving)` keeps the crew in bed-slot order (founders, shelters, bunk beds) and morale records in crew order; `bedOf(worker)` (not `shelterOf`) tells a settler from a founder.
- Leaving (`stakes.md`) frees the bed (any home); the next settler walks in to it. A leaver leaves their household (`householdLoses`).
- A bed record may name a grown child (`isChildName`): the bed checks accept it at any `occupants`, and `loadHouseholds` ties each child-named worker to a grown child in that bed.
- `households.js` reads only saved state; keep it that way so a load decides the same (the test plays a day-4 save on to day 8 and compares).
- `industryBatchIn/Out(kind)`, `industryOutputCap(kind)` and `industryFuelItem(kind)` (constants.js) give a station's batch sizes (default 3 in, 2 out, buffer 4, charcoal); use them, not the literal 3 and 2. `industryInput(kind)` is the kitchen's pot item.
- Nodes load by position (`saveNodes`): a ticket that adds constructor nodes for a flag must also splice them into older saves made with that flag (the schema 13 migration does this for the fishing grounds; `tests/households-kitchen.js` loads such a save).
- Many `frontier/*.js` files are CRLF; keep their line endings. `goals.js` is over budget: new rules go in `frontier/families.js` (children) or `households.js`, and `people.js` for tickets 10 and 11 (it holds traits and skills).
