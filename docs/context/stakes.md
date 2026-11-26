# M5.5 Stakes (plan; ticket 1 done)

- **Status:** planned 2026-11-26, nothing built. Do not start a ticket until chef approves the plan and answers the open choices below (record answers in `DECISIONS.md`).
- **Why:** the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN) found the colony cannot go wrong: no fail state, nothing happens to it, no reason to watch. Stakes adds morale (people can be unhappy, and settlers can leave) and seeded events (things go wrong, with warning and a way back). The ending is the later M6.5 relay arc, not this step.
- **New file:** `frontier/stakes.js` (morale and events), loaded before `questions.js`. Spec background: `systems/05-survival.md`, `systems/24-challenges.md` (cause, warning lead time, consequence, executable remedy, seeded timing, recoverable outcome).
- **Off switch:** `stakes: false` in a configuration turns the whole step off. Every existing suite pins it so their timings and saves stay as they are; only new suites and the page default run with it on.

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
| Pit fire | none (it is an accident) | the pit stops and loses its batch until a worker puts it out | one worker, one trip |
| Blight | at planting | one field's next harvest halves | replant, buy food from the caravan |

## Tickets (one PR each, in order)

1. **Done 2026-11-27 `ticket/stakes-morale-ledger`:** read-only morale per worker with reasons, in the Crew pane. Changes no state, never saved (like the pressure ledger). Evidence: `tests/frontier-morale.js`; saves identical to `main`.
2. **`ticket/stakes-morale-effects`:** morale saved and checked, the inputs above, the slow-down, and the "Lift spirits" goal. Evidence: v7 197 morale dips and recovers; save round-trip.
3. **`ticket/stakes-leaving`:** after a sim day Miserable, a settler asks a crew question ("Bram is thinking of leaving") with fixes as answers; a day later they leave, their shelter empties and can take a new settler when food is plentiful. What happens at zero crew depends on chef's answer below. Evidence: a no-response run loses a settler; a run that answers keeps them.
4. **`ticket/stakes-events`:** the seeded event schedule, the forecast, save rules, and the first event (cold night). Evidence: the same seed gives the same nights; a crew that stocks charcoal keeps morale, a control without charcoal does not.
5. **`ticket/stakes-more-events`:** dust storm, pit fire and blight, each with its own test.
6. **`ticket/stakes-gate`:** gate test on v7 197 with stakes on: at least one event every 3 sim days after the drive, the crew recovers from each, morale shows the dip and the recovery, and a no-response control does worse. Then stakes on by default for New Colony.

**Gate:** the colony can now lose people for a readable reason, the player gets warning and a way to help, and a crew that responds does measurably better than one that does not.

## Open choices for chef (decision cards posted 2026-11-26)

1. How harsh low morale is: settlers leave and founders stay (recommended), anyone can leave and the colony can end, or morale only slows work.
2. How events arrive: forecast ahead (recommended), surprise, or forecast plus a Calm, Standard or Harsh setting in New Colony.
3. Whether Stakes goes next or caravan contracts go first.
4. (M5, separate) whether the crew may clear land for goods wood.

## Gotchas for the builder

- New worker fields, the event schedule and any new job stage need save validation (see `saves.md`), or loads are refused.
- Founders and settlers are checked against `FRONTIER_ROSTER`; a settler who leaves must still validate in old event logs.
- Many source files are CRLF; keep their line endings.

- Ticket 1 as built: `moraleLedger()` uses only what is true right now (energy and food in store for Food, a job or none for Rest, a commissioned shelter for settlers). The "day of jobs with no break" input needs history and waits for ticket 2.
