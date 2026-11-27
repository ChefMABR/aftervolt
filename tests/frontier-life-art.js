"use strict";

// Look 2 B5 `art-world-life`: trees sway in a rolling wind, crops show their growth stage and
// ripple, birds circle over wide water by day, a lived-in hut smokes. Runs life-art.js against a
// recording pen and a stub colony; the full map draw is covered by tests/frontier-render.js and
// tests/m01.js (hut smoke there too), and the WebGL sprite skew by tests/renderer-pixi.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];
const calls = [];
const pen = {
  fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, globalAlpha: 1,
  save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, quadraticCurveTo() {},
  transform(...args) { calls.push({ name: "transform", args }); },
  ellipse() {}, fill() { calls.push({ name: "fill", style: pen.fillStyle }); }, stroke() { calls.push({ name: "stroke", style: pen.strokeStyle }); },
};
// A 40 by 40 map with a wide lake in one corner and a thin river.
const water = (x, y) => (x >= 24 && y >= 24) || x === 5;
const sandbox = {
  pen, iso, Math, Set, Map, Number, JSON, Object, Array, String, Boolean,
  camera: { zoom: 1 }, FARM_GROW_TICKS: 1000, STOCKPILE_SIZE: 2, FARM_SIZE: 2,
  frontierItemColor: { Crops: ["#e0cf7b", "#a89952", "#73683d"] },
  BLIGHT_COLORS: [["#9b8a52", "#76683e", "#56492c"], ["#7a6a44", "#5a4d32", "#423823"]],
  farView: () => sandbox.camera.zoom < 0.5,
  night: 0, storm: 0, blight: 0,
  nightDepth: () => sandbox.night, stormStrength: () => sandbox.storm, blightShare: () => sandbox.blight,
  plantBlighted: (share, site, row, column) => share > 0 && (row + column) % 2 === 0,
  // The frame helpers, enough for the crop rows: local (u, v) maps straight onto tiles.
  frameFloor: (frame, u, v, uw, vd, z, color) => calls.push({ name: "floor", color }),
  frameBlock: (frame, u, v, uw, vd, z, h, colors) => calls.push({ name: "block", colors, u, v, z, h }),
  block: (x, y, w, d, z, h, colors) => calls.push({ name: "lean", colors, x, y, z, h }),
  colony: {
    tick: 0, map: { width: 40, height: 40, water }, shelters: [],
    groveStage: node => node.stage,
    shelterSettler: () => "Ivo",
  },
};
const context = vm.createContext(sandbox);
for (const file of ["anim-clock.js", "life-art.js"]) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
const run = code => vm.runInContext(code, context);
const at = ms => run(`animClock.tick(${ms})`);
const tree = "{ item: 'Wood', tile: [10, 12], remaining: 4 }";

// 1. A standing tree sways with the clock, about its trunk base, in both directions over time.
const sways = [];
for (let ms = 0; ms < 8000; ms += 250) { at(ms); sways.push(run(`treeSway(${tree})`)); }
assert.ok(sways.some(s => s > 0.02) && sways.some(s => s < -0.005), "the tree swings both ways over a few seconds");
assert.ok(sways.every(s => Math.abs(s) < 0.08), `the sway stays gentle (max ${Math.max(...sways.map(Math.abs)).toFixed(3)})`);
assert.ok(sways.reduce((a, b) => a + b, 0) > 0, "on average it leans downwind (east on screen)");
at(1300);
const here = run(`treeSway(${tree})`), there = run("treeSway({ item: 'Wood', tile: [30, 12], remaining: 4 })");
assert.notEqual(here, there, "trees further along the wind are at another point of the gust");
assert.deepEqual([...run(`treeBase(${tree})`)], [10.42, 12.41], "it bends about the foot of its trunk");

// 2. Some things never sway: stumps, seedlings, stones, far view, reduced motion (also set mid-game).
assert.equal(run("treeSway({ item: 'Wood', tile: [10, 12], remaining: 0 })"), 0, "a stump stands still");
assert.equal(run("treeSway({ item: 'Stone', tile: [10, 12], remaining: 4 })"), 0, "a rock stands still");
assert.equal(run("treeSway({ item: 'Wood', tile: [10, 12], remaining: 0, planted: 5, readyTick: 900, stage: 'seedling' })"), 0, "a seedling is too small to sway");
const sapling = run("treeSway({ item: 'Wood', tile: [10, 12], remaining: 0, planted: 5, readyTick: 900, stage: 'sapling' })");
assert.ok(Math.abs(sapling) > Math.abs(here), "a sapling bends more than a grown tree");
sandbox.camera.zoom = 0.3;
assert.equal(run(`treeSway(${tree})`), 0, "no sway in far view");
sandbox.camera.zoom = 1;
run("animClock.reduced = true");
assert.equal(run(`treeSway(${tree})`), 0, "no sway once reduced motion is switched on mid-game");
run("animClock.reduced = false");
sandbox.storm = 1;
const stormy = [];
for (let ms = 0; ms < 8000; ms += 250) { at(ms); stormy.push(run(`treeSway(${tree})`)); }
sandbox.storm = 0;
assert.ok(Math.max(...stormy.map(Math.abs)) > Math.max(...sways.map(Math.abs)), "a dust storm bends trees harder");

// 3. Canvas: a swaying entry is painted inside a shear about its base; a still one is not.
at(1300);
calls.length = 0;
let painted = 0;
run("paintSwayed")({ paint: () => painted++, sway: () => 0.05, swayAt: [10.42, 12.41] });
const shear = calls.find(call => call.name === "transform");
const baseY = iso(10.42, 12.41)[1];
assert.ok(shear && painted === 1, "the tree is painted once, sheared");
assert.deepEqual(shear.args, [1, 0, -0.05, 1, 0.05 * baseY, 0], "the shear keeps the trunk base in place");
calls.length = 0;
run("paintSwayed")({ paint: () => painted++, sway: () => 0 });
assert.ok(!calls.some(call => call.name === "transform") && painted === 2, "a still entry is painted as it is");

// 4. Crops: the stage follows the farm's state and how far the crop has grown.
const stageOf = (crop, readyTick = null, extra = "") => run(`cropStage({ status: 'commissioned', crop: '${crop}', readyTick: ${readyTick}${extra} })`);
sandbox.colony.tick = 0;
assert.equal(run("cropStage({ status: 'planned', crop: 'fallow' })"), "none");
assert.equal(stageOf("fallow"), "fallow");
assert.equal(stageOf("planting", null, ", plantedTick: null"), "furrow", "seed not in yet");
assert.equal(stageOf("planting", null, ", plantedTick: 40"), "sown", "planted, waiting for water");
assert.deepEqual([1000, 700, 400, 100].map(ready => stageOf("growing", ready)), ["sprout", "leafy", "tall", "heading"], "four growing stages");
assert.equal(stageOf("ready"), "ripe");
assert.equal(stageOf("harvested"), "stubble");

// 5. Each stage draws differently; tall and ripe plants lean with the wind frame, low ones never do.
const plantCalls = (stage, sway, sick = false) => {
  calls.length = 0;
  run("drawCropPlant")({ rect: (u, v, w, d) => ({ x: u, y: v, w, d }) }, 0.2, 0.2, stage, sway, sick, 1, 2);
  return JSON.stringify(calls);
};
const looks = ["fallow", "sown", "sprout", "leafy", "tall", "heading", "ripe", "stubble"].map(stage => plantCalls(stage, 0));
assert.equal(new Set(looks).size, looks.length, "every stage has its own look");
assert.notEqual(plantCalls("ripe", 2), plantCalls("ripe", 0), "a ripe head moves between wind frames");
assert.ok(plantCalls("ripe", 0).includes("#e0cf7b"), "ripe heads are the crop's gold");
assert.ok(plantCalls("tall", 3, true).includes("#9b8a52") || plantCalls("tall", 3, true).includes("#7a6a44"), "a blighted plant browns");
at(1700);
const frames = new Set();
for (let ms = 0; ms < 3000; ms += 100) { at(ms); frames.add(run("cropSwayFrame('ripe')")); }
assert.equal(frames.size, 6, "ripe crops cycle through six wind frames");
assert.equal(run("cropSwayFrame('sprout')"), 0, "sprouts do not move");
run("animClock.reduced = true");
assert.equal(run("cropSwayFrame('ripe')"), 0, "reduced motion holds the crops still");
run("animClock.reduced = false");

// 6. The WebGL look of a farm names everything its paint reads: stage, blight step and wind frame.
const look = (crop, ready = "null", extra = "") => run(`farmLook({ status: 'commissioned', crop: '${crop}', readyTick: ${ready}, orientation: 1, staged: {}${extra} })`);
at(0);
const ripeLooks = new Set();
for (let ms = 0; ms < 3000; ms += 100) { at(ms); ripeLooks.add(look("ready")); }
assert.equal(ripeLooks.size, 6, "a ripe field bakes six frames, then reuses them");
assert.notEqual(look("growing", 1000), look("growing", 100), "a new growth stage is a new look");
sandbox.blight = 0.41;
const sick = look("growing", 100);
sandbox.blight = 0.42;
assert.equal(look("growing", 100), sick, "blight moves in twentieths, not every tick");
sandbox.blight = 0;
assert.notEqual(run("farmLook({ status: 'planned', crop: 'fallow', staged: { Wood: 1, Stone: 0 } })"),
  run("farmLook({ status: 'planned', crop: 'fallow', staged: { Wood: 2, Stone: 0 } })"), "staged kit is part of a site's look");

// 7. Birds: flocks sit over wide water only, circle by day, and are gone at night, in a storm, far or reduced.
const sites = run("birdSites()");
assert.ok(sites.length >= 1, "the lake gets a flock");
assert.ok(sites.every(site => site.x >= 26 && site.y >= 26 && site.x <= 36 && site.y <= 36), "only wide water (not the thin river) has birds, kept in from the map edge");
const view = { left: -5000, top: -5000, right: 5000, bottom: 5000 };
const strokes = () => { calls.length = 0; run("drawBirds")(view); return calls.filter(call => call.name === "stroke").length; };
at(1000);
assert.ok(strokes() >= 3, "a flock of three or more is drawn by day");
const first = JSON.stringify(run("flockBirds(birdSites()[0])"));
at(2500);
assert.notEqual(JSON.stringify(run("flockBirds(birdSites()[0])")), first, "the birds circle with the clock");
sandbox.night = 1;
assert.equal(strokes(), 0, "birds roost at night");
sandbox.night = 0;
sandbox.storm = 0.5;
assert.equal(strokes(), 0, "and stay down in a dust storm");
sandbox.storm = 0;
sandbox.camera.zoom = 0.3;
assert.equal(strokes(), 0, "far view shows no birds");
sandbox.camera.zoom = 1;
run("animClock.reduced = true");
assert.equal(strokes(), 0, "reduced motion shows no birds");
run("animClock.reduced = false");
assert.equal(run("birdSites()"), run("birdSites()"), "the lake search runs once per map");

console.log("frontier-life-art: trees sway in a rolling wind, crop stages ripple, birds over water");
