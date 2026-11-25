# 16 Biomes and procedural world generation

**Start in M1 with authored Relay Nine. Generate the neighboring districts in M4–M6.** A biome is a registry entry that links terrain rules, resource availability and an art kit. The engine owns traversability and supply. The renderer derives visuals from the generated tile and feature data.

| Proposed biome | Terrain and industrial tradeoffs | Art kit |
| --- | --- | --- |
| Relay Nine canalworks | Buildable concrete, hard canal edges, bridge crossings and salvage sites | Wet asphalt, masonry embankments, animated water, mooring posts and warm work lamps |
| Silt gardens | Mud slows walking, raised pads support machines, water access favors growing and filtration | Reeds, silt banks, shallow water, greenhouse details and muted green reflections |
| Foundry ruins | Rubble blocks access until cleared, reclaimable stock is valuable and finite, usable foundations are patchy | Cracked slabs, bent steel, brick debris, oxidized surfaces and abandoned machinery |
| Brine flats | Brine supports chemical processing, usable ground is interrupted by channels and mineral crust | Salt crust, dark pools, rusted pipes, pale mineral shelves and pump platforms |

## Generation contract

1. Enter with a world seed, generator version and district coordinate. Place authored landmarks and shared boundary connectors. Derive independent deterministic streams for layout, resources and decor. Shared borders use an edge key derived from both neighboring coordinates, so generation order cannot move a crossing or break a canal.
2. Generate coarse elevation, drainage, wetness and industrial disturbance fields. Place canals, banks and bridge or freight access before assigning buildable land and biome transitions. Begin with discrete elevation and obvious ramps. Each tile exposes terrain, elevation, biome, build support and movement cost.
3. Place clustered resources, salvage and plantable zones according to biome and access rules. Keep mandatory starter supplies near the crew and place optional opportunities farther away. Publish real deposit IDs and quantities to the resource system.
4. Validate reachable starter food and extraction, buildable footprints for core machines, and a usable connection to each advertised neighboring area. Repair deterministically within a fixed attempt budget, then fall back to a validated layout. Record seed and validation diagnostics.
5. Decorate by tile adjacency and stable coordinate variation. Save the world seed, generator version, authored district revisions and mutable map changes. Preserve existing districts on upgrades through compatible generators or explicit migration. Changes to the art seed or pack leave topology and resource placement intact.

## Build and verification

- In M1, encode the current Relay Nine footprint as authored terrain data. Render and pathfind from it, including at least one walkable crossing and one blocked bank.
- In M4, generate a bounded neighboring district with coherent edges and preview its topology, deposits and route costs. Keep generated districts within an explicit world budget.
- In M6, use at least two biomes in an expansion scenario. Agents should have a practical reason to trade across biomes or build in a new one. Ship each biome with the art coverage in [Terrain and biome graphics](12-visuals.md#terrain-and-biome-graphics).

**Accept when** a fixed seed and version produce identical district maps and deposit IDs after reload and in reversed generation order, a seed sweep finds no stranded starter footprint, and two biomes create meaningfully different construction or supply choices.
