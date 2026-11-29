"use strict";

// Headless check that rotated drawings land on the right tiles.
// It stubs the canvas, runs the real art code for each facing, and inspects the
// polygons it paints. A rotated building's frame must cover its own footprint.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const F = require("../frontier");

const root = path.join(__dirname, "..");

// Same projection the game uses, so polygons land where the screen would.
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];

function makePen() {
  const polygons = [];
  let current = null;
  return {
    polygons,
    beginPath() { current = []; },
    moveTo(x, y) { current.push([x, y]); },
    lineTo(x, y) { current.push([x, y]); },
    closePath() {},
    fill() { if (current && current.length) polygons.push(current.slice()); },
    stroke() { if (current && current.length) polygons.push(current.slice()); },
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setLineDash() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    measureText: () => ({ width: 10 }),
    fillText() {},
    strokeText() {},
  };
}

const pen = makePen();
const sandbox = {
  pen,
  iso,
  mapPoint: ([x, y]) => [x, y],
  canvas: { width: 1200, height: 800 },
  camera: { zoom: 1, x: 0, y: 0 },
  reduced: false,
  selected: 0,
  colony: {
    industryOperator: () => null,
    industry: {},
    configuration: { seed: 197 },
    map: { width: 32, height: 32, camp: [16, 16] },
    surface: () => "grass",
    workers: [],
    piles: () => [],
    power: {},
    logistics: {},
  },
  Math, Number, Object, Array, JSON, Set, Map, Boolean, String, isFinite,
  createMapBadges: () => () => {},
  workerPose: () => ({ facing: "south", dx: 0, dy: 1, facesViewer: true }),
  drawWorker: () => {},
  frontierDeliveryDestination: () => "camp",
  pileLabel: id => id,
  INDUSTRY: {},
  INDUSTRY_OUTPUT: 4, PIT_MIN_WATTS: 30,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
for (const file of ["item-art.js", "canvas-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const structureFrame = vm.runInContext("structureFrame", context);
// Values from the sandbox realm are converted to plain host arrays for comparison.
const plain = point => [Number(point[0]), Number(point[1])];
const drawFrontierMachine = vm.runInContext("drawFrontierMachine", context);
assert.equal(typeof structureFrame, "function", "structureFrame should exist");
assert.equal(typeof drawFrontierMachine, "function", "drawFrontierMachine should exist");

// --- 1. A frame covers exactly its own footprint in every facing ------------
const tile = [10, 10];
for (const [orientation, name] of F.FRONTIER_ORIENTATIONS.entries()) {
  const frame = structureFrame({ tile, orientation }, 2, 2);
  const expected = F.frontierFootprint(tile, 2, 2, orientation).map(([x, y]) => `${x},${y}`).sort();
  const covered = [];
  for (let u = 0; u < 2; u++) {
    for (let v = 0; v < 2; v++) {
      covered.push(plain(frame.at(u, v)).join(","));
    }
  }
  assert.deepEqual(covered.sort(), expected, `${name} frame covers its own footprint`);
}

// --- 2. A 2x1 building turns its footprint ------------------------------
const south = structureFrame({ tile, orientation: 0 }, 2, 1);
assert.deepEqual([plain(south.at(0, 0)), plain(south.at(1, 0))], [[10, 10], [11, 10]], "south bench runs along x");
const west = structureFrame({ tile, orientation: 1 }, 2, 1);
assert.deepEqual([plain(west.at(0, 0)), plain(west.at(1, 0))], [[10, 10], [10, 11]], "west bench runs along y");

// --- 3. A 3x2 workshop turns its footprint ------------------------------
const wide = structureFrame({ tile, orientation: 0 }, 3, 2);
const wideTiles = new Set();
for (let u = 0; u < 3; u++) for (let v = 0; v < 2; v++) wideTiles.add(plain(wide.at(u, v)).join(","));
assert.deepEqual([...wideTiles].sort(), F.frontierFootprint(tile, 3, 2, 0).map(([x, y]) => `${x},${y}`).sort());

const tall = structureFrame({ tile, orientation: 3 }, 3, 2);
const tallTiles = new Set();
for (let u = 0; u < 3; u++) for (let v = 0; v < 2; v++) tallTiles.add(plain(tall.at(u, v)).join(","));
assert.deepEqual([...tallTiles].sort(), F.frontierFootprint(tile, 3, 2, 3).map(([x, y]) => `${x},${y}`).sort());
assert.equal(tallTiles.size, 6, "an east-facing 3x2 still covers six tiles");

// --- 3b. A rectangle keeps its footprint's box, in every facing and size ----
// The bug this guards: a sub-tile rectangle used to come back one whole tile big, so the
// stockpile's planks and entrance pad spilled past its tiles. A full-footprint rectangle
// must equal the frame's own box, and a sub-tile rectangle must keep its exact size.
for (const [width, depth] of [[2, 2], [2, 1], [3, 2], [1, 1]]) {
  for (const [orientation, name] of F.FRONTIER_ORIENTATIONS.entries()) {
    const frame = structureFrame({ tile, orientation }, width, depth);
    const full = frame.rect(0, 0, width, depth);
    const box = frame.box;
    assert.deepEqual(
      [full.x, full.y, full.w, full.d],
      [box.x, box.y, box.w, box.d],
      `${name} ${width}x${depth} full rectangle equals its footprint box`,
    );
    // A quarter turn swaps the footprint's width and depth in world tiles.
    const turned = orientation % 2 === 1;
    assert.equal(full.w, turned ? depth : width, `${name} ${width}x${depth} world width`);
    assert.equal(full.d, turned ? width : depth, `${name} ${width}x${depth} world depth`);
  }
}

// Sub-tile rectangles keep their size and stay inside the footprint.
for (const [orientation, name] of F.FRONTIER_ORIENTATIONS.entries()) {
  const frame = structureFrame({ tile, orientation }, 2, 2);
  const turned = orientation % 2 === 1;
  for (const [u, v, uw, vd] of [[0.06, 0.04, 0.09, 1.92], [0.17, 0.17, 0.66, 0.66], [0.24, 0.24, 1.42, 1.35]]) {
    const r = frame.rect(u, v, uw, vd);
    // A turned frame swaps which world axis each local axis runs along.
    const [wantW, wantD] = turned ? [vd, uw] : [uw, vd];
    assert.ok(Math.abs(r.w - wantW) < 1e-9, `${name} sub-tile width ${uw}x${vd}`);
    assert.ok(Math.abs(r.d - wantD) < 1e-9, `${name} sub-tile depth ${uw}x${vd}`);
    assert.ok(r.x >= 10 - 1e-9 && r.y >= 10 - 1e-9, `${name} sub-tile starts inside the footprint`);
    assert.ok(r.x + r.w <= 12 + 1e-9 && r.y + r.d <= 12 + 1e-9, `${name} sub-tile stays inside the footprint`);
  }
}

// --- 3c. The entrance pad sits on the tile next to the doorway --------------
// A turned building's door moves to another edge, so its pad must move with it. The bug this
// guards: the pad was drawn at one fixed corner, so on three facings it sat away from the door.
for (const [orientation, name] of F.FRONTIER_ORIENTATIONS.entries()) {
  const entrance = F.frontierEntrance(tile, 2, 2, orientation);
  const frame = structureFrame({ tile, orientation, entrance }, 2, 2);
  const pad = frame.pad();
  const rect = frame.rect(pad.u, pad.v, 0.72, 0.72);
  // The pad's tile is the one its centre falls in.
  const padTile = [Math.floor(rect.x + 0.36), Math.floor(rect.y + 0.36)];
  const distance = Math.abs(padTile[0] - entrance[0]) + Math.abs(padTile[1] - entrance[1]);
  assert.equal(distance, 1, `${name} pad sits on the tile next to the doorway`);
}

// --- 4. Drawing a site paints inside its footprint's screen bounds ----------
const paintBounds = polygons => {
  const xs = polygons.flat().map(([x]) => x);
  const ys = polygons.flat().map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const screenBounds = orientation => {
  const tiles = F.frontierFootprint(tile, 2, 2, orientation);
  const corners = tiles.flatMap(([x, y]) => [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)]);
  return paintBounds([corners]);
};

for (const [orientation, name] of F.FRONTIER_ORIENTATIONS.entries()) {
  const site = {
    kind: "furnace",
    tile,
    orientation,
    entrance: F.frontierEntrance(tile, 2, 2, orientation),
    status: "commissioned",
    input: 0,
    output: 0,
    batches: 0,
    staged: {},
    autoFed: false,
    work: 0,
  };
  pen.polygons.length = 0;
  drawFrontierMachine(site);
  assert.ok(pen.polygons.length > 0, `${name} machine paints something`);
  const painted = paintBounds(pen.polygons.map(polygon => polygon.map(plain)));
  const [bx0, by0, bx1, by1] = screenBounds(orientation);
  // The machine rises above its footprint, so allow 40px of height and 2px of slack.
  assert.ok(painted[0] >= bx0 - 2 && painted[2] <= bx1 + 2, `${name} stays within its width`);
  // A box's base sits on its footprint, so its painted top rises above the back edge and its
  // near face can reach a little past the front edge in the iso projection. Allow for that.
  assert.ok(painted[0] >= bx0 - 2 && painted[2] <= bx1 + 2, `${name} stays within its width`);
  assert.ok(painted[1] >= by0 - 40 && painted[3] <= by1 + 12, `${name} stays within its depth`);
}

// --- 5. A small object in front of a large building draws after it -------------
// The bug this guards: whole-rectangle depth put a camp stake on the workshop's roof, because
// a 1x1 in front of a 3x2 corner had the same or a larger depth than the building.
// The real comparator the game uses, so this check fails if the game regresses.
const frontierStructureOrder = vm.runInContext("frontierStructureOrder", context);
const sortStructures = list => list.slice().sort(frontierStructureOrder);

const workshop = { name: "workshop", bounds: { x: 33, y: 28, w: 3, d: 2 } };
const behind = { name: "stake behind", bounds: { x: 31, y: 26, w: 1, d: 1 } };
// This stake sits in front of the workshop's left corner. Whole-rectangle depth hid it behind
// the building, so the workshop painted over it. The column comparison puts it in front.
const inFront = { name: "stake in front", bounds: { x: 31, y: 32, w: 1, d: 1 } };
const order = sortStructures([workshop, inFront, behind]).map(entry => entry.name);
assert.deepEqual(order, ["stake behind", "workshop", "stake in front"], "a stake in front draws after the workshop");

// --- 6. A label hangs over the middle of its structure ------------------------
// The bug this guards: labels anchored on the structure's first tile, so a 3 by 2 workshop's
// label sat a tile and a half away from the building and crowded its neighbours.
for (const [width, depth] of [[3, 2], [2, 2], [2, 1], [1, 1]]) {
  for (const [orientation, name] of F.FRONTIER_ORIENTATIONS.entries()) {
    const site = { tile, orientation, entrance: F.frontierEntrance(tile, width, depth, orientation) };
    const box = structureFrame(site, width, depth).box;
    const footprint = F.frontierFootprint(tile, width, depth, orientation);
    const xs = footprint.map(point => point[0]);
    const ys = footprint.map(point => point[1]);
    const expected = [(Math.min(...xs) + Math.max(...xs) + 1) / 2, (Math.min(...ys) + Math.max(...ys) + 1) / 2];
    const centre = [box.x + box.w / 2, box.y + box.d / 2];
    assert.ok(Math.abs(centre[0] - expected[0]) < 1e-9, `${name} ${width}x${depth} label centre x`);
    assert.ok(Math.abs(centre[1] - expected[1]) < 1e-9, `${name} ${width}x${depth} label centre y`);
  }
}

console.log("frontier rotation art: ok");
