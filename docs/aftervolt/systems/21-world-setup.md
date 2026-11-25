# 21 New colony, restart, and map settings

**Plan alongside M0.3. Build the session controls after its diagnostics land.** Reuse the save/restore kernel and keep the offline Windows launch.

## Session controls

- **Restart colony** recreates the initial scenario with the current seed, generator version, and settings. Show the configuration and ask for confirmation before replacing live progress. Offer save export and cancel.
- **New colony** opens setup with a seed field, a reroll button, and the last-used configuration as a starting point. Display and copy the active seed and settings from the observer. Keep the running colony until the user confirms and the candidate world validates.
- **Load colony** restores the saved world, tick, and settings. Save files preserve the active configuration and generator version. Include them in diagnostics and replay reports.

During the authored-map phase, label Relay Nine as fixed terrain. Show only seed effects actually implemented. Reuse the world setup screen for generated districts when M4 lands.

## Generated-map controls

### M3A.4.1 — Playable Frontier map settings and session controls

Ship this before charcoal and smelting. Keep the current fixed Frontier as a replay and save-compatibility option, and offer a roomier generated Frontier for new colonies. Start with map size, seed, wood abundance and stone abundance. Use actual dimensions for size and actual deposit yields for abundance. Define richness separately from node count if frequency is added. Show a preview with dimensions, accessible wood and stone totals, water, starting camp, and node positions. Include units and actual generated totals so settings can be verified. Save normalized settings and the generator version. Restart recreates exactly the active starting layout. Reroll changes the generated layout without changing the other settings.

Generate reachable starter and reserve wood and stone clusters, clay, ore, berries and wild seed. Preserve access to water, a farm site, and build space for the stockpile, bench, charcoal pit, furnace and workshop. Budget finite deposits against the full manual-workshop bill of materials, including two stockpiles and wood used as fuel. Keep the recommended default comfortably above that floor. Validate low settings and show any adjustments or actionable errors. Use per-map dimensions, nodes, and placement candidates for pathing, rendering and save validation. Preserve existing fixed Frontier and Relay Nine saves and fixtures.

Group session actions by intent. Keep New Colony and Restart distinct, with Load and Export available from the same panel. New Colony owns scenario selection and preview. Restart opens a short confirmation showing the active scenario and seed. Cancel or Escape preserves the running state and prior pause state. Keep previews and draft inputs separate from the live colony until confirmation. Make controls keyboard usable and check the full dialog at narrow width in a real browser.

Verify same-settings replay and restart, different-seed layouts, measured changes to dimensions and wood and stone totals, and launch matching preview. Run several seeds through starter construction and demonstrate accessible reserves for the remaining manual tier. Verify JSON round-trip, old-save migration, export before replacement, and cancel while running and paused.

### M3A.4.2 — Map-first New Colony

Replace the starting-scenario selector with one New Colony flow for a generated Frontier world. Open directly to seed, reroll, map size, and resource abundance sliders with numeric values and a live preview. Include wood, stone, clay, ore, and forage. Keep existing scenarios usable through their saved worlds and internal fixtures. Preserve restart of the active world and load compatibility for old configurations.

Make the seed change the playable geography at the same map size. Vary the water body's position and shape, the camp and accessible shore, and the distribution of nearby resources and reserve clusters. Require variation in shoreline orientation or layout across representative seeds. Recompute farm sites and buildable footprints from the generated terrain rather than relying on the old shore alignment. Give geography variants visible logistical tradeoffs. Use a distinct generator version and preserve the previous version for existing saves. Keep art variation independent from gameplay generation.

Slider values control real total supply by resource, within documented bounds. Show actual reachable yields and any unmet starter-tier requirements. Test minimum, middle and maximum settings at the same seed. Keep preview and launch on the same generated result. Verify several same-size seeds with side-by-side captured previews and compare water masks, camp positions, node coordinates and routes. Confirm that a generated crew can still start gathering, build and farm on materially different layouts. Verify keyboard interaction and preview readability at normal and narrow widths.

Start M4 with presets and a small set of custom controls for district size, water coverage, terrain mix, deposit richness, and resource spacing. Distinguish deposit richness from frequency. Preview land, canals, crossings, key resource clusters and the starter area. Debounce generation when inputs change and discard stale previews. Starting a colony must use the configuration and generator version shown in the preview. Add advanced sliders, biome weights, and shareable settings codes only as the generator supports meaningful differences.

Validate candidate maps using [biome generation](16-biomes.md). Preserve access to food, salvage, core construction space and advertised crossings. Show when extreme settings require repair or return an invalid layout. Keep the seed and full normalized settings together for reproducibility.

**Accept when** restarting reproduces the initial state with the same configuration, cancelling preserves progress, and saved colonies restore their original settings. In M4, verify that different seeds produce different valid layouts, changing a setting measurably affects its stated feature, and the preview matches the launched world.
