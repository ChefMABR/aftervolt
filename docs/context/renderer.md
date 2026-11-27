# Renderer: PixiJS in stages (chef chose 2026-11-27)

chef chose "Adopt Pixi in stages" (R1 to R6 below, Canvas stays the fallback). The trial spike (commit `20cdf75`, branch deleted) is kept in project files `pixi-spike/` (`spike/pixi-renderer.js` is the starting point for R2 and R3). Real-GPU numbers: the "Aftervolt Renderer Trial" artifact.

## State (R1 `pixi-seam`, R2 `pixi-ground` and R3 `pixi-objects` done 2026-11-27)

- `vendor/pixi.min.js` (8.23.0) and `vendor/PIXI-LICENSE`. Not a page script: `pixi-renderer.js` (loads after `world.js`) adds it only when the WebGL map is turned on.
- Seam: `world.js` `render()` calls `mapBase()`; `canvasMapBase` copies the terrain layer onto `#map`. The Pixi base draws on `#pixi-map`, a canvas placed exactly under `#map` (same box, same buffer size, `pointer-events: none`); `.renderer-pixi #map` sits above it with a transparent background. `#map` keeps overlays, night, labels and every pointer event.
- R2: the ground is chunk textures. `bakeCell` paints each 12 by 12 chunk with the Canvas path's own art functions into a floor texture and (close up) a props-and-cliffs texture drawn above every floor; `drawGround` sets the world container's transform from the camera and adds the visible cells. Cells rebuild when the map, `groundChunkScale()` (capped at 4) or far view changes; least-recently-shown cells are dropped past 48M pixels; chunk canvases are freed right after the frame that uploads them (texture GC is off per source, so a freed canvas is never needed again). The 2D terrain layer is no longer redrawn while Pixi is on. Mean difference to Canvas 0.01. Known: a bake happens in the frame a chunk first shows (p95 12 ms headless on huge maps); R3 may spread bakes over frames.
- Choice: `?renderer=pixi|canvas` wins, then the View switch "WebGL map (trial)" (localStorage `aftervolt-renderer`). No WebGL, a failed start or a lost context: Canvas, switch disabled with a note.
- Test `tests/renderer-pixi.js`: choice and wiring in Node, then a headless Chromium smoke over file:// (base matches the terrain layer, `#map` keeps the pointer, switch and reload, no-WebGL fallback). Skips the browser part without Playwright.
- Measured 2026-11-27, headless render() JS ms, median Canvas to Pixi: standard pan 12.6 to 1.1, standard zoom 0.4 17.2 to 0.6, huge zoom 0.3 13.0 to 0.9, huge zoom 0.18 10.1 to 1.5, still huge 1.1 to 0.6. GPU raster is not measured here (SwiftShader).
- R3: objects are sprites in this order: `floors`, `props`, `shadows`, `belts`, `objects`. `frontierObjectList()` (frontier-art.js, split out of `drawFrontierObjects`) gives the sorted entries; each carries `key`, `live` and (for trees and stockpiles) `watch`. A record per key holds a sprite whose texture is the entry's own `paint()` (box = bounds plus margin), rebaked when `entrySig` changes: `still` (trees, stockpiles, camp marker) when `JSON(watch)` changes, checked each sim tick; `state` (buildings, farm, post, stakes, belt head) at 4 steps a second of sim time; `anim` (shelters, machines, generator, workshop, campfire: smoke and flicker follow `colony.time`) at 8 steps a second; steps are shifted per key so bakes spread over frames. Workers: `workerLook` bakes `drawWorker(ghost, active, { stride })` per colour, facing, one of 9 stride steps, cargo and active ring (500-entry cache). Shadows: one parallelogram texture per footprint size, sprites under one `AlphaFilter` so overlaps do not double up, alpha follows `shadowAlpha()`. Fuel belt: `drawFuelLegBelt(leg, from, to, false)` baked in 8-tile segments in the flat `belts` layer, only those on screen, repainted when their slots or the belt's power change; the head (inserter) is an ordinary structure. Draw order is `groundDrawOrder(list, workers)`, same as Canvas. Campfire bubbles stay 2D (`mapObjects = drawBubbles`).
- Bake budget (R2 follow-up): a frame starts new bakes only while under `BAKE_BUDGET_MS` (6), the first is always allowed. Visible ground chunks that are missing go first, then stale ones (scale or far view changed: the old texture keeps showing), then one chunk of a ring just off screen when nothing else baked. Structures: missing before stale. `state.ground.pending` and `state.things.pending` count what waits; a render with pending work schedules one more `requestAnimationFrame` render, so a paused game still finishes. A jump to a never-seen area shows holes for a few frames.
- Known: under Pixi the map underlay (grid, routes, supply squares, closed-tile marks, the selected worker's route line) draws on `#map` above the sprites, not under them. Structures whose paint reads state outside their entry (power reading, operator jobs) rely on the `state` and `anim` steps, so a change shows within 125 to 250 ms.
- Measured 2026-11-27, headless render() JS ms with the sim stepping twice a frame (worst case), Canvas to Pixi, median / p95: standard pan 15.4 / 24 to 4.3 / 6.4, zoom 0.4 pan 20.5 / 34.8 to 4.4 / 6.4, huge zoom 0.3 pan 18.6 / 33.9 to 2.8 / 8.5, belt of 2,700 items pan 12.9 / 21.4 to 3.0 / 5.7, still scene 3.3 to 4.1 (rebakes, sim stepping 2 ticks a frame; with the sim paused it bakes nothing). Parity with Canvas on v8 197 at zoom 1 (sim paused): mean difference 0.1; zoom 0.4 0.35, zoom 2 0.4.
- Frame cache (Look 2 B3, 2026-11-27): an object entry with a `look()` (machines, generator, workshop, bench; `machine-art.js`) is signed by `base§look()` instead of by time, and its record keeps up to `FRAME_CACHE_MAX` (16) baked looks; a look seen before swaps its texture in without a bake (`things.reuses`). A new base (zoom step, far view) drops the older looks. A running machine bakes its 8-frame loop once, then only swaps (`tests/renderer-pixi.js`). New animated art should follow: whole frames from `animFrame`, and a `look()` that names everything its paint reads.
- Next: R4 `pixi-belts` (sliding item sprites replace the baked belt segments), then R5 night.

## What the spike did

Baked the existing code-drawn art into textures (ground chunks as-is, props and cliffs per chunk, each structure's `paint()`, workers per colour, facing, stride and cargo; belt items slide between slots), captured from `groundDrawOrder`, with the 2D `#map` on top for overlays, night and labels. About 300 lines; missing shadows, route line and under-layer.

## Measurements (headless Chromium here: no GPU, WebGL runs on SwiftShader on the CPU)

Spike JS time per frame (median ms, Canvas → Pixi): v8 Standard panning 14.7 → 4.1, zoom 0.4 panning 20.5 → 2.2, Huge zoom 0.3 panning 13.4 → 1.7; still scene 2.5 → 4.4 and belt stress 8.9 → 11.1 (spike rebuilt its list every frame).

- Panning gets 3 to 9 times cheaper: Canvas redraws the whole terrain layer whenever the camera moves; Pixi only moves sprites.
- The still scene and the belt stress are slower in the spike because it rebuilds its display list every frame and rebakes structures on a timer. A real renderer keeps sprites and rebakes only on a state change.
- Raster time on SwiftShader (Pixi 80 ms a frame at 2x) and the moving-sprites test (Canvas 2x faster) are CPU numbers and say nothing about a GPU. **The real-GPU run in the artifact is the number to trust**; CI perf gates must time the JS side only.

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
| R4 | `pixi-belts` | Pooled belt and item sprites sliding between ticks (takes over Look 2 B4) |
| R5 | `pixi-night` | Night as a light map with blend modes: lamp pools, machine and furnace glow |
| R6 | `pixi-default` | Pixi becomes the default after chef's GPU run and parity screenshots; Canvas stays for no-WebGL and tests |

Then Look 2 continues on Pixi: A2, B3, A3, B2 as frame sets; C1 effects as a particle container; C2 water shimmer as a shader; D1 sheets as `data:` URI files.

## Risks

- Two renderers until R6: keep every art function renderer-free (paints a 2D context); Pixi only composites.
- Blurry textures between zoom steps: bake at the quantised `groundChunkScale()` and rebake on a step change.

## GSAP and Howler.js

- **GSAP** (UI): HUD counters ticking, panel and alert slide-ins, the tour, the P1 build menu, a camera fly-to on Locate. Vendored UMD file, works on file://; respect reduced motion with `gsap.matchMedia`. Game animation stays on our own clock tied to sim ticks (pauses with the sim). Slot: P1 `hud-resource-bar`.
- **Howler.js** (sound): `sound.js` synthesises everything with Web Audio and has no files, so Howler only pays off once recorded sounds arrive (machine loops, footsteps, spatial pan by camera position). On file:// it must use `html5: true` (fetch-decoding fails there). Slot: M7 Polish, or the first ticket with audio files.
