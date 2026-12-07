# Aftervolt

**A colony sim where you steer and an AI crew builds.** Start with a campfire and four settlers. Research your way from hand tools to process industry, freight and a rebuilt radio relay. The crew gathers, hauls, builds and argues about it. Your job is to set direction and keep the colony alive.

[![Play it](https://img.shields.io/badge/play-aftervolt--5ma3.vercel.app-b8863b)](https://aftervolt-5ma3.vercel.app)

![Aftervolt: the camp on day 1](docs/img/screenshot.jpg)

**Play now: https://aftervolt-5ma3.vercel.app** (desktop or phone, nothing to install, no account).

## What it is

- **A crew with its own plans.** Workers have names, traits, needs and skills. They pick goals, share food, haul, build and bring in newcomers.
- **Real production chains.** Wood, stone, ore, clay, water, glass, belts, power, fluids, roads and carts. Techs are researched, not known from the start.
- **A generated frontier.** Seeded maps with biomes, rivers, deposits and fog you scout.
- **Co-op.** One player hosts, a friend joins from a link (browser to browser, no server).
- **Plain JavaScript.** No build step. The map draws with WebGL (PixiJS) and falls back to Canvas.

Inspired by the factory-builder genre. All art, code and data are original.

## Run it

Play online at the link above, or locally:

```
git clone https://github.com/kinkyrascal/aftervolt.git
cd aftervolt
open index.html        # or double-click it; works offline
```

Tests need only Node 22: `node tests/run-all.js` (about 25 minutes) or one suite with `node tests/<name>.js`. See [docs/context/TESTING.md](docs/context/TESTING.md).

## Roadmap

Done: the colony core, trade and contracts, households and people, research with fog, process industry, the relay ending, and freight (roads, carts, bridges, a second camp, a motor wagon).
Next: controls and blueprints (I3), advanced fabrication (I4), off-world (O1), then polish. Details: [docs/aftervolt/roadmap.md](docs/aftervolt/roadmap.md).

## Feedback

Ideas and bug reports are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). This is source-available, not open source: see [LICENSE](LICENSE).

**Agents: read [CLAUDE.md](CLAUDE.md) and [docs/context/STATUS.md](docs/context/STATUS.md) first; rules are in [AGENTS.md](AGENTS.md).** The [systems handoff](docs/aftervolt/README.md) indexes the system specifications.

## Playing


- Drag the map to pan, or focus it and use the arrow keys. Scroll to zoom around the cursor. The zoom buttons and Home control sit beneath the map.
- Select a worker or station on the map to inspect it. Cargo labels show the quantity and destination. Brief notices mark pickups and deliveries, and the worker inspector keeps the latest transfer.
- Select a worker to inspect their specialty, current job, energy, and completed work.
- Open **Food forecast and plans** after selecting a worker to see the forecast, alternatives, and outcomes of recent food decisions.
- Open **Peer requests and commitments** to follow a ration handoff, select either worker, or locate the linked haul.
- Select **Plan** in the worker inspector for a live diagram. Pin an older decision to review it while the colony keeps running, or toggle **Text view**.
- Choose **New Colony** to preview a generated Frontier map and adjust its size and seed. Choose a resource to set its patch frequency, patch size, and richness, then compare achieved counts and reachable yields. Use **Load** for Frontier saves. The **Frontier supplies** panel tracks renewable and finite nodes, construction staging, and stockpile contents.
- In Frontier, select a stockpile on the map or in **Frontier supplies** to see its construction progress, stock, reservations and incoming deliveries.
- Select a HUD indicator to open its inspector. **Blockers** can lead to a backed-up farm, where links open the stockpile, carrier or goal. Pause, speed and **Colony session** stay in the header.
- In Frontier, **Colony goals** shows the active goal, its evidence and alternatives, and completed projects. The crew continues routine upkeep after the workshop and reconsiders when food or logistics conditions change.
- In Frontier, **Boards for the workshop** shows workbench construction and production. **Alloy for the workshop** shows the charcoal pit, furnace, and their fuel and hauling buffers on generated worlds. **Workshop and drive assembly** shows site staging and fabrication. Use **Request spare hand-tool kit** to schedule one spare after the first drive.
- **Food and farm** shows the crew's food forecast, water access, harvest countdown, and protected seed. Worker rows show an active job or what they are waiting for.
- Use pause or change simulation speed in the header.
Workers slow down as their energy falls. Frontier gathering, hauling, and crafting stay on the map and in the site inspector.

## Project files

The rules live in `frontier/*.js`, the drawing in `world.js` and the `*-art.js` files, and the Node test suites in `tests/`. Which file owns what: [docs/context/FILE_MAP.md](docs/context/FILE_MAP.md). Test commands: [docs/context/TESTING.md](docs/context/TESTING.md) (`node tests/run-all.js` runs every suite).

Agents use rule-based planning and improve through practice. The map draws with WebGL (PixiJS) by default, with Canvas as the fallback. What is built and what comes next: [docs/context/STATUS.md](docs/context/STATUS.md). Relay Nine is not part of this build; old Relay Nine saves do not load.
