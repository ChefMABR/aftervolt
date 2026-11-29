"use strict";

// Look 2 B3 `art-machines-working`: running machines move, idle ones are still, held ones show a
// stalled pose, and every motion is a loop of whole frames from the animation clock (so the Pixi
// renderer can bake each frame once). Runs the real art code against a recording pen.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { industryBatchIn, industryBatchOut, industryOutputCap, industryFuelItem } = require("../frontier");

const root = path.join(__dirname, "..");
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];

function makePen() {
  const calls = [];
  let current = null;
  return {
    calls,
    globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1,
    beginPath() { current = []; },
    moveTo(x, y) { current.push([x, y]); },
    lineTo(x, y) { current.push([x, y]); },
    closePath() {},
    fill() { calls.push(`f${this.fillStyle}@${this.globalAlpha.toFixed(2)}:${current.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ")}`); },
    stroke() { calls.push(`s${this.strokeStyle}:${current.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ")}`); },
    stack: [],
    save() { this.stack.push(this.globalAlpha); }, restore() { this.globalAlpha = this.stack.pop() ?? 1; }, translate() {}, scale() {}, rotate() {}, setLineDash() {},
    clearRect() {}, fillRect() {}, strokeRect() {}, drawImage() {}, ellipse() {}, arc() {}, rect() {},
    quadraticCurveTo() {}, bezierCurveTo() {}, measureText: () => ({ width: 10 }), fillText() {}, strokeText() {},
  };
}

const pen = makePen();
const operators = {};
const sandbox = {
  pen, iso,
  mapPoint: ([x, y]) => [x, y],
  canvas: { width: 1200, height: 800 },
  camera: { zoom: 1, x: 0, y: 0 },
  reduced: false, selected: 0,
  matchMedia: () => ({ matches: false }),
  performance: { now: () => 0 },
  colony: {
    industryOperator: kind => operators[kind] ?? null,
    fabricationOperator: kind => operators[kind] ?? null,
    benchOperator: () => operators.bench ?? null,
    workshopElectrified: () => true,
    livePoles: () => [],
    kingDistance: () => 99,
    generatorTiles: () => [],
    poleCovers: () => false,
    walkable: () => false, nodes: [],
    industry: {}, configuration: { seed: 197 }, map: { width: 32, height: 32, camp: [16, 16] },
    surface: () => "grass", workers: [], piles: () => [], power: {}, logistics: {}, upkeep: {},
  },
  Math, Number, Object, Array, JSON, Set, Map, Boolean, String, isFinite,
  createMapBadges: () => () => {},
  workerPose: () => ({ facing: "south", dx: 0, dy: 1, facesViewer: true }),
  drawWorker: () => {},
  frontierDeliveryDestination: () => "camp",
  pileLabel: id => id,
  INDUSTRY: { charcoal: { output: "Charcoal" }, furnace: { output: "Alloy" }, kiln: { output: "Bricks" }, glassworks: { output: "Glass" },
    joinery: { output: "Furniture" }, loom: { output: "Clothing" }, press: { output: "Lamp oil" }, salvage: { output: "Radio parts" } },
  industryBatchIn, industryBatchOut, industryOutputCap, industryFuelItem,
  INDUSTRY_OUTPUT: 4, PIT_MIN_WATTS: 30, WORKSHOP_WATTS: 60, WORKSHOP_MIN_WATTS: 30, POLE_REACH: 7, BENCH_WIDTH: 2,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
for (const file of ["anim-clock.js", "item-art.js", "canvas-art.js", "stockpile-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const run = code => vm.runInContext(code, context);
const KINDS = ["charcoal", "furnace", "kiln", "glassworks", "joinery", "loom", "press", "salvage"];
const site = (kind, extra = {}) => ({ id: kind, kind, tile: [10, 10], orientation: 0, entrance: [10, 12], status: "commissioned", staged: {}, input: 0, output: 0, fuel: 0, ...extra });
sandbox.site = site;

// Paint a structure at a clock time (seconds) and return what it painted.
function paintAt(seconds, code) {
  run(`animClock.tick(${seconds * 1000})`);
  const mark = pen.calls.length;
  run(code);
  return pen.calls.slice(mark).join("\n");
}
const loopTimes = Array.from({ length: 8 }, (_, i) => i / 8 + 0.01);
const distinct = code => new Set(loopTimes.map(t => paintAt(t, code))).size;

// --- 1. Motion states follow what the machine is doing ---------------------------------------
const motion = (kind, extra = {}) => run(`industryMotion(site(${JSON.stringify(kind)}, ${JSON.stringify(extra)}))`);
for (const kind of KINDS) delete operators[kind];
assert.equal(motion("furnace"), "idle", "a cold, empty furnace is idle");
assert.equal(motion("furnace", { output: 4 }), "stalled", "a furnace whose output is full is stalled");
assert.equal(motion("furnace", { status: "planned" }), "idle", "a furnace still being built is idle");
operators.furnace = { job: { started: true } };
assert.equal(motion("furnace"), "running", "a furnace with a started batch runs");
delete operators.furnace;
sandbox.colony.power = { reading: { pitAllocatedW: 40 } };
assert.equal(motion("charcoal", { autoFed: true }), "running", "an auto-fed pit on pole power runs");
sandbox.colony.power = { reading: { pitAllocatedW: 10 } };
assert.equal(motion("charcoal", { autoFed: true }), "stalled", "an auto-fed pit short of power is stalled");
sandbox.colony.power = { reading: { pitAllocatedW: 40 } };
assert.equal(motion("charcoal", { autoFed: true, output: 3 }), "stalled", "an auto-fed pit with no room for a batch is stalled");
sandbox.colony.pitOnFire = () => true;
assert.equal(motion("charcoal", { autoFed: true }), "stalled", "an auto-fed pit on fire is stalled");
delete sandbox.colony.pitOnFire;
sandbox.INDUSTRY.furnace.fuel = 1;
assert.equal(motion("furnace", { input: 3, fuel: 0 }), "stalled", "a loaded furnace out of fuel is stalled");
assert.equal(motion("furnace", { input: 0, fuel: 0 }), "idle", "an empty furnace is idle, not stalled");
delete sandbox.INDUSTRY.furnace.fuel;
const generator = { id: "generator", tile: [10, 10], orientation: 0, entrance: [10, 12], status: "commissioned", staged: {} };
sandbox.generator = generator;
const generatorMotion = connection => { sandbox.colony.power = { reading: { connection } }; return run("generatorMotion(generator)"); };
assert.deepEqual(["burning", "underpowered", "fuel-starved", "idle", "disconnected"].map(generatorMotion),
  ["running", "slow", "stalled", "idle", "idle"], "the generator turns while burning, slowly when underpowered, stalls without fuel");
const workshop = { id: "workshop", tile: [10, 10], orientation: 0, entrance: [10, 12], status: "commissioned", staged: {} };
sandbox.workshop = workshop;
operators.workshop = { job: { started: true } };
const shopMotion = (allocatedW, throttle) => { sandbox.colony.power = { reading: { allocatedW, throttle } }; return run("workshopMotion(workshop)"); };
assert.equal(shopMotion(60, 100), "running", "a powered workshop batch runs");
assert.equal(shopMotion(40, 60), "slow", "a browned-out workshop batch runs slowly");
assert.equal(shopMotion(60, 50), "running", "a workshop with its full share runs at full speed while the pit browns out");
assert.equal(shopMotion(10, 100), "stalled", "a workshop batch without enough power is stalled");
delete operators.workshop;
assert.equal(shopMotion(60, 100), "idle", "a workshop with no batch is idle");

// --- 2. Running machines move in a loop of whole frames; idle and stalled ones are still -------
sandbox.colony.power = {};
for (const kind of KINDS) {
  const code = `drawFrontierMachine(site(${JSON.stringify(kind)}))`;
  delete operators[kind];
  assert.equal(distinct(code), 1, `an idle ${kind} is still`);
  operators[kind] = { job: { started: true } };
  const frames = distinct(code);
  assert.ok(frames >= 3 && frames <= 8, `a running ${kind} moves through its frames (${frames} distinct)`);
  assert.equal(paintAt(0.01, code), paintAt(1.01, code), `a running ${kind} loops once a second`);
  delete operators[kind];
  assert.equal(distinct(`drawFrontierMachine(site(${JSON.stringify(kind)}, { output: 4 }))`), 1, `a stalled ${kind} holds still`);
}
// M6 Research ticket 4: the field lab's wind gauge turns with nobody on it, and its bill shows on the plot while it is built.
sandbox.INDUSTRY.lab = { output: "Paper" };
Object.assign(sandbox.colony, { tick: 0, dayTicks: () => 2400 });
const labCode = `drawFrontierMachine(site("lab"))`;
const labFrames = distinct(labCode);
assert.ok(labFrames >= 3 && labFrames <= 8, `the field lab's gauge turns (${labFrames} distinct)`);
assert.equal(paintAt(0.01, labCode), paintAt(1.01, labCode), "the gauge loops once a second");
const plot = staged => paintAt(0.01, `drawFrontierMachine(site("lab", { status: "supplying", staged: ${JSON.stringify(staged)} }))`);
assert.notEqual(plot({ Boards: 2, Bricks: 0, Glass: 0, Instruments: 1 }), plot({ Boards: 0, Bricks: 0, Glass: 0, Instruments: 0 }), "staged boards and instruments stand on the plot");
const day = paintAt(0.01, labCode);
sandbox.colony.tick = 2400 * 60 * 0.75;
assert.notEqual(paintAt(0.01, labCode), day, "the lab's window and lamp are lit at night");
sandbox.colony.tick = 0;
// Fires: lit while running, banked embers when stalled, dark when cold.
const fills = code => paintAt(0.01, code).split("\n").filter(call => call.startsWith("f")).map(call => call.slice(1, 8));
for (const kind of ["charcoal", "furnace", "kiln", "glassworks"]) {
  delete operators[kind];
  assert.ok(fills(`drawFrontierMachine(site(${JSON.stringify(kind)}, { output: 4 }))`).includes("#7e3c20"), `a stalled ${kind} shows banked embers`);
  assert.ok(!fills(`drawFrontierMachine(site(${JSON.stringify(kind)}))`).includes("#7e3c20"), `a cold ${kind} shows no embers`);
}

// The generator's flywheel turns while burning, at half speed when underpowered, and stops otherwise.
const genCode = "drawFrontierGenerator(generator)";
sandbox.colony.power = { reading: { connection: "burning" }, generator, poles: [] };
const burning = distinct(genCode);
assert.ok(burning >= 4, `a burning generator turns its flywheel (${burning} frames)`);
sandbox.colony.power.reading.connection = "underpowered";
assert.ok(distinct(genCode) < burning, "an underpowered generator turns more slowly");
for (const connection of ["fuel-starved", "idle", "disconnected"]) {
  sandbox.colony.power.reading.connection = connection;
  assert.equal(distinct(genCode), 1, `a ${connection} generator's flywheel stands still`);
}
// The wheel stands on a side wall the camera sees, whichever way the generator faces.
for (const orientation of [0, 1, 2, 3]) {
  generator.orientation = orientation;
  const frame = run("structureFrame(generator, 2, 2)");
  const u = run("generator.orientation >= 2 ? 0.2 : 1.74");
  const [x, y] = run(`(() => { const r = structureFrame(generator, 2, 2).rect(${u}, 0.86, 0, 0); return [r.x, r.y]; })()`);
  assert.ok(x > generator.tile[0] + 1.5 || y > generator.tile[1] + 1.5, `facing ${orientation}: the flywheel is on the near side (${x.toFixed(2)}, ${y.toFixed(2)})`);
  assert.ok(frame, "frame exists");
}
generator.orientation = 0;

// The workshop smokes and flashes while a batch runs, and is still without one.
sandbox.colony.power = { reading: { allocatedW: 60, throttle: 100 } };
const shopCode = "frontierObjectList().find(entry => entry.key === 'workshop').paint()";
sandbox.colony.workshop = workshop;
operators.workshop = { job: { started: true } };
assert.ok(distinct(shopCode) >= 3, "a workshop running a batch moves");
delete operators.workshop;
assert.equal(distinct(shopCode), 1, "an idle workshop is still");
delete sandbox.colony.workshop;

// The carpentry bench saws while a batch is cut.
const bench = { id: "bench", tile: [10, 10], orientation: 0, entrance: [10, 11], status: "commissioned", staged: {}, input: 0, output: 0 };
sandbox.bench = bench;
operators.bench = { job: { started: true, stage: "craft" } };
assert.ok(distinct("drawFrontierWorkbench(bench)") >= 3, "a bench cutting boards moves");
delete operators.bench;
assert.equal(distinct("drawFrontierWorkbench(bench)"), 1, "an idle bench is still");
operators.bench = { job: { started: true, stage: "fabricate", station: "bench" } };
assert.ok(distinct("drawFrontierWorkbench(bench)") >= 3, "a bench running a fabrication batch moves");
delete operators.bench;

// --- 3. Reduced motion: running machines stay lit but hold one pose ---------------------------
run("animClock.reduced = true");
operators.furnace = { job: { started: true } };
assert.equal(distinct(`drawFrontierMachine(site("furnace"))`), 1, "under reduced motion a running furnace holds still");
assert.ok(fills(`drawFrontierMachine(site("furnace"))`).includes("#f09a3a"), "under reduced motion its mouth still glows");
run("animClock.reduced = false");

// --- 4. Looks: what the Pixi frame cache keys on ----------------------------------------------
const looks = code => new Set(loopTimes.concat(loopTimes.map(t => t + 1)).map(t => { run(`animClock.tick(${t * 1000})`); return run(code); }));
sandbox.furnaceSite = site("furnace");
assert.ok(looks("industryLook(furnaceSite)").size <= 8, "a running furnace has at most 8 looks, however long it runs");
assert.ok(looks("industryLook(furnaceSite)").size >= 3, "a running furnace's look changes with its frame");
delete operators.furnace;
assert.equal(looks("industryLook(furnaceSite)").size, 1, "an idle furnace has one look");
const before = run("industryLook(furnaceSite)");
sandbox.furnaceSite.output = 2;
assert.notEqual(run("industryLook(furnaceSite)"), before, "the look changes when the output pile shows");
sandbox.colony.power = { reading: { connection: "burning" }, generator, poles: [] };
assert.ok(looks("generatorLook(generator)").size >= 4, "a burning generator's look follows its flywheel");
const entries = run(`(() => {
  colony.industry = { furnace: site("furnace") };
  colony.workshop = workshop; colony.bench = bench;
  const list = frontierObjectList();
  colony.industry = {}; delete colony.workshop; delete colony.bench;
  return list.filter(entry => entry.look).map(entry => entry.key).sort();
})()`);
assert.deepEqual([...entries], ["bench", "generator", "machine:furnace", "workshop"], "every machine entry carries a look for the frame cache");

// --- 5. The Pixi renderer keys machines on their look and reuses baked frames -----------------
const pixiSource = fs.readFileSync(path.join(root, "pixi-renderer.js"), "utf8");
assert.ok(pixiSource.includes("if (entry.look) return `${base}${entry.look()}`"), "Pixi signs a machine by its look");
assert.ok(pixiSource.includes("reuseFrame(rec, sig, now)"), "Pixi swaps in a frame it baked before");

console.log("frontier machine art: ok");
