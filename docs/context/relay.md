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

- **Research:** two tier 5 techs behind `relay`: Relay survey (needs Radio repair, Field survey; `relay: true` counts only with `process: true`; samples Radio parts 2, Boards 4; about 3 lab days) and Signal work (needs Relay survey, Storage cells, Line work; samples Radio parts 4, Glass 4, Fittings 2 (the lab fetches no wire); about 6 lab days).
- **Trade:** Signal valves are sold only by the caravan (12 credits each, offered from the visit after Signal work is learned); contracts are the way to earn them.
- **Growth:** the keepers' shifts need a camp of 8 or more people, so a small camp grows first.
- **Ending:** when stage 4 holds, the relay answers: a finish screen (day reached, people, techs, contracts filled, the colony charts) with Keep playing. Endless play: the lit relay calls the caravan 2 days sooner and contracts pay a quarter more; one keeper shift a day keeps it lit. O1 Off-world later hears the outpost on it. The ending shows once (`relay.endedTick`).
- **Pace target:** Signal work learned about day 45 to 55, the ending about day 55 to 75 on v8 197 (tier 4 Water works lands about day 26 to 36). Tune bills, not the stage list.

## Milestones, charts and scenarios

- **Milestones** (every game, ticket 1): a fixed list of firsts with the day each was reached, saved as `save.milestones`, shown in the Goals panel.
- **Colony charts** (every game): one row a day (people, food days, power made, credits, techs known, average morale), saved as optional `save.chronicle` (about 10 numbers a day). A Charts view in the Goals panel; the finish and result screens reuse them.
- **Scenarios:** New Colony gets a short scenario list: a start (map, flags, starting kit), a target and a day limit; reaching it or running out shows a result screen (passed or not, the day, the charts) and play goes on. First three: Relay run (the main game, no limit: the ending), Dry valley (sparse map: Water works by day 35), Caravan camp (fill 4 contracts by day 20). Saved in `configuration.scenario`.

## Tickets (one PR each; each stage and screen gets its art in its own ticket)

1. Done. `milestones`: 14 firsts (3 more in relay runs), saved in every save; Goals panel list and a toast.
2. Done. `relay-registry`: the `relay` flag, two tier 5 techs, content rows, `RELAY_STAGES` in constants.
3. Done. `relay-site` (`frontier/relay.js`, `tests/relay-site.js`): the ruin on a clear 3 x 3 pad 30 to 45 tiles out in the fog; the mast hears and reveals it; stage 1 Footing is an industry station (`industry.relay`), then 8 shifts of 480 work; the last leaves a 6-scrap cache (`relay-rubble`). `save.relay` (schema 28). Art in `finds-art.js`.
4. Done. `relay-power` (`frontier/relay-grid.js`, `tests/relay-grid.js`): with the footing done and Line work and Storage cells known, a cell rack (`industry.rack`, beside the footing's door, stage 2's bill; the bench makes 4 more cells) and relay pylons (tier `relay`, reach 24, at most 4, outside the line poles' cap) from the grid to within 3 of the door. The rack takes 40 W of spare watts (after the bank) to 2 charcoal's worth; full, stage 2 is done (`save.relay.charge`, schema 29). Fittings for owed wire are now made.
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
