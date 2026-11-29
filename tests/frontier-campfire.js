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
for (const file of ["item-art.js", "canvas-art.js", "worker-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js"]) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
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

// Regression (chef saw the crew walk on water): the drawn walk to the fire went in a straight line,
// over water and cliffs. On v8 seed 4242 a worker idles on land the fire can be walked to only round
// the water; every drawn step must stand on land, there and back.
const { frontierConfig, NEW_COLONY } = require("./helpers");
const wet = new Colony(frontierConfig({ version: 8, seed: 4242, preset: "standard", flags: { ...NEW_COLONY, households: true } }));
context.colony = wet;
const wetFire = run("campfireTile()");
// The straight line to the fire crosses at least two water or cliff tiles, and the route is longer than it.
const crosses = tile => {
  const [ax, ay, bx, by] = [tile[0] + 0.5, tile[1] + 0.5, wetFire[0] + 0.5, wetFire[1] + 0.5];
  const wetTiles = new Set();
  for (let i = 1; i < 40; i++) {
    const [x, y] = [Math.floor(ax + (bx - ax) * i / 40), Math.floor(ay + (by - ay) * i / 40)];
    if (wet.surface(x, y) !== "land") wetTiles.add(x + "," + y);
  }
  return wetTiles.size >= 2 && wet.route(tile, wetFire).length > Math.abs(tile[0] - wetFire[0]) + Math.abs(tile[1] - wetFire[1]) + 2;
};
let shore = null;
for (let r = 2; r < 14 && !shore; r++) {
  for (let dy = -r; dy <= r && !shore; dy++) for (let dx = -r; dx <= r && !shore; dx++) {
    const tile = [wetFire[0] + dx, wetFire[1] + dy];
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && wet.walkable(tile) && wet.route(tile, wetFire) && crosses(tile)) shore = tile;
  }
}
assert.ok(shore, "seed 4242 has land whose straight line to the fire crosses water or cliff");
const walker = wet.workers[0];
Object.assign(walker, { tile: shore, x: shore[0] + 0.5, y: shore[1] + 0.5, job: null, nextTile: null });
const onLand = (view, what) => assert.equal(wet.surface(Math.floor(view.x), Math.floor(view.y)), "land", what + " at " + view.x.toFixed(2) + "," + view.y.toFixed(2));
const wetTick = wet.tick;
let wetView = null;
for (let t = 0; t <= 6000; t += 5) {
  wet.tick = wetTick + t;
  wetView = run("campfireView(colony.workers[0])");
  onLand(wetView, "the walk to the fire stays on land");
}
assert.equal(wetView.gathered, true, "the worker still reaches the fire by the long way round");
// The worker takes a job and really walks away from the fire (a tile every ~30 ticks); the figure,
// drawn every tick, must catch up along land and not keep stepping back to its own tile's centre.
walker.job = { purpose: "forage", stage: "walk" };
let away = null;
for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
  const tile = [shore[0] + dx, shore[1] + dy];
  const far = Math.hypot(tile[0] - wetFire[0], tile[1] - wetFire[1]);
  if (wet.walkable(tile) && wet.route(shore, tile)?.length <= 12 && (!away || far > away.far)) away = { tile, far };
}
const errand = wet.route(shore, away.tile);
assert.ok(errand.length >= 6, "the errand is a real walk");
let caught = null;
let gone = null;
for (let t = 1; t <= 3000 && caught === null; t++) {
  wet.tick = wetTick + 6000 + t;
  if (!walker.nextTile && errand.length) walker.nextTile = errand.shift();
  if (walker.nextTile) wet.advance(walker, 1.9 / 60);
  const view = run("campfireView(colony.workers[0])");
  if (t === 300) gone = Math.abs(view.x - wetFire[0] - 0.5) + Math.abs(view.y - wetFire[1] - 0.5);
  if (view === walker) caught = t;
  else onLand(view, "the walk back stays on land");
}
assert.ok(gone > 10, "300 ticks into the walk back the figure is well on its way, not stuck at the fire (" + gone + ")");
assert.ok(caught !== null, "the figure catches up with the walking worker and is drawn as itself");

// A seat whose tile is not walkable (here a closed tile) is skipped, so nobody sits in the water.
const seats = Array.from({ length: 8 }, (_, i) => run(`campfireSlot(${i})`).map(Math.floor));
const closed = seats.find(tile => !(tile[0] === shore[0] && tile[1] === shore[1]));
wet.setTileClosed(closed[0], closed[1], true);
for (let i = 0; i < 8; i++) {
  const seat = run(`campfireSlot(${i})`).map(Math.floor);
  assert.ok(wet.walkable(seat), "every seat stands on a walkable tile");
}
console.log("frontier-campfire ok");
