# M5.8 Households and people (plan)

- **Status:** plan **approved by chef 2026-11-27 as written** (PR #108). **All 12 tickets done 2026-11-27**; the gate (`tests/households-gate.js`) passed and New Colony now plays with `households: true` (`MORE_TO_BUILD` in `world.js`). Saves keep their own flags.
- **Why:** the colony stops at 8 people and grows slowly even to that. Households makes people the long, grindy growth curve: every new mouth needs food made every day and a bed, and children cost care before they work. Specs 22 and 03, backlog "Workers".
- **Roadmap gate:** a full house blocks growth until the crew builds housing; a child grows into a worker; a trait changes a choice the observer can name.

## Tickets (one PR each; each new building gets its art in its own ticket)

- 1 to 12: done, see Built so far. The gate as run: v7 197 and v8 197 with New Colony flags, 30 sim days: an ordered shelter on day 2 stands by day 6; a full house blocks growth until the crew builds housing; a child is born and becomes a worker; a trait changes a choice the observer names; idle does not rise above today's; crew reaches at least 12; a save taken during a pending birth loads to the same outcome with no duplicate people or beds. Idle is checked on v8 197 only (v7 197 rises with the bigger crew, STATUS Known bugs).

Content after M5.8: about 26 items, about 26 building types (kitchen, jetty, bunkhouse added). Content stays need-led, so the 32-item target is not chased.

## Built so far

Full per-ticket notes are in `docs/aftervolt/roadmap-archive.md` (grep "M5.8 Households: built so far"). One-line map:

- 1 `food-ledger`: `frontier/food-ledger.js`, read only; `foodLedger(eatenPerDay)` feeds the Food hover cards. `tests/hud-food-ledger.js`.
- 2 `food-growth`: `frontier/households.js`; a field when crops a day fall short of the crew plus one; a shelter waits for that surplus (`householdShelterWait`). `tests/households-food-growth.js`.
- 3 `kitchen-fishery` (schema 13): `frontier/kitchen.js`; Fish, Stew, kitchen, jetty with 2 fishing grounds; `mealsPerDay()`. `tests/households-kitchen.js`.
- 4 `beds-bunkhouse`: `frontier/housing.js`; beds (huts 4, shelter or cabin 1, bunkhouse 4, cap 16), settlers walk in from the map edge (`arrive`), housing only when every bed is taken (`housingWait`). `tests/households-beds.js` (~80 s).
- 5 `households`: `frontier/families.js`; settlers in cabin or bunk beds pair up, a household keeps a bed for a birth due in `BIRTH_DAYS` (2); `heldBeds`, `peopleCount`. `tests/households-births.js`.
- 6 `children`: families.js; a parent's `care` job brings half rations home; a child grows into a worker after `CHILD_GROW_DAYS` (6); art `child-art.js`. `tests/households-children.js`.
- 7 `rehousing` (with upkeep): `frontier/rehousing.js`; roofs wear after `ROOF_WEAR_DAYS` (8), a leak pauses growth, boards and a `roof` job mend it; `rehousingCard()` on the Crew pane. `tests/households-rehousing.js`.
- 8 `traits`: `frontier/people.js`; trait = `FRONTIER_TRAIT_ORDER[name index % 4]`, not saved; each changes one choice and only hands work to a free worker; `traitWhy`; Crew card `crew-card.js`; `traits: false`. `tests/households-traits.js`.
- 9 `skills`: people.js; practice days per family (`worker.skills`) speed work up to +25%; `skilledChoice` hands station, farm, camp and build work to a free, more practised later worker on even ticks. `skills: false`. `tests/households-skills.js`.
- 10 `settler-candidates`: people.js; the next bed asks (kind `candidate`) which of two people comes; the crew picks in half a day. `candidates: false`. `tests/households-candidates.js`.
- 11 `requests-focus`: people.js; Crew pane focus row (`setFocus`, `focusCard`, `crew-card.js`): a focused worker leaves other station, farm and build work to free hands. With stakes on, every 2 days a worker may ask (kind `request`) for a quarter day off, half a day on their best work, or an own lamp; yes +10 morale, no -5; saved at `continuity.requests`. `requests: false`. `tests/households-requests.js`.
- 12 `households-gate` (2026-11-27): the "no break" stretch had no ceiling (half the crew owed 2+ days of rest by day 30, -45 morale a day, settlers left). Now (households on, `morale.js`) a stretch counts at most a day, a fed worker past it rests in turns (`restTurn`, half the crew keeps working, an Early riser skips it), and a finished break starts a new stretch; `freeHand` keeps a resting worker from being handed work. Growth waits only on a kit the camp cannot make (`growthKitWait`; not on the spare floor or one worn set), spare kits give the goal slot to a camp plan (`spareKitsWait`), a ready shelter comes before a "filling up" stockpile (`shelterReady`), fields for an ordered shelter skip the camp rest (`campRush`), no field plan without ground, and idle hands clear land for what a stalled stockpile, home or trade post lacks (`housingShort`). `tests/households-gate.js` (~5 min).
- **Day-30 people (workers and children), New Colony with households, after the gate:** v8 197 Standard 12, Rich 12, Islands 12, Sparse 12; 9001 Standard 12, Rich 12; 4242 Standard 8, Rich 8; 5150 Standard 4; v7 197 12, 4242 12, 9001 8. Before the gate only 197 Rich reached 12 (Standard 4). Nobody leaves on any of the 12. Runs are still chaotic (4242 Standard read 12 and 8 on two builds of this ticket).
- **Gaps left:** 5150 stays at 4: no ground beside the farm for a field, so food never allows a fifth person and the kitchen waits on three fields. 4242 and v7 9001 stop at 8 on the bunkhouse bill (furniture, bricks). v7 197's idle rises from 29.5% to about 40 to 65% with 12 people: the map has little work left (clear land for goods wood is the approved fix). The fish forecast assumes about 7 fish a day; measured catch is about 5.

## Gotchas for the builder

- New worker fields (trait, skill, life stage, household id), beds, pending births and new job stages all need save checks (`saves.md`), or loads are refused.
- Names: every new name goes into `FRONTIER_NAMES`; old event logs must still validate. Appending names shifts no trait (trait = index mod 4), but inserting one in the middle reshuffles every later trait.
- `addSettler(site, slot, arriving)` keeps the crew in bed-slot order (founders, shelters, bunk beds) and morale records in crew order; `bedOf(worker)` (not `shelterOf`) tells a settler from a founder.
- Leaving (`stakes.md`) frees the bed (any home); the next settler walks in to it. A leaver leaves their household (`householdLoses`).
- A bed record may name a grown child (`isChildName`): the bed checks accept it at any `occupants`, and `loadHouseholds` ties each child-named worker to a grown child in that bed.
- `households.js` reads only saved state; keep it that way so a load decides the same (the test plays a day-4 save on to day 8 and compares).
- `industryBatchIn/Out(kind)`, `industryOutputCap(kind)` and `industryFuelItem(kind)` (constants.js) give a station's batch sizes (default 3 in, 2 out, buffer 4, charcoal); use them, not the literal 3 and 2. `industryInput(kind)` is the kitchen's pot item.
- Nodes load by position (`saveNodes`): a ticket that adds constructor nodes for a flag must also splice them into older saves made with that flag (schema 13 does it for the fishing grounds).
- Many `frontier/*.js` files are CRLF; keep their line endings. `goals.js` is over budget: new rules go in `frontier/families.js` (children) or `households.js`, and `people.js` (traits, skills, candidates, requests and focus).
- A bed's sleeper may be either candidate of that bed entry: check names with `bedNameFits(slot, k, name)`, build with `bedEntry`. Workers get `skills` at creation (`{}`, or a newcomer's best skill) so a load keeps key order.
