"use strict";

// Look 2 B2 `art-worker-actions`: workers show what they are doing (chop, mine, dig, pick,
// hammer, hoe, haul, eat, sit, sleep), each work pose a loop of whole frames from the animation
// clock so the Pixi renderer can bake each frame once. Runs the real art code against a
// recording pen and a real colony.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { FrontierColony: Colony, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const root = path.join(__dirname, "..");

function makePen() {
  const calls = [];
  let current = [];
  const pt = p => p.map(n => n.toFixed(1)).join(",");
  return {
    calls,
    globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1,
    beginPath() { current = []; },
    moveTo(x, y) { current.push([x, y]); },
    lineTo(x, y) { current.push([x, y]); },
    quadraticCurveTo(cx, cy, x, y) { current.push([cx, cy], [x, y]); },
    ellipse(x, y) { current.push([x, y]); },
    closePath() {},
    fill() { calls.push(`f${this.fillStyle}:${current.map(pt).join(" ")}`); },
    stroke() { calls.push(`s${this.strokeStyle}:${current.map(pt).join(" ")}`); },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setLineDash() {}, drawImage() {},
    clearRect() {}, fillRect() {}, strokeRect() {}, arc() {}, rect() {}, bezierCurveTo() {},
    measureText: () => ({ width: 10 }), fillText() {}, strokeText() {},
  };
}

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, seed: 197,
  size: "standard", patchSettings: FRONTIER_PATCH_DEFAULTS });
const pen = makePen();
const sandbox = {
  colony, pen, ctx: pen, selected: 0, reduced: false, selectedPile: "stockpile-1",
  iso: (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z],
  mapPoint: p => p, screenPoint: p => p, camera: { x: 0, y: 0, zoom: 1 },
  canvas: { width: 1200, height: 800 }, STOCKPILE_SIZE: 2, BENCH_WIDTH: 2, FARM_SIZE: 2,
  INDUSTRY: { charcoal: { label: "Pit" }, furnace: { label: "Furnace" } },
  matchMedia: () => ({ matches: false }), performance: { now: () => 0 },
  pileLabel: id => id, frontierDeliveryDestination: () => "camp", createMapBadges: () => () => {},
  Math, Number, Object, Array, JSON, Set, Map, Boolean, String, WeakMap, console,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
for (const file of ["anim-clock.js", "item-art.js", "canvas-art.js", "worker-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const run = code => vm.runInContext(code, context);
const workerAction = run("workerAction");

// --- 1. A real run shows the crew at its jobs, not just walking and standing ---
const seen = new Map();
for (let t = 0; t < 30000; t++) {
  colony.step();
  if (t % 10) continue;
  for (const worker of colony.workers) {
    const { action } = workerAction(worker);
    if (!seen.has(action)) seen.set(action, { tick: colony.tick, stage: worker.job?.stage ?? null, cargo: workerAction(worker).cargo });
  }
}
for (const action of ["walk", "haul", "chop", "mine", "hammer", "eat"]) {
  assert.ok(seen.has(action), `the crew is seen to ${action} on v7 197 (seen: ${[...seen.keys()].join(", ")})`);
}
assert.equal(seen.get("haul").cargo !== null, true, "a haul pose carries an item");
assert.ok(["gather", "clear"].includes(seen.get("chop").stage), "chopping is felling or clearing");
assert.ok(["craft", "fabricate", "process", "build"].includes(seen.get("hammer").stage), "hammering is building or making");

// A walking worker is never shown at work, and a work pose needs the job tile.
const walker = colony.workers.find(worker => worker.nextTile && !worker.haul?.pickedUp && worker.job?.stage !== "deliver");
if (walker) assert.ok(["walk", "eat"].includes(workerAction(walker).action), "a walking worker walks");

// --- 2. Every pose paints, and its four frames move ---
const worker = colony.workers[0];
const paint = (action, frame, extra = {}) => {
  const mark = pen.calls.length;
  run("drawWorker")(Object.assign(Object.create(worker), { x: 10.5, y: 10.5, nextTile: null, facing: "south" }), false,
    { action, frame, stride: 0, cargo: null, ...extra });
  return pen.calls.slice(mark);
};
const WORK = ["chop", "mine", "dig", "pick", "hammer", "hoe", "fish", "stir", "eat", "sit", "sleep"];
const stand = paint("stand", 0).join("|");
for (const action of WORK) {
  const frames = [0, 1, 2, 3].map(frame => paint(action, frame).join("|"));
  assert.notEqual(frames[0], stand, `${action} differs from standing`);
  assert.ok(new Set(frames).size >= 2, `${action} moves between frames`);
  assert.equal(paint(action, 2).join("|"), frames[2], `${action} frame 2 paints the same every time (bakes once)`);
}
for (const [action, tool] of [["chop", "#9aa3a5"], ["mine", "#687174"], ["hammer", "#687174"]]) {
  assert.ok(paint(action, 2).some(call => call.includes(tool)), `${action} shows its tool`);
}
const lskin = run("LOOK.skin[1]");
assert.ok(paint("haul", 0, { cargo: "Wood" }).some(call => call.startsWith(`f${lskin}`)), "a hauler's hands show");
assert.ok(paint("haul", 0, { cargo: "Wood" }).length > paint("haul", 0).length, "the carried item is drawn");

// A seated worker's head is lower than a standing one's.
const topOf = calls => Math.min(...calls.flatMap(call => call.split(":")[1].split(" ").map(p => Number(p.split(",")[1]))));
assert.ok(topOf(paint("sit", 0)) > topOf(stand.split("|")) + 3, "a seated worker sits lower");

// --- 3. Frames come from the animation clock; reduced motion holds frame 0 ---
const busy = Object.assign(Object.create(worker), { gathered: true, gatherIndex: 1 });
const framesAt = () => [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2].map(s => { run(`animClock.tick(${s * 1000})`); return workerAction(busy).frame; });
assert.ok(new Set(framesAt()).size > 1, "a seated worker's pose steps with the clock");
assert.ok(["sit", "sleep"].includes(workerAction(busy).action), "a worker gathered at the fire sits or sleeps");
run("animClock.reduced = true");
assert.deepEqual([...new Set(framesAt())], [0], "reduced motion holds the first frame");
run("animClock.reduced = false");

// --- 4. A meal shows the eat pose for a moment ---
const eater = colony.workers[1];
const saved = { nextTile: eater.nextTile, job: eater.job, haul: eater.haul };
Object.assign(eater, { nextTile: null, job: null, haul: null });
workerAction(eater);
eater.meals++;
assert.equal(workerAction(eater).action, "eat", "a worker who just ate shows the eat pose");
colony.tick += run("EAT_SHOW_TICKS");
assert.notEqual(workerAction(eater).action, "eat", "the eat pose ends");
colony.tick -= run("EAT_SHOW_TICKS");
eater.meals--;
Object.assign(eater, saved);

// --- 5. The WebGL map keys its worker textures by pose and frame ---
const pixi = fs.readFileSync(path.join(root, "pixi-renderer.js"), "utf8");
assert.match(pixi, /const pose = workerAction\(worker\)/, "workerLook asks worker-art.js for the pose");
assert.match(pixi, /\$\{pose\.action\}\|\$\{pose\.frame\}/, "the worker texture key holds the pose and its frame");

console.log(`frontier-worker-art: ok (${[...seen.keys()].join(", ")})`);
