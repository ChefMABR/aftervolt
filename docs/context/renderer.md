# Renderer: PixiJS in stages (chef chose 2026-11-27)

chef chose "Adopt Pixi in stages" (R1 to R6 below, Canvas stays the fallback). The trial spike (commit `20cdf75`, branch deleted) is kept in project files `pixi-spike/` (`spike/pixi-renderer.js` is the starting point for R2 and R3). Real-GPU numbers: the "Aftervolt Renderer Trial" artifact.

## State (R1 `pixi-seam`, R2 `pixi-ground`, R3 `pixi-objects` and R4 `pixi-belts` done 2026-11-27)

- `vendor/pixi.min.js` (8.23.0) and `vendor/PIXI-LICENSE`. Not a page script: `pixi-renderer.js` (loads after `world.js`) adds it only when the WebGL map is turned on.
- Seam: `world.js` `render()` calls `mapBase()`; `canvasMapBase` copies the terrain layer onto `#map`. The Pixi base draws on `#pixi-map`, a canvas placed exactly under `#map` (same box, same buffer size, `pointer-events: none`); `.renderer-pixi #map` sits above it with a transparent background. `#map` keeps overlays, night, labels and every pointer event.
- R2: the ground is chunk textures. `bakeCell` paints each 12 by 12 chunk with the Canvas path's own art functions into a floor texture and (close up) a props-and-cliffs texture drawn above every floor; `drawGround` sets the world container's transform from the camera and adds the visible cells. Cells rebuild when the map, `groundChunkScale()` (capped at 4) or far view changes; least-recently-shown cells are dropped past 48M pixels; chunk canvases are freed right after the frame that uploads them (texture GC is off per source, so a freed canvas is never needed again). The 2D terrain layer is no longer redrawn while Pixi is on. Mean difference to Canvas 0.01. Known: a bake happens in the frame a chunk first shows (p95 12 ms headless on huge maps); R3 may spread bakes over frames.
- Choice: `?renderer=pixi|canvas` wins, then the View switch "WebGL map (trial)" (localStorage `aftervolt-renderer`). No WebGL, a failed start or a lost context: Canvas, switch disabled with a note.
- Test `tests/renderer-pixi.js`: choice and wiring in Node, then a headless Chromium smoke over file:// (base matches the terrain layer, `#map` keeps the pointer, switch and reload, no-WebGL fallback). Skips the browser part without Playwright.
- Measured 2026-11-27, headless render() JS ms, median Canvas to Pixi: standard pan 12.6 to 1.1, standard zoom 0.4 17.2 to 0.6, huge zoom 0.3 13.0 to 0.9, huge zoom 0.18 10.1 to 1.5, still huge 1.1 to 0.6. GPU raster is not measured here (SwiftShader).
- R3: objects are sprites in this order: `floors`, `props`, `shadows`, `belts`, `objects`. `frontierObjectList()` (frontier-art.js, split out of `drawFrontierObjects`) gives the sorted entries; each carries `key`, `live` and (for trees and stockpiles) `watch`. A record per key holds a sprite whose texture is the entry's own `paint()` (box = bounds plus margin), rebaked when `entrySig` changes: `still` (trees, stockpiles, camp marker) when `JSON(watch)` changes, checked each sim tick; `state` (buildings, farm, post, stakes, belt head) at 4 steps a second of sim time; `anim` (shelters, machines, generator, workshop, campfire: smoke and flicker follow `colony.time`) at 8 steps a second; steps are shifted per key so bakes spread over frames. Workers: `workerLook` bakes `drawWorker(ghost, active, { stride })` per colour, facing, one of 9 stride steps, cargo and active ring (500-entry cache). Shadows: one parallelogram texture per footprint size, sprites under one `AlphaFilter` so overlaps do not double up, alpha follows `shadowAlpha()`. Fuel belt: rails and rollers (`drawFuelLegBelt(leg, from, to, false, false)`, no cargo) baked in 8-tile segments in the flat `belts` layer, only those on screen, repainted only when the belt's power or roller colour changes; the head (inserter) is an ordinary structure. Draw order is `groundDrawOrder(list, workers)`, same as Canvas. Campfire bubbles stay 2D (`mapObjects = drawBubbles`).
- Bake budget (R2 follow-up): a frame starts new bakes only while under `BAKE_BUDGET_MS` (6), the first is always allowed. Visible ground chunks that are missing go first, then stale ones (scale or far view changed: the old texture keeps showing), then one chunk of a ring just off screen when nothing else baked. Structures: missing before stale. `state.ground.pending` and `state.things.pending` count what waits; a render with pending work schedules one more `requestAnimationFrame` render, so a paused game still finishes. A jump to a never-seen area shows holes for a few frames.
- R4: belt items slide in both renderers. `beltItemPoints(leg, drains)` (`belt-art.js`, loaded after `stockpile-art.js`) places each item `beltWork / LEG_BELT_TICKS` of the way to its next tile when it will move on the next step (slot ahead empty or moving; the last slot moves only while the generator takes fuel, `fuelLegDrains()`), else on its tile; on tiles under reduced motion. Canvas batches the faces as before; Pixi pools sprites of one baked item texture (`beltItemLook`, per chunk scale) in the `items` layer, placed every frame, culled to the view. Rollers do not turn yet and the inserter arm still bakes at 4 steps a second. Measured 2026-11-27, headless render() ms, sim stepping 2 ticks a frame, median / p95, R3 to R4 Pixi: 2,700 items all on screen (zoom 0.55) 9.2 / 15.6 to 6.4 / 14.6 (Canvas 9.6 / 12.1), zoom 1 pan 2.0 / 10.8 to 2.3 / 10.3, standard pan 0.5 / 1.0 to 0.6 / 1.2.
- R4 underlay: `world.js` `canvasMapUnderlay(worker)` (closed tiles, `drawMapUnderlay`) is the `mapUnderlay` seam. Under Pixi it is drawn into a screen-sized 2D layer uploaded as a sprite between `world` (floors, props) and `upper` (shadows, belts, items, objects; same transform), only on frames where `mapUnderlayShows()` is true and its inputs changed (camera, layers, hover, closed tiles, each pole's status and fault, the tick and selected worker while Routes is on), so the grid, routes and supply squares sit under the sprites as on Canvas. The selected worker's route line (changes every step, so uploading it would cost about 2 ms a frame), water glints, the build ghost and the power overlay stay on `#map` above.
- Known: structures whose paint reads state outside their entry (power reading, operator jobs) rely on the `state` and `anim` steps, so a change shows within 125 to 250 ms.
- Measured 2026-11-27, headless render() JS ms with the sim stepping twice a frame (worst case), Canvas to Pixi, median / p95: standard pan 15.4 / 24 to 4.3 / 6.4, zoom 0.4 pan 20.5 / 34.8 to 4.4 / 6.4, huge zoom 0.3 pan 18.6 / 33.9 to 2.8 / 8.5, belt of 2,700 items pan 12.9 / 21.4 to 3.0 / 5.7, still scene 3.3 to 4.1 (rebakes, sim stepping 2 ticks a frame; with the sim paused it bakes nothing). Parity with Canvas on v8 197 at zoom 1 (sim paused): mean difference 0.1; zoom 0.4 0.35, zoom 2 0.4.
- Next: R5 `pixi-night` (light map with blend modes), then R6. Belt follow-ups left for Look 2: turning rollers, the inserter arm swinging item by item, item icons on the belt (A1 left the belt as blocks).

## Spike and measuring

The spike (2026-11-27) proved the approach: panning 3 to 9 times cheaper because Pixi only moves sprites. Headless Chromium here has no GPU (WebGL on SwiftShader), so raster numbers say nothing; **the real-GPU run in the artifact is the number to trust**, and perf checks here time the JS side only.

## Constraints found

- **Double-click still works**: `pixi.min.js` (UMD, 912 KB, 256 KB gzip, MIT) is one vendored script tag, no build step.
- **file:// blocks PNG files in WebGL** (checked: `SecurityError`, and `Assets.load` fails to fetch). Code-drawn textures work, and so do images from `data:` URIs. So the D1 sprite sheets must ship as `data:` URIs inside `.js` files until a build step or local server exists. Canvas 2D can draw file:// PNGs, so this rule is Pixi-only.
- Art functions stay "paint into a 2D context", so `tests/frontier-render.js` (recording canvas) keeps working. Pixi code itself needs a Playwright check.
- WebGL, not WebGPU (headless has no WebGPU). Fall back to Canvas when WebGL is missing.
- Texture memory doubles while chunk canvases are kept after upload; drop them once uploaded.

## Tickets

Before Look 2 A2 and B2 to B5, which turn art into frames (what Pixi draws cheaply). The win is headroom: thousands of moving sprites, particles, light-map nights, shaders.

| # | Ticket | What changes |
| --- | --- | --- |
| R1 (done) | `pixi-seam` | Vendor `pixi.min.js` and its licence; renderer seam in `world.js`; Pixi behind the View panel and `?renderer=pixi`; 2D overlay canvas on top; Playwright smoke test; AGENTS.md rule for one vendored library |
| R2 (done) | `pixi-ground` | Ground and prop chunks as textures, canvases freed after upload, memory cap, no seams at far zoom |
| R3 (done) | `pixi-objects` | Structures rebaked on a state signature, worker frame cache, shadows, depth order from `groundDrawOrder`; animated parts pick their frame texture with `animFrame` from `anim-clock.js` (B1, renderer-free) |
| R4 (done) | `pixi-belts` | Pooled belt and item sprites sliding between ticks (takes over Look 2 B4); underlay under the sprites |
| R5 | `pixi-night` | Night as a light map with blend modes: lamp pools, machine and furnace glow |
| R6 | `pixi-default` | Pixi becomes the default after chef's GPU run and parity screenshots; Canvas stays for no-WebGL and tests |

Then Look 2 continues on Pixi: A2, B3, A3, B2 as frame sets; C1 effects as a particle container; C2 water shimmer as a shader; D1 sheets as `data:` URI files.

## Risks

- Two renderers until R6: keep every art function renderer-free (paints a 2D context); Pixi only composites.
- Blurry textures between zoom steps: bake at the quantised `groundChunkScale()` and rebake on a step change.

## GSAP and Howler.js

- **GSAP** (UI): HUD counters ticking, panel and alert slide-ins, the tour, the P1 build menu, a camera fly-to on Locate. Vendored UMD file, works on file://; respect reduced motion with `gsap.matchMedia`. Game animation stays on our own clock tied to sim ticks (pauses with the sim). Slot: P1 `hud-resource-bar`.
- **Howler.js** (sound): `sound.js` synthesises everything with Web Audio and has no files, so Howler only pays off once recorded sounds arrive (machine loops, footsteps, spatial pan by camera position). On file:// it must use `html5: true` (fetch-decoding fails there). Slot: M7 Polish, or the first ticket with audio files.
