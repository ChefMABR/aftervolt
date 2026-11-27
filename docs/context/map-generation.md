# Map generation

- **Files:** `frontier/map.js` (v1–v6, frozen), `frontier/terrain.js` (v7), `frontier/preview.js` (New Colony preview), ground art in `frontier-art.js`.
- **Frozen rule:** a save rebuilds its map from the seed and `generatorVersion`, so v1–v6 must never change. `tests/frontier-terrain.js` holds fingerprints (v5 197, v6 197, v6 4242).
- **Why v7 exists:** v5 and v6 put patch centres on one 8-tile grid and grew every patch by the same flood, so maps showed visible patterns. v7 uses warped gradient noise for biomes, rank-equalised biome shares, Poisson-disk patch centres and irregular patch shapes. No trig or `Math.random`, so every engine builds the same map.
- **Default:** page and `new Colony()` open on v7 seed 197 (since 2026-11-25). Old saves keep their own version.
- **Ground art** (display only, no rules or saves): hashed tone variation, softened biome edges, scattered props.
- **Gotchas:** on v7 197 the fuel belt is never built (`logistics.skipped`), so the perf benchmark uses v5 197. Suites that measure v5 197 pass an explicit configuration.
- **Tests:** `frontier-terrain` (~7 s), `frontier-biomes`, `frontier-patches`.

## Map generator v8 plan (approved by chef 2026-11-26)

chef wants a generator that plays like the big factory games' worlds (2026-11-26). We design our own from general techniques; no code, data, art or text is taken from any other game.

- **Goal:** big seeded worlds where what you need is near camp in small amounts and richer further out, so the crew must expand, scout and haul (long, grindy progression; see DECISIONS.md).
- **Approach:** three noise fields (elevation, moisture, temperature) choose the biome per tile; water is low elevation under a coverage slider; cliffs follow elevation contours with gaps; a guaranteed starting area; patch count and richness rise with distance from camp; patch shapes come from a noise mask, not a flood.
- **Frozen rule holds:** v8 is a new `generatorVersion`. v1 to v7 do not change; v7 197 stays the default until the gate ticket.
- **Player controls (New Colony):** presets (Standard, Rich start, Sparse and long, Islands), per-resource frequency, size and richness (kept from v7), water coverage and lake size, trees, cliffs, starting area size, terrain roughness, a map code to copy or paste settings plus seed, and a live whole-map preview.

| # | Ticket | What it does |
| --- | --- | --- |
| 1 | `mapgen-settings` (done 2026-11-27) | One validated settings object (seed, size, terrain, water, cliffs, start, per-resource sliders), presets, map code, stored in the configuration. No new terrain |
| 2 | `mapgen-v8-climate` (done 2026-11-27) | v8 elevation, moisture and temperature fields; biomes from climate (adds dry sand and marsh); water coverage and lake size. Fingerprint test |
| 3 | `mapgen-v8-resources` (done 2026-11-27) | Starting area guarantees every starter item in reach; outer patches grow in count and richness with distance; ruins and clay placed by distance; noise-mask patch shapes |
| 4 | `mapgen-v8-cliffs-rivers` | Cliffs (impassable, with gaps) and rivers from high ground to lakes; routing and camp-reach tests. Crossings come in I2 |
| 5 | `mapgen-setup-ui` | New Colony dialog: preset picker, grouped sliders, live preview with resource overlay and camp marker, map code box. Display only |
| 6 | `mapgen-large-maps` | Large (128 x 88) and Huge (192 x 132) sizes; measure routing, drawing and save size; cache ground drawing by chunk; budget like the M4 perf check |
| 7 | `mapgen-gate` | 20 seeds per preset all build a valid camp, the crew reaches the workshop on each, richness rises with distance, perf in budget; then v8 becomes the New Colony default |

- **Ticket 1 built:** `frontier/mapsettings.js` (`mapgenSettings`, `mapgenPreset`, `mapCode`, `parseMapCode`, `MAPGEN_SLIDERS`, `MAPGEN_PRESETS`). Settings are integers, validated with plain error messages, and saved as optional `configuration.mapSettings` (only when given; a v7 map ignores them). Map code is `AV8-<base36 fields>-<check>`. Sizes are still compact, standard, expansive; ticket 6 adds large and huge. Ticket 2 reads these settings. Test: `tests/frontier-mapsettings.js`.
- **Ticket 2 built:** `frontier/climate.js`. `generatorVersion: 8` reads `configuration.mapSettings` (defaults if absent; the configuration's seed and size win). Fields are noise-ranked 0..1: elevation (broad basins stretched by lake size, finer ridges by roughness), moisture (plus a damp margin up to 6 tiles from water), temperature (cooler north and uphill). Water is the lowest `water`% of elevation, so coverage holds within a few points. Biomes: water, foundry (ruin noise), dry (sand if warm, else brine), marsh (very wet, low, not hot), silt (wet or shore), timber. `sand` and `marsh` hold no resources and cannot be cleared yet. Camp, sites and starter pockets are v7's layout code via a biome hook (`generateTerrainFrontier(configuration, climate)`), so the start is still guaranteed and v7 stays byte-identical. Not read yet: `trees`, `cliffs`, `start` (tickets 3 and 4). Test: `tests/frontier-climate.js` (fingerprints v8 197 and 4242, v7 pins).
- **Ticket 3 built:** v8 passes `rules` ({ start, trees }) into `terrain.js` (`generateTerrainFrontier(configuration, climate, rules)`); v7 passes none and stays byte-identical. Starting area: camps are picked where water and timber, brine and ruin ground all lie within `start` tiles, and every starter pocket sits inside `start` (silt within `start + 3`), so the floors hold for every preset and size. Patches beyond it: at most 30% of a resource's patches lie within `2 x start`; richness is `0.7 + (distance - start) / 10` (capped at +5) times a small random or ruin-noise factor, so far ore, stone and wood are several times a starter node; patches also gain sites with distance. Shape: `terrainMaskGrow` takes the best-scoring edge tile of a noise mask minus a pull to the centre (no random calls), so no two patches are the same blob. Patch count is `area / 700 x frequency` (v7: 1300). `trees` scales Wood patch count and width (square root); `start` is the radius above. Fingerprints for v8 197 and 4242 changed. Test: `tests/frontier-resources.js` (84 maps across presets and sizes).
- **Later, only if ticket 6 shows room:** endless maps generated chunk by chunk as scouts explore (after M6 fog and I2 vehicles). Ask chef first.
- **Placement:** a lane beside M5.7 and M5.8, one ticket at a time, finished before M6 (fog, scouts and the second biome build on it).
