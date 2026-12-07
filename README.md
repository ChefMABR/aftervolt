<p align="center">
  <img src="docs/readme/banner.svg" alt="Aftervolt" width="100%">
</p>

<p align="center">
  <a href="https://aftervolt-5ma3.vercel.app"><img alt="Play now" src="https://img.shields.io/badge/PLAY%20NOW-aftervolt--5ma3.vercel.app-c9a15a?style=for-the-badge&labelColor=3a2a1e&color=c9a15a"></a>
  <img alt="No build step" src="https://img.shields.io/badge/no%20build%20step-plain%20JavaScript-3a2a1e?style=for-the-badge&labelColor=241910">
  <a href="LICENSE"><img alt="GPL-3.0 license" src="https://img.shields.io/badge/license-GPL--3.0-3a2a1e?style=for-the-badge&labelColor=241910"></a>
</p>

<p align="center"><b>Start with a campfire and four settlers. Let an AI crew build the rest.</b></p>

<p align="center">
  <img src="docs/readme/hero.jpg" alt="The Aftervolt camp on day 1: workers, stockpiles and the Prepare the workshop goal" width="100%">
</p>

<p align="center">
  <a href="https://aftervolt-5ma3.vercel.app"><b>&#9654; Play in your browser</b></a> · desktop or phone · no install · no account
</p>

---

### Set the direction. The crew does the work.

| | |
| --- | --- |
| **A crew with its own plans** | Workers have names, traits, needs and skills. They pick goals, share food, haul, build and bring newcomers in. |
| **Real production chains** | Wood, stone, ore, clay, glass, belts, power, fluids, roads and carts. Techs are researched, not handed to you. |
| **A frontier you scout** | Seeded maps with biomes, rivers and deposits hidden under fog. |
| **Co-op, no server** | One player hosts, a friend joins from a link, browser to browser. |
| **Plain JavaScript** | No build step. WebGL (PixiJS) drawing with a Canvas fallback. |

### Why it exists

Read the [Vision](VISION.md): an AI crew builds the colony, and the people are the heart of it.

### The arc

Hand tools, then process industry, freight, and a rebuilt radio relay. Next up: controls and blueprints, advanced fabrication, and off-world. Full plan: [docs/aftervolt/roadmap.md](docs/aftervolt/roadmap.md).

### How to play

- Drag to pan, scroll to zoom, and select a worker or station to inspect it.
- Watch the **Goals** tab for what the crew is doing and why.
- Open **Research** when you want the next tech.

### Run it locally

```
git clone https://github.com/ChefMABR/aftervolt.git
cd aftervolt
open index.html        # or double-click it; works offline
```

Tests need only Node 22: `node tests/run-all.js` (about 25 minutes), or one suite with `node tests/<name>.js`. See [docs/context/TESTING.md](docs/context/TESTING.md).

### Project map

- Rules: `frontier/*.js`. Drawing: `world.js` and the `*-art.js` files. Tests: `tests/`.
- Which file owns what: [docs/context/FILE_MAP.md](docs/context/FILE_MAP.md).
- System specs: [docs/aftervolt/README.md](docs/aftervolt/README.md).

### Feedback

Contributors are welcome. Start with [VISION.md](VISION.md), then [CONTRIBUTING.md](CONTRIBUTING.md) and the [good first issues](https://github.com/ChefMABR/aftervolt/labels/good%20first%20issue).

The code is free software under the [GNU GPL v3.0](LICENSE), copyright ChefMABR. The Aftervolt name, logo and images stay all rights reserved ([ASSETS.md](ASSETS.md)). Contributions come with a short [CLA](CLA.md). The vendored PixiJS keeps its MIT license ([vendor/PIXI-LICENSE](vendor/PIXI-LICENSE)).

---

<sub>Agents: read [CLAUDE.md](CLAUDE.md) and [docs/context/STATUS.md](docs/context/STATUS.md) first. Rules are in [AGENTS.md](AGENTS.md). Old Relay Nine saves do not load in this build.</sub>
