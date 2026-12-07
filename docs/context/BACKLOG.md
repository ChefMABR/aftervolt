# Backlog: ideas that are not tickets

Grep this file; do not read it whole. Nothing here is built unless chef names it as a ticket. A new idea from chef or a thread: add one line under **New ideas** (date, idea, who asked) and carry on with your task. Do not plan or build it.

## New ideas (one line each, newest first)

- 2026-12-05 (I1 fuel-manifold thread): art for the manifold tap (arm and fire box glow on the retort); a belt on process runs that survives an early retort.
- 2026-11-29 (I1 tar-goods thread): the caravan buys tar from the tank (a fluid trade); felt roofs drawn darker on cabins and bunkhouses.
- 2026-11-28 (from the iOS plan): a Live Activity or widget showing the colony's day and alerts; Android version of the iOS game.

## Pitch (moved from roadmap.md) — need-led growth when idle (brainstorming, not scheduled)

User brainstorming. Not a scheduled ticket. Nothing in this pitch is in the runtime. Open for more ideas.

Today the crew falls back to routine upkeep after the workshop. `reassessColony` only fires on food, a jammed delivery, or a full stockpile.

1. **Ambition.** When nothing is wrong, the crew picks a measurable growth target, such as double food output or faster alloy, instead of building at random. **Built.** `reassessColony` chooses “Raise food output” until six harvests, then “Raise alloy output”, and Colony goals shows that reason. Food, a blocked delivery, and a short timber stand still come first. One extra furnace batch is allowed only while the alloy target is the goal. `node tests/frontier-ambition.js`.
2. **Pressure.** That growth creates resource pressure in wood, ore, and power, which fires further triggers. The wood-yield ticket is in. **Ticket 1 of 3 built (2026-11-25):** the read-only pressure ledger (`frontier/pressure.js`, `node tests/frontier-pressure.js`) shows wood, ore and power owed, on hand and in reach in the Goals pane. Approved design: tool wear as the sink (worn Tools block wood and ore work until a kit is fetched), then a `pressure` goal. **Ticket 2 built (2026-11-25):** tool wear (`node tests/frontier-tool-wear.js`); on seed 197 post-drive Routine upkeep drops from about 81% to 63-67%. **Ticket 3 built (2026-11-25):** the pressure goal and spare-kit floors (`node tests/frontier-pressure-goal.js`), with `TOOL_WEAR_USES` at 3; on seed 197 post-drive Routine upkeep is about 1%, and the crew waits on "needs new land" once the ore in reach is gone. **Follow-up (2026-11-25):** post-drive kits are made at the powered workshop (`node tests/frontier-workshop-kits.js`), so power is drawn in about a third of post-drive ticks on seed 197 and the generator burns about 5 charcoal instead of 1.
3. **Space.** When room runs out, the crew chooses between compacting the layout, clearing land (timber verge, brine flats), or proposing a new district. A new district ties into M6 expansion and needs operator approval. **Approved plan (2026-11-25):** four tickets, survey, clear land, district proposal, open the district (https://claude.ai/artifact/1HkSZ95sUyd6Vr9hd5MaX5). **Ticket 1 built (2026-11-25):** the read-only space survey (`frontier/space.js`, `node tests/frontier-space.js`): seed 4242 runs out of wood and would clear timber verge; seed 197 runs out of ore, which v5 scrub cannot give, so it would propose a district. **Ticket 2 built (2026-11-25):** clearing land (`node tests/frontier-clear-land.js`): on seed 4242 "needs new land" falls from about 86% of post-drive time to 0%, with 16 tiles cleared and 16 kits fitted. **Ticket 3 built (2026-11-25):** the district proposal (`node tests/frontier-district.js`): seed 197 stages a waystation kit on the south edge and waits for the operator's Approve or Decline. **Ticket 4 built (2026-11-25):** opening the district (`node tests/frontier-district-open.js`): after Approve the crew builds the waystation and makes timed trips past the edge; on seed 197 ore flows again and land is short 0.6% of post-drive time.
4. **Observer.** The observer shows why each growth choice was made. **Built (2026-11-26):** each goal keeps the reason it opened with (`why`), and a growth goal the wood, ore and power facts behind it (`basis`); the Goals pane shows both on the open goal and in each Goal history row (`node tests/frontier-growth-why.js`). Observer only.

The user approved building this plan after the wood-yield ticket: ambition first, then the rest only when a later ticket names it. Food still outranks ambition. Do not build the lamp, the 7×7 line pole, or the 15×15 yard mast for this pitch.

## User ideas backlog (moved from roadmap.md) (brainstorming, not scheduled)

The user named these while the pit work was in flight. They are not tickets. Do not build one unless a later message names it. Add new ideas to the New ideas list at the top instead of starting them.

**Triage (2026-11-26, chef: "i want all of it").** Every idea below and in the growth brainstorm now has a home milestone. It is still not a ticket until that milestone's plan is approved. Already built: day and night lighting, power overlay and hover cards, campfire, slimmer HUD, first-run tour and sound, pace selects in the session menu.

| Home | Ideas |
| --- | --- |
| M5.5 Stakes | Warmth (cold night), weather overlay for dust, event feed with Locate |
| M5.6 More to build | New chains (sand to glass, clay to bricks, ruin salvage to radio parts), goods the crew consumes (furniture, clothing, lamp oil; also comfort as a need), upgrades instead of copies, upkeep and slow decay |
| M5.7 Contracts | Caravan contracts, spend the treasury (ration drop, spare part, survey), caravans with personalities and reputation, clear land for goods wood |
| M5.8 Households and people | Traits that change a choice (with a portrait), skills that improve with practice, friendships and quarrels, choose between two settler candidates, personal worker requests, ask a worker to keep a focus, self-organizing crew by personality |
| M6 Research and world | Visible tech tree and locked content, player picks research, fog and scouts that find ruins and caches, seasons |
| I1 Process industry | Batteries, water and utilities, pole tiers 2 and 3, belt manifold, 60-tick inserter (held pitches) |
| M6.5 The relay | Colony milestones with the day reached, scenarios with a start, target and result screen, colony charts, ending |
| I2 Freight and vehicles | Second district grows into a camp linked by a road, overpasses, covered belts and bridges |
| Item art lane (display only, beside P1) | Each item drawn as what it is (stone cobbles, berry clusters, logs, ingots...) as an icon, in stockpiles, carried and as deposits; plan in [visuals.md](visuals.md) |
| P1 Player tools | Resource bar, event feed with Locate, blueprints the operator places for the next field, shelter or stockpile, build queue |
| I3 Controls and robots | Standing policies (ration size, work day, trade budget, spare kits, settlers may join), saved blueprint layouts, copy and paste |
| M7 Polish | Resident (take over a worker), operator chat and worker chat, peer-to-peer trade, add and remove workers, sandbox add and remove, named save slots, settings panel, difficulty presets (none for now, chef 2026-11-26), keyboard shortcuts and narrow-window checks, pixel-art gallery |
| Look 2 lane (display only) | Thought bubbles, construction stages, sparks, moving belts and growing crops, overlays (reach, traffic, idle), mini-map, follow camera, skip to next event, one card style for every crew question |
| Still on hold | Extra-worker bonus, idle tax, farm lamp (creative-director pitches) |

**Map and terrain control.** Add/remove buildings, belts, and deposits from the observer (sandbox add and remove). Removals return or drop the cargo that was inside.

**Save and load.** Export and Load are one JSON file. Named save slots in the session menu, with tick and seed visible, and a load that does not destroy the slot it came from. Schema checks stay as they are.

**Workers.** Add and remove workers. Each worker gets a trait that changes a choice, strengths and weaknesses, a portrait/avatar customization, and a readable reason for what they do. Four named people already share one rule set; [Agent autonomy](../aftervolt/systems/03-agents.md) already asks for traits. Do not add a trait until a ticket names the choice it changes.

**Pacing.** 1×, 2× and 4× already skip frames. The colony's own pace should be tunable: how fast a day passes, how long a batch takes, and how soon a need becomes urgent, without changing the 60 Hz tick. The working clock note is 151 simulated seconds per day. Keep that until a ticket replaces it.

**Research and tiers.** M6 is the gate for cooperative research. The tiers should be visible before they are playable: what the crew knows, what it cannot build yet, and which shortage would make the next tier matter. Researching costs things or needs a science lab. Certain items are locked until progression states are hit. Use [research](../aftervolt/systems/11-research.md). Do not unlock a recipe from this backlog.

**HUD and UI.** The four indicators and the Crew, Sites, Goals, and Radio inspector have shipped. Keep the HUD explaining the current goal, blocker, and power draw in one glance, including on a narrow window. Live desktop and narrow-width checks are still open. Use [observer UI](../aftervolt/systems/20-observer.md).

**Chat.** Radio is the log of crew lines and operator requests. A chat the operator can read and answer in, separate from ambient lines. Workers should also chat with each other, and that chat should trigger different actions. The request is still resolved once. Use [social and radio](../aftervolt/systems/04-social.md).

**Pixel-art gallery.** A gallery of the shipped sheets outside the running map: workers, buildings, cargo, biomes. Workers can eventually produce pixel art as a job, and have an art gallery. They can choose to buy/sell/trade between workers. [Relay Nine art](../aftervolt/relay-nine-art.md) and the Frontier preview SVGs are the current sources. The sprite pilot in the visual spec stays open.

**Self-organizing colony.** The crew should want jobs and organize themselves and work together like a colony without operator instruction. The operator provides tools, recipes, buildings, and items; they do whatever they like. Many goals, goals change, goals depend on each individual personality/trait/strengths. This is the aim of [continuous colony goals](../aftervolt/systems/28-continuous-colony.md) and is not yet built.

**Trade between workers.** M5 covers a buyer, a seller, and escrow for district trade. Peer-to-peer buying/selling/trading between workers is not yet scoped.

**From the growth brainstorm (2026-11-26).** Full doc: https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN . Not tickets unless named. Its suggested slotting: Operator voice now (done), caravan contracts as an M5 ticket 5, a new M5.5 Stakes, M6 research picked by the player, a new M6.5 relay arc with an ending.
- *Talk and steer:* standing policies (ration size, work day length, trade budget, spare kits, whether settlers may join); ask a worker to keep a focus (hauling, the furnace).
- *Shape:* choose caravan contracts ("8 alloy in 3 days for 40 credits"; the best fix for the idle crew); spend the treasury on a ration drop, spare part, survey or blueprint; place blueprints for the next field, shelter or stockpile; pick the next research project.
- *Join:* take over one worker (or an operator avatar) as a resident who works by the same rules.
- *Player goals:* scenarios with a start, target and result screen; colony milestones with the day each was reached; personal requests from workers that raise morale.
- *Stakes (missing):* morale per worker (hunger, cold, overwork, no shelter), a settler who leaves when it stays bad, a soft fail at 0 crew; seeded, forecast events (dust storm closes routes, cold nights burn charcoal, pit fire, breakdown, blight, collapsing stand); needs beyond food (warmth, rest, comfort); difficulty presets.
- *Direction (missing):* restore the old relay in 3 or 4 stages (power, parts, signal) that need research, trade and growth, ending in a finish screen and endless play; a visible tech tree.
- *People:* skills that improve with practice; friendships and quarrels that change shared work; choose between two settler candidates.
- *Production:* new chains from the map (sand to glass, clay to bricks, ruin salvage to radio parts); upgrades instead of copies; upkeep and slow decay; goods people consume (furniture, clothing, lamp oil).
- *World:* day, night and seasons; fog and scouts that find ruins and caches; caravans with personalities and reputation; districts that grow into second camps linked by a road.
- *Visual and UX:* thought bubbles over workers; night lighting and weather overlays; construction stages; small animations (smoke, sparks, moving belts, crops growing); an event feed with Locate buttons; overlays (power, reach, traffic, idle); colony charts; a mini-map; a follow camera; skip to next event; one card style for every crew question; fewer words and more icons in the HUD; keyboard shortcuts; named save slots and a settings panel.

**Own engine.** The live game is plain JS and Canvas, opened by double-clicking `index.html`, with Node for tests. Aftervolt on an engine it owns is a later goal. Superseded 2026-11-25: stay on JavaScript and allow a build step after the module split. Reconsider an engine only if the M4 performance check fails. See the 2026-11-25 and 2026-11-27 renderer lines in [DECISIONS.md](DECISIONS.md).
- Camp layout keeps field ground reachable: with early research v8 9001 boxes its field ground in (4 people) and 5150 loses its one early field site.
- `landSite` searches that find nothing cost about 5 s on cramped camps (v8 9001 salvage); early research runs retry a quarter day later, other runs still search every tick.
- v7 197 has one stone patch (70 stone), spent by about day 20: process stations, the bank and later builds wait on stone (caravan stone needs a trade post it never builds).
- Process chains taught early cost people (v8 4242 5 of 12 by day 40): process bills compete with housing for stone and hands.
- Spoil heap art beside the leach (grit tipped, `leaching.gritTipped`).
- Tool wear eats a map's ore (v8 197: about 95 replacement kits by day 95); a later sink or recycling could leave ore for late tiers.
- Relay on v8 4242 and v7 197: past stage 1 by day 90 (both stop at power by day 120).
- Freight: the motor wagon idles once camp storage is full (v8 197 taught, about day 25); haul what is short, or grow storage for the far camp's goods.
- Director cards: every few minutes the crew pitches 2 or 3 choices (build, research, expand) and the player picks; could sit on top of Steward's orders.
