# Look 2: item art, animation and effects (approved by chef 2026-11-27)

chef 2026-11-27: "visuals is what will make this game amazing", with the big factory games as the bar, above all for animation. Reference for feel only: no art, sprites or data from another game. Display only, like the Look step ([visuals.md](visuals.md)): `frontier-art.js`, `canvas-art.js`, `world.js`, `world.css`, no rule or save change. One `ticket/art-*` PR at a time. The Item art slot in [player-tools.md](player-tools.md) is lane A here; A1 goes before `hud-resource-bar`.

## Audit (2026-11-27, headless Chromium, v7 and v8 seed 197, ticks 4k to 420k, zoom 0.18 to 2.5, day, dusk, night)

Screenshots in the project files under `visual-audit/` (never in the repo).
- **Items are recolours.** Every item (22 after crew goods) (`frontierItemColor`) draw as the same crate block in a different colour, in stockpiles, on the belt and in a worker's arms. Stone, ore, scrap and alloy are four greys; berries and bricks are two pinks.
- **Deposits read alike.** Ore, stone and scrap nodes are the same small dark cube on a brown pad; only the ground tint differs. Depletion does not show.
- **Machines do not move.** Pit, furnace, kiln and workshop changed only a door or window colour (fixed by B3). The fuel belt's charcoal steps tile to tile instead of sliding.
- **Workers have one pose.** Walk stride only; chopping, mining, building, farming and eating look the same as standing.
- **Badges cover the art.** The state badge sits on the roof peak at every zoom, hiding the chimney or vent; three hourglasses in a row read as noise.
- **Coasts and cliffs are blocks.** Shores are stair-stepped squares with a dark rim; v8 cliffs are plain grey boxes; at far zoom the tile seams show.
- **Night is a flat tint** outside the lamp pools; works that run at night give no light of their own except the furnace mouth.
- Works well: the palette, hover cards, lamp pools, the camp buildings, readable worker caps.

## Tickets (order)

**On Pixi (2026-11-27):** chef chose the PixiJS renderer ([renderer.md](renderer.md)); R1 to R3 are done, A2 and B3 are done. B4 folds into R4, and D1 sheets must be `data:` URI `.js` files (file:// blocks PNGs in WebGL). A3, B2, C3 and C1 are done. Next: C2 `art-coasts-cliffs`.

| # | Ticket | What the player sees |
| --- | --- | --- |
| A1 | `art-item-icons` **done 2026-11-27** (`item-art.js`: `ITEM_ART`, `drawItemIcon(g, item, x, y, size)`, `drawItemSprite` for the map, `itemIconUrl/Image/Html` for DOM; drawn on stockpile goods, carried goods, staged goods at the workshop, generator, poles and pit output, the stockpile and worker hover cards and the Inventory table; the belt keeps its block until B4) | `ITEM_ART`: one drawn shape per item (log, rough stone, clay lump, ore chunk with glints, charcoal sack, alloy ingot, fittings, tool kit, drive gear, berry basket, plank, wheat sheaf, seed bag, brick, sand pile, scrap, radio board, glass pane, reed bundle, chair, folded cloth, oil flask; each new item adds a row), drawn at icon, stack and carry size. Hover card and Inventory use it; the HUD bar later too. |
| B1 | `art-anim-clock` **done 2026-11-27** (`anim-clock.js`; `tests/frontier-anim-clock.js`; `scenarios/frontier-perf.js` prints `animClock` cost and `animCallsPerFrame` with `--browser`) | One animation clock and frame helper (`animFrame(kind, fps, frames)`), gated by reduced motion, with a frame-time check in `scenarios/frontier-perf.js`. No visible change; every later motion ticket uses it. |
| A2 | `art-stockpiles` **done 2026-11-27** (`stockpile-art.js`: `STOCK_STYLE`, `drawStockGood`, `drawStockpileGoods`; five bays, the one on the drop-off pad stays free; more kinds than bays shows the largest stacks; Berries, Crops, Reeds, Furniture, Clothing, Tools stand as rising icons; same art under Canvas and Pixi) | Stockpile goods stack as their item: log piles, stone heaps, sacks, plank and brick pallets, glass crates, berry baskets. Height grows with the count. |
| B3 | `art-machines-working` **done 2026-11-27** (`machine-art.js`, 8-frame loops, Pixi frame cache; `tests/frontier-machine-art.js`) | Running machines move (fire, sparks, smoke, flywheel, arm); idle is still, stalled banks its fire. |
| B4 | `art-belt-motion` (sliding done in renderer R4, 2026-11-27; rollers and arm left) | Items slide smoothly along the belt (interpolated between ticks), rollers turn, the inserter arm swings item by item. |
| A3 | `art-deposits` **done 2026-11-27** (`deposit-art.js`: `drawDeposit`, `depositHeight`; trees unchanged; worked-out ore, stone and scrap leave a scar and rubble, renewable kinds show a bare bush, cut reeds, a flooded pit or flat ripples; far-view blocks shrink; `tests/frontier-deposit-art.js`) | Each deposit has its own shape (ore vein rocks with glints, boulders, clay pits, sand ripples, scrap heaps, berry bushes with berries) and shrinks as it is worked. |
| B2 | `art-worker-actions` **done 2026-11-27** (`worker-art.js`: `workerAction(worker)` gives `{ action, frame, stride, cargo }`, `drawWorker` moved here from `canvas-art.js`; work poses only at the job tile; extra poses dig, pick, fish and stir; eat shows for `EAT_SHOW_TICKS` after a meal; campfire nappers sleep, talkers sit; `tests/frontier-worker-art.js`) | Poses of 4 frames for chop, mine, haul, hammer, hoe, eat and sleep, plus a carried item drawn from `ITEM_ART`. |
| C3 | `art-badges` **done 2026-11-27** (`badge-art.js`: about 6.5 px on screen at any zoom (3.5 to 7 map units), on the east roof corner at 60% height; neighbours within 3.2 tiles in one state with no batch merge into one badge with a count chip, the others keep a pip; progress rings never merge; far view draws one 2 px dot per machine; dims at night in both renderers because it is drawn before the night pass; `tests/frontier-badge-art.js`) | Badges shrink and sit on the roof corner; a row of the same state merges into one badge; far view shows a dot. |
| C1 | `art-effects` **done 2026-11-27** (`effect-art.js`: `drawMapEffects()` from `render()` after the objects, before the night, on `#map` in both renderers; transient effects come from new `colony.events` entries (a load starts at the log's end) and worker steps, live on the animation clock, capped at `EFFECT_MAX` 220, none under reduced motion; event looks read the stakes state: `stormStrength`, `frostStrength`, `blightShare` (drawn by `drawFrontierFarm`), pit fire flames plus a night light via `effectLights`; `tests/frontier-effect-art.js`) | Dust at footfalls, a felled tree tips over, a build finishes with a puff, delivery sparkle; events get their own look: dust storm haze, pit fire flames, frost on the cold night, blighted crops. |
| C2 | `art-coasts-cliffs` | Diagonal and rounded shore pieces with foam, cliffs with rock faces and a lit top edge, rivers with a flow shimmer; no seams at far zoom. |
| B5 | `art-world-life` | Trees sway, crops show growth stages, birds over water, chimney smoke by day while a hut is in use. |
| D1 | `art-sprite-cache` | Loader for PNG sprite sheets (frames, anchor, scale) beside the code drawing; a missing sheet falls back to the code art. Still opens by double-click. |
| D2 | `art-sprite-pilot` | With a connected generator: the item icons and one worker (walk, chop) made by AI next to the code-drawn ones; chef picks per item which stays. |

Each ticket: before/after day and night pair in the project files, `tests/frontier-render.js` section, perf `--browser` stays at 60 fps at zoom 1.

## AI sprite generator (needs chef to connect one; see DECISIONS when chosen)

- Recommended first: **PixelLab** (hosted MCP `https://api.pixellab.ai/mcp`, API token): isometric tiles, 4 and 8 direction characters, text-to-animation; about 1 to 8 cents a generation.
- Second: **Retro Diffusion** (hosted MCP `https://mcp.retrodiffusion.ai/mcp`, API key): isometric, sprite sheets, tilesets; 3 to 25 cents, prepaid.
- Later, for machines: **Meshy** (local MCP, Pro plan): text or image to 3D model, rendered to sprite sheets the way big factory games pre-render theirs.
- General image tools (Leonardo, Stability) have no sprite, direction or sheet tools; not recommended.
- **Gotcha:** both pixel tools make pixel art, not the flat-shaded diorama we draw. D2 is a side-by-side pilot so chef can choose; a full pixel restyle would be its own decision.
- In cloud threads the key goes in the environment as `PIXELLAB_API_TOKEN` (or `RETRO_DIFFUSION_API_KEY`) with the host allowed; D1 then adds a `.mcp.json` entry that reads it. Never commit a key.
