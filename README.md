# Aftervolt

Aftervolt is a local, single-player colony observer. In Frontier, an autonomous crew builds up an industrial settlement from a campsite.

**Agents: read [AGENTS.md](AGENTS.md) first, then [docs/context/STATUS.md](docs/context/STATUS.md) for current state.** The [systems handoff](docs/aftervolt/README.md) contains the implementation roadmap, tracker, and individual system specifications.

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

Run `node tests/frontier-continuity.js` for the matched post-workshop food, logistics and stable runs. Run `node scenarios/frontier-idle.js --summary` for idle totals by worker and reason. Omit `--summary` for interval timelines and wake-up evidence, or add `--blocked-route` to replay an interrupted harvest.

Run `node tests/m3a1.js` to verify the Frontier stockpile, carry slots, depletion, and construction save/restore. Run `node tests/m3a4.js` to replay temporary and persistent storage pressure and verify stockpile migration, construction, hauling and recovery. Run `node tests/m3a42.js` to verify the map-first generator, slider yields, starter progression, and save and restart parity. Add `--capture` to regenerate the side-by-side seed previews. Run `node tests/frontier-patches.js --capture` to verify the patch controls and capture three presets at the same map size. Run `node tests/m3a5.js` to replay the charcoal and alloy chain, fuel starvation, full output, and mid-batch saves. Run `node tests/m3a6.js` to verify workshop construction, a drive assembly, food continuity and a requested replacement kit.
Run `node tests/m3a2.js` to verify the workbench and board chain on a fresh start and a full-stockpile M3A.1 save.
Run `node tests/m3a3.js` to verify foraging through the first grow cycle, two harvests, useful work and waiting, and farm save/restore and route recovery.

- **simulation.js** holds the simulation rules, recipes, agent decisions, and radio messages.
- **frontier.js** owns Frontier gathering, construction, crafting and farming.
- **world.js** handles the Canvas scene and observer controls. **canvas-art.js** holds the shared isometric drawing helpers. **frontier-art.js** draws the Frontier map.
- **world.css** styles the observer interface.

Agents use rule-based planning and improve through practice. The offline build supports local save files, physical hauling, and Frontier construction through the workshop and the first continuous goals. Markets, formal research, and optional local language models are planned. The visuals use procedural Canvas artwork and animation. Relay Nine is not part of this build. Old Relay Nine saves do not load.

