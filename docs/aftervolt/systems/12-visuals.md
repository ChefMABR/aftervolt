# 12 Original art direction and observer experience

**Runs through every milestone. Start from the existing Canvas renderer.** Relay Nine is a working cyberpunk canal district with patched industrial metal, wet pavement, warm work lights, cool utility lights and grounded machinery. Use the isometric composition to show workers crossing bridges, machines coming alive and cargo moving through the city. Use genre-level factory ideas with original names, art, maps, audio, interface treatments and item designs.

## Asset pipeline

Aim for gritty cyberpunk realism at isometric scale. Use worn galvanized steel, bolted access panels, patched concrete, grime in seams, rain-dark paving and industrial markings that imply function. Light the scene with practical work lights, instrument LEDs and reflected signage. Use a restrained palette with concentrated color around equipment and activity. Apply subtle, stable grain to environment textures and the scene grade. Keep text, tooltips, map overlays and item counts crisp.

Write an art sheet covering tile dimensions, projection, camera angle, scale, palette, light direction, silhouettes and animation timing. Use original AI-generated concepts, backdrops or sprites where they fit, and procedural Canvas for tiles, lighting, overlays and early machinery. Set fixed sprite anchors, hitboxes, variants and layer order. Maintain a manifest with asset ID, dimensions, source/provenance, usage rights, purpose and revision. Review generated frames for consistency and seam alignment before import. Package runtime assets locally.

Prioritize a visual vertical slice with the canal, refinery, depot, workers, visible cargo, a crop bed and a small power indicator. Machines need readable idle, running, starved, blocked and unpowered states. Animate cargo and worker actions from engine state. Use restrained lighting and motion so warnings and selected items remain visible in both day and night.

## Industrial sprite direction

Use pre-rendered, 3D-looking isometric sprites for foreground equipment. The visual reference is compact, heavy machinery with blue-grey steel panels, worn edges, bolts, exposed pipes and rollers, restrained yellow safety markings, and small functional indicator lights. Make each machine recognizable by its working parts. A miner has a drill head and ore discharge, a furnace has a firebox and exhaust, and a conveyor has a low profile with clearly aligned ends. Carry the same material language into tools, storage, and worker clothing. Early Frontier equipment should show rough masonry, timber, and hand-built joints, with finished steel becoming more common as the crew industrializes.

Generate original Aftervolt designs from this direction. Export local transparent PNGs with clean edges and no magenta background or baked floor. Match the existing Canvas projection and light direction. Use a consistent ground anchor, tile scale, and physical port positions. Keep workers, containers, machinery, and workshops proportional. Export only supported orientations before adding a full rotation set. Separate reusable shadows, indicator lights, smoke, and moving parts from the static body when the animation benefits from it.

Pilot with one stockpile or storage crate, one stone furnace, and a worker scale reference in the Frontier scene. Check silhouettes and footprint alignment at normal zoom and in daylight and at night. Prototype seamless straight, corner, and port-connected conveyor pieces when belt mechanics are in scope. Document the approved projection, anchors, and palette before producing a larger sprite batch.

## Terrain and biome graphics

Give each biome in [Biomes and procedural world generation](16-biomes.md) a local art pack with base ground and variants, transition masks, straight and corner shore pieces, elevation faces, ramps, bridge and retaining-wall pieces, deposit markers, and decorative props. Include clear graphics for excavated, paved and depleted terrain. Provide day and night lighting references and a fallback tile for missing visuals.

Use the same projection, tile scale and light direction across packs. Compose coastline and biome joins from adjacency masks. Generate original concept sheets and source textures with AI where useful, then assemble seam-safe runtime tiles. Keep interactive silhouettes and deposits readable over decor. Render terrain and below-ground water before structures, then depth-sort workers, cargo and overhangs. Invalidate nearby tile art and the relevant cache regions after terrain edits.

Deliver a contact sheet or in-engine test map for every pack. Check inner and outer corners, consecutive districts, mixed biomes, depletion, bridge approaches, and buildability overlays from zoomed-out and close observer views. A visible bridge, cliff or water boundary must match movement and placement rules.

## Observer interface

Use the [observer interface spec](20-observer.md) for panel structure, statistics, drill-downs and inspection milestones.

Keep camera controls, worker inspection, speed and radio. Extend inspection with agent intent, why it chose the job, claims, recent learning and alternatives. Add map layers for paths, material flow, power and blocked access, and track site throughput, food runway, projects and research. Summarize repeated events so one urgent problem stays visible. Use symbols and text alongside color, keyboard access for controls, and reduced-motion settings for animation-heavy views.

Review screenshots at wide, narrow and zoomed views for day and night. Benchmark rendering with representative worker and machine counts. Cache static layers and budget dynamic lights or particles based on measured frame time. Keep simulation progression independent from renderer performance.

**Accept when** the operator can tell a running machine from a blocked one, see where cargo is going, and trace a worker decision using the map and inspector.

## Animation milestones

- **M1:** Interpolated walking, visible carry poses and pickup/drop-off beats. Add subdued canal ripples and ambient steam in the terrain layer.
- **M2–M3:** Crop growth stages, work gestures, construction phases, light response and equipment starting or stopping with power.
- **M4 onward:** Moving belt cargo, inserter pickup and placement, machine cycles, freight docking and later robot charging. Use direction, timing and motion to reveal system state. A jam holds cargo in place and an unpowered machine visibly winds down.

Drive operational motion from simulation state. Pause freezes operational animation and speed changes preserve its timing relative to work. Give ambient effects a reduced-motion mode. Check the scene at normal observer zoom in daylight and at night, with overlays enabled, to catch grain or lighting that obscures cargo and worker silhouettes.

