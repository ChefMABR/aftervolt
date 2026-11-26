# M5.5 Stakes (plan; all 6 tickets done)

- **Status:** chef approved the plan; tickets 1 (ledger), 2 (morale effects), 3 (leaving), 4 (events, cold night) and 5 (storm, fire, blight) built; ticket 6 (gate) passed and turned stakes on by default for New Colony 2026-11-27.
- **Why:** the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN) found the colony cannot go wrong: no fail state, nothing happens to it, no reason to watch. Stakes adds morale (people can be unhappy, and settlers can leave) and seeded events (things go wrong, with warning and a way back). The ending is the later M6.5 relay arc, not this step.
- **Files:** morale lives in `frontier/morale.js` (tickets 1-2). Events can go in a new `frontier/stakes.js`, loaded before `questions.js`. Spec background: `systems/05-survival.md`, `systems/24-challenges.md` (cause, warning lead time, consequence, executable remedy, seeded timing, recoverable outcome).
- **Switch (as built):** `stakes: true` in the configuration turns it on; without it everything stays off, so older suites and saves need no pin. Since ticket 6, the page's New Colony (start and setup dialog in `world.js`) sets it; a save keeps whatever its configuration says, so an old stakes-off save loads as before.

## Morale (built from facts the sim already has)

Each worker has morale 0 to 100 (start 70) with named reasons, shown in the Crew pane:

| Input | Raises | Lowers |
| --- | --- | --- |
| Food | a meal | energy under 48 for long, or the store empty |
| Rest | idle time (the campfire shows it; it is view only today) | a sim day of jobs with no break |
| Shelter | a settler with a commissioned shelter (founders count as housed; their huts are drawn only) | a settler without one |
| Events | getting through one | each event the worker lives through badly (cold night with no fire) |

States: Content (60+), Low (30 to 59), Miserable (under 30). Low morale slows work a little (floor about 85% effort, on top of the energy floor). A colony goal "Lift spirits" (rest, eat, fix the named cause) ranks below food and a blocked delivery, above growth.

## Events (seeded, forecast, recoverable)

Each event comes from the seed and the day, so the same seed always gets the same events. The radio and Goals pane forecast it ahead of time, the crew gets a goal to prepare, and every event has a way back with materials in reach.

| Event | Warning | What it does | Way back |
| --- | --- | --- | --- |
| Cold night | half a day | huts burn charcoal for warmth; no charcoal means a morale hit | stock charcoal before dusk |
| Dust storm | half a day | far trips and the caravan route close for a quarter day | stage wood and ore near camp |
| Pit fire | none: an accident, the one exception to forecasts (chef asked 2026-11-26 to confirm) | the pit stops and loses its batch until a worker puts it out | one worker, one trip |
| Blight | half a day before the harvest it hits | one field's next harvest halves | replant, buy food from the caravan |

## Tickets (one PR each, in order)

1. **Done 2026-11-27 `ticket/stakes-morale-ledger`:** read-only morale per worker with reasons, in the Crew pane. Changes no state, never saved (like the pressure ledger). Evidence: `tests/frontier-morale.js`; saves identical to `main`.
2. **Done 2026-11-27 `ticket/stakes-morale-effects`:** morale saved and checked, the inputs above, the slow-down, and the "Lift spirits" goal. Evidence: v7 197 morale dips and recovers; save round-trip.
3. **Done 2026-11-27 `ticket/stakes-leaving`:** after a sim day Miserable, a settler asks a crew question ("Bram is thinking of leaving") with fixes as answers; a day later they leave, their shelter empties and can take a new settler when food is plentiful. Founders never leave (chef, 2026-11-26), so the crew never reaches zero. Evidence: a no-response run loses a settler; a run that answers keeps them.
4. **Done 2026-11-27 `ticket/stakes-events`:** the seeded event schedule, the forecast, save rules, and the first event (cold night). Evidence: the same seed gives the same nights; a crew that stocks charcoal keeps morale, a control without charcoal does not.
5. **Done 2026-11-27 `ticket/stakes-more-events`:** dust storm, pit fire and blight in `frontier/stakes.js`, one test (`tests/frontier-more-events.js`) covering each, the save checks and a control that does worse.
6. **Done 2026-11-27 `ticket/stakes-gate`:** gate test on v7 197 with stakes on: at least one event every 3 sim days after the drive, the crew recovers from each, morale shows the dip and the recovery, and a no-response control does worse. Then stakes on by default for New Colony.

**Gate:** the colony can now lose people for a readable reason, the player gets warning and a way to help, and a crew that responds does measurably better than one that does not.

## Choices (chef, 2026-11-26)

1. **Decided 2026-11-26:** settlers leave, founders stay (no game over).
2. **Decided 2026-11-26:** events are forecast half a day ahead; no difficulty setting for now.
3. **Decided 2026-11-26:** Stakes goes next, before caravan contracts.
4. **Decided 2026-11-26 (M5, separate):** yes, a small ticket lets the crew clear land for goods wood.

## Gotchas for the builder

- New worker fields, the event schedule and any new job stage need save validation (see `saves.md`), or loads are refused.
- Founders and settlers are checked against `FRONTIER_ROSTER`; a settler who leaves must still validate in old event logs.
- Many source files are CRLF; keep their line endings.

- Ticket 1 as built: with stakes off, `moraleLedger()` is a preview from what is true right now (energy and food, a job or none, a shelter).
- Ticket 2 as built (stakes on): `colony.morale` is one saved record per worker in crew order, `{ score, stretch, breakUntil }`, checked on load ("morale"). Each tick `advanceMorale` adds each reason's `pull` per day (`MORALE_PULL`: exhausted -40, hungry -20, empty store -10, well fed +4, no break -45, resting +25, unsheltered -15); a meal adds 3, a finished break 8. `stretch` counts job ticks, each idle tick takes 3 off; past 0.6 day it is "no break". `moraleEffort` scales effort to 85% at 0 (1 while Content).
- Lift spirits (`spirits` goal, `spiritsPlan`, `liftSpirits`): opens when anyone is under 60, after food, a blocked delivery and a short wood stand, before every growth goal (an open ambition steps aside). Low workers eat if under 60 energy, else take a 0.08-day break by the fire, at most half the crew at once. Closes when all are Content or after a day, then rests half a day. The choice row only appears with stakes on, so stakes-off decisions are unchanged.
- Measured v7 197 stakes on, 12 days: one or two workers dip to Low around day 1.5 and day 6.5 and recover; with the crew idle about half the time, morale sits near 100 after day 8. Events (ticket 4) are what will pull it down later. Evidence: `tests/frontier-morale-effects.js`.
- Ticket 3 as built (stakes on): each morale record also holds `miserableSince` and `warnedAt` (ticks, or null). A settler under 30 for `LEAVE_WARN_DAYS` (1) asks as themselves, with kind `leaving` (not a goal kind; `QUESTION_ASKED` in questions.js) and two answers: "Let X decide" (the crew's own pick) or "Give X half a day off" (`giveDayOff`: +25 morale and a half-day break). Back at 30 or more clears the warning. `LEAVE_NOTICE_DAYS` (1) after asking, a still Miserable settler leaves once idle and holding no stock other than Tools, Berries and Crops (food in hand counts as eaten: `departedMeals` in the save keeps the meal accounting). The shelter keeps `occupants`, `settler` (null when empty) and `vacantSince`, saved only after a departure. After `REFILL_DAYS` empty, with a farm, enough crops and no kit owed, `refillShelter` brings a newcomer from `FRONTIER_NEWCOMERS` (up to 3 people per shelter; `FRONTIER_NAMES` is every name a save may hold). The crew stays in shelter order, so a newcomer is slotted in, not pushed on the end. A vacant shelter blocks proposing another one. Founders are never asked.
- Ticket 4 as built (stakes on; `frontier/stakes.js`): `coldNightDays` lists the nights from the seed alone (day 2, then +2 to +4 days; a clock of 06:00 at tick 0, so dusk is 14/24 of a day in and dawn 22/24). `advanceStakes` (each tick, after morale) opens `stakes.current = { day, start, end, need, warm }` half a day before dusk and says so on the radio, only if the pit is commissioned (else the night passes unmarked); at dusk the huts burn `need` = ceil(crew / 2) charcoal from `pitSpare()` (pit output not claimed by a hauler or the furnace reserve), `warm` is true only if all of it was there; a cold night adds a morale reason `event` (pull -36 a day, about -12 over the night) until dawn, a warm one gives +2 at dawn. The prepare step is not a goal kind: `coldNightBatches()` adds pit batches to the charcoal target while the forecast night is short (wood in reach), `coldReserve()` keeps the charcoal at the pit while the generator or furnace still has fuel, and the Goals pane lists "Prepare for the cold night". Save: `save.stakes = { handled, current, burned }` (older stakes saves default to none); `burned` is the charcoal the huts used, added to the save's charcoal accounting; event type `cold-night` (worker null, `warm`, `burned`). `tests/frontier-morale-effects.js` switches events off (it tests morale alone).
- Ticket 5 as built (stakes on): `save.stakes.more = { storm, fire, blight }`, made on first use (older stakes saves have none and load as idle). Each has `handled` (last day, or last harvest number for blight) and `current`; fire and blight also keep `lost` (batches, crops) because the save's wood and crop accounting add them back. Schedules come from the seed (`EVENT_SCHEDULES`: first day 4 / 5 / harvest 3, gaps 3-5 / 3-5 / 2-4). **Storm:** forecast half a day ahead only if a caravan post is commissioned or a district is open (else it passes unmarked); from 0.3 of the day for a quarter day `stormOn()` stops new `chooseShipment` picks and district nodes in `closestPatchNode` / `chooseGather`; work already under way finishes, and near work goes on. **Pit fire:** no forecast. Between 0.15 and 0.9 of its day, the first tick a batch is burning (a worker's started batch or the belt-fed one) the batch is lost, the pit stops (`pitOnFire()`: no process job, no belt feed, no power demand) and `fire.current` is set. The first free worker gets a job `extinguish` (4 keys, like `replant`; 60 work ticks; `chooseFireWork` is first in `decide` after the hunger check). If the pit is idle the whole window, the fire is skipped. **Blight:** a harvest number from the seed is forecast when the crop is growing and ready within half a day; at that harvest `blightHit` halves the whole harvest (chosen reading of "one field's harvest": the base plot and fields all lose half), `farm.food` gets the rest, and the next harvest is whole. New event types `dust-storm`, `pit-fire`, `pit-fire-out`, `blight`. The Goals pane shows a row for each (info only: "Wait out the dust storm", "Put out the pit fire", "Brace for blight"). The way back for the storm is waiting, for the blight the store and the caravan, for the fire one trip; none touches morale yet (ticket 6's gate measures the crew against a no-response control).
- Ticket 6 as built: `tests/frontier-stakes-gate.js` (about 25 s). Control = same colony with `coldNightBatches`, `coldReserve`, `chooseFireWork` and `liftSpirits` stubbed off. Morale is *not* the measure of the control doing worse: a crew that does nothing rests more and sits near 100, so the comparison is warm vs cold nights and pit downtime (v7 197, 16 days: crew 3 warm / 3 cold, control 0 / 6; pit down about 0 vs 10 days). The first three nights are cold even for the crew: the pit is not yet stocked. Morale dips under 70 on cold nights and is back above 60 half a day after dawn.
