# Map generation

- **Files:** `frontier/map.js` (v1–v6, frozen), `frontier/terrain.js` (v7), `frontier/preview.js` (New Colony preview), ground art in `frontier-art.js`.
- **Frozen rule:** a save rebuilds its map from the seed and `generatorVersion`, so v1–v6 must never change. `tests/frontier-terrain.js` holds fingerprints (v5 197, v6 197, v6 4242).
- **Why v7 exists:** v5 and v6 put patch centres on one 8-tile grid and grew every patch by the same flood, so maps showed visible patterns. v7 uses warped gradient noise for biomes, rank-equalised biome shares, Poisson-disk patch centres and irregular patch shapes. No trig or `Math.random`, so every engine builds the same map.
- **Default:** page and `new Colony()` open on v7 seed 197 (since 2026-11-25). Old saves keep their own version.
- **Ground art** (display only, no rules or saves): hashed tone variation, softened biome edges, scattered props.
- **Gotchas:** on v7 197 the fuel belt is never built (`logistics.skipped`), so the perf benchmark uses v5 197. Suites that measure v5 197 pass an explicit configuration.
- **Tests:** `frontier-terrain` (~7 s), `frontier-biomes`, `frontier-patches`.
