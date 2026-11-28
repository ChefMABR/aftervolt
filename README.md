# Aftervolt

Aftervolt is a local, single-player colony observer. In Frontier, an autonomous crew builds up an industrial settlement from a campsite.

**Agents: read [CLAUDE.md](CLAUDE.md) and [docs/context/STATUS.md](docs/context/STATUS.md) first; rules are in [AGENTS.md](AGENTS.md).** The [systems handoff](docs/aftervolt/README.md) indexes the system specifications.

## Run it on Windows

Double-click **index.html** to open it in your browser. The prototype runs offline without installing dependencies, creating an account, or entering an API key. Each page load starts a fresh colony. Use **Export** and **Load** in the Colony session panel to continue a saved run.

**Restart** recreates the starting colony with its active settings. **New Colony** opens Frontier map generation. Both ask for confirmation and offer to export the current save. **Load** supports earlier saves.

## Observe and interact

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
