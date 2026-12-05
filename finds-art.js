"use strict";

// M6 Research ticket 10 `finds` art (frontier/finds.js). Display only; nothing shows in the fog.
// - A discovery pin (a red flag on a thin post) stands over a cache still holding something and a ruin not yet searched.
// - A cache is a small wooden crate with a short glint that comes round every few seconds.
// - A ruin is a broken stone wall with a fallen block; once searched, the pin is gone and only the wall stays.
// frontier-art.js `frontierObjectList` adds these entries, so both renderers draw them.
const FIND_PIN = ["#e0574f", "#b9443d", "#8f332e"];
const FIND_RUIN_STONE = ["#a8a196", "#7d776d", "#5d5850"];
const FIND_CRATE = ["#b89263", "#8d6a43", "#6b5032"];

function findPin(x, y) {
  line([iso(x, y, 0), iso(x, y, 30)], "#3b3128", 1.4);
  polygon([iso(x, y, 30), iso(x + 0.28, y - 0.1, 26), iso(x, y, 21)], FIND_PIN[0], FIND_PIN[2]);
}

function drawFindCache(node) {
  const [x, y] = node.tile;
  floor(x + 0.22, y + 0.3, 0.56, 0.46, 0, "#00000022");
  block(x + 0.28, y + 0.34, 0.42, 0.34, 0, 9, FIND_CRATE);
  block(x + 0.28, y + 0.34, 0.42, 0.04, 9, 1, LOOK.plank);
  if (farView()) return;
  findPin(x + 0.66, y + 0.32);
  // A short glint off the crate's iron band, about a fifth of each cycle.
  const phase = animPhase("find-glint", 3.2, (x * 7 + y * 3) % 10 / 10);
  if (phase < 0.2) {
    const [gx, gy] = iso(x + 0.42, y + 0.36, 9);
    depositGlint(gx, gy, 2 + 5 * Math.sin(phase / 0.2 * Math.PI));
  }
}

function drawFindRuin(ruin, searched) {
  const [x, y] = ruin.tile;
  floor(x + 0.12, y + 0.16, 0.76, 0.66, 0, "#6d675d40");
  block(x + 0.16, y + 0.24, 0.12, 0.5, 0, 16, FIND_RUIN_STONE);
  block(x + 0.28, y + 0.24, 0.24, 0.1, 0, 10, FIND_RUIN_STONE);
  block(x + 0.52, y + 0.24, 0.14, 0.1, 0, 5, FIND_RUIN_STONE);
  block(x + 0.5, y + 0.52, 0.2, 0.16, 0, 4, FIND_RUIN_STONE);
  if (!searched && !farView()) findPin(x + 0.72, y + 0.36);
}

// The map entries for finds in sight: caches with something left, and every ruin (pinned until searched).
function findObjects() {
  if (typeof colony.findSites !== "function") return [];
  // The relay shows with fog off too (frontier/relay.js).
  const objects = relayObjects();
  if (!fogShows()) return objects;
  for (const node of colony.nodes) {
    // The relay footing's rubble is drawn with the relay (drawRelaySite).
    if (!node.cache || node.id === "relay-rubble" || !node.remaining || !fogSeen(node.tile)) continue;
    const [x, y] = node.tile;
    objects.push({ bounds: { x: x + 0.22, y: y + 0.3, w: 0.56, d: 0.46 }, paint: () => drawFindCache(node), height: 30,
      key: `cache:${node.id}`, live: "anim" });
  }
  const { searched } = colony.findsState();
  for (const ruin of colony.findSites().ruins) {
    if (!fogSeen(ruin.tile)) continue;
    const [x, y] = ruin.tile;
    const done = searched.includes(ruin.id);
    objects.push({ bounds: { x: x + 0.12, y: y + 0.16, w: 0.76, d: 0.66 }, paint: () => drawFindRuin(ruin, done), height: done ? 16 : 30,
      key: `ruin:${ruin.id}`, live: "still", watch: done });
  }
  return objects;
}

// M6.5 Relay ticket 3 art (frontier/relay.js): the relay tower's 3 x 3 pad, in world tiles from the pad's corner. Before
// the footing is marked it is a map entry (`relayObjects`) once in sight; after, it is the relay station's own paint
// (`drawRelaySite`, from frontier-art.js `drawFrontierMachine`), on the same pad.
// - The ruin: a cracked, grimy concrete plinth, a rust-red lattice tower snapped off at different heights with its top
//   section lying across the pad, a roofless equipment hut with a fallen dish, rubble and scrap. Once the mast hears it,
//   a red beacon on the tallest leg blinks (it is still calling).
// - The footing's bill staged on the pad's east side (bricks, boards, stone) with orange survey stakes; then shoring:
//   a timber crib under the tower and a fresh brick footing that rises with each shift.
// - Done: the tower stands on a clean brick-and-stone footing, the fallen section is cleared and the scrap heap by the
//   loading tile shrinks as the crew carries it in. Once its line is live (ticket 4) a junction box and the hut's lamp light.
const RELAY_CONCRETE = ["#b3ab9b", "#837b6d", "#5a554c"];
const RELAY_RUST = ["#e07a3e", "#a84a1c", "#6c2e10"];
const RELAY_BEACON = ["#ff5a3c", "#e02a1a", "#9c1a10"];
const RELAY_BEACON_DARK = ["#8a2a22", "#641b15", "#45110d"];
const RELAY_STAKE = ["#ff9a2e", "#e0701a", "#a84e10"];
const RELAY_GRIME = "#231d1666";
const RELAY_MOSS = "#5e7d3a99";
const RELAY_SHADOW = "#1a140f59";

// The beacon blinks once the mast hears it (machine-art.js `industryLook` keys the footing's paint on it too).
const relayBeaconLit = () => Boolean(colony.relayHeard?.()) && animPhase("relay-beacon", 1.6, 0) <= 0.5;

function relayBeacon(x, y, z) {
  const lit = relayBeaconLit();
  block(x - 0.1, y - 0.1, 0.2, 0.2, z, 2, LOOK.metal);
  block(x - 0.07, y - 0.07, 0.14, 0.14, z + 2, 4, lit ? RELAY_BEACON : RELAY_BEACON_DARK);
  if (!lit || farView()) return;
  const [gx, gy] = iso(x, y, z + 4);
  pen.save();
  for (const [radius, alpha] of [[14, 0.16], [8, 0.32]]) {
    pen.globalAlpha = alpha;
    pen.beginPath();
    pen.arc(gx, gy, radius, 0, Math.PI * 2);
    pen.fillStyle = RELAY_BEACON[0];
    pen.fill();
  }
  pen.restore();
}

// The tower's four legs at the middle-north 2 x 2: broken at `heights` (whole legs while standing), braced with
// rails and cross bracing below the shortest break, and the beacon on the tallest.
function relayTower(px, py, heights, z = 3) {
  const legs = [[px + 1.3, py + 0.35], [px + 2.5, py + 0.35], [px + 1.3, py + 1.55], [px + 2.5, py + 1.55]];
  // Its long shadow falls north-east across the pad (light from the upper left).
  const tall = Math.max(...heights) / 40;
  polygon([iso(px + 1.3, py + 1.65, z), iso(px + 2.6, py + 1.65, z), iso(px + 2.6 + tall * 0.9, py + 0.35 - tall * 0.25, z), iso(px + 1.3 + tall * 0.9, py + 0.35 - tall * 0.25, z)], RELAY_SHADOW);
  // Each face is braced and railed up to its lower broken leg.
  for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3]]) {
    const [ax, ay] = legs[a], [bx, by] = legs[b];
    const reach = Math.min(heights[a], heights[b]);
    for (let level = 0; level + 10 <= reach; level += 10) {
      line([iso(ax + 0.05, ay + 0.05, z + level), iso(bx + 0.05, by + 0.05, z + level + 10)], RELAY_RUST[2], 1.3);
      line([iso(bx + 0.05, by + 0.05, z + level), iso(ax + 0.05, ay + 0.05, z + level + 10)], RELAY_RUST[1], 1.3);
      block(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax) + 0.08, Math.abs(by - ay) + 0.08, z + level + 10, 1.5, RELAY_RUST);
    }
  }
  legs.forEach(([x, y], index) => block(x, y, 0.1, 0.1, z, heights[index], RELAY_RUST));
  const top = heights.indexOf(Math.max(...heights));
  relayBeacon(legs[top][0] + 0.05, legs[top][1] + 0.05, z + heights[top]);
}

// A lattice section lying on the pad: two rails with cross ties.
function relayFallenSection(x, y, z) {
  block(x, y, 1.6, 0.1, z, 2, RELAY_RUST);
  block(x, y + 0.42, 1.6, 0.1, z, 2, RELAY_RUST);
  for (let u = 0.1; u < 1.6; u += 0.36) line([iso(x + u, y + 0.05, z + 2), iso(x + u + 0.3, y + 0.47, z + 2)], RELAY_RUST[1], 1.2);
}

function drawRelayPad(px, py, { stage, staged = null, shifts = 0, of = 1, rubble = 0, powered = false }) {
  floor(px - 0.05, py + 0.1, 3.1, 3.1, 0, RELAY_SHADOW);
  const done = stage > 0;
  block(px + 0.15, py + 0.15, 2.7, 2.7, 0, 3, done ? LOOK.rock : RELAY_CONCRETE);
  if (!done) {
    // Cracks, oil-black grime and moss on the old plinth.
    line([iso(px + 0.3, py + 2.7, 3), iso(px + 0.9, py + 2.0, 3), iso(px + 0.85, py + 1.35, 3), iso(px + 1.2, py + 1.0, 3)], "#2e2922", 1.4);
    line([iso(px + 2.8, py + 2.1, 3), iso(px + 2.2, py + 2.45, 3), iso(px + 2.0, py + 2.8, 3)], "#2e2922", 1.1);
    floor(px + 0.25, py + 1.65, 1.0, 0.9, 3, RELAY_GRIME);
    floor(px + 1.85, py + 0.2, 0.95, 0.55, 3, RELAY_GRIME);
    floor(px + 2.3, py + 2.35, 0.5, 0.45, 3, RELAY_MOSS);
    floor(px + 0.2, py + 0.2, 0.35, 0.9, 3, RELAY_MOSS);
  }
  // The roofless equipment hut, soot-streaked, and its fallen dish on the west side.
  block(px + 0.25, py + 0.3, 0.85, 0.95, 3, 13, RELAY_CONCRETE);
  floor(px + 0.33, py + 0.38, 0.69, 0.79, 16, "#2a241d");
  floor(px + 0.25, py + 1.25, 0.85, 0.02, 9, "#2a241d88");
  if (!done) {
    block(px + 0.25, py + 0.3, 0.85, 0.12, 16, 3, LOOK.metal);
    const rim = [[0.15, 1.35, 3], [0.55, 1.22, 12], [1.0, 1.32, 13], [1.2, 1.6, 6], [0.8, 1.78, 3]].map(([u, v, h]) => iso(px + u, py + v, h));
    polygon(rim, LOOK.metal[0], "#3c3832");
    polygon([rim[1], rim[2], rim[3], iso(px + 0.7, py + 1.5, 5)], LOOK.metal[2]);
  }
  if (staged) {
    // The bill staged on the east side, and survey stakes with orange flags at the pad's corners.
    if (staged.Bricks) block(px + 2.05, py + 2.0, 0.7, 0.4, 3, 2 + staged.Bricks, LOOK.brick);
    if (staged.Boards) block(px + 1.2, py + 2.3, 0.75, 0.4, 3, 2 + staged.Boards, frontierItemColor.Boards);
    if (staged.Stone) block(px + 0.25, py + 2.2, 0.7, 0.5, 3, 2 + staged.Stone, frontierItemColor.Stone);
    for (const [x, y] of [[px + 0.08, py + 0.08], [px + 2.86, py + 0.08], [px + 0.08, py + 2.86], [px + 2.86, py + 2.86]]) {
      block(x, y, 0.06, 0.06, 0, 14, LOOK.plank);
      block(x, y, 0.16, 0.05, 10, 4, RELAY_STAKE);
    }
  }
  if (done) {
    // The new footing: brick courses capped in stone under the legs, the tower straight on it.
    block(px + 1.15, py + 0.2, 1.62, 1.62, 3, 5, LOOK.brick);
    block(px + 1.1, py + 0.15, 1.72, 1.72, 8, 1.5, LOOK.rock);
    relayTower(px, py, [48, 48, 48, 48], 9.5);
    if (powered) {
      // Ticket 4: the relay line's junction box on the near leg, and a lamp lit in the hut.
      block(px + 1.16, py + 1.5, 0.24, 0.14, 14, 9, LOOK.metal);
      block(px + 1.2, py + 1.52, 0.1, 0.06, 19, 3, RACK_LAMP_GREEN);
      block(px + 0.45, py + 0.55, 0.3, 0.3, 16, 3, SHELTER_LIT);
    }
  } else {
    const rise = Math.round(5 * shifts / of);
    if (rise) block(px + 1.15, py + 0.2, 1.62, 1.62, 3, rise, LOOK.brick);
    if (shifts > 0) {
      // Timber cribbing under the broken legs.
      for (const [x, y] of [[px + 2.3, py + 0.2], [px + 1.15, py + 1.4], [px + 2.3, py + 1.4]]) {
        for (let course = 0; course < 3; course++) block(x + (course % 2) * 0.05, y, 0.42, 0.42, 3 + rise + course * 2.5, 2, frontierItemColor.Boards);
      }
    }
    relayTower(px, py, [42, 21, 31, 12], 3 + rise);
    // The snapped top section lying across the south of the pad, then rubble and rusted scrap.
    if (!staged) relayFallenSection(px + 0.35, py + 2.2, 3);
    for (const [x, y, w, h] of [[px + 2.25, py + 2.25, 0.32, 5], [px + 2.55, py + 2.6, 0.22, 3], [px + 0.2, py + 1.95, 0.3, 4], [px + 1.6, py + 2.6, 0.2, 2]]) {
      block(x, y, w, w * 0.8, 3, h, LOOK.rock);
    }
    for (const [x, y] of [[px + 1.95, py + 2.1], [px + 0.65, py + 1.45]]) block(x, y, 0.22, 0.1, 3, 1.5, RELAY_RUST);
  }
  if (rubble > 0) {
    // The scrap cleared off the footing, heaped at the loading tile.
    block(px + 1.75, py + 2.3, 0.55, 0.5, 0, 2 + rubble, frontierItemColor.Scrap);
    block(px + 1.95, py + 2.4, 0.3, 0.3, 2 + rubble, 2, RELAY_RUST);
  }
}

// The relay station's paint (frontier-art.js): the pad round the footing's 2 x 2.
function drawRelaySite(site) {
  const [x, y] = site.tile;
  const rubble = colony.nodes.find(node => node.id === RELAY_RUBBLE)?.remaining ?? 0;
  drawRelayPad(x - 1, y, { stage: colony.relayStage(), staged: site.status === "supplying" ? site.staged : null,
    shifts: site.status === "commissioned" ? site.batches : 0, of: RELAY_FOOTING_SHIFTS, rubble, powered: colony.relayPowered() });
}

// The relay on the map once in sight: the ruin until the footing is marked, then the footing station (frontier-art.js
// leaves it out of its machines, since it paints the whole pad).
function relayObjects() {
  const site = typeof colony.relaySite === "function" ? colony.relaySite() : null;
  if (!site || !fogSeen(site.tile)) return [];
  const [px, py] = site.pad;
  const bounds = { x: px, y: py, w: 3, d: 3 };
  const footing = colony.industry.relay;
  if (footing) {
    return [{ bounds, paint: () => drawRelaySite(footing), height: 60, key: "machine:relay", live: "anim", look: () => industryLook(footing) }, ...relayCableObjects()];
  }
  return [{ bounds, paint: () => drawRelayPad(px, py, { stage: 0, staged: null }), height: 60, key: "relay-ruin", live: "anim" }];
}

// M6.5 Relay ticket 4 art (frontier/relay-grid.js): the cell rack beside the relay. A grimy concrete plinth under a
// rust-red steel cabinet frame holding four tall glass cells, each lit with lime lye to its share of the rack's charge,
// tied by a copper bus bar; a lead post with an insulator takes the drop wire from the relay line (pole-art.js). A
// signal lamp on the frame blinks amber while it charges and burns green once it is full. Any other kind goes on to the
// transmitter (below).
const RACK_LAMP_GREEN = ["#9dff8a", "#46d23a", "#22861c"];
const RACK_LAMP_AMBER = ["#ffd56a", "#f29a1e", "#b0620e"];
function drawCellRack(frame, site) {
  if (site.kind !== "rack") return drawTransmitter(frame, site);
  const charging = Boolean(colony.power?.reading?.rackW);
  const beat = machineBeat("rack", charging ? "running" : "idle");
  const fill = colony.rackPercent?.() ?? 0;
  const full = fill >= 100;
  frameFloor(frame, 0.02, 0.08, 1.96, 1.86, 0, RELAY_SHADOW);
  frameBlock(frame, 0.08, 0.12, 1.84, 1.72, 0, 4, RELAY_CONCRETE);
  frameFloor(frame, 0.16, 1.2, 0.7, 0.5, 4, RELAY_GRIME);
  frameFloor(frame, 1.4, 0.18, 0.42, 0.4, 4, RELAY_MOSS);
  // The steel frame: four corner posts, a base rail and a top rail.
  for (const [u, v] of [[0.18, 0.22], [1.7, 0.22], [0.18, 1.6], [1.7, 1.6]]) frameBlock(frame, u, v, 0.1, 0.1, 4, 34, RELAY_RUST);
  frameBlock(frame, 0.18, 0.22, 1.62, 1.48, 4, 2, RELAY_RUST);
  frameBlock(frame, 0.18, 0.22, 1.62, 0.1, 36, 2, RELAY_RUST);
  frameBlock(frame, 0.18, 1.6, 1.62, 0.1, 36, 2, RELAY_RUST);
  for (let cell = 0; cell < 4; cell++) {
    const u = 0.32 + (cell % 2) * 0.74;
    const v = 0.38 + Math.floor(cell / 2) * 0.62;
    const level = Math.max(0, Math.min(1, (fill - cell * 25) / 25));
    frameBlock(frame, u, v, 0.6, 0.46, 6, 26, CELL_GLASS);
    if (level > 0) frameBlock(frame, u + 0.06, v + 0.06, 0.48, 0.34, 7, Math.max(2, Math.round(23 * level)), charging && beat % 2 ? CELL_LIQUOR.map(() => "#f6ffb0") : CELL_LIQUOR);
    frameBlock(frame, u + 0.04, v + 0.04, 0.52, 0.38, 32, 2, LOOK.copper);
    frameBlock(frame, u + 0.22, v + 0.16, 0.12, 0.12, 34, 3, LOOK.metal);
  }
  frameBlock(frame, 0.5, 0.52, 0.86, 0.08, 37, 2, LOOK.copper);
  frameBlock(frame, 0.5, 1.14, 0.86, 0.08, 37, 2, LOOK.copper);
  // The lead post with its insulator, and the signal lamp.
  frameBlock(frame, 1.84, 0.9, 0.1, 0.1, 4, 40, TARRED);
  frameBlock(frame, 1.82, 0.88, 0.14, 0.14, 44, 3, INSULATOR);
  const lamp = full ? RACK_LAMP_GREEN : charging && beat % 4 < 2 ? RACK_LAMP_AMBER : RELAY_BEACON_DARK;
  frameBlock(frame, 0.2, 0.2, 0.16, 0.16, 38, 4, lamp);
  if (charging) drawMachinePuffs(frame, 0.94, 0.84, 38, beat, { count: 2, rise: 9, size: 0.08, colors: ["#ffffff", "#fff6a8", "#e8d24a"], alpha: 0.9 });
  return true;
}

// M6.5 Relay ticket 5 art (frontier/relay-parts.js): the relay's transmitter. A grimy concrete plinth under a rust-red
// steel cabinet; its smoked glass front shows the two Signal valves glowing hot orange (they pulse while the relay is
// lit, ticket 6, frontier/relay-signal.js), a brass dial and a row of green telltales; a copper lattice mast on its roof carries a dipole and
// a red tip lamp, and a tarred cable runs to the cell rack's side. False for any other kind (the end of station-art.js's
// chain).
const VALVE_GLOW = ["#ffe08a", "#ff8a2a", "#b0461a"];
const VALVE_COLD = ["#8a6a52", "#5a4436", "#3a2c24"];
function drawTransmitter(frame, site) {
  if (site.kind !== "transmitter") return false;
  const live = colony.relayLit?.() || colony.relayStage?.() >= 4;
  const beat = machineBeat("transmitter", live ? "running" : "idle");
  frameFloor(frame, 0.02, 0.08, 1.96, 1.86, 0, RELAY_SHADOW);
  frameBlock(frame, 0.1, 0.12, 1.8, 1.72, 0, 4, RELAY_CONCRETE);
  frameFloor(frame, 1.2, 1.24, 0.6, 0.5, 4, RELAY_GRIME);
  frameFloor(frame, 0.18, 0.2, 0.4, 0.36, 4, RELAY_MOSS);
  // The cabinet, its smoked glass front (south face) and the two valves behind it.
  frameBlock(frame, 0.32, 0.3, 1.36, 1.2, 4, 30, RELAY_RUST);
  frameBlock(frame, 0.4, 1.42, 1.2, 0.08, 8, 20, ["#3c4a4c", "#263234", "#151d1f"]);
  for (const u of [0.58, 1.12]) {
    const hot = live && (beat + (u > 1 ? 1 : 0)) % 4 !== 0;
    frameBlock(frame, u, 1.24, 0.3, 0.2, 10, 14, hot ? VALVE_GLOW : VALVE_COLD);
    frameBlock(frame, u + 0.08, 1.3, 0.14, 0.1, 24, 2, LOOK.copper);
  }
  // The dial and the telltales above the glass.
  frameBlock(frame, 0.78, 1.46, 0.44, 0.06, 26, 5, ["#f2e6b8", "#c9b77a", "#8a7a4a"]);
  for (let lamp = 0; lamp < 4; lamp++) {
    frameBlock(frame, 0.46 + lamp * 0.3, 1.46, 0.08, 0.05, 32, 1, live && (beat + lamp) % 3 ? RACK_LAMP_GREEN : RELAY_BEACON_DARK);
  }
  frameBlock(frame, 0.3, 0.28, 1.4, 1.24, 34, 2, RELAY_RUST);
  // The lattice mast, its dipole and tip lamp.
  for (const [u, v] of [[0.86, 0.76], [1.08, 0.76], [0.86, 0.98], [1.08, 0.98]]) frameBlock(frame, u, v, 0.06, 0.06, 36, 34, LOOK.copper);
  for (const z of [46, 58]) frameBlock(frame, 0.86, 0.76, 0.28, 0.28, z, 1, LOOK.copper);
  frameBlock(frame, 0.5, 0.88, 1.0, 0.04, 66, 2, LOOK.metal);
  frameBlock(frame, 0.95, 0.85, 0.1, 0.1, 70, 3, live && beat % 2 ? RELAY_BEACON : RELAY_BEACON_DARK);
  // The cable to the rack: a lead post with its insulator on the cabinet's side.
  frameBlock(frame, 1.82, 0.6, 0.1, 0.1, 4, 30, TARRED);
  frameBlock(frame, 1.8, 0.58, 0.14, 0.14, 34, 3, INSULATOR);
  if (live) drawMachinePuffs(frame, 1.0, 0.9, 70, beat, { count: 2, rise: 8, size: 0.07, colors: ["#ffffff", "#ffd0a0", "#ff8a2a"], alpha: 0.8 });
  return true;
}
