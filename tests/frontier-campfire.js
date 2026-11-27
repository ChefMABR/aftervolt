"use strict";

// Operator voice ticket 3: idle crew gather at a campfire. This is a view-only feature, so the
// checks are that the simulation is untouched (real positions and the idle labels stay put),
// that an idle worker is drawn at the fire and a busy one is not, and that the fire lights only
// while someone sits there. Runs the real art code against a recording canvas.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Colony = require("../simulation");

const root = path.join(__dirname, "..");
const texts = [];
const ctx = new Proxy({ canvas: { width: 1200, height: 800 }, measureText: t => ({ width: String(t).length * 7 }),
  fillText: t => texts.push(t) }, {
  get: (target, key) => key in target ? target[key] : () => {},
  set: (target, key, value) => { target[key] = value; return true; },
});
const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, seed: 197,
  size: "standard", patchSettings: require("../frontier").FRONTIER_PATCH_DEFAULTS });
const sandbox = {
  colony, ctx, pen: ctx, selected: 0, reduced: false, selectedPile: "stockpile-1",
  iso: (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z],
  mapPoint: p => p, screenPoint: p => p, camera: { x: 0, y: 0, zoom: 1 },
  canvas: { width: 1200, height: 800 }, STOCKPILE_SIZE: 2, BENCH_WIDTH: 2, FARM_SIZE: 2,
  INDUSTRY: { charcoal: { label: "Pit" }, furnace: { label: "Furnace" } },
  pileLabel: id => id, frontierDeliveryDestination: () => "camp", createMapBadges: () => () => {},
  Math, Number, Object, Array, JSON, Set, Map, Boolean, String, WeakMap, console,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
for (const file of ["item-art.js", "canvas-art.js", "worker-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "badge-art.js", "coast-art.js", "life-art.js", "frontier-art.js"]) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
const run = code => vm.runInContext(code, context);

// A fire stands on a free tile near the camp.
const fire = run("campfireTile()");
assert.ok(fire && colony.walkable(fire), "the campfire stands on a walkable tile");
const [cx, cy] = colony.map.camp;
assert.ok(Math.hypot(fire[0] - cx, fire[1] - cy) < 10, "the campfire is near the camp");
assert.equal(run("campfireLit()"), false, "nobody has gathered yet, so the fire is out");

// Step until a worker is idle, then keep going: after the delay it is drawn at the fire.
let idle = null;
for (let i = 0; i < 40000 && !idle; i++) {
  colony.step();
  idle = colony.workers.find(worker => !worker.job && !worker.nextTile && !colony.workerAway(worker));
}
assert.ok(idle, "a worker goes idle on the default map");
const real = [idle.x, idle.y];
const index = colony.workers.indexOf(idle);
const label = colony.waitStatus(idle);
const start = run(`campfireView(colony.workers[${index}])`);
assert.deepEqual([start.x, start.y], real, "the view starts where the worker stands");

// Keep the worker idle by freezing the simulation, and advance only the clock.
const realTick = colony.tick;
const walked = [];
for (let t = 1; t <= 1200; t += 20) {
  colony.tick = realTick + t;
  const view = run(`campfireView(colony.workers[${index}])`);
  walked.push([view.x, view.y, view.gathered]);
}
colony.tick = realTick + 1200;
const seated = run(`campfireView(colony.workers[${index}])`);
assert.equal(seated.gathered, true, "an idle worker settles at the campfire");
const [fx, fy] = [fire[0] + 0.5, fire[1] + 0.5];
assert.ok(Math.hypot(seated.x - fx, seated.y - fy) < 1.1, "the seat is next to the fire");
assert.deepEqual([idle.x, idle.y], real, "the simulation's worker never moves");
assert.equal(run("campfireLit()"), true, "the fire burns while someone is there");
assert.ok(walked.some(([, , gathered]) => !gathered), "the worker walks there rather than jumping");
const hop = Math.max(...walked.slice(1).map(([x, y], i) => Math.hypot(x - walked[i][0], y - walked[i][1])));
assert.ok(hop < 1, "no single step is a jump");
assert.deepEqual(colony.waitStatus(idle), label, "the idle label still reads the real worker");

// Drawing the objects layer with a seated crew works and may show a bubble.
run("drawFrontierObjects(colony.workers[0])");

// A worker who takes a job walks back and the view drops away.
idle.job = { purpose: "forage", stage: "walk" };
for (let t = 1; t <= 2400; t += 20) {
  colony.tick = realTick + 1200 + t;
  run(`campfireView(colony.workers[${index}])`);
}
const back = run(`campfireView(colony.workers[${index}])`);
assert.equal(back, idle, "a busy worker is drawn as itself");
console.log("frontier-campfire ok");
