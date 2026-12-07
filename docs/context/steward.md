# Steward: make the game clear to play

- **Status:** plan approved by chef 2026-12-07 (picked "Steward" over "Director" and "Foreman" on the card). State and progress live in [STATUS.md](STATUS.md).
- **Why:** chef played the live game and did not know what to do. A fresh play on 2026-12-07 (desktop and iPhone size) found four gaps:
  1. **No player goal.** The top card ("Prepare the workshop") is the crew's goal; the Goals panel shows crew bookkeeping ("Wood · nothing owed"). Nothing says what the player should do next.
  2. **The player is not needed.** With no input the crew built the furnace, lab and smelter and researched up to Glass by day 4.
  3. **Few clear verbs.** Build shows 12 cards on day 1, most greyed. Tapping a building or a crew member gives no actions. The real verbs (orders, pins, focus, research pick, veto) are spread over panels.
  4. **Jargon, little feedback.** "150+ sim s", "1/4 workers o…" (cut off), the fuel-line strip of "not built" chips, which loses its names and covers the map on a phone.
- **Direction:** the crew stays autonomous and is still the heart. The player is the steward: one clear next goal, a few strong orders that change what the crew does, and visible feedback when they work.
- **chef's rules kept:** no explanations or walls of text, one- or two-word labels, short hands-on onboarding; Frontier Ledger look; phone portrait first; display code stays out of `frontier/*.js` rules.

## Tickets, one PR each, most impactful first

Reshaped 2026-12-07 (DECISIONS): `next-goal`, then `clean-screen`, then `orders` (made physical: drag to chop or mine, tap to Rush), then `feedback`, then `first-play`.

- `clean-screen`: strip the HUD to the goal plaque, crew faces, a few resource icons and the menu bar. The four stat cells, the fuel-line strip, the left resource panel's rows and the dock's bookkeeping go behind a tap (View panel or the panel itself). Phone first.

1. `next-goal`: one player goal on screen.
   - Replace the crew-goal strip with a Ledger plaque: chapter name, one goal in two to four words ("Build a shelter", "Light the furnace", "Power on"), a progress tick (2/5 boards), and a Go button that locates the site.
   - Goals come from `frontier/milestones.js` in list order (shelter, harvest, workshop, power, lab...), plus early "your move" goals that need the player ("Order a field", "Pick a research"). New module `frontier/steward.js`: `stewardGoal()` (read-only: next goal, progress, site) and the chapter list. Never saved beyond what milestones already save.
   - On reach: a stamp animation on the plaque and a chime (`sound.js`), then the next goal slides in.
   - The Goals panel opens on Chapters (done, now, next) first; crew bookkeeping moves below a "Crew" fold.
2. `orders`: tap a building or a crew member for actions.
   - Tap a marked or built site: Rush (the crew stages and builds it first), Pause (hold it), Cancel (existing `cancelBuild`). Tap a crew face: Focus (existing focus), Follow.
   - Rush and Pause are new rules in `frontier/orders.js`: one rushed site at a time, a short hold like pins, saved as optional `save.orders`, absent until used (a run with no orders saves as before). Co-op: both are commands.
   - The next-goal plaque's Go button offers Rush on the goal's site, so the goal and the verb meet.
   - Build menu shows only what can be ordered now plus one "next" card; the rest sits behind More.
3. `feedback`: cut jargon, show results.
   - Hide the fuel-line strip and other diagnostics by default (View panel keeps them). Shorten the HUD cells or drop them; no cut-off text on a phone.
   - Small pops on the map: "+5 Wood" at a pile, a stamp when a building finishes, a spark when research lands.
   - A day-end card, three lines at most (built, learned, people), dismissed by a tap, skipped at 4×.
4. `first-play`: hands-on start in three steps.
   - Replace the six-card tour with three things the player does: place a stockpile (ghost pre-placed near camp), Rush it, watch it go up (the plaque's first goal closes). Then one card points at Research. Skippable, replay in the session menu as now (`tour.js`, key `aftervolt:first-play`).

## Next goal (ticket 1, built)

- Rules `frontier/steward.js`, display `steward-pane.js`; the plaque is `#hud-goal` (chapter and step, goal, a head count or three pips: marked, building, done). Tap: Build for "Order a build", Crew for a head count, Locate for a marked site, otherwise Goals.
- Chapter order is measured, not guessed (v8 197 hands-off): Landfall (order, workshop day 2, power 2.5, harvest 3.2), Settle (trade post 6.8, trade 8.1, shelter 10.2, 8 people 14.5), Learn (lab 18.2, lab tech 20.9), Grow (12 people 30.9, child 31.7, water 36.8), Thrive (contract and battery bank: not met by day 60), Relay. A goal met out of order shows as done; the plaque shows the first one not met.
- "Order a build" reads `blueprintNext > 1`, so it needs no save field. Gotcha: on day 1 nothing can be ordered until the crew's first stockpile stands (a few hours in); ticket 2's Build menu work should make that visible.
- The stamp skips a new or loaded colony (the pane remembers the colony object), so a load or a co-op guest's first sync never chimes.

## Clean screen (ticket 2, built)

- A View panel switch, Stats (key I, saved with the other layers in `aftervolt-map-view`), sets `body.show-stats`. Off by default: ledger.css (end) hides the four HUD cells, the fuel-line strip, Inventory and Plan buttons, the map help line, and the Goals panel's bookkeeping (crew goal, milestones list, freight, charts, pressure, space). Crew questions, pins, contracts, market and district stay: they are player verbs.
- The resource strip keeps food days (Rations icon), Wood and Stone (`RESOURCE_CORE` in `resource-bar.js`, `data-core`), plus any chip running short or dry. Made goods, credits, crew and power show with Stats on or in the Inventory.

## Checks

- Each ticket: its own test (fake page like `tests/hud-*.js`), the touched suites, and a phone-size screenshot in the PR (the layout is the point here).
- Gate (last ticket): a scripted first 10 minutes on v8 197 at phone size reaches three goals with only the orders above, and a run with no input still saves as before.
- Not in Steward: the Director's crew pitch cards (BACKLOG), I3 Controls.
