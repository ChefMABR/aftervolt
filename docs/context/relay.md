# M6.5 The relay (plan)

- **Status:** done 2026-12-05 (gate, ticket 10): New Colony plays with `relay: true`; milestones and charts run in every game. State in [STATUS.md](STATUS.md).
- **Why:** the colony has no ending and no way to tell how well a run went. The relay gives the long climb a goal the whole crew works toward, built from what research, trade and growth already make, with a finish screen and play that goes on after it.
- **Roadmap gate:** the default map (v8 197, New Colony) reaches the ending through research, trade and growth by day 120 (chef's grindy pace; the plan said 90), and play continues after it.
- **Original design only.** Our own story, names, numbers and art.

## The story in play

An old relay tower stands in ruins somewhere in the fog. Once the crew's radio mast stands, it hears the relay's beacon and the site shows on the map. The crew restores it in four stages. Each stage is a site job with a bill and crew work, like a building, at the relay (3 x 3, its own art per stage).

| Stage | Needs | Bill (proposed) | Done when |
| --- | --- | --- | --- |
| 1 Footing | Relay survey (tier 5) | Bricks 8, Boards 8, Stone 6; 2 crew-days of work | The base is shored up; 6 scrap from the rubble goes to salvage |
| 2 Power | Line work, Storage cells | Pylons from the nearest powered pole (outside the 3-pylon cap), a cell rack: Cells 4, Glass 2 | The site is powered and the rack is charged |
| 3 Parts | Signal work (tier 5) | Radio parts 10, Instruments 2, Glass 4, Fittings 6, Signal valves 2 | The transmitter is built |
| 4 Signal | 8 or more people | 30 W while lit; a keeper on shift each quarter day | The relay has held 3 days lit and kept (a dark or unkept relay pauses, it never loses progress) |

- **Research:** two tier 5 techs behind `relay`: Relay survey (needs Radio repair, Field survey; `relay: true` counts only with `process: true`; samples Radio parts 2, Boards 4; about 3 lab days) and Signal work (needs Relay survey, Storage cells, Line work; samples Radio parts 4, Glass 4, Fittings 2 (the lab fetches no wire); about 6 lab days).
- **Trade:** Signal valves are sold only by the caravan (12 credits each, from the visit after Signal work is learned).
- **Growth:** the keepers' shifts need a camp of 8 or more people, so a small camp grows first.
- **Ending:** when stage 4 holds, the relay answers: a finish screen (day reached, people, techs, contracts filled, the colony charts) with Keep playing. Endless play: the lit relay calls the caravan 2 days sooner and contracts pay a quarter more; one keeper shift a day keeps it lit. O1 Off-world later hears the outpost on it. The ending shows once (`relay.endedTick`).
- **Pace (gate, v8 197 hands-off):** beacon day 23, stages on days 39, 64, 73, 76 (inside the plan's 55 to 75 target, so the day 120 gate has room). Taught on day 20: days 27, 40, 45, 48.

## Milestones, charts and scenarios

- **Milestones** (every game, ticket 1): a fixed list of firsts with the day each was reached, saved as `save.milestones`, shown in the Goals panel.
- **Colony charts** (every game): one row a day (people, food days, power made in kJ, credits, techs known, average morale), saved as `save.chronicle`. A Charts view in the Goals panel; the finish and result screens reuse them.
- **Scenarios** (ticket 9, `frontier/scenarios.js`): New Colony's Scenario list: Free play, Relay run (no limit: its result is the ending), Dry valley (water by day 35), Caravan camp (3 contracts by day 30). A result screen shows once and play goes on; the pick is `configuration.scenarioId`. Limits are set so a hands-off crew just misses.

## Tickets (one PR each; each stage and screen gets its art in its own ticket)

1 to 2. Done. `milestones` (14 firsts, 3 more in relay runs; Goals panel), `relay-registry` (flag, techs, `RELAY_STAGES`).
3. Done. `relay-site` (`frontier/relay.js`): the ruin 30 to 45 tiles out in the fog, revealed by the mast; stage 1 Footing is an industry station (`industry.relay`), then 8 shifts; the last leaves a 6-scrap cache (schema 28).
4. Done. `relay-power` (`frontier/relay-grid.js`): a cell rack (`industry.rack`) by the footing and up to 4 relay pylons (own tier, outside the line poles' cap); full at 2 charcoal's worth (schema 29).
5. Done. `relay-parts` (`frontier/relay-parts.js`): a transmitter (`industry.transmitter`) by the door; the trade goal buys its 2 Signal valves (schema 30).
6. Done. `relay-signal` (`frontier/relay-signal.js`): with 8 people the relay draws 30 W after the pump (lit); a keeper's shift (a transmitter batch) keeps it a quarter day; 3 days lit and kept (`relay.held`) finish stage 4 (schema 31).
7 to 8. Done. `colony-charts` (`chronicle.js`, `charts-pane.js`); `relay-ending` (`frontier/relay-ending.js`, `relay-ending-pane.js`): the finish screen, then endless play with lasting perks (schema 32).
9. Done. `scenarios` (`frontier/scenarios.js`, `scenario-pane.js`; `save.scenarioRun`, no bump).
10. Done. `relay-gate`: New Colony `relay: true`; `relay-gate.js` (v8 197 by day 120, then 3 days), `relay-gate-maps.js` (v8 4242, v7 197), `relay-gate-taught.js`. Fixes: lab samples and the relay's bills call their stations, relay techs first once heard, the mast saves radio parts, lab shifts 3x longer, the caravan covers mined-out ore and stone (part loads too), the rack keeps the generator fuelled, the kits goal yields to the relay's buys, no site strands a job.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need `content.js` rows; tier 5 samples must be items the lab can fetch and the save checks count.
- `goals.js` is over budget: rules go in relay modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF.
- Never call `campFieldSite()` per tick (about 66 ms); gate site searches like process does (retry a quarter day later).
