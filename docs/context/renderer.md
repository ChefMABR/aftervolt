# Renderer: PixiJS (adopted in stages by chef 2026-11-27)

chef agreed to trial PixiJS (WebGL) for busy, animated big-factory-game scenes. The spike is not in main: its code (`pixi-spike.html`, `spike/`, from commit `20cdf75`, whose branch was deleted) is in the project files under `pixi-spike/`, with a README. R1 starts from `spike/pixi-renderer.js`. Try it on a real GPU: the "Aftervolt Renderer Trial" artifact (renderer toggle in the header, "Run benchmark" panel, "Copy results").

## What the spike does

- Renders the real map with PixiJS 8 by **baking the existing code-drawn art into textures**: ground chunks (`groundChunk` canvases) upload as-is; props and cliffs bake per chunk; each structure's `paint()` bakes into a texture; workers bake per colour, facing, stride frame and cargo; belt tiles and charcoal are sprites that slide between slots.
- Same draw list and order: it captures `drawFrontierObjects`' entries from `groundDrawOrder` instead of drawing them. The 2D `#map` canvas stays on top, transparent, for overlays, night and labels. Hit testing is unchanged.
- About 300 lines of glue. Screenshots match the Canvas renderer (missing: shadows, route line, under-layer).

## Measurements (headless Chromium here: no GPU, WebGL runs on SwiftShader on the CPU)

JS time per frame, median ms (Canvas → Pixi). The JS side is what a real GPU does not change:

| Scene | Canvas | Pixi |
| --- | --- | --- |
| v8 Standard, tick 60k, zoom 1, still | 2.5 | 4.4 |
| Same, panning | 14.7 | 4.1 |
| Same, zoom 0.4, panning | 20.5 | 2.2 |
| v8 Huge, zoom 0.3, panning | 13.4 | 1.7 |
| v8 Huge, zoom 0.18, panning | 8.4 | 2.7 |
| Belt stress, 2,700 items, zoom 0.55 | 8.9 | 11.1 |

- Panning gets 3 to 9 times cheaper: Canvas redraws the whole terrain layer whenever the camera moves; Pixi only moves sprites.
- The still scene and the belt stress are slower in the spike because it rebuilds its display list every frame and rebakes structures on a timer. A real renderer keeps sprites and rebakes only on a state change.
- Raster time on SwiftShader (Pixi 80 ms a frame at 2x) and the moving-sprites test (Canvas 2x faster) are CPU numbers and say nothing about a GPU. **The real-GPU run in the artifact is the number to trust**; CI perf gates must time the JS side only.

## Constraints found

- **Double-click still works**: `pixi.min.js` (UMD, 912 KB, 256 KB gzip, MIT) is one vendored script tag, no build step.
- **file:// blocks PNG files in WebGL** (checked: `SecurityError`, and `Assets.load` fails to fetch). Code-drawn textures work, and so do images from `data:` URIs. So the D1 sprite sheets must ship as `data:` URIs inside `.js` files until a build step or local server exists. Canvas 2D can draw file:// PNGs, so this rule is Pixi-only.
- Art functions stay "paint into a 2D context", so `tests/frontier-render.js` (recording canvas) keeps working. Pixi code itself needs a Playwright check.
- WebGL, not WebGPU (headless has no WebGPU). Fall back to Canvas when WebGL is missing.
- Texture memory doubles while chunk canvases are kept after upload; drop them once uploaded.

## Recommendation

Adopt PixiJS in stages, Canvas staying the fallback, so each step can stop. Do it **before** Look 2 A2 and B2 to B5, because those tickets turn the art into frames anyway, and frames are what Pixi draws cheaply. The win is the headroom Look 2 needs: thousands of moving items and workers, particles, light-map nights, water and glow shaders. Canvas 2D has no sprite batching, blend-mode light maps or shaders, so each of these costs more per frame there.

| # | Ticket | What changes |
| --- | --- | --- |
| R1 | `pixi-seam` | Vendor `pixi.min.js` and its licence; renderer seam in `world.js`; Pixi behind the View panel and `?renderer=pixi`; 2D overlay canvas on top; Playwright smoke test; AGENTS.md rule for one vendored library |
| R2 | `pixi-ground` | Ground and prop chunks as textures, canvases freed after upload, memory cap, no seams at far zoom |
| R3 | `pixi-objects` | Structures rebaked on a state signature, worker frame cache, shadows, depth order from `groundDrawOrder`; animated parts pick their frame texture with `animFrame` from `anim-clock.js` (B1, renderer-free) |
| R4 | `pixi-belts` | Pooled belt and item sprites sliding between ticks (takes over Look 2 B4) |
| R5 | `pixi-night` | Night as a light map with blend modes: lamp pools, machine and furnace glow |
| R6 | `pixi-default` | Pixi becomes the default after chef's GPU run and parity screenshots; Canvas stays for no-WebGL and tests |

Then Look 2 continues on Pixi: A2, B3, A3, B2 as frame sets; C1 effects as a particle container; C2 water shimmer as a shader; D1 sheets as `data:` URI files.

## Risks

- Two renderers until R6: keep every art function renderer-free (paints a 2D context); Pixi only composites.
- Blurry textures between zoom steps: bake at the quantised `groundChunkScale()` and rebake on a step change.
- The 2026-11-25 decision "Stay on plain JS and Canvas" changes; adopting Pixi needs chef's yes in DECISIONS.md.

## GSAP and Howler.js

- **GSAP** (UI): HUD counters ticking, panel and alert slide-ins, the tour, the P1 build menu, a camera fly-to on Locate. Vendored UMD file, works on file://; respect reduced motion with `gsap.matchMedia`. Game animation stays on our own clock tied to sim ticks (pauses with the sim). Slot: P1 `hud-resource-bar`.
- **Howler.js** (sound): `sound.js` synthesises everything with Web Audio and has no files, so Howler only pays off once recorded sounds arrive (machine loops, footsteps, spatial pan by camera position). On file:// it must use `html5: true` (fetch-decoding fails there). Slot: M7 Polish, or the first ticket with audio files.
