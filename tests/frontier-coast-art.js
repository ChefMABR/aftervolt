"use strict";

// Look 2 C2 `art-coasts-cliffs`: rounded shore corners with sand fillets, bank faces with foam
// where land drops to the water, cliffs as rock masses with a sunlit top edge, flat ridges in far
// view, and rivers that shimmer toward their lake. Runs coast-art.js against a recording pen and a
// hand-drawn map; the full ground draw is covered by tests/frontier-render.js and tests/m01.js,
// and both renderers by tests/renderer-pixi.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const calls = [];
let shape = [];
const pen = {
  fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, globalAlpha: 1,
  save() {}, restore() {}, beginPath() { shape = []; }, moveTo(x, y) { shape.push([x, y]); }, lineTo(x, y) { shape.push([x, y]); }, closePath() {},
  fill() { calls.push({ name: "fill", style: pen.fillStyle, points: shape, alpha: pen.globalAlpha }); },
  stroke() { calls.push({ name: "stroke", style: pen.strokeStyle, points: shape }); },
};
// A map drawn in characters: ~ water, # cliff, . land.
let rows = [];
const biomeAt = (x, y) => rows[y]?.[x] === undefined ? "" : { "~": "water", "#": "cliff", ".": "silt" }[rows[y][x]];
const sandbox = {
  pen, Math, Set, Map, Number, JSON, parseInt,
  camera: { zoom: 1 }, reduced: false,
  farView: () => sandbox.camera.zoom < 0.5,
  mapPoint: ([x, y]) => [x - 2000, y - 2000], canvas: { width: 4000, height: 4000 },
  groundTiles: () => [],
  colony: { configuration: { seed: 197 }, map: null },
};
const context = vm.createContext(sandbox);
vm.runInContext("const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];", context);
// The ground hash and shade helpers live at the top of frontier-art.js.
const art = fs.readFileSync(path.join(root, "frontier-art.js"), "utf8");
vm.runInContext(art.slice(0, art.indexOf("const GROUND_INK")), context, { filename: "frontier-art.js" });
for (const file of ["anim-clock.js", "canvas-art.js", "coast-art.js"]) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
const run = code => vm.runInContext(code, context);
// Values from the sandbox carry its own Array prototype, so compare them as JSON.
const same = (actual, expected, message) => assert.equal(JSON.stringify(actual), JSON.stringify(expected), message);

const mapOf = lines => {
  rows = lines;
  const map = { width: lines[0].length, height: lines.length, biomeAt, cliff: (x, y) => biomeAt(x, y) === "cliff" };
  sandbox.colony.map = map;
  return map;
};
const shapes = lines => {
  const map = mapOf(lines);
  const tiles = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) tiles.push({ x, y, water: biomeAt(x, y) === "water", edges: [], color: "#93b068" });
  sandbox.tiles = tiles;
  run("coastShapes(tiles, colony.map, (x, y) => colony.map.biomeAt(x, y))");
  return (x, y) => tiles[y * map.width + x];
};
const look = run("LOOK");
const bank = run("COAST_BANK");

// 1. A lone land tile in a lake is cut round on every corner; its lips run only between the curves.
let at = shapes(["~~~", "~.~", "~~~"]);
assert.equal(at(1, 1).coast.cuts.length, 4, "an island tile rounds all four corners");
assert.ok(at(1, 1).edges.every(edge => edge.from === 0.5 && edge.to === 0.5), "a round island has no straight lip left");
const outline = run("coastLandOutline({ cuts: [[0, 0], [1, 0], [1, 1], [0, 1]] })");
assert.ok(outline.every(([u, v]) => Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.5) < 1e-9), "the island's outline is a circle about the tile centre");
assert.ok(at(1, 1).coast.faces.length === 2, "only the two sides that face the viewer get a bank face");

// 2. A bay: water with land on its west and north fills that corner with a sand fillet; the
// straight bands stop where the curve takes over.
at = shapes(["...", ".~~", ".~~"]);
same(at(1, 1).coast.fills, [[0, 0]], "the inner corner of a bay is filled");
const west = at(1, 1).edges.find(edge => edge.dx === -1);
assert.equal(west.color, look.shallows + "88", "water beside land keeps its shallows band");
assert.ok(west.from === 0.5 && west.to === 1, "the shallows band stops at the fillet");
// The land tile above the bay drops to the water in front; its face gives way to the fillet's own.
const north = at(1, 0);
assert.equal(north.edges.find(edge => edge.dy === 1).color, look.sand + "cc", "land beside water keeps its sand lip");
same(north.coast.faces.find(face => face.dy === 1), { dx: 0, dy: 1, from: 0.5, to: 1 }, "a bank face stops where the water beyond fills its corner");
assert.equal(at(1, 1).coast.faces, undefined, "water has no bank face of its own sides");

// 3. Painting: a bank face in the bank colours with foam along its foot, the fillet in sand.
calls.length = 0;
run("paintCoastUnder(tiles[1])");
assert.ok(calls.some(call => call.name === "fill" && call.style === bank[1]), "the bank face is painted");
assert.ok(calls.some(call => call.name === "stroke" && call.style === run("COAST_FOAM")), "foam runs along the water's edge");
calls.length = 0;
run("paintCoastOver(tiles[4])");
assert.ok(calls.some(call => call.name === "fill" && call.style === look.sand), "the fillet is sand");
assert.ok(calls.some(call => call.name === "fill" && call.style === look.shallows + "88"), "shallows follow the fillet's curve");
// Back-facing sides draw no face: land with water only behind it.
at = shapes(["~~~", "...", "..."]);
calls.length = 0;
run("paintCoastUnder(tiles[4])");
assert.equal((at(1, 1).coast.faces ?? []).length, 0, "a side that faces away has no bank face");
assert.ok(!calls.some(call => call.name === "fill" && (call.style === bank[1] || call.style === bank[2])), "nothing hangs behind the land");
// A staircase coast: every step is rounded on both sides, so it reads as a wavy diagonal.
at = shapes(["~~~.", "~~..", "~...", "...."]);
same(at(2, 1).coast.cuts, [[0, 0]], "a stair step's land corner is cut");
same(at(1, 1).coast.fills, [[1, 1]], "the water step beside it fills its corner");
// The map's border is not a shore.
at = shapes(["..", ".."]);
assert.ok([0, 1, 2, 3].every(i => !sandbox.tiles[i].coast), "the map's edge draws no shore");

// 4. Cliffs: a ridge's inner sides run to the tile edge, open sides step in, the back rim is lit.
mapOf(["....", ".##.", "...."]);
const cliffCalls = x => { calls.length = 0; run(`drawCliff({ x: ${x}, y: 1 })`); return calls.slice(); };
const lit = run("CLIFF_LIT");
const left = cliffCalls(1);
assert.ok(left.some(call => call.name === "stroke" && call.style === lit), "the cliff's top edge catches the sun");
assert.ok(left.filter(call => call.name === "fill").length >= 7, "faces are rock columns, not one box");
const top = left.filter(call => call.name === "fill" && run("CLIFF_TOP").includes(call.style)).at(-1).points;
assert.equal(top.length, 4, "the top is one quad");
const topX = top.map(point => {
  // Solve iso for x given the known rise: sx = 500 + (x - y) * 31, sy = 145 + (x + y) * 16 - z.
  const z = run(`11 + groundDrift(197, 1, 1, 4) * 8`);
  const a = (point[0] - 500) / 31, b = (point[1] - 145 + z) / 16;
  return (a + b) / 2;
});
assert.ok(Math.abs(Math.max(...topX) - 2) < 1e-6, "a side shared with the next cliff tile runs to the tile edge");
assert.ok(Math.min(...topX) > 1.1, "an open side steps in");
// Far view: a flat rock tile, lit on its open back sides.
calls.length = 0;
run("paintFarCliff({ x: 1, y: 1 })");
assert.ok(calls.some(call => call.style === lit + "cc"), "a far cliff keeps its lit edge");
assert.ok(calls.some(call => call.style === run("CLIFF_ROCK[0][2]")), "and its shaded front");

// 5. Rivers: water one tile wide flows toward the lake and its ripples move with the clock.
mapOf([
  "~~~.....",
  "~~~~~~~.",
  "~~~...~.",
  "......~.",
]);
const rivers = run("riverTiles()");
const flow = Object.fromEntries(rivers.map(tile => [tile.x + "," + tile.y, [tile.dx, tile.dy]]));
assert.ok(!flow["0,0"] && !flow["1,1"], "lake tiles do not flow");
same(flow["6,3"], [0, -1], "the river's far end flows up toward the lake");
same(flow["5,1"], [-1, 0], "the river flows along its channel into the lake");
assert.equal(run("riverTiles()"), rivers, "rivers are worked out once per map");
const ripples = run("[0, 400, 800].map(t => { animClock.tick(t); return riverRipples(riverTiles()[0]).map(r => r.s); })");
assert.notDeepEqual(ripples[0], ripples[1], "ripples move with the clock");
const streaks = (setup = "") => { calls.length = 0; run(`${setup}; for (let t = 0; t < 3200; t += 200) { animClock.tick(t); drawWaterGlints(t); }`); return calls.filter(call => call.name === "fill" && call.style === "#e6faf6").length; };
assert.ok(streaks() > 20, "the river shimmers");
assert.equal(streaks("reduced = true"), 0, "no shimmer under reduced motion");
assert.equal(streaks("reduced = false; animClock.reduced = true"), 0, "reduced motion turned on while playing stops the shimmer");
assert.equal(streaks("animClock.reduced = false; camera.zoom = 0.3"), 0, "no shimmer in far view");

console.log("frontier-coast-art: rounded shores, bank faces and foam, cliffs with lit edges, far ridges, river shimmer");
