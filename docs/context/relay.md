# M6.5 The relay (plan)

- **Status:** plan written 2026-12-05 under chef's standing OK ("keep going non-stop"); state in [STATUS.md](STATUS.md). Opt-in `relay: true` until the gate (ticket 10); milestones and charts run in every game.
- **Why:** the colony has no ending and no way to tell how well a run went. The relay gives the long climb a goal the whole crew works toward, built from what research, trade and growth already make, with a finish screen and play that goes on after it.
- **Roadmap gate:** the default map (v8 197, New Colony) reaches the ending through research, trade and growth, and play continues after it.
- **Original design only.** Our own story, names, numbers and art.

## The story in play

An old relay tower stands in ruins somewhere in the fog. Once the crew's radio mast stands, it hears the relay's beacon and the site shows on the map. The crew restores it in four stages. Each stage is a site job with a bill and crew work, like a building, at the relay (3 x 3, its own art per stage).

| Stage | Needs | Bill (proposed) | Done when |
| --- | --- | --- | --- |
| 1 Footing | Relay survey (tier 5) | Bricks 8, Boards 8, Stone 6; 2 crew-days of work | The base is shored up; 6 scrap from the rubble goes to salvage |
| 2 Power | Line work, Storage cells | Pylons from the nearest powered pole (outside the 3-pylon cap), a cell rack: Cells 4, Glass 2 | The site is powered and the rack is charged |
| 3 Parts | Signal work (tier 5) | Radio parts 10, Instruments 2, Glass 4, Fittings 6, Signal valves 2 | The transmitter is built |
| 4 Signal | 8 or more people | 30 W while lit; a keeper on shift each quarter day | The relay has held 3 days lit and kept (a dark or unkept relay pauses, it never loses progress) |

- **Research:** two tier 5 techs behind `relay`: Relay survey (needs Radio repair, Field survey; samples Radio parts 2, Boards 4; about 3 lab days) and Signal work (needs Relay survey, Storage cells, Line work; samples Radio parts 4, Glass 4, Insulated wire 2; about 6 lab days).
- **Trade:** Signal valves are sold only by the caravan (12 credits each, offered from the visit after Signal work is learned); contracts are the way to earn them.
- **Growth:** the keepers' shifts need a camp of 8 or more people, so a small camp grows first.
- **Ending:** when stage 4 holds, the relay answers: a finish screen (day reached, people, techs, contracts filled, the colony charts) with Keep playing. Endless play: the lit relay calls the caravan 2 days sooner and contracts pay a quarter more; one keeper shift a day keeps it lit. O1 Off-world later hears the outpost on it. The ending shows once (`relay.endedTick`).
- **Pace target:** Signal work learned about day 45 to 55, the ending about day 55 to 75 on v8 197 (tier 4 Water works lands about day 26 to 36). Tune bills, not the stage list.

## Milestones, charts and scenarios

- **Milestones** (every game, no flag): a fixed list of firsts, each with the day it was reached (first shelter, first harvest, power, trade post, first contract, field lab, first lab tech, 8 and 12 people, first child, water flows, battery bank, each relay stage, relay restored). Checked from state every 600 ticks, saved as optional `save.milestones` `{ id: tick }`; an older save marks the ones already met as `null` ("before records"). Shown in the Goals panel, newest first.
- **Colony charts** (every game): one row a day (people, food days, power made, credits, techs known, average morale), saved as optional `save.chronicle` (about 10 numbers a day). A Charts view in the Goals panel; the finish and result screens reuse them.
- **Scenarios:** New Colony gets a short scenario list: a start (map, flags, starting kit), a target and a day limit; reaching it or running out shows a result screen (passed or not, the day, the charts) and play goes on. First three: Relay run (the main game, no limit: the ending), Dry valley (sparse map: Water works by day 35), Caravan camp (fill 4 contracts by day 20). Saved in `configuration.scenario`.

## Tickets (one PR each; each stage and screen gets its art in its own ticket)

1. Done. `milestones` (`frontier/milestones.js`, `tests/milestones.js`): 14 firsts, saved in every save; Goals panel list and a toast. v8 197 (New Colony flags, 40 days): workshop day 2, power 2.5, harvest 3, trade post 7, first trade 8, shelter 9.5, 8 people 14.7, lab 17, first lab tech 19.7, 12 people 27, first child 27.7, water 32.6; no contract filled and no battery bank by day 40.
2. `relay-registry`: the `relay` flag, the two tier 5 techs, content rows (relay, Signal valves, stage bills), `RELAY_STAGES` in constants; no rules.
3. `relay-site`: the relay placed once per map in the fog (beyond the finds, 30 to 45 tiles out), the mast hears its beacon, stage 1 Footing; `save.relay` (schema 28).
4. `relay-power`: stage 2, a pylon line to the site and the cell rack (the cell bench makes 4 more).
5. `relay-parts`: stage 3, Signal valves at the caravan, the transmitter bill.
6. `relay-signal`: stage 4, keepers' shifts, the relay's draw and hold.
7. `colony-charts`: `save.chronicle` and the Charts view.
8. `relay-ending`: finish screen, Keep playing, the lit relay's lasting effects.
9. `scenarios`: the scenario list, targets, result screen.
10. `relay-gate`: `relay: true` for New Colony; `tests/relay-gate.js`: v8 197 reaches the ending by day 90 and plays 3 more days; v8 4242 and v7 197 run 90 days (stage reached recorded); a copy taught on day 20 checks every stage, a mid-stage save replays.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need `content.js` rows; tier 5 samples must be items the lab can fetch and the save checks count.
- `goals.js` is over budget: rules go in relay modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF.
- Never call `campFieldSite()` per tick (about 66 ms); gate site searches like process does (retry a quarter day later).
- 90-day probes are slow under load: probe from saved mid-run states (see [process.md](process.md)).
