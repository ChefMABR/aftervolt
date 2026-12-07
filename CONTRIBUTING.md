# Contributing to Aftervolt

Thanks for wanting to help. Read [VISION.md](VISION.md) first: it says what the game is for. Contributors are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Play and report.** Open a bug with the bug template (map seed, day, browser, device) or share an idea with the idea template.
- **Pick a starter task.** Browse [good first issues](https://github.com/ChefMABR/aftervolt/labels/good%20first%20issue) and [help wanted](https://github.com/ChefMABR/aftervolt/labels/help%20wanted). Comment that you are taking one so two people don't do the same work.
- **Bigger changes:** open an issue first and wait for a yes. The roadmap order is the owner's ([docs/aftervolt/roadmap.md](docs/aftervolt/roadmap.md)), so a good idea may be parked rather than built.

## Dev setup

No build step and no install. You need a browser and Node 22.

```
git clone https://github.com/ChefMABR/aftervolt.git
cd aftervolt
```

Open `index.html` in a browser to play. Two suites (`coop-page`, `hud-touch`) use Playwright; the plain-Node suites need nothing.

## Running tests

- One suite: `node tests/<name>.js` (exit 0 means pass). Run only the suites your change touches.
- Everything: `node tests/run-all.js` prints `N/<total> pass`. It takes about 25 minutes, so run it once, just before you open the PR.
- Suite sets by area, timings and baselines: [docs/context/TESTING.md](docs/context/TESTING.md).

## Code style

The full rules are in [AGENTS.md](AGENTS.md) (written for AI agents, but they apply to everyone). The short version:

- Plain JavaScript. No build step, no new libraries, no engine. PixiJS is the one vendored library; never edit `vendor/`.
- Rules live in `frontier/*.js` and never touch the DOM or canvas. Art functions paint a 2D context.
- New code goes in a new `frontier/<system>.js` module. Keep a file under 700 lines and a function under 150.
- Don't change line endings; many files are CRLF.
- Never commit secrets, save files, screenshots, logs or scratch files.
- Where things live: [docs/context/FILE_MAP.md](docs/context/FILE_MAP.md).
- Original work only: no Factorio code, art, names or data.

## Pull requests

1. Fork, then branch from `main`. One task per PR.
2. Write the PR in plain English: what changed, what a player will notice, which tests you ran (say NOT RUN for any you skipped). The PR template walks you through it.
3. Update `docs/context/STATUS.md` if behaviour, known bugs or the next step changed, and add one line at the top of `docs/context/LOG.md`. CI fails a code change that doesn't touch STATUS.
4. Review: the owner (or an automated reviewer) goes through your PR. Fix real findings and push to the same branch. Small PRs get reviewed faster.
5. When it is approved, the owner squash-merges it. `main` only changes through merged PRs.

Bigger design choices (new systems, rule changes, new libraries) are the owner's call and may need a yes in [docs/context/DECISIONS.md](docs/context/DECISIONS.md) first.

## License and contributor agreement

<!-- Adjust the licensing terms here and in CLA.md and ASSETS.md. -->
- The code is under the [GNU General Public License v3.0](LICENSE). The vendored PixiJS in `vendor/` keeps its own MIT license ([vendor/PIXI-LICENSE](vendor/PIXI-LICENSE)).
- The Aftervolt name, logo and images stay all rights reserved: see [ASSETS.md](ASSETS.md).
- **Contributor agreement:** the owner may later sell the game or add in-app purchases, so every contributor agrees to the short [CLA](CLA.md). You keep your copyright and the public still gets your work under the GPL; the owner gets the right to use it under other terms too. Tick the box in the PR template to sign.
