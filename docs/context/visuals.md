# Visuals (the "Look" step)

- **Why:** chef said the game looks bad and could not tell from the map what a power pole does. Plan: https://claude.ai/artifact/UhtnKz87eT6oBds4Z9Xy3w . Concept renders (day, power hover, night) are in the project files under `visual-overhaul/`; chef approved that look 2026-11-26.
- **Style (decided):** clean code-drawn diorama in the current Canvas renderer. Flat-shaded low-poly isometric, one light direction, soft ground shadows. No PixiJS, no bought art. Painted sprites may replace single objects later through a sprite cache.
- **Mood (decided):** warm overgrown frontier. Sunlit greens and ochres, timber and stone, warm lamps at night; steel and electric light arrive as the colony industrializes.
- **Rule for information:** the map is clean by default. Hover explains one thing (name, state, power range, connections). A small view panel toggles layers: Names, Power, Machine states (on by default), Routes, Grid. Alerts always show.
- **Display only:** tickets change `frontier-art.js`, `canvas-art.js`, `world.js`, `world.css`. No rule or save change in `frontier/*.js`.
- **Ticket order** (one `ticket/look-*` branch and PR each): power, machine-states, foundation (crisp canvas, palette table, art sheet in this file), shadows, ground, labels, camp-buildings, industry-buildings, night, hud, workers, motion, map-views, optional sprite pilot. None started. Start date is chef's call.
- **Power facts the art must show:** a pole supplies a 5 by 5 square (`POLE_SUPPLY` 2), its wire reaches 7 tiles (`POLE_REACH`), at most 4 poles. Only the workshop needs pole coverage; the belt, splitter and pit draw from the generator with no pole check. Whether they should need one is an open question for chef (a rule change).
- **Guard rails:** update `tests/frontier-render.js`, `tests/frontier-rotation-art.js`, `tests/m01.js`; re-run `node scenarios/frontier-perf.js --browser` (60 fps at zoom 1 today); post one day and one night before/after pair to the project files, never to the repo.
- **Gotcha:** `world.js` is shared with Operator voice (campfire idle, tour and sound). Merge `main` first and leave the campfire drawing to that thread.
