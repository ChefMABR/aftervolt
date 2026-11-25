# Relay Nine art sheet

The district uses original procedural Canvas drawings in `relay-nine-art.js`. Runtime art needs no network access. The map and observer overlays are rendered by `world.js`.

## Projection and palette

- A ground tile projects to 62 × 32 pixels at normal zoom. Its center is half a tile from each edge. Projected axes run about 27° below horizontal. Height rises one screen pixel per world height unit before zoom.
- Building bases follow the simulation footprints. Worker feet and carried cargo anchor to worker positions. Station labels and transfer badges use screen-space text over the finished map.
- Top and near faces get the brighter galvanized values. Slate water and concrete recede behind the copper ductwork, jade crop beds, and amber loading and crossing lights.
- Static pass order is terrain, water, buildings and crossing. The day/night grade follows the static layer. Then come ripples, working lights, entrance markers and paths, depth-sorted workers, and labels. The stable surface grain stays in the cached terrain layer.
- Working lights, crops, refinery steam, walking, and water motion use simulation state or time. Pause holds the frame in place. Reduced motion fixes the phase of steam, ripples and stride. Pickup, delivery and return notices stay visible for 180 ticks. The selected worker's latest transfer is also shown in the inspector.

## Asset manifest

| Asset ID | Normal scale | Purpose | Source and rights | Revision |
| --- | --- | --- | --- | --- |
| relay-nine-ground | 62 × 32 px per tile | Concrete wear, lane paint, canal water and quay | Original project Canvas drawing | M2.3.1 |
| relay-nine-crossing | 3 × 4 tiles | Deck plates, rails, safe crossing and work lights | Original project Canvas drawing | M2.3.1 |
| relay-nine-refinery | 2 × 2 tiles, stacks up to 97 px | Furnace, access panel, duct, intake and exhaust | Original project Canvas drawing | M2.3.1 |
| relay-nine-hydroponics | 2 × 2 tiles, 32 px high | Crop beds, hose, grow progress and utility lights | Original project Canvas drawing | M2.3.1 |
| relay-nine-depot-press | 2 × 2 tiles per station, up to 52 px high | Loading shutters, roof vents, service panels and staging crates | Original project Canvas drawing | M2.3.1 |
| relay-nine-worker-cargo | 28 px worker height | Boot stride, helmet, suit accents and item-colored carried crates | Original project Canvas drawing | M2.3.1 |

The dock and crop-bed lamps are visual cues at this milestone. Generator capacity and grow-light upgrades belong to M3.
