"use strict";

// Households ticket 3 art, kept out of frontier-art.js (over its size budget): the camp kitchen's and the
// fishing jetty's frames, and a fishing ground. Display only, drawn with the shared iso helpers.
// The kitchen's fire, steam and smoke are working parts in machine-art.js.

// A station frame for the kitchen, the jetty or the field lab; false for any other kind, so frontier-art.js draws it.
function drawKitchenStation(frame, site, mouth) {
  if (site.kind === "kitchen") {
    // A camp kitchen: a clay hearth under a timber lean-to, a black pot on the fire, a clay chimney and a wood stack.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 5, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 0.12, 0.12, 6, 24, LOOK.plank);
    frameBlock(frame, 1.46, 0.3, 0.12, 0.12, 6, 24, LOOK.plank);
    frameBlock(frame, 0.24, 0.22, 1.42, 0.7, 30, 3, frontierItemColor.Boards);
    frameBlock(frame, 0.45, 0.85, 0.8, 0.62, 6, 7, frontierItemColor.Clay);
    frameBlock(frame, 0.56, 1.32, 0.56, 0.05, 6, 5, mouth);
    frameBlock(frame, 0.6, 0.96, 0.5, 0.42, 13, 8, LOOK.metal);
    frameBlock(frame, 0.66, 1.02, 0.38, 0.3, 21, 1, frontierItemColor.Stew);
    frameBlock(frame, 1.35, 0.4, 0.26, 0.26, 6, 34, frontierItemColor.Clay);
    frameBlock(frame, 1.3, 1.05, 0.34, 0.45, 6, 6, frontierItemColor.Wood);
    return true;
  }
  if (site.kind === "jetty") {
    // A fishing jetty: a plank deck on posts at the bank, a drying rack hung with fish and a coiled net.
    for (const [u, v] of [[0.2, 0.2], [1.62, 0.2], [0.2, 1.55], [1.62, 1.55]]) frameBlock(frame, u, v, 0.12, 0.12, 1, 6, LOOK.plank);
    frameBlock(frame, 0.18, 0.18, 1.58, 1.5, 6, 2, frontierItemColor.Boards);
    for (const v of [0.5, 0.85, 1.2]) frameFloor(frame, 0.2, v, 1.54, 0.04, 8, "#79563c");
    frameBlock(frame, 0.4, 0.4, 0.08, 0.08, 8, 18, LOOK.plank);
    frameBlock(frame, 1.3, 0.4, 0.08, 0.08, 8, 18, LOOK.plank);
    frameBlock(frame, 0.4, 0.4, 0.98, 0.06, 26, 2, LOOK.plank);
    for (const u of [0.55, 0.8, 1.05]) frameBlock(frame, u, 0.42, 0.1, 0.05, 15, 10, frontierItemColor.Fish);
    frameBlock(frame, 1.1, 1.0, 0.45, 0.4, 8, 4, ["#a99a76", "#857654", "#5f553e"]);
    return true;
  }
  return drawLabStation(frame, site);
}

// M6 Research ticket 4: the field lab. A timber lab on a stone footing: plank walls with a glazed front, a shed roof,
// a bench of glassware under the window and a lamp that is lit after dark. On the roof a wind gauge (the lab's
// instrument) turns on the animation clock (machine-art.js).
function drawLabStation(frame, site) {
  if (site.kind !== "lab") return drawMastStation(frame, site);
  frameBlock(frame, 0.18, 0.2, 1.6, 1.5, 1, 4, [LOOK.stone, "#6e695f", "#54504a"]);
  frameBlock(frame, 0.24, 0.26, 1.48, 1.38, 5, 16, LOOK.plank);
  const entranceFar = frame.pad().v > 1;
  const faceV = entranceFar ? 1.64 : 0.26 - 0.04;
  const glass = nightDepth() > 0.5 ? SHELTER_LIT : frontierItemColor.Glass;
  frameBlock(frame, 0.34, faceV, 0.62, 0.04, 9, 8, glass);
  frameBlock(frame, 1.16, faceV, 0.3, 0.04, 5, 12, [LOOK.ink, LOOK.ink, LOOK.ink]);
  frameBlock(frame, 0.16, 0.18, 1.64, 1.54, 21, 2, LOOK.roof);
  frameBlock(frame, 0.3, 0.3, 1.36, 1.3, 23, 2, LOOK.roof);
  // The bench outside the window: flasks and a retort in glass, a sheaf of paper.
  frameBlock(frame, 0.3, 0.9, 0.7, 0.34, 1, 6, frontierItemColor.Boards);
  for (const [u, h] of [[0.36, 5], [0.56, 7], [0.76, 4]]) frameBlock(frame, u, 0.98, 0.1, 0.12, 7, h, frontierItemColor.Glass);
  frameBlock(frame, 0.86, 1.02, 0.12, 0.14, 7, 1, ["#f4efe2", "#d9d2c0", "#b8b09c"]);
  // The lamp on its post by the door: warm after dark.
  frameBlock(frame, 1.6, 1.5, 0.06, 0.06, 1, 14, LOOK.plank);
  frameBlock(frame, 1.56, 1.46, 0.14, 0.14, 15, 4, nightDepth() > 0.5 ? SHELTER_LIT : LOOK.metal);
  // The wind gauge's mast; its cups are the working part.
  frameBlock(frame, 1.28, 0.42, 0.06, 0.06, 25, 14, LOOK.metal);
  return true;
}

// M6 Research ticket 8: Radio repair's mast. A small plank radio hut on a stone pad (its stone and clay staged on the plot
// as for any station), and beside it a tall timber
// lattice mast held by guy lines, with cross arms of salvaged wire and a lamp at the top that glows while a call goes
// out (someone works the mast) and after dark.
function drawMastStation(frame, site) {
  if (site.kind !== "mast") return drawScoutStation(frame, site);
  frameBlock(frame, 0.2, 0.9, 0.9, 0.8, 1, 3, [LOOK.stone, "#6e695f", "#54504a"]);
  frameBlock(frame, 0.26, 0.96, 0.78, 0.68, 4, 12, LOOK.plank);
  frameBlock(frame, 0.22, 0.92, 0.86, 0.76, 16, 2, LOOK.roof);
  frameBlock(frame, 0.5, frame.pad().v > 1 ? 1.64 : 0.92, 0.26, 0.04, 4, 9, [LOOK.ink, LOOK.ink, LOOK.ink]);
  // Guy line anchors and the mast's two legs and braces, then the cross arms and the lamp.
  for (const [u, v] of [[0.9, 0.2], [1.7, 0.6], [1.5, 1.6]]) frameBlock(frame, u, v, 0.08, 0.08, 1, 2, LOOK.metal);
  frameBlock(frame, 1.22, 0.62, 0.07, 0.07, 1, 46, LOOK.plank);
  frameBlock(frame, 1.38, 0.78, 0.07, 0.07, 1, 46, LOOK.plank);
  for (const z of [10, 22, 34]) frameBlock(frame, 1.2, 0.6, 0.27, 0.27, z, 1, LOOK.plank);
  for (const z of [40, 45]) frameBlock(frame, 1.04, 0.7, 0.58, 0.06, z, 1, frontierItemColor["Radio parts"]);
  const calling = colony.industryOperator?.("mast")?.job.started === true;
  frameBlock(frame, 1.27, 0.67, 0.12, 0.12, 47, 3, calling || nightDepth() > 0.5 ? ["#ff7a5c", "#d9503a", "#a63a28"] : LOOK.metal);
  return true;
}

// A machine's goods staged on its plot while it is built: stone, clay and wood where they always stood, and a
// field lab's boards, bricks, glass and instruments in the other corners.
function drawStagedBill(frame, site) {
  const staged = site.staged;
  if (staged.Stone) frameBlock(frame, 0.24, 0.25, 0.58, 0.64, 1, 8, frontierItemColor.Stone);
  if (staged.Clay) frameBlock(frame, 1.05, 0.42, 0.55, 0.52, 1, 10, frontierItemColor.Clay);
  if (staged.Wood) frameBlock(frame, 0.3, 1.05, 0.9, 0.4, 1, 3 + 2 * Math.min(staged.Wood, 4), frontierItemColor.Wood);
  const piles = [["Boards", 0.3, 0.3], ["Bricks", 1.1, 0.3], ["Glass", 0.3, 1.1], ["Instruments", 1.1, 1.1], ["Radio parts", 1.1, 1.1]];
  for (const [item, u, v] of piles) if (staged[item]) frameBlock(frame, u, v, 0.5, 0.42, 1, 2 + 2 * staged[item], frontierItemColor[item] ?? LOOK.metal);
}

// I1 Process ticket 8: the wash house. A lime-washed timber bath house on a cobble footing, sooty under its eaves, a
// red shingle roof with a vent, steamy windows that glow after dark and a door left ajar. Beside it a copper boiler on a
// brick firebox (its fire and steam are lit while soap boils), a plank shelf with the soap it holds (a bar for each two)
// and a wet slab where the water runs off. Any other kind goes on to the cell bench.
const WASH_WALL = ["#f1ead2", "#d4c8a4", "#a99c78"];
const WASH_SUDS = ["#ffffff", "#e6f1f4", "#bfd3da"];
function drawWashHouse(frame, site) {
  if (site.kind !== "wash") return drawCellBench(frame, site);
  const boiling = colony.industryOperator?.("wash")?.job.started === true;
  const night = nightDepth() > 0.5;
  const beat = machineBeat("wash", boiling ? "running" : "idle");
  frameFloor(frame, 0.12, 1.2, 0.9, 0.62, 1, "#4f93ad88", "#9fd6e4");
  frameBlock(frame, 0.16, 0.18, 1.12, 1.0, 1, 4, LOOK.rock);
  frameBlock(frame, 0.22, 0.24, 1.0, 0.88, 5, 17, WASH_WALL);
  for (const [u, v] of [[0.2, 0.22], [1.12, 0.22], [0.2, 1.04], [1.12, 1.04]]) frameBlock(frame, u, v, 0.1, 0.1, 5, 17, LOOK.plank);
  frameBlock(frame, 0.22, 0.24, 1.0, 0.88, 20, 2, ["#5a4a3a", "#3e3226", "#2c241c"]);
  const faceV = frame.pad().v > 1 ? 1.12 : 0.24 - 0.04;
  const glass = night ? SHELTER_LIT : ["#d9eef2", "#a9cdd6", "#7aa4b0"];
  frameBlock(frame, 0.34, faceV, 0.26, 0.04, 9, 7, glass);
  frameBlock(frame, 0.72, faceV, 0.28, 0.04, 5, 12, [LOOK.ink, LOOK.ink, LOOK.ink]);
  frameBlock(frame, 0.98, faceV, 0.06, 0.05, 5, 12, LOOK.plank);
  frameBlock(frame, 0.1, 0.12, 1.24, 1.12, 22, 3, LOOK.roof);
  frameBlock(frame, 0.26, 0.28, 0.92, 0.8, 25, 3, LOOK.roof);
  frameBlock(frame, 0.6, 0.56, 0.24, 0.24, 28, 4, LOOK.metal);
  // The copper boiler on its brick firebox, a stove pipe up its side.
  frameBlock(frame, 1.36, 0.3, 0.5, 0.5, 1, 7, LOOK.brick);
  frameBlock(frame, 1.44, 0.8, 0.34, 0.04, 2, 4, machineMouthColors(boiling ? "running" : "idle", beat));
  frameBlock(frame, 1.4, 0.34, 0.42, 0.42, 8, 9, LOOK.copper);
  frameBlock(frame, 1.44, 0.38, 0.34, 0.34, 17, 1, boiling ? WASH_SUDS : LOOK.metal);
  frameBlock(frame, 1.72, 0.32, 0.08, 0.08, 8, 22, LOOK.metal);
  // The soap shelf and the wash tub by the door.
  frameBlock(frame, 1.36, 1.0, 0.5, 0.3, 1, 6, LOOK.plank);
  for (let bar = 0; bar < Math.min(Math.ceil(site.output / 2), 3); bar++) frameBlock(frame, 1.4 + bar * 0.15, 1.06, 0.12, 0.18, 7, 2, frontierItemColor.Soap);
  frameBlock(frame, 0.26, 1.36, 0.42, 0.34, 1, 5, LOOK.plank);
  frameBlock(frame, 0.3, 1.4, 0.34, 0.26, 6, 1, washed() ? WASH_SUDS : ["#7fc4d6", "#4f93ad", "#336f86"]);
  if (boiling) drawMachinePuffs(frame, 1.6, 0.52, 18, beat, { count: 3, rise: 16, colors: WASH_SUDS, alpha: 0.5 });
  if (boiling || night) drawMachinePuffs(frame, 1.74, 0.34, 31, beat, { count: 2, rise: 12, size: 0.12, alpha: 0.35 });
  return true;
}

// I1 Process ticket 9: the cell bench. A heavy plank bench on a cobble footing under a tin lamp hood, a vice, a rack of
// alloy plates and the cells it has made: tall teal glass jars of lime lye with copper caps, glowing after dark. While a
// cell steeps its jar bubbles and a lamp burns. Any other kind goes on to the battery bank.
const CELL_GLASS = ["#9be8d9", "#4fb3a6", "#2d7f78"];
const CELL_LIQUOR = ["#e4ff7a", "#a6e22e", "#5fa81a"];
function drawCellBench(frame, site) {
  if (site.kind !== "cell") return drawBatteryBank(frame, site);
  const steeping = colony.industryOperator?.("cell")?.job.started === true;
  const night = nightDepth() > 0.5;
  const beat = machineBeat("cell", steeping ? "running" : "idle");
  frameBlock(frame, 0.12, 0.2, 1.7, 1.2, 1, 3, LOOK.rock);
  // The bench: plank top on four stout legs, a lower shelf with the staged plates.
  for (const [u, v] of [[0.24, 0.36], [1.5, 0.36], [0.24, 1.08], [1.5, 1.08]]) frameBlock(frame, u, v, 0.14, 0.14, 4, 11, LOOK.plank);
  frameBlock(frame, 0.2, 0.32, 1.46, 0.92, 15, 3, frontierItemColor.Boards);
  frameBlock(frame, 0.24, 0.36, 1.38, 0.84, 9, 2, LOOK.plank);
  for (let plate = 0; plate < Math.min(site.input, 3); plate++) frameBlock(frame, 0.34 + plate * 0.22, 0.52, 0.18, 0.5, 11, 1, frontierItemColor.Alloy);
  // The vice and a copper-capped work jar where the cell steeps.
  frameBlock(frame, 0.32, 0.46, 0.3, 0.26, 18, 5, LOOK.metal);
  frameBlock(frame, 0.4, 0.5, 0.14, 0.18, 23, 3, LOOK.ink);
  frameBlock(frame, 0.82, 0.5, 0.34, 0.34, 18, 11, CELL_GLASS);
  frameBlock(frame, 0.86, 0.54, 0.26, 0.26, 21, 7, steeping || night ? CELL_LIQUOR : ["#5f7a3a", "#476028", "#34481c"]);
  frameBlock(frame, 0.8, 0.48, 0.38, 0.38, 29, 2, LOOK.copper);
  // The finished cells in a plank rack: one jar for each waiting in the bin.
  frameBlock(frame, 1.12, 0.9, 0.6, 0.3, 18, 1, LOOK.plank);
  for (let cell = 0; cell < Math.min(site.output, 4); cell++) {
    const u = 1.16 + (cell % 2) * 0.28;
    const v = 0.92 + Math.floor(cell / 2) * 0.1;
    frameBlock(frame, u, v, 0.2, 0.18, 19, 9, CELL_GLASS);
    frameBlock(frame, u + 0.03, v + 0.03, 0.14, 0.12, 21, 5, CELL_LIQUOR);
    frameBlock(frame, u + 0.02, v + 0.02, 0.16, 0.14, 28, 1, LOOK.copper);
  }
  // A tin lamp hood on a post, lit while it works or after dark.
  frameBlock(frame, 1.6, 0.24, 0.08, 0.08, 4, 30, LOOK.plank);
  frameBlock(frame, 1.42, 0.2, 0.44, 0.2, 33, 3, LOOK.metal);
  if (steeping || night) frameBlock(frame, 1.5, 0.26, 0.28, 0.1, 31, 2, SHELTER_LIT);
  if (steeping) drawMachinePuffs(frame, 0.98, 0.66, 31, beat, { count: 3, rise: 10, size: 0.08, colors: CELL_LIQUOR, alpha: 0.7 });
  return true;
}

// The battery bank: a stone-footed oak rack of four tall glass cells, each filled with glowing lime lye to its share of the
// bank's charge, tied with a copper bus bar and brass terminals. Sparks jump the gap while it charges or gives. Any other
// kind goes on to the relay's cell rack (finds-art.js).
function drawBatteryBank(frame, site) {
  if (site.kind !== "bank") return drawCellRack(frame, site);
  const reading = colony.power?.reading;
  const live = Boolean(reading?.chargeW || reading?.bankW);
  const beat = machineBeat("bank", live ? "running" : "idle");
  const fill = colony.bankPercent?.() ?? 0;
  frameBlock(frame, 0.1, 0.14, 1.8, 1.7, 1, 4, LOOK.rock);
  frameBlock(frame, 0.2, 0.26, 1.6, 1.46, 5, 3, LOOK.plank);
  for (let cell = 0; cell < 4; cell++) {
    const u = 0.3 + (cell % 2) * 0.78;
    const v = 0.36 + Math.floor(cell / 2) * 0.66;
    const level = Math.max(0, Math.min(1, (fill - cell * 25) / 25));
    frameBlock(frame, u, v, 0.64, 0.5, 8, 24, CELL_GLASS);
    if (level > 0) frameBlock(frame, u + 0.06, v + 0.06, 0.52, 0.38, 9, Math.max(2, Math.round(21 * level)), live && beat % 2 ? CELL_LIQUOR.map(() => "#f6ffb0") : CELL_LIQUOR);
    frameBlock(frame, u + 0.04, v + 0.04, 0.56, 0.42, 32, 2, LOOK.copper);
    frameBlock(frame, u + 0.24, v + 0.18, 0.14, 0.14, 34, 3, frontierItemColor.Fittings ?? LOOK.metal);
  }
  // The bus bar tying the cells together, and the lead down to the generator's pole.
  frameBlock(frame, 0.54, 0.54, 0.84, 0.1, 37, 2, LOOK.copper);
  frameBlock(frame, 0.54, 1.2, 0.84, 0.1, 37, 2, LOOK.copper);
  frameBlock(frame, 0.5, 0.54, 0.1, 0.76, 37, 2, LOOK.copper);
  frameBlock(frame, 1.82, 0.4, 0.1, 0.1, 5, 36, LOOK.plank);
  if (live) drawMachinePuffs(frame, 0.92, 0.84, 38, beat, { count: 2, rise: 9, size: 0.08, colors: ["#ffffff", "#fff6a8", "#e8d24a"], alpha: 0.9 });
  return true;
}

// Someone washed in the last tenth of a day: the tub is still full of suds.
function washed() {
  const fresh = Object.values(colony.washHouse?.fresh ?? {});
  return fresh.some(at => colony.tick - at < colony.dayTicks() * 6);
}

// Badges for the stations that take no batch: the jetty (its fishing grounds) and the field lab (its project).
function stillMachineState(key) {
  if (key === "jetty") {
    const fish = colony.nodes.filter(node => node.item === "Fish").reduce((sum, node) => sum + node.remaining, 0);
    return ["idle", `The fishing grounds are open: ${fish} fish to catch`];
  }
  if (key === "lab") {
    const pick = colony.researchPick?.();
    return ["idle", pick ? `Ready for project work on ${pick.label}` : "Ready for the next research project"];
  }
  if (key === "mast" && !colony.industryOperator?.("mast")) return ["idle", colony.mastStatus()];
  if (key === "scout") return ["idle", colony.scoutStatus()];
  if (key === "pump") return [colony.pumpRunning?.() ? "running" : "idle", colony.pumpStatus()];
  if (key === "tank") return ["idle", colony.tankStatus()];
  if (key === "retort" && !colony.industryOperator?.("retort")) return ["idle", colony.retortStatus()];
  if (key === "tar") return ["idle", colony.tarTankStatus()];
  if (key === "ash") return ["idle", colony.ashPanStatus()];
  if (key === "leach" && !colony.industryOperator?.("leach")) return ["idle", colony.leachStatus()];
  if (key === "wash" && !colony.industryOperator?.("wash")) return ["idle", colony.washStatus()];
  if (key === "cell" && !colony.industryOperator?.("cell")) return ["idle", colony.cellBenchStatus()];
  if (key === "bank") return [colony.power?.reading?.chargeW || colony.power?.reading?.bankW ? "running" : "idle", colony.bankStatus()];
  if (key === "rack") return [colony.power?.reading?.rackW ? "running" : "idle", colony.rackStatus()];
  if (key === "transmitter") return [colony.relayLit() ? "running" : "idle", colony.transmitterStatus()];
  return null;
}

// I1 Process ticket 3: the buried clay pipe as a clay-brown trench line on the ground, a strip toward each piped
// neighbour (the pump and tank are stations; their art comes in its own ticket).
function drawWaterPipes() {
  const pipes = colony.fluids?.pipes ?? [];
  if (!pipes.length) return;
  const piped = new Set(pipes.map(pipe => frontierKey(pipe.tile)));
  for (const { tile: [x, y] } of pipes) {
    floor(x + 0.38, y + 0.38, 0.24, 0.24, 1, "#9a6a4ac0", "#6e4a33");
    for (const [dx, dy] of frontierSteps) {
      if (!piped.has(frontierKey([x + dx, y + dy]))) continue;
      floor(x + 0.38 + Math.min(dx, 0) * 0.38 + Math.max(dx, 0) * 0.24, y + 0.38 + Math.min(dy, 0) * 0.38 + Math.max(dy, 0) * 0.24,
        dx ? 0.38 : 0.24, dy ? 0.38 : 0.24, 1, "#9a6a4ac0", null);
    }
  }
}

// I2 Freight ticket 2: gravel roads (frontier/roads.js), under everything: a packed ochre-grey bed, darker kerb stones
// on the sides with no road beside them, and crisp pebbles placed by the tile (no randomness, so frames never flicker).
const ROAD_BED = "#a08d6c";
const ROAD_KERB = "#5e5040";
const ROAD_PEBBLES = ["#d6c7a4", "#7b6a52", "#c2a878", "#4d4236"];
function drawRoads() {
  const tiles = colony.roads?.tiles ?? [];
  if (!tiles.length) return;
  const laid = new Set(tiles.map(frontierKey));
  for (const [x, y] of tiles) {
    floor(x, y, 1, 1, 0, ROAD_BED, null);
    for (const [dx, dy] of frontierSteps) {
      if (!laid.has(frontierKey([x + dx, y + dy]))) floor(dx > 0 ? x + 0.9 : x, dy > 0 ? y + 0.9 : y, dx ? 0.1 : 1, dy ? 0.1 : 1, 0, ROAD_KERB, null);
    }
    for (let index = 0; index < 5; index++) {
      const seed = (x * 73856093 ^ y * 19349663 ^ index * 83492791) >>> 0;
      const u = 0.16 + (seed % 61) / 100;
      const v = 0.16 + ((seed >>> 8) % 61) / 100;
      floor(x + u, y + v, 0.07, 0.07, 0, ROAD_PEBBLES[(seed >>> 16) % ROAD_PEBBLES.length], null);
    }
  }
}

// I2 Freight ticket 4: a timber bridge (frontier/bridges.js): tarred piles at each span tile, a deck of warm planks laid
// across the way it runs with dark gaps between, and a rail on each side. A paid bridge shows only its piles.
const BRIDGE_PLANK = ["#d29a5c", "#a46c38", "#744a24"];
function drawBridges() {
  for (const bridge of colony.bridges?.list ?? []) {
    const [dx, dy] = [Math.sign(bridge.to[0] - bridge.from[0]), Math.sign(bridge.to[1] - bridge.from[1])];
    for (const [x, y] of bridge.tiles) {
      for (const side of [0.12, 0.76]) block(x + (dx ? 0.44 : side), y + (dy ? 0.44 : side), 0.12, 0.12, -4, 6, ["#4a3a2a", "#2f251b", "#201913"]);
      if (bridge.status !== "built") continue;
      for (let plank = 0; plank < 4; plank++) {
        const u = plank * 0.25 + 0.02;
        block(x + (dx ? u : 0.06), y + (dy ? u : 0.06), dx ? 0.21 : 0.88, dy ? 0.21 : 0.88, 2, 2, BRIDGE_PLANK);
      }
      for (const side of [0.04, 0.9]) block(x + (dx ? 0 : side), y + (dy ? 0 : side), dx ? 1 : 0.06, dy ? 1 : 0.06, 4, 5, BRIDGE_PLANK);
    }
  }
}

// I2 Freight ticket 5: the second camp (frontier/outpost.js): a packed-earth yard with a plank lean-to over its depot
// heaps, a stone fire ring with embers by the door; while paying, stakes and the timber and stone set aside.
function drawOutpost(site) {
  const frame = structureFrame(site, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const built = site.status === "built";
  frameFloor(frame, 0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE, 1, built ? "#86704e" : "#7a684c90", "#c9ad7e");
  if (!built) {
    for (const [u, v] of [[0.08, 0.08], [1.82, 0.08], [0.08, 1.82], [1.82, 1.82]]) frameBlock(frame, u, v, 0.1, 0.1, 1, 12, LOOK.plank);
    if (site.boards) frameBlock(frame, 0.35, 0.5, 0.6, 0.4, 1, 2 + 2 * site.boards, LOOK.plank);
    if (site.stone) frameBlock(frame, 1.05, 0.5, 0.55, 0.45, 1, 2 + site.stone, [LOOK.stone, "#6e695f", "#54504a"]);
    return;
  }
  frameBlock(frame, 0.12, 0.12, 1.76, 0.9, 1, 2, [LOOK.stone, "#6e695f", "#54504a"]);
  for (const u of [0.16, 1.74]) for (const v of [0.16, 0.9]) frameBlock(frame, u, v, 0.1, 0.1, 3, 20, LOOK.plank);
  frameBlock(frame, 0.1, 0.1, 1.8, 0.95, 23, 3, LOOK.roof);
  const heaps = OUTPOST_ITEMS.filter(item => site.depot[item] > 0);
  heaps.forEach((item, index) => frameBlock(frame, 0.22 + index * 0.4, 0.3, 0.34, 0.5, 3, 2 + Math.min(14, site.depot[item]), frontierItemColor[item]));
  frameBlock(frame, 0.75, 1.35, 0.5, 0.4, 1, 3, ["#8a8378", "#5f5a52", "#45413b"]);
  frameFloor(frame, 0.85, 1.43, 0.3, 0.24, 4, nightDepth() > 0.5 ? "#ffb347" : "#e2683a", null);
}

// I2 Freight ticket 6: the motor depot (frontier/spirit.js): a cobbled yard with a copper pot still and its column, a
// riveted spirit tank whose sight glass shows the level, and a plank wagon bay under a red roof; while paying, stakes and
// the timber, stone and fittings set aside.
function drawMotorDepot(site) {
  const frame = structureFrame(site, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const built = site.status === "built";
  frameFloor(frame, 0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE, 1, built ? "#8d877c" : "#7a684c90", "#c9ad7e");
  if (!built) {
    for (const [u, v] of [[0.08, 0.08], [1.82, 0.08], [0.08, 1.82], [1.82, 1.82]]) frameBlock(frame, u, v, 0.1, 0.1, 1, 12, LOOK.plank);
    if (site.boards) frameBlock(frame, 0.3, 0.45, 0.6, 0.4, 1, 2 + 2 * site.boards, LOOK.plank);
    if (site.stone) frameBlock(frame, 1.05, 0.45, 0.55, 0.45, 1, 2 + site.stone, LOOK.rock);
    if (site.fittings) frameBlock(frame, 0.6, 1.15, 0.4, 0.3, 1, 2 + 2 * site.fittings, LOOK.metal);
    return;
  }
  // Wagon bay: posts and a roof over the far half.
  for (const u of [0.1, 1.8]) for (const v of [0.1, 0.85]) frameBlock(frame, u, v, 0.1, 0.1, 1, 22, LOOK.plank);
  frameBlock(frame, 0.06, 0.06, 1.88, 0.95, 23, 3, LOOK.roof);
  frameFloor(frame, 0.2, 0.2, 1.6, 0.7, 2, "#3c383255", null);
  // Still: a copper pot on a brick firebox, its column and the worm.
  frameBlock(frame, 0.2, 1.2, 0.55, 0.55, 1, 4, LOOK.brick);
  frameBlock(frame, 0.25, 1.25, 0.45, 0.45, 5, 10, LOOK.copper);
  frameBlock(frame, 0.4, 1.4, 0.14, 0.14, 15, 14, LOOK.copper);
  frameFloor(frame, 0.32, 1.62, 0.3, 0.1, 3, nightDepth() > 0.5 ? "#ffb347" : "#e2683a", null);
  // Spirit tank: riveted steel with a sight glass that fills with the spirit held.
  frameBlock(frame, 1.1, 1.15, 0.65, 0.6, 1, 16, LOOK.metal);
  const level = Math.min(1, colony.fluidHeld("Spirit") / SPIRIT_CAPACITY);
  frameBlock(frame, 1.12, 1.72, 0.08, 0.04, 2, 14, ["#2c3a3e", "#2c3a3e", "#2c3a3e"]);
  if (level > 0) frameBlock(frame, 1.12, 1.71, 0.08, 0.05, 2, Math.max(1, Math.round(14 * level)), ["#9fe0ff", "#5cb8e0", "#3a8fb5"]);
}

// I2 Freight ticket 7: the motor wagon (frontier/wagon.js): a steel-railed flatbed on four dark wheels, a plank cab at
// the front with a glass screen, its load heaped behind, and a puff of spirit smoke from the stack while it drives.
function drawWagon() {
  const place = colony.wagonPlace();
  if (!place) return;
  const { x, y, dx, dy } = place;
  const across = [dy, dx];
  for (const along of [-0.3, 0.3]) for (const side of [-1, 1]) {
    const [wx, wy] = iso(x + dx * along + across[0] * side * 0.3, y + dy * along + across[1] * side * 0.3, 4);
    pen.beginPath();
    pen.ellipse(wx, wy, 4, 4, 0, 0, Math.PI * 2);
    pen.fillStyle = "#1f1b17";
    pen.fill();
    pen.strokeStyle = "#7d7468";
    pen.stroke();
  }
  block(x - 0.42, y - 0.42, 0.84, 0.84, 5, 4, LOOK.metal);
  const cab = [x + dx * 0.2 - 0.18, y + dy * 0.2 - 0.18];
  block(cab[0], cab[1], 0.36, 0.36, 9, 12, LOOK.plank);
  floor(cab[0] + dx * 0.1 + 0.08, cab[1] + dy * 0.1 + 0.08, 0.2, 0.2, 21, "#9fd3e0", "#3c3832");
  const cargo = OUTPOST_ITEMS.filter(item => colony.wagonHeld(item) > 0);
  cargo.forEach((item, index) => block(x - dx * 0.22 - 0.12 + index * 0.06, y - dy * 0.22 - 0.12, 0.24, 0.24, 9, 2 + Math.min(10, colony.wagonHeld(item)), frontierItemColor[item]));
  // Ticket 9: a fuel gauge over the cab, one notch a spirit on board (amber when empty).
  const fuel = colony.wagonFuel();
  const [gx, gy] = iso(x, y, 38);
  pen.fillStyle = "#1f1b17";
  pen.fillRect(gx - 9, gy - 2, 18, 4);
  pen.fillStyle = fuel > 0 ? "#7fdc8f" : "#f2b84b";
  pen.fillRect(gx - 8, gy - 1, fuel > 0 ? Math.min(16, fuel * 6) : 3, 2);
  const moving = ["out", "back"].includes(colony.wagon.leg);
  const [sx, sy] = iso(cab[0] + 0.3, cab[1], 24);
  block(cab[0] + 0.26, cab[1], 0.06, 0.06, 21, 6, LOOK.metal);
  if (moving) {
    const puff = (colony.time * 2) % 1;
    pen.beginPath();
    pen.arc(sx - puff * 6, sy - 6 - puff * 10, 2 + puff * 4, 0, Math.PI * 2);
    pen.fillStyle = `rgba(210, 205, 195, ${0.6 - puff * 0.5})`;
    pen.fill();
  }
}

// I2 Freight ticket 10: the canal (frontier/canal.js): a plank landing on piles from shore to water, a cut tile as a water
// channel with a plank footbridge across (bare earth while undug), and the barge, a tarred hull with its load and a pole.
function drawLanding(end) {
  const [x, y] = end.landing;
  const [wx, wy] = end.water;
  block(Math.min(x, wx) + 0.15, Math.min(y, wy) + 0.15, Math.abs(wx - x) + 0.7, Math.abs(wy - y) + 0.7, 0, 3, LOOK.plank);
}

function drawCutTile([x, y], dug) {
  if (!dug) { floor(x + 0.1, y + 0.1, 0.8, 0.8, 1, "#75634a", "#574936"); return; }
  floor(x, y, 1, 1, 0, LOOK.water, LOOK.shallows);
  block(x + 0.35, y, 0.3, 1, 3, 2, LOOK.plank);
}

function drawBarge() {
  const place = colony.bargePlace();
  if (!place) return;
  const { x, y, dx } = place;
  const long = dx ? [0.9, 0.5] : [0.5, 0.9];
  block(x - long[0] / 2, y - long[1] / 2, long[0], long[1], 1, 5, ["#4a3a2a", "#3a2c20", "#2b2118"]);
  const cargo = OUTPOST_ITEMS.filter(item => colony.bargeHeld(item) > 0);
  cargo.forEach((item, index) => block(x - 0.3 + index * 0.15, y - 0.15, 0.2, 0.3, 6, 2 + Math.min(10, colony.bargeHeld(item)), frontierItemColor[item]));
  if (["out", "back"].includes(colony.canal.barge.leg)) line([iso(x + 0.3, y, 6), iso(x + 0.45, y - 0.2, 34)], "#a07a52", 2);
}

// A fishing ground: a dark eddy at the bank with fish turning in it, more while it is full (none once fished out).
function drawFishGround(node) {
  const [nx, ny] = node.tile;
  floor(nx + 0.12, ny + 0.16, 0.72, 0.64, 0, "#2f566a66", "#8fc1d2");
  for (let count = 0; count < Math.min(node.remaining, 3); count++) {
    block(nx + 0.24 + count * 0.2, ny + 0.3 + (count % 2) * 0.18, 0.18, 0.08, 1, 2, frontierItemColor.Fish);
  }
}

// M5.8 Households ticket 4: a bunkhouse, the same 2 x 2 as a shelter but taller: brick walls on a stone footing, two rows of
// glazed windows (one per bunk), a long timber roof with two chimneys. Staged boards, bricks and furniture stand on the plot.
function drawBunkhouse(site) {
  const frame = structureFrame(site, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const built = site.status === "commissioned";
  frameFloor(frame, 0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE, 1, built ? "#7a6a4c" : "#76664d90", "#c9ad7e");
  if (!built) {
    const piles = [["Boards", 0.3, 0.4], ["Bricks", 1.1, 0.4], ["Glass", 0.3, 1.15], ["Furniture", 1.1, 1.15]];
    for (const [item, u, v] of piles) if (site.staged[item]) frameBlock(frame, u, v, 0.55, 0.45, 1, 2 + 2 * site.staged[item], frontierItemColor[item]);
    return;
  }
  frameBlock(frame, 0.18, 0.22, 1.64, 1.5, 1, 3, [LOOK.stone, "#6e695f", "#54504a"]);
  frameBlock(frame, 0.22, 0.26, 1.56, 1.42, 4, 18, LOOK.brick);
  frameBlock(frame, 0.19, 0.23, 1.62, 1.48, 21, 2, LOOK.plank);
  const entranceFar = frame.pad().v > STOCKPILE_SIZE / 2;
  const faceV = entranceFar ? 1.68 : 0.26 - 0.04;
  const glass = nightDepth() > 0.5 ? SHELTER_LIT : SHELTER_GLASS;
  frameBlock(frame, 0.84, faceV, 0.32, 0.04, 4, 10, [LOOK.ink, LOOK.ink, LOOK.ink]);
  for (const u of [0.36, 1.36]) frameBlock(frame, u, faceV, 0.26, 0.04, 7, 5, glass);
  for (const u of [0.36, 0.86, 1.36]) frameBlock(frame, u, faceV, 0.26, 0.04, 15, 4, glass);
  frameBlock(frame, 0.1, 0.16, 1.8, 1.62, 23, 3, LOOK.roof);
  frameBlock(frame, 0.24, 0.3, 1.52, 1.34, 26, 3, LOOK.roof);
  frameBlock(frame, 0.45, 0.55, 1.1, 0.84, 29, 3, LOOK.roof);
  for (const u of [0.35, 1.4]) frameBlock(frame, u, 0.4, 0.22, 0.22, 28, 9, LOOK.brick);
  drawChimneySmoke(frame, site, 37);
}

// A home's name on the map and in its card: Shelter N, Cabin N (once its shelter is upgraded) or Bunkhouse N.
function homeName(site) {
  const number = site.id.split("-")[1];
  if (site.kind === "bunkhouse") return `Bunkhouse ${number}`;
  return colony.cabins?.[colony.shelters.indexOf(site)]?.status === "commissioned" ? `Cabin ${number}` : `Shelter ${number}`;
}

// The farm plot and camp-growth fields (moved from frontier-art.js with Look 2 C1, which added the blight look).
function drawFrontierFarm(farm) {
  const frame = structureFrame(farm, FARM_SIZE, FARM_SIZE);
  const ready = farm.crop === "ready";
  const soil = farm.status !== "commissioned" ? "#76664d90" : ready ? "#6b6a3c" : "#5e4a38";
  frameFloor(frame, 0, 0, FARM_SIZE, FARM_SIZE, 1, soil, ready ? "#e2d385" : "#ae996b");
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.72, 0.72, 1, "#608e9b70", "#9dd1cc");
  if (farm.status !== "commissioned") {
    if (farm.staged.Wood) frameBlock(frame, 0.26, 0.3, 0.57, 0.44, 1, 8, frontierItemColor.Wood);
    if (farm.staged.Stone) frameBlock(frame, 0.26, 0.3, 0.57, 0.44, 1, 3 + 2 * farm.staged.Stone, frontierItemColor.Stone);
    return;
  }
  // Crop rows run along the frame's width, so a turned farm still reads as rows: dark furrows,
  // the plants at their growth stage (life-art.js: sprouts to ripe heads that ripple in the wind)
  // and a post at each corner.
  // Look 2 C1: blight browns a share of the plants as the harvest it hits comes near (effect-art.js).
  const stage = cropStage(farm);
  const sway = cropSwayFrame(stage);
  const blight = cropBlight(stage);
  for (let row = 0; row < 4; row++) {
    const u = 0.19 + row * 0.46;
    frameFloor(frame, u, 0.16, 0.23, 1.65, 2, "#43342a");
    for (let column = 0; column < 5; column++) {
      const v = 0.23 + column * 0.32;
      drawCropPlant(frame, u, v, stage, sway, blight > 0 && plantBlighted(blight, farm, row, column), row, column);
    }
  }
  for (const [u, v] of [[0.0, 0.0], [1.9, 0.0], [0.0, 1.9], [1.9, 1.9]]) frameBlock(frame, u, v, 0.1, 0.1, 1, 6, LOOK.plank);
}
