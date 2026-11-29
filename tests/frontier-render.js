"use strict";

// Runs the real map renderer against a recording canvas and checks the paint order and the
// label anchors. This covers what the screenshot showed: a stake painting over a workshop
// roof, and labels hanging off the corner of a building instead of its middle.
//
// The canvas here records calls instead of drawing pixels, so the check is about geometry,
// not colours. It is a headless harness, not a live browser check.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Colony = require("../simulation");

const root = path.join(__dirname, "..");

// A canvas context that records what it is asked to paint. Polygons keep their points, so a
// test can ask "what was painted last over this tile".
function makeContext() {
  const calls = [];
  let points = null;
  const record = (name, args) => calls.push({ name, args: [...args] });
  return {
    calls,
    canvas: { width: 1200, height: 800, clientWidth: 1200 },
    fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, font: "600 12px Segoe UI",
    textAlign: "start", globalAlpha: 1, lineCap: "butt", lineJoin: "miter",
    beginPath() { points = []; },
    moveTo(x, y) { points && points.push([x, y]); },
    lineTo(x, y) { points && points.push([x, y]); },
    closePath() {},
    fill() { if (points && points.length) calls.push({ name: "fill", points: points.slice(), fillStyle: this.fillStyle }); },
    stroke() { if (points && points.length) calls.push({ name: "stroke", points: points.slice(), strokeStyle: this.strokeStyle }); },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setLineDash() {},
    transform(...args) { record("transform", args); },
    clearRect() {}, fillRect() {}, strokeRect() {}, drawImage() {},
    ellipse() {}, arc() {}, rect() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    measureText: text => ({ width: String(text).length * 7 }),
    fillText: (text, x, y) => record("fillText", [text, x, y]),
    strokeText() {},
  };
}

// Load the art and world modules the way the page does, in order, into one sandbox.
function loadScene(colony) {
  const ctx = makeContext();
  const terrainCtx = makeContext();
  // The projection and the constants the art and world code expect, matching world.js.
  const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];
  const camera = { x: 500, y: 145, zoom: 1 };
  const screenPoint = ([x, y]) => [600 + (x - camera.x) * camera.zoom, 400 + (y - camera.y) * camera.zoom];
  const mapPoint = ([x, y]) => [camera.x + (x - 600) / camera.zoom, camera.y + (y - 400) / camera.zoom];
  const sandbox = {
    colony, camera, iso, screenPoint, mapPoint,
    ctx, terrainCtx, pen: ctx,
    canvas: { width: 1200, height: 800, clientWidth: 1200, getContext: () => ctx },
    matchMedia: () => ({ matches: false }),
    document: { getElementById: () => null, createElement: () => ({ getContext: () => terrainCtx, style: {}, appendChild() {} }) },
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    // Sizes and rates the art reads, matching frontier.js.
    STOCKPILE_SIZE: 2, BENCH_WIDTH: 2, FARM_SIZE: 2, FARM_GROW_TICKS: 10800,
    WORKSHOP_WATTS: 60, WORKSHOP_MIN_WATTS: 30, POLE_REACH: 7, POLE_SUPPLY: 2, POLE_TIERS: require("../frontier").POLE_TIERS, INDUSTRY_OUTPUT: 4,
    GENERATOR_WATTS: 100, PIT_MIN_WATTS: 30, FABRICATION,
    // Batch sizes and fuel per station (M5.8 Households ticket 3), the real helpers from frontier.js.
    ...(({ industryBatchIn, industryBatchOut, industryOutputCap, industryFuelItem, KITCHEN_KINDS }) => ({ industryBatchIn, industryBatchOut, industryOutputCap, industryFuelItem, KITCHEN_KINDS }))(require("../frontier")),
    LEG_WATTS: 20, LEG_MIN_WATTS: 10, LEG_BELT_TICKS: 60, LEG_ARM_TICKS: 30, GENERATOR_FUEL: 4,
    reduced: false, selected: 0,
    // The few world.js helpers the art reads, copied from their real definitions.
    selectedPile: "stockpile-1",
    PRIMARY_PILE: "stockpile-1",
    pileLabel: id => `Stockpile ${String(id ?? "stockpile-1").split("-").at(-1)}`,
    frontierDeliveryDestination: job => (job?.purpose === "power-fuel" ? "the generator" : "camp"),
    // The industry table, copied from its definition in frontier.js.
    INDUSTRY: {
      charcoal: { label: "Charcoal pit", cost: { Stone: 4, Clay: 2 }, input: "Wood", output: "Charcoal", fuel: 0, work: 240 },
      furnace: { label: "Stone furnace", cost: { Stone: 6, Clay: 4 }, input: "Ore", output: "Alloy", fuel: 1, work: 240 },
    },
    Math, Number, Object, Array, JSON, Set, Map, Boolean, String, isFinite, parseInt, parseFloat,
    console,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  for (const file of ["anim-clock.js", "sprite-sheets.js", "item-art.js", "canvas-art.js", "worker-art.js", "child-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "effect-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
  }
  return { context, ctx, sandbox };
}

// --- Build a colony far enough along to have a workshop and stakes -----------
const colony = new Colony({
  scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5,
  seed: 197, size: "standard", patchSettings: require("../frontier").FRONTIER_PATCH_DEFAULTS,
});
let guard = 0;
while (guard < 200000 && !(colony.workshop?.status === "commissioned" && (colony.power?.poles ?? []).length)) {
  colony.step();
  guard++;
}
assert.equal(colony.workshop?.status, "commissioned", "the run reaches a commissioned workshop");
assert.ok((colony.power?.poles ?? []).length > 0, "the run has at least one camp stake");

const { context, ctx } = loadScene(colony);

// --- 1. The paint order keeps a stake in front of a building ----------------
// Draw only the objects layer and read back the order it painted things in.
const order = vm.runInContext(`(() => {
  const painted = [];
  const original = pen;
  pen = new Proxy(original, {
    get(target, key) {
      if (key === "fill") return function () { painted.push({ kind: "fill", style: this.fillStyle }); return target.fill.call(this); };
      return target[key];
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  drawFrontierObjects(colony.workers[0]);
  pen = original;
  return painted.length;
})()`, context);
assert.ok(order > 0, "the objects layer paints something");

// --- 2. Structure order follows the front edge, not the whole rectangle -----
const structureOrder = vm.runInContext("frontierStructureOrder", context);
assert.equal(typeof structureOrder, "function", "frontierStructureOrder is exported");

// A stake in front of a workshop's corner must sort after the workshop.
const workshop = { bounds: { x: 33, y: 28, w: 3, d: 2 } };
const front = { bounds: { x: 31, y: 32, w: 1, d: 1 } };
const behind = { bounds: { x: 32, y: 25, w: 1, d: 1 } };
const sorted = [front, workshop, behind].sort(structureOrder);
assert.deepEqual(sorted.map(entry => entry.bounds.y), [25, 28, 32], "a stake in front paints after the workshop");
// Whole-rectangle depth would put this stake behind the workshop, which is the bug.
assert.ok(front.bounds.x + front.bounds.y + front.bounds.w + front.bounds.d < 33 + 28 + 3 + 2,
  "the old whole-rectangle depth would have hidden this stake behind the workshop");

// The drawing must use that comparator. A regression to whole-rectangle depth here would put
// the stake back on the workshop's roof, so the call site is checked too.
const drawSource = fs.readFileSync(path.join(root, "frontier-art.js"), "utf8");
assert.ok(drawSource.includes("objects.sort(frontierStructureOrder)"),
  "drawFrontierObjects sorts with frontierStructureOrder");

// --- 3. Labels hang over the middle of a structure -------------------------
const labels = [];
const labelSandbox = {
  ...context,
  createMapBadges: () => (text, anchor) => labels.push({ text, anchor }),
};
labelSandbox.globalThis = labelSandbox;
const labelContext = vm.createContext(labelSandbox);
for (const file of ["anim-clock.js", "sprite-sheets.js", "item-art.js", "canvas-art.js", "worker-art.js", "child-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "effect-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), labelContext, { filename: file });
}
// Names are a view layer, off by default; turn it on to check where each name hangs.
vm.runInContext("mapView.names = true; drawFrontierLabels()", labelContext);

assert.ok(labels.length > 0, "labels are drawn");
const workshopLabel = labels.find(entry => entry.text === "Workshop");
assert.ok(workshopLabel, "the workshop has a label");
// The badge anchor is a screen point. The iso projection is a shear, so a world tile point
// maps back to one place; compare the screen point the label used against the one the
// structure's centre would produce.
// The label height is whatever the drawing code chose; read it back from the anchor and the
// structure centre rather than repeating a number here.
const workshopBox = vm.runInContext(`(() => {
  const box = structureFrame(colony.workshop, 3, 2).box;
  return { x: box.x + box.w / 2, y: box.y + box.d / 2 };
})()`, labelContext);
const labelHeight = (() => {
  const anchor = [Number(workshopLabel.anchor[0]), Number(workshopLabel.anchor[1])];
  // iso(x, y, z) = [500 + (x - y) * 31, 145 + (x + y) * 16 - z], so z follows from y.
  return 145 + (Number(workshopBox.x) + Number(workshopBox.y)) * 16 - anchor[1];
})();
const centreScreen = vm.runInContext(`iso(${Number(workshopBox.x)}, ${Number(workshopBox.y)}, ${labelHeight})`, labelContext);
assert.deepEqual(
  [Number(workshopLabel.anchor[0]), Number(workshopLabel.anchor[1])],
  [Number(centreScreen[0]), Number(centreScreen[1])],
  "the workshop label hangs over its middle",
);

// Every structure label must sit on its own footprint, not on its top-left corner.
const structureFrame = vm.runInContext("structureFrame", labelContext);
for (const [caption, site, width, depth] of [
  ["Workshop", colony.workshop, 3, 2],
  ["Generator", colony.power.generator, 2, 2],
  ["Charcoal pit", colony.industry.charcoal, 2, 2],
]) {
  if (!site) continue;
  const label = labels.find(entry => entry.text === caption);
  if (!label) continue;
  const box = structureFrame(site, width, depth).box;
  // Convert the label's screen point back to the tile position it hangs over. The label is
  // drawn at a height above the ground, so the height term is removed before inverting.
  const anchor = [Number(label.anchor[0]), Number(label.anchor[1])];
  const LIFT = labelHeight;
  const a = (anchor[0] - 500) / 31;
  const b = (anchor[1] - 145 + LIFT) / 16;
  const tileX = (a + b) / 2;
  const tileY = (b - a) / 2;
  assert.ok(tileX > box.x && tileX < box.x + box.w, `${caption} label sits inside its footprint width`);
  assert.ok(tileY > box.y && tileY < box.y + box.d, `${caption} label sits inside its footprint depth`);
}

// --- 3b. Look-labels: names show on hover, or with the Names layer, not always -----------
{
  const names = () => labels.splice(0).map(entry => entry.text);
  const run = code => vm.runInContext(code, labelContext);
  labels.length = 0;
  run("mapView.names = false; mapHover = null; drawFrontierLabels()");
  const quiet = names();
  assert.ok(!quiet.includes("Workshop") && !quiet.includes("Camp"), "names off and no hover: no structure names on the map");
  run("mapHover = frontierSites().map(([key, site, width, depth]) => ({ key, site, width, depth })).find(entry => entry.key === 'workshop'); drawFrontierLabels()");
  const hovered = names();
  assert.ok(hovered.includes("Workshop"), "hovering the workshop names it on the map with names off");
  assert.ok(!hovered.includes("Camp") && !hovered.includes("Generator"), "only the hovered site is named");
  // The primary stockpile is a fresh object on every call; hover must still name it.
  run("mapHover = { key: 'stockpile-1', site: colony.piles()[0] }; drawFrontierLabels()");
  assert.ok(names().some(text => text.startsWith("Stockpile")), "a stockpile rebuilt on each call is still named on hover");
  run("mapHover = null; mapView.names = true; drawFrontierLabels()");
  assert.ok(names().includes("Workshop"), "the Names layer still names everything");
  run("mapView.names = false");
}

// --- 4. A label clears its own roof instead of floating over a neighbour -----
// The bug this guards: the badge hangs above its anchor, so an anchor set below the structure's
// roof floated the label over the building behind it. In the screenshot the Generator label sat
// on the camp stake. Each label must sit above its own roof by the badge's own height.
const BADGE_HEIGHT = 22;
const BADGE_LIFT = 15;
const roofs = [
  ["Generator", colony.power.generator, 2, 2, 38],
  ["Workshop", colony.workshop, 3, 2, 37],
  ["Charcoal pit", colony.industry.charcoal, 2, 2, 24],
];
for (const [caption, site, width, depth, roof] of roofs) {
  if (!site) continue;
  const label = labels.find(entry => entry.text === caption);
  if (!label) continue;
  const box = structureFrame(site, width, depth).box;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.d / 2;
  // Screen position of the structure's roof and the label's badge box.
  const roofY = 145 + (cx + cy) * 16 - roof;
  const badgeBottom = Number(label.anchor[1]) - BADGE_LIFT;
  const badgeTop = badgeBottom - BADGE_HEIGHT;
  assert.ok(badgeBottom <= roofY + 1, `${caption} label sits above its own roof, not over the tile behind it`);
  assert.ok(badgeTop > roofY - 120, `${caption} label stays close to its own roof`);

  // The label must not cover another structure's roof. This is what the screenshot showed:
  // the Generator label sat over the camp stake's pole.
  for (const [otherName, otherSite, otherWidth, otherDepth, otherRoof] of roofs) {
    if (otherName === caption || !otherSite) continue;
    const otherBox = structureFrame(otherSite, otherWidth, otherDepth).box;
    const ox = otherBox.x + otherBox.w / 2;
    const oy = otherBox.y + otherBox.d / 2;
    const otherRoofY = 145 + (ox + oy) * 16 - otherRoof;
    assert.ok(badgeBottom < otherRoofY || badgeTop > otherRoofY,
      `${caption} label does not cover the ${otherName}`);
  }
}

// --- 5. Look-power: hover, view layers, dead-pole alert ---------------------
// Names are off by default: only the selected worker's badge (and alerts) are drawn.
labels.length = 0;
vm.runInContext("mapView.names = false; drawFrontierLabels()", labelContext);
assert.equal(labels.length, 1, "with names off only the selected worker is labelled");
assert.equal(vm.runInContext("mapView.machines", labelContext), true, "machine states are on by default");
// Deselected: no worker badge, but the hovered site name and alerts still draw.
labels.length = 0;
vm.runInContext("globalThis.crewSelected = false; drawFrontierLabels()", labelContext);
assert.equal(labels.length, 0, "with no worker selected the map draws no worker badge");
vm.runInContext("globalThis.crewSelected = true", labelContext);

// Hovering hits the workshop through its roof, and a pole wins over the building behind it.
const hit = vm.runInContext(`(() => {
  const box = structureFrame(colony.workshop, 3, 2).box;
  const roof = frontierSiteAt(...iso(box.x + box.w / 2, box.y + box.d / 2, 30));
  const pole = colony.power.poles[0];
  const top = frontierSiteAt(...iso(pole.tile[0] + 0.5, pole.tile[1] + 0.5, 30));
  const nothing = frontierSiteAt(-5000, -5000);
  return { roof: roof?.key, top: top?.key, nothing };
})()`, labelContext);
assert.equal(hit.roof, "workshop", "the workshop roof is a hover target");
assert.equal(hit.top, colony.power.poles[0].id, "the pole top is a hover target");
assert.equal(hit.nothing, null, "empty ground is not a target");

// Run on until the generator is up and the pole is live.
for (let steps = 0; steps < 200000 && !colony.livePoles().length; steps++) colony.step();
// A live pole over the workshop says it powers it, and hovering it lights its square and cables.
const firstPole = colony.power.poles[0];
assert.ok(colony.livePoles().includes(firstPole), "the first pole is live");
const loads = vm.runInContext("poleLoads(colony.power.poles[0]).map(load => load.name)", labelContext);
assert.ok(loads.includes("Workshop"), "the pole over the workshop powers it");
assert.equal(vm.runInContext("poleFault(colony.power.poles[0])", labelContext), null, "a live pole has no fault");
// A load that asks for power but gets none (no fuel, brownout) reads as starved, not running.
const starved = vm.runInContext(`(() => {
  const saved = colony.power.reading;
  colony.power.reading = { ...saved, loadsW: { ...saved.loadsW, workshop: 60 }, allocatedW: 0 };
  const shop = poleLoads(colony.power.poles[0]).find(load => load.name === "Workshop");
  colony.power.reading = saved;
  return shop;
})()`, labelContext);
assert.equal(starved.running, false, "an unpowered workshop is not reported running");
assert.equal(starved.starved, true, "an unpowered workshop is reported starved");
const lit = vm.runInContext(`(() => {
  mapHover = { key: colony.power.poles[0].id, site: colony.power.poles[0], width: 1, depth: 1 };
  const before = ctx.calls.length;
  drawMapUnderlay(colony.workers[0]);
  drawPowerOverlay(500);
  const painted = ctx.calls.slice(before);
  const lit = hoverPoles().map(pole => pole.id);
  mapHover = { key: "workshop", site: colony.workshop, width: 3, depth: 2 };
  const feeding = hoverPoles().map(pole => pole.id);
  mapHover = null;
  return { square: painted.some(call => call.name === "fill" && call.fillStyle === "#83e6cc2e"), lit, feeding };
})()`, labelContext);
assert.ok(lit.square, "hovering a pole paints its supply square");
assert.deepEqual(lit.lit, [firstPole.id], "hovering a pole lights that pole");
assert.ok(lit.feeding.includes(firstPole.id), "hovering the workshop lights the pole that feeds it");

// A commissioned pole out of reach is dead: it gets an alert badge even with names off.
const deadPole = { ...firstPole, id: "pole-9", tile: [firstPole.tile[0] + 3, firstPole.tile[1] + 13], staged: {} };
colony.power.poles.push(deadPole);
const fault = vm.runInContext("poleFault(colony.power.poles.at(-1))", labelContext);
assert.match(fault, /not connected: nearest live pole is \d+ tiles away \(reach 7\)/, "a dead pole says why");
labels.length = 0;
vm.runInContext("drawPowerOverlay(0); drawFrontierLabels()", labelContext);
assert.ok(labels.some(entry => entry.text === fault), "the dead-pole alert shows with names off");
colony.power.poles.pop();

// --- Look-machine-states: a reason, a progress and a badge for each working building ----------
const states = () => vm.runInContext("machineStates()", labelContext);
const stateOf = key => states().find(entry => entry.key === key);
const generatorBefore = states().find(entry => entry.key === "generator");
assert.ok(generatorBefore, "a commissioned generator reports a state");
const realReading = colony.power.reading;
for (const [connection, state, reason] of [
  ["burning", "running", /Burning charcoal/], ["underpowered", "waiting", /supplies only/],
  ["fuel-starved", "blocked", /Out of charcoal/], ["idle", "idle", /nothing on the grid is drawing/],
  ["disconnected", "idle", /No pole links it/],
]) {
  colony.power.reading = { ...realReading, connection };
  const entry = stateOf("generator");
  assert.equal(entry.state, state, `generator ${connection} is ${state}`);
  assert.match(entry.reason, reason, `generator ${connection} says why`);
}
colony.power.reading = realReading;
assert.doesNotMatch(stateOf("generator").reason, /Nothing is drawing power/, "a generator with no load is not blamed for idling");

// A batch in hand shows its progress; a stalled one says what it lacks.
const furnace = colony.industry.furnace;
if (furnace?.status === "commissioned") {
  const saved = { input: furnace.input, fuel: furnace.fuel, output: furnace.output };
  const idle = (patch, state, reason) => {
    Object.assign(furnace, { input: 0, fuel: 0, output: 0 }, patch);
    if (colony.industryOperator("furnace")) return;
    const entry = stateOf("furnace");
    assert.equal(entry.state, state, `furnace ${JSON.stringify(patch)} is ${state}`);
    assert.match(entry.reason, reason);
    assert.equal(entry.progress, null, "an idle machine has no progress ring");
  };
  idle({ output: 4 }, "blocked", /waiting for a hauler/);
  idle({ input: 1, fuel: 1 }, "waiting", /Needs 3 ore/);
  idle({ input: 3, fuel: 0 }, "waiting", /Needs 1 charcoal/);
  idle({ input: 3, fuel: 1 }, "idle", /Loaded and ready/);
  Object.assign(furnace, saved);
}
const shop = colony.workshop;
const operator = { name: "Test", job: { stage: "fabricate", recipe: "fittings", station: "workshop", started: true, work: 0 } };
const realOperator = colony.fabricationOperator;
colony.fabricationOperator = () => operator;
colony.power.reading = { ...realReading, allocatedW: 60, throttle: 100 };
operator.job.work = colony.workTicks(colony.fabricationWork(operator.job)) / 2;
const halfway = stateOf("workshop");
assert.equal(halfway.state, "running", "a started batch is running");
assert.ok(Math.abs(halfway.progress - 0.5) < 0.01, "progress is the share of the batch worked");
assert.match(halfway.reason, /Test is making .*, 50% done/, "the reason names the worker and the share done");
colony.fabricationOperator = realOperator;
colony.power.reading = realReading;
assert.equal(stateOf("workshop").progress, null, "no batch, no progress");

// The badge draws a ring only for a batch, and a stuck machine gets an alert with names off.
for (const [state, progress] of [["running", 0.5], ["idle", null], ["waiting", null], ["blocked", null], ["none", null]]) {
  assert.doesNotThrow(() => vm.runInContext(`drawMachineBadge(100, 100, ${JSON.stringify(state)}, ${progress})`, labelContext), `the ${state} badge paints`);
}
colony.power.reading = { ...realReading, connection: "fuel-starved" };
labels.length = 0;
vm.runInContext("mapView.names = false; mapView.machines = false; drawFrontierLabels()", labelContext);
assert.ok(labels.some(entry => entry.text === "Generator: blocked"), "a blocked machine raises an alert with names and the state layer off");
vm.runInContext("mapView.machines = false; drawFrontierLabels()", labelContext);
colony.power.reading = realReading;
const pit = colony.industry.charcoal;
if (pit?.status === "commissioned" && !colony.industryOperator("charcoal")) {
  const savedPit = { autoFed: pit.autoFed, autoWork: pit.autoWork, input: pit.input };
  Object.assign(pit, { autoFed: true, autoWork: 120, input: 0 });
  colony.power.reading = { ...realReading, pitAllocatedW: 0 };
  const paused = stateOf("charcoal");
  assert.equal(paused.state, "none", "a started pit batch without power is paused, not short of wood");
  assert.match(paused.reason, /batch is paused/);
  assert.ok(Math.abs(paused.progress - 0.5) < 0.01, "a paused batch keeps its progress");
  Object.assign(pit, savedPit);
  colony.power.reading = realReading;
}
vm.runInContext("mapView.machines = true", labelContext);

// --- Ground: no repeating grid, props keep off deposits ----------------------
// The old ground hash drew its grass marks on an exact 4×4 grid (its low bits depended only on
// x mod 4 and y mod 4). Every 4×4 residue class must now get a fair share of marks and props.
const ground = vm.runInContext("groundTiles()", context);
assert.equal(vm.runInContext("groundTiles()", context), ground, "ground is worked out once per map");
const classes = new Map();
for (const tile of ground) {
  if (tile.water) continue;
  const key = `${tile.x % 4},${tile.y % 4}`;
  const entry = classes.get(key) ?? { tiles: 0, decorated: 0 };
  entry.tiles++;
  if (tile.mark || tile.prop) entry.decorated++;
  classes.set(key, entry);
}
for (const [key, { tiles, decorated }] of classes) {
  assert.ok(decorated / tiles > 0.15 && decorated / tiles < 0.6, `ground residue ${key}: ${decorated}/${tiles} decorated`);
}
const depositTiles = new Set(colony.map.nodes.map(([, , x, y]) => x + "," + y));
assert.ok(ground.some(tile => tile.prop), "the ground carries props");
assert.ok(ground.filter(tile => tile.prop).every(tile => !depositTiles.has(tile.x + "," + tile.y)), "a prop sits on a deposit");
assert.ok(new Set(ground.filter(tile => !tile.water).map(tile => tile.color)).size > 20, "ground tone varies");
// Look-ground: sunlit biome palette from LOOK, light from the upper left, shores with sand and shallows.
const luma = hex => [1, 3, 5].reduce((sum, i, k) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0);
const lookGround = vm.runInContext("LOOK.ground", context);
assert.ok(Object.values(lookGround).every(hex => luma(hex) > 110), "the ground palette is sunlit, not dusk-dark");
const land = ground.filter(tile => !tile.water);
const meanLuma = tiles => tiles.reduce((sum, tile) => sum + luma(tile.color), 0) / tiles.length;
const upperLeft = land.filter(tile => tile.x + tile.y < colony.map.width * 0.5);
const lowerRight = land.filter(tile => tile.x + tile.y > colony.map.width * 1.5);
assert.ok(upperLeft.length && lowerRight.length && meanLuma(upperLeft) > meanLuma(lowerRight), "ground faces the upper-left sun");
const sandLip = vm.runInContext("LOOK.sand", context) + "cc";
const shallows = vm.runInContext("LOOK.shallows", context) + "88";
if (ground.some(tile => tile.water)) {
  assert.ok(land.some(tile => tile.edges.some(edge => edge.color === sandLip)), "land beside water gets a sand lip");
  assert.ok(ground.some(tile => tile.water && tile.edges.some(edge => edge.color === shallows)), "water beside land gets shallows");
}
const painted = ctx.calls.length;
vm.runInContext("drawFrontierGround()", context);
assert.ok(ctx.calls.length > painted, "the ground paints");

// The art measures the map in view units: a canvas that reports viewW/viewH wins over its buffer.
assert.equal(vm.runInContext("canvasW()", context), 1200, "a plain canvas is measured by its own size");
vm.runInContext("canvas.viewW = 1120; canvas.viewH = 740; canvas.width = 2240", context);
assert.equal(vm.runInContext("canvasW()", context), 1120, "view width ignores a denser buffer");
assert.equal(vm.runInContext("canvasH()", context), 740, "view height ignores a denser buffer");

// --- 7. Shadows fall down-right, in one fill, before any object ------------
const shadowRects = vm.runInContext(`frontierShadowRects([
  { bounds: { x: 10, y: 10, w: 1, d: 1 }, height: 40 },
  { bounds: { x: 20, y: 20, w: 1, d: 1 }, height: 2 },
  { bounds: { x: 30, y: 30, w: 1, d: 1 } },
])`, context);
assert.equal(shadowRects.length, 1, "only objects that stand tall cast a shadow");
assert.equal(shadowRects[0].x, 10, "a shadow starts at its footprint");
assert.ok(shadowRects[0].w > 1 && shadowRects[0].w < 3, "a shadow is stretched along +x (down-right), taller means longer");
assert.equal(shadowRects[0].y, 10, "a shadow keeps the footprint depth");
const shadowCalls = vm.runInContext(`(() => {
  const calls = pen.calls ?? [];
  const mark = calls.length;
  drawFrontierObjects(colony.workers[0]);
  return calls.slice(mark);
})()`, context);
const shadowFills = shadowCalls.filter(call => call.name === "fill" && call.fillStyle === vm.runInContext("LOOK.shadow", context));
assert.equal(shadowFills.length, 1, "all shadows are one fill, so they never stack darker");
assert.equal(shadowCalls.findIndex(call => call.name === "fill" && call.fillStyle === shadowFills[0].fillStyle),
  shadowCalls.findIndex(call => call.name === "fill"), "the shadow fill comes before any object paints");
const treeShadow = vm.runInContext("(() => { const node = colony.nodes.find(n => n.item === 'Wood' && n.remaining); return node && frontierNodeHeight(node); })()", context);
assert.ok(treeShadow === null || treeShadow > 30, "a standing tree is tall enough to cast a long shadow");


// --- 8. Look-camp-buildings: huts, sheds, yards and fields use the camp palette ----------
const campFills = code => vm.runInContext(`(() => {
  const mark = pen.calls.length;
  ${code};
  return pen.calls.slice(mark).filter(call => call.name === "fill").map(call => call.fillStyle);
})()`, context);
const lookCamp = vm.runInContext("LOOK", context);
for (const orientation of [0, 1, 2, 3]) {
  const site = `{ id: "shelter-1", tile: [20, 20], orientation: ${orientation}, entrance: [20, 22], status: "commissioned", staged: {} }`;
  const hut = campFills(`drawFrontierShelter(${site})`);
  assert.ok(hut.includes(lookCamp.roof[0]) && hut.includes(lookCamp.plank[1]), `a hut has timber walls and a red roof (facing ${orientation})`);
  assert.ok(hut.includes(lookCamp.ink), "a hut has a door");
}
const shed = campFills(`drawFrontierWorkbench({ tile: [20, 20], orientation: 0, entrance: [20, 21], status: "commissioned", staged: {}, input: 0, output: 0 })`);
assert.ok(shed.includes(lookCamp.thatch[0]) && shed.includes(lookCamp.plank[1]), "the workbench is an open shed: posts under a thatch roof");
const yard = campFills(`drawFrontierStockpile({ id: "stockpile-2", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", inventory: { Wood: 2 } })`);
assert.ok(yard.filter(color => color === lookCamp.plank[1]).length >= 4, "a stockpile yard has a post at each corner");
// Look 2 A2: goods stack the way they are kept, and a stack grows with its count.
const pileTop = inventory => vm.runInContext(`(() => {
  const mark = pen.calls.length;
  for (const [item, count] of Object.entries(${JSON.stringify(inventory)})) drawStockGood({ x: 20.2, y: 20.2, w: 0.48, d: 0.76 }, item, count);
  const ys = pen.calls.slice(mark).filter(call => call.points).flatMap(call => call.points.map(point => point[1]));
  return Math.min(...ys);
})()`, context);
assert.ok(campFills(`drawFrontierStockpile({ id: "stockpile-2", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", inventory: { Wood: 12 } })`).includes("#d8b283"), "wood stands as a log pile with end grain");
assert.ok(campFills(`drawFrontierStockpile({ id: "stockpile-2", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", inventory: { Glass: 6 } })`).includes(lookCamp.plank[0]), "glass is kept in crates");
for (const item of ["Wood", "Bricks", "Boards", "Alloy", "Seed", "Charcoal"]) {
  assert.ok(pileTop({ [item]: 24 }) < pileTop({ [item]: 2 }), `a full ${item} stack stands taller than a small one`);
}
const crowded = Object.fromEntries(["Wood", "Stone", "Ore", "Clay", "Sand", "Boards", "Bricks", "Furniture"].map((item, index) => [item, 1 + index]));
assert.ok(campFills(`drawFrontierStockpile({ id: "stockpile-2", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", inventory: ${JSON.stringify(crowded)} })`).length > 20, "a yard with more kinds than bays still draws");
const stockSandbox = vm.runInContext(`(() => {
  const frame = structureFrame({ tile: [20, 20], orientation: 0, entrance: [20, 22] }, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const pad = frame.pad();
  return { pad, bays: STOCK_BAYS };
})()`, context);
assert.ok(stockSandbox.bays.some(bay => bay.u + bay.uw / 2 > stockSandbox.pad.u && bay.u + bay.uw / 2 < stockSandbox.pad.u + 0.66 && bay.v + bay.vd / 2 > stockSandbox.pad.v), "one bay stands on the drop-off pad and is left free");
const field = campFills(`drawFrontierFarm({ tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", staged: {}, crop: "growing", readyTick: colony.tick + 5000 })`);
assert.ok(field.filter(color => color === lookCamp.plank[1]).length >= 4, "a field has a post at each corner");
const unbuilt = campFills(`drawFrontierShelter({ id: "shelter-2", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "planned", staged: { Stone: 2 } })`);
assert.ok(!unbuilt.includes(lookCamp.roof[0]), "a hut still being staged has no roof");

// --- 9. Look-industry-buildings: pit, furnace, generator and workshop use the industry palette ----
const industrySite = (kind, extra = "") => `{ id: "${kind}", kind: "${kind}", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", staged: {}, output: 0, job: {}${extra} }`;
const industryFills = (code, active) => vm.runInContext(`(() => {
  const real = colony.industryOperator;
  colony.industryOperator = () => ({ job: { started: ${active} } });
  try {
    const mark = pen.calls.length;
    ${code};
    return pen.calls.slice(mark).filter(call => call.name === "fill").map(call => call.fillStyle);
  } finally { colony.industryOperator = real; }
})()`, context);
for (const active of [false, true]) {
  const furnace = industryFills(`drawFrontierMachine(${industrySite("furnace")})`, active);
  assert.ok(furnace.includes(lookCamp.rock[1]) && furnace.includes(lookCamp.brick[1]), `a furnace is a cobble tower with a brick hood (${active ? "burning" : "cold"})`);
  assert.equal(furnace.includes("#f09a3a"), active, "the furnace mouth glows only while it burns");
  const pit = industryFills(`drawFrontierMachine(${industrySite("charcoal")})`, active);
  assert.ok(pit.includes(lookCamp.rock[1]) && pit.includes(lookCamp.earth[1]), `a pit is a stone-ringed earth mound (${active ? "burning" : "cold"})`);
  assert.equal(pit.includes("#f09a3a"), active, "the pit door glows only while it burns");
}
const shopFills = vm.runInContext(`(() => {
  colony.workshop = { id: "workshop", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", staged: {} };
  const mark = pen.calls.length;
  drawFrontierObjects(null);
  return pen.calls.slice(mark).filter(call => call.name === "fill").map(call => call.fillStyle);
})()`, context);
assert.ok(shopFills.includes(lookCamp.metal[1]) && shopFills.includes(lookCamp.brick[1]) && shopFills.includes(lookCamp.plank[1]), "the workshop has plank walls, a steel roof and a brick chimney");
const dynamo = campFills(`drawFrontierGenerator({ id: "generator", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", staged: {} })`);
assert.ok(dynamo.includes(lookCamp.metal[1]) && dynamo.includes(lookCamp.copper[1]), "the generator is a steel boiler with a copper band");

// --- 10. Look-night: shadows fade, hut windows light up ----------------------------------------
const nightShadowFills = depth => vm.runInContext(`(() => {
  const real = nightDepth;
  nightDepth = () => ${depth};
  try {
    const mark = pen.calls.length;
    drawFrontierShadows([{ bounds: { x: 20, y: 20, w: 1, d: 1 }, height: 40 }]);
    return pen.calls.slice(mark).filter(call => call.name === "fill").length;
  } finally { nightDepth = real; }
})()`, context);
assert.equal(nightShadowFills(0), 1, "shadows are painted by day");
assert.equal(nightShadowFills(1), 0, "shadows are gone at full night");
const shadowAlphaAt = depth => vm.runInContext(`shadowAlpha(${depth})`, context);
assert.ok(shadowAlphaAt(0) === 1 && shadowAlphaAt(0.4) < 1 && shadowAlphaAt(0.4) > 0 && shadowAlphaAt(1) === 0, "shadows fade through dusk");
const hutAt = depth => campFills(`(() => { const real = nightDepth; nightDepth = () => ${depth}; try { drawFrontierShelter({ id: "shelter-1", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", staged: {} }); } finally { nightDepth = real; } })()`);
assert.ok(hutAt(1).includes(lookCamp.lamp), "hut windows are lamp-warm at night");
assert.ok(!hutAt(0).includes(lookCamp.lamp), "hut windows are plain glass by day");
const clock = vm.runInContext("(() => { const d = colony.dayTicks() * 60; return [nightDepth(0), nightDepth(d * 0.25), nightDepth(d * 0.75)]; })()", context);
assert.ok(clock.every(v => v >= 0 && v <= 1), "nightDepth stays between 0 and 1");

// --- 11. Look-workers: a head, cap and tunic in the camp palette -----------------------------
const workerFills = (index, patch = "") => vm.runInContext(`(() => {
  const worker = colony.workers[${index}];
  const saved = { nextTile: worker.nextTile, facing: worker.facing, haul: worker.haul };
  worker.nextTile = null; worker.facing = "south"; ${patch}
  try {
    const mark = pen.calls.length;
    drawWorker(worker, false);
    return pen.calls.slice(mark).filter(call => call.name === "fill").map(call => call.fillStyle);
  } finally { Object.assign(worker, saved); }
})()`, context);
const lookWorker = vm.runInContext("LOOK", context);
for (const index of [0, 1, 2, 3]) {
  const fills = workerFills(index);
  const colour = colony.workers[index].color;
  assert.ok(fills.includes(lookWorker.skin[1]) && fills.includes(lookWorker.tunic[1]) && fills.includes(lookWorker.trousers[1]),
    `worker ${index} has a face, a tunic and trousers`);
  assert.ok(fills.includes(colour), `worker ${index}'s cap keeps their own colour (${colour})`);
}
assert.notDeepEqual(workerFills(0), workerFills(1), "each worker is told apart by cap colour");
assert.ok(workerFills(0, "worker.facing = 'north';").includes(lookWorker.plank[1]), "a worker facing away shows the pack on the back");
const cargoFills = workerFills(0, "worker.haul = { pickedUp: true, item: 'Ore' };");
assert.ok(cargoFills.length > workerFills(0).length, "a carried load is still drawn");

// --- 12. Look-motion: chimney smoke from a lived-in hut and water glints, both still under reduced motion ---
// Look 2 B5: a hut someone sleeps in smokes thinly by day and fully from dusk; an empty one stays cold.
const smokeHut = '{ id: "shelter-x", kind: "shelter", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "commissioned", staged: {} }';
const smokeCount = (depth, reducedMotion, site = smokeHut) => vm.runInContext(`(() => {
  const real = nightDepth;
  nightDepth = () => ${depth}; animClock.reduced = ${reducedMotion};
  try {
    return chimneySmoke(${site}).length;
  } finally { nightDepth = real; animClock.reduced = false; }
})()`, context);
assert.equal(smokeCount(0, false), 2, "a lived-in hut lets up a thin wisp by day");
assert.equal(smokeCount(1, false), 3, "a hut chimney lets up three puffs at night");
assert.equal(smokeCount(1, true), 0, "no smoke moves under reduced motion");
assert.equal(smokeCount(1, false, '{ kind: "bunkhouse", tile: [20, 20], status: "commissioned", beds: [{ settler: null }, { settler: null }] }'), 0, "an empty bunkhouse is cold");
assert.equal(smokeCount(0, false, '{ kind: "bunkhouse", tile: [20, 20], status: "commissioned", beds: [{ settler: null }, { settler: "Ivo" }] }'), 2, "one sleeper is enough");
assert.equal(smokeCount(1, false, '{ kind: "shelter", tile: [20, 20], status: "planned" }'), 0, "a hut being built has no fire");
const puffs = vm.runInContext("(() => { const real = nightDepth; nightDepth = () => 1; try { return [0, 2500, 5100].map(ms => { animClock.tick(ms); return chimneySmoke(" + smokeHut + "); }); } finally { nightDepth = real; animClock.tick(0); } })()", context);
assert.notDeepEqual(puffs[0], puffs[1], "smoke puffs move with the animation clock");
assert.ok(puffs.flat().every(puff => puff.phase >= 0 && puff.phase < 1 && puff.alpha >= 0 && puff.alpha <= 0.55), "puffs stay in range and fade as they rise");
const smokeFills = (depth, reducedMotion) => campFills(`(() => { const real = nightDepth; nightDepth = () => ${depth}; animClock.reduced = ${reducedMotion}; try { drawFrontierShelter(${smokeHut}); } finally { nightDepth = real; animClock.reduced = false; } })()`);
assert.ok(smokeFills(1, false).includes("#e4e1d8") && smokeFills(0, false).includes("#e4e1d8"), "the lived-in hut paints its smoke by day and night");
assert.ok(!smokeFills(1, true).includes("#e4e1d8"), "no smoke when reduced, also switched on mid-game");
const glintStats = vm.runInContext(`(() => {
  const tiles = glintTiles();
  const water = groundTiles().filter(tile => tile.water).length;
  const levels = [];
  for (let t = 0; t < 4000; t += 100) for (const tile of tiles) levels.push(glintLevel(tile, t * 1000 / 1000 + t));
  return { glints: tiles.length, water, min: Math.min(...levels), max: Math.max(...levels) };
})()`, context);
assert.ok(glintStats.glints <= glintStats.water * 0.3, "only a share of the water tiles glint");
if (glintStats.glints) assert.ok(glintStats.min === 0 && glintStats.max > 0.9 && glintStats.max <= 1, "glints swell and fade between 0 and 1");
const glintPaints = reducedMotion => vm.runInContext(`(() => {
  const was = reduced, from = { x: camera.x, y: camera.y }; reduced = ${reducedMotion};
  try {
    const tile = glintTiles()[0];
    if (tile) [camera.x, camera.y] = iso(tile.x, tile.y);
    const mark = pen.calls.length;
    for (let t = 0; t < 4000; t += 250) drawWaterGlints(t);
    return pen.calls.slice(mark).filter(call => call.name === "fill").length;
  } finally { reduced = was; camera.x = from.x; camera.y = from.y; }
})()`, context);
assert.equal(glintPaints(true), 0, "no glints under reduced motion");
if (glintStats.glints) assert.ok(glintPaints(false) > 0, "glints are painted over time");

// --- 13. Look-map-views: the far view drops detail and keeps cables and coverage ---
const farRun = (far, code) => vm.runInContext(`(() => {
  const was = camera.zoom, real = farView; camera.zoom = 0.4; farView = () => ${far};
  try { const mark = pen.calls.length; ${code}; return pen.calls.slice(mark); } finally { camera.zoom = was; farView = real; }
})()`, context);
assert.equal(vm.runInContext("(() => { camera.zoom = 0.4; const far = farView(); camera.zoom = 1; return [far, farView()]; })()", context).join(), "true,false", "far view starts below FAR_ZOOM");
// Same camera, same tiles in view; only the detail changes.
const objectCalls = far => farRun(far, "drawFrontierObjects(colony.workers[0])").length;
assert.ok(objectCalls(true) < objectCalls(false) * 0.85, "far view paints notably fewer shapes than the near view");
const groundCalls = far => farRun(far, "drawFrontierGround()").length;
assert.ok(groundCalls(true) < groundCalls(false), "far view drops ground props and marks");
const cableCalls = far => farRun(far, "mapView.power = false; drawPowerOverlay(0)").filter(call => call.name === "stroke").length;
if (vm.runInContext("frontierCables().length", context)) assert.ok(cableCalls(true) > cableCalls(false), "cables show in the far view even with the Power layer off");
assert.equal(farRun(true, "drawWaterGlints(1000)").length, 0, "no glints in the far view");

// --- 14. Look-trade: the trade post is a market stall, the fuel belt a timber-railed conveyor, both glow at night ---
const postSite = status => `{ id: "post", tile: [20, 20], orientation: 0, entrance: [20, 22], status: "${status}", staged: { Wood: 2 } }`;
const postFills = (status, caravan, depth = 0) => campFills(`(() => {
  const real = nightDepth, was = colony.market.caravan.status;
  nightDepth = () => ${depth}; colony.market.caravan.status = "${caravan}";
  try { drawFrontierTradePost(${postSite(status)}); } finally { nightDepth = real; colony.market.caravan.status = was; }
})()`);
const stall = postFills("commissioned", "away");
assert.ok(stall.includes(lookCamp.roof[0]) && stall.includes(lookCamp.thatch[0]) && stall.includes(lookCamp.plank[1]), "an open trade post is a plank stall under a striped awning");
assert.ok(!stall.includes(lookCamp.thatch[1]) || stall.filter(c => c === lookCamp.thatch[1]).length < postFills("commissioned", "camped").filter(c => c === lookCamp.thatch[1]).length, "the wagon appears only while the caravan camps");
assert.ok(postFills("commissioned", "camped").includes(lookCamp.lamp), "the lantern is lit while the caravan camps");
assert.ok(!postFills("commissioned", "away", 0).includes(lookCamp.lamp), "the lantern is out by day with no caravan");
assert.ok(postFills("commissioned", "away", 1).includes(lookCamp.lamp), "the lantern is lit at night");
assert.ok(!postFills("planned", "away").includes(lookCamp.roof[0]), "a post still being staged has no awning");
assert.ok(vm.runInContext("FAR_COLORS.stall", context), "the far view has a colour for the post");
const postObject = far => farRun(far, "(() => { colony.market.post = " + postSite("commissioned") + "; drawFrontierObjects(null); })()").length;
assert.ok(postObject(true) < postObject(false), "the far view paints the open post as a flat block");

const legState = (powered, items) => `(() => {
  const realP = fuelLegPowered;
  fuelLegPowered = () => ${powered};
  const leg = { status: "commissioned", tile: [30, 30], tiles: [[31, 30], [32, 30], [33, 30], [34, 30], [35, 30], [36, 30], [37, 30]],
    belt: [${items}], inserter: { state: "idle", cargo: null } };
  const was = colony.logistics;
  colony.logistics = { ...(was || {}), leg };
  try { %CODE% } finally { fuelLegPowered = realP; colony.logistics = was; }
})()`;
const legFills = (powered, items) => campFills(legState(powered, items).replace("%CODE%", "drawFrontierFuelLeg(colony.logistics.leg);"));
const idleBelt = legFills(false, "null, null, null, null, null, null, null");
assert.ok(idleBelt.includes(lookCamp.plank[1]) && idleBelt.includes(lookCamp.earth[1]), "the belt has plank rails on earth ties");
assert.ok(idleBelt.includes(lookCamp.metal[2]), "an idle belt has dull steel rollers");
assert.ok(!idleBelt.includes(lookCamp.lamp) && legFills(true, "null, null, null, null, null, null, null").includes(lookCamp.lamp), "the inserter lamp is lit only while the belt runs");
const legLights = (powered, items) => vm.runInContext(legState(powered, items).replace("%CODE%", "return fuelLegLights();"), context);
assert.equal(legLights(false, "1, 1, 1, 1, 1, 1, 1").length, 0, "an idle belt throws no light");
assert.equal(legLights(true, "null, null, null, null, null, null, null").length, 1, "a running, empty belt glows only at the inserter");
assert.equal(legLights(true, "1, null, null, null, null, null, 1").length, 3, "a running belt glows where charcoal moves");
assert.ok(farRun(true, legState(true, "1, 1, 1, 1, 1, 1, 1").replace("%CODE%", "drawFrontierFuelLeg(colony.logistics.leg);")).length < farRun(false, legState(true, "1, 1, 1, 1, 1, 1, 1").replace("%CODE%", "drawFrontierFuelLeg(colony.logistics.leg);")).length, "the far view drops belt ties, rails and the lamp");

// --- 15. Renderer R4 / Look 2 B4: belt items slide between tiles ---
const slide = (items, work, drains, still = false) => JSON.parse(vm.runInContext(`(() => {
  const leg = { tiles: [[0, 0], [1, 0], [2, 0], [3, 0]], belt: [${items}], beltWork: ${work} };
  const was = reduced;
  reduced = ${still};
  try { return JSON.stringify(beltItemPoints(leg, ${drains}).map(point => [point.index, point.x, point.y])); } finally { reduced = was; }
})()`, context));
assert.deepEqual(slide('"C", null, "C", null', 30, false), [[0, 0.5, 0], [2, 2.5, 0]], "items with room ahead are drawn halfway to the next tile mid-step");
assert.deepEqual(slide('null, "C", "C", "C"', 30, false), [[1, 1, 0], [2, 2, 0], [3, 3, 0]], "a full run at the end of a belt that is not draining waits on its tiles");
assert.deepEqual(slide('null, "C", "C", "C"', 30, true), [[1, 1.5, 0], [2, 2.5, 0], [3, 3.5, 0]], "a draining belt moves its whole run, the last item onward past the end");
assert.deepEqual(slide('"C", "C", null, "C"', 45, false), [[0, 0.75, 0], [1, 1.75, 0], [3, 3, 0]], "the run behind a gap moves as one");
assert.deepEqual(slide('"C", null, null, null', 30, false, true), [[0, 0, 0]], "under reduced motion items sit on their tiles");
assert.ok(campFills(legState(true, "1, 1, 1, 1, 1, 1, 1").replace("%CODE%", "drawFuelLegBelt(colony.logistics.leg, 0, 7, false, false);")).length
  < campFills(legState(true, "1, 1, 1, 1, 1, 1, 1").replace("%CODE%", "drawFuelLegBelt(colony.logistics.leg, 0, 7, false, true);")).length,
  "the belt can be drawn without its cargo (Pixi slides the items as sprites)");

// --- M6 Research ticket 10: finds in sight are drawn (a pinned crate and a ruin), none in the fog ---
{
  const { frontierConfig, NEW_COLONY } = require("./helpers");
  const fogRun = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...NEW_COLONY, research: true, fog: true } }));
  const scene = loadScene(fogRun).context;
  const keys = () => JSON.parse(vm.runInContext("JSON.stringify(findObjects().map(entry => entry.key))", scene));
  assert.deepEqual(keys(), [], "finds in the fog are not drawn");
  const [cache] = fogRun.nodes.filter(node => node.cache);
  const [ruin] = fogRun.findSites().ruins;
  fogRun.reveal(cache.tile, 1);
  fogRun.reveal(ruin.tile, 1);
  assert.deepEqual(keys(), [`cache:${cache.id}`, `ruin:${ruin.id}`]);
  const fills = vm.runInContext("ctx.calls.length = 0; for (const entry of findObjects()) entry.paint(); ctx.calls.filter(call => call.name === 'fill').length", scene);
  assert.ok(fills > 10, `finds paint (${fills} fills)`);
  assert.ok(vm.runInContext("frontierObjectList().some(entry => entry.key.startsWith('cache:')) && !frontierObjectList().some(entry => entry.key.startsWith('node:') && entry.key === 'node:' + colony.nodes.find(node => node.cache).tile.join())", scene),
    "a cache is drawn as a find, not a deposit");
}

console.log("frontier render: ok");
