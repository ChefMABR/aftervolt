# 02 World, terrain, and navigation

**Start in M1. Depends on 01.** Keep the original isometric projection in world.js. Move terrain and pathing decisions into simulation state so visuals, placement, movement and hauling agree on coordinates.

Use integer tiles with terrain type, elevation layer, occupancy, traversal cost, work access and zoning tags. Buildings declare their footprint, orientation, loading ports and walkable interaction tiles. Water, solid structures and unsupported gaps are blocked. Canals can later gain bridge crossings. Keep map seed and edits in saves.

Route agents to valid interaction tiles using weighted A* or equivalent. Travel estimates feed job selection. Cache by navigation revision and invalidate affected paths when terrain changes. For the starter district allow agents to share walkable tiles. Add traffic capacity only when congestion is a deliberate gameplay decision. On an invalid path, pause at a valid tile, replan, and release claims on bounded timeout. Prevent placement from trapping a worker or cutting mandatory access without a viable fallback.

Build adjacent map sections as bounded, inspectable expansions. Use the [biome and generation contract](16-biomes.md) for resource placement, shared borders, and seed validation. Add new district state through a construction milestone, with a reachable entry route and named economic or survival benefit.

**Accept when** workers route around a blocking tile, reach the correct loading port, recover from changed terrain, and the map highlights why an inaccessible job cannot proceed.

## M1.1 — Building boundaries and station access

Replace direct movement toward building centers with routes to walkable interaction tiles outside solid footprints. Define the existing Relay Nine footprints and entrances from the same tile data used by rendering. Mark canal water and solid structures as blocked and designated crossings as walkable. Keep projected artwork overhang and depth sorting separate from ground collision.

Use four-way tile routes initially, with actor movement between tile centers. Validate worker spawn tiles, route endpoints and arrival before starting work. If a station is unreachable, keep the worker on reachable ground, expose the reason, and release any claim through the job lifecycle. For legacy saves with workers inside a newly blocked footprint, move them deterministically to a nearby reachable tile and revalidate active jobs without charging inputs twice.

Verify a building between a worker and its destination forces a detour, a worker uses an entrance without stepping onto any blocked tile, and a closed route stops the job without teleporting or losing materials. Check this in the headless scenario and visually in the isometric view.

