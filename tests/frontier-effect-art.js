"use strict";

// Look 2 C1 `art-effects`: footfall dust, a felled tree tipping, a build puff, a delivery sparkle,
// and the stakes event looks (dust storm haze, pit fire, frost on the cold night, blight). Runs
// effect-art.js against a recording pen and a stub colony; the full map draw is covered by
// tests/frontier-render.js and tests/m01.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];

const calls = [];
const record = name => (...args) => calls.push({ name, args });
const pen = {
  fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, globalAlpha: 1,
  save() {}, restore() {}, translate() {}, rotate: record("rotate"),
  beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, quadraticCurveTo: record("curve"),
  rect: record("rect"), fillRect: record("fillRect"), ellipse: record("ellipse"), arc: record("arc"),
  fill() { calls.push({ name: "fill", style: pen.fillStyle }); }, stroke() { calls.push({ name: "stroke", style: pen.strokeStyle }); },
};
const clock = { seconds: 0, reduced: false };
const colonyOf = () => ({
  frontier: true, tick: 1000, events: [], sequence: 0, workers: [{ name: "Ada", x: 5, y: 5 }],
  nodes: [{ id: "tree-1", item: "Wood", tile: [8, 8] }], map: { width: 40, height: 40, water: () => false },
  industry: { charcoal: { tile: [12, 12], orientation: 0 } }, farm: null, stakes: null,
  dayTicks: () => 100, workerAway: () => false, stormOn() { return Boolean(this.stakes?.more?.storm.current) && this.tick >= this.stakes.more.storm.current.start; },
  pitOnFire() { return Boolean(this.stakes?.more?.fire.current); },
  note(type, worker, details) { this.events.push({ id: this.sequence++, tick: this.tick, type, worker, ...details }); },
});
const sandbox = {
  pen, iso, Math, Set, Map, Number, JSON,
  camera: { zoom: 1 }, animClock: clock, animPhase: () => 0.3,
  STOCKPILE_SIZE: 2, FARM_SIZE: 2,
  farView: () => sandbox.camera.zoom < 0.5,
  structureFrame: site => ({ box: { x: site.tile[0], y: site.tile[1], w: 2, d: 2 } }),
  mapPoint: ([x, y]) => [x, y], canvasW: () => 1120, canvasH: () => 740,
};
sandbox.colony = colonyOf();
const context = vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "effect-art.js"), "utf8"), context, { filename: "effect-art.js" });
const run = code => vm.runInContext(code, context);
const live = () => JSON.parse(run("JSON.stringify(effects.list.map(effect => effect.kind))"));
const draw = () => { calls.length = 0; run("drawMapEffects()"); return calls; };
const colony = () => sandbox.colony;

// 1. A new colony starts from its latest event: nothing old replays.
colony().note("commissioned", "Ada", { tile: [3, 3] });
draw();
assert.deepEqual(live(), [], "the first frame of a colony only marks where its log stands");

// 2. Events become effects: a finished building puffs, a drop-off sparkles, a felled tree tips and lands in dust.
colony().note("shelter-commissioned", "Ada", { tile: [3, 3] });
colony().note("stored", "Ada", { item: "Wood", count: 2 });
colony().note("gathered", "Ada", { item: "Wood", count: 1, node: "tree-1" });
colony().note("depleted", "Ada", { node: "tree-1", item: "Wood" });
colony().note("depleted", "Ada", { node: "rock-1", item: "Stone" });
draw();
assert.deepEqual(live().sort(), ["fell", "puff", "puff", "sparkle"], "puff, sparkle, fall and its landing dust; gathering and stone make none");
const puff = run("effects.list.find(effect => effect.kind === 'puff' && !effect.small)");
assert.deepEqual([...puff.at], [4, 4], "the puff sits on the middle of the 2 by 2 hut");
const fell = run("effects.list.find(effect => effect.kind === 'fell')");
assert.equal(fell.side, 1, "Ada stands west of the tree on screen, so it falls east");
assert.ok(calls.some(call => call.name === "rotate"), "the falling tree is drawn turned about its base");
const landing = run("effects.list.find(effect => effect.small)");
assert.ok(landing.born > clock.seconds, "the landing dust waits for the trunk to hit the ground");

// 3. Effects play on the animation clock and are dropped when done.
clock.seconds = 0.5;
draw();
assert.ok(live().includes("puff") && live().includes("fell"), "half a second in, the puff and the fall still play");
assert.ok(!live().includes("sparkle") || run("effects.list.find(e => e.kind === 'sparkle').born + 0.85 > 0.5"));
clock.seconds = 3;
draw();
assert.deepEqual(live(), [], "three seconds later every effect is gone");

// 4. Footfalls: a walking worker kicks up dust every FOOTFALL_TILES, never more than one a frame; a jump makes none.
const walker = colony().workers[0];
for (let i = 0; i < 10; i++) { walker.x += 0.1; draw(); }
const dust = live().filter(kind => kind === "dust").length;
assert.ok(dust >= 2 && dust <= 3, `a tile of walking leaves 2 or 3 puffs (${dust})`);
walker.x += 20;
draw();
assert.equal(live().filter(kind => kind === "dust").length, dust, "a jump across the map adds no dust");
sandbox.camera.zoom = 0.3;
for (let i = 0; i < 10; i++) { walker.x += 0.1; draw(); }
assert.equal(live().filter(kind => kind === "dust").length, dust, "no footfall dust in far view");
sandbox.camera.zoom = 1;

// 5. The cap: a flood of events keeps at most EFFECT_MAX effects.
for (let i = 0; i < 400; i++) colony().note("stored", "Ada", {});
draw();
assert.ok(live().length <= run("EFFECT_MAX"), "never more than EFFECT_MAX live effects");

// 6. Reduced motion spawns nothing.
clock.seconds = 10;
draw();
clock.reduced = true;
colony().note("shelter-commissioned", "Ada", { tile: [3, 3] });
draw();
assert.deepEqual(live(), [], "reduced motion: no transient effects");
clock.reduced = false;

// 7. A loaded colony starts fresh.
sandbox.colony = colonyOf();
colony().note("commissioned", "Ada", { tile: [3, 3] });
draw();
assert.deepEqual(live(), [], "a new colony object does not replay its log");

// 8. Pit fire: flames, smoke and embers while the pit burns, and a light for the night.
assert.equal(run("effectLights().length"), 0, "no fire, no light");
const flameColor = run("EFFECT_COLORS.flameCore");
assert.ok(!draw().some(call => call.name === "fill" && call.style === flameColor), "no flames without a fire");
colony().stakes = { more: { fire: { current: { day: 5, start: 900 } }, storm: { current: null }, blight: { current: null } } };
assert.ok(draw().some(call => call.name === "fill" && call.style === flameColor), "the burning pit shows flames");
assert.equal(run("effectLights()").length, 1, "and lights the night");

// 9. Dust storm: a sand haze over the view, easing in and out, only while it blows.
const hazeAt = tick => { colony().tick = tick; return run("stormStrength()"); };
colony().stakes.more.storm.current = { day: 6, start: 2000, end: 3000 };
assert.equal(hazeAt(1500), 0, "a forecast storm shows nothing yet");
assert.ok(hazeAt(2050) > 0 && hazeAt(2050) < 1, "it eases in");
assert.equal(hazeAt(2500), 1, "full haze mid-storm");
assert.ok(draw().some(call => call.name === "stroke"), "streaks of blown sand");
assert.equal(hazeAt(3000), 0, "gone when it ends");

// 10. Cold night: frost from dusk to dawn, harsher when the huts were cold; glints skip water.
colony().stakes.current = { day: 2, start: 4000, end: 5000, need: 2, warm: null };
colony().tick = 4500;
assert.equal(run("frostStrength()"), 0, "a forecast night has no frost yet");
colony().stakes.current.warm = false;
assert.equal(run("frostStrength()"), 1, "a cold night frosts over");
colony().stakes.current.warm = true;
assert.ok(run("frostStrength()") < 1 && run("frostStrength()") > 0, "a warm night frosts lightly");
const glints = draw().filter(call => call.name === "rect").length;
assert.ok(glints > 50, `frost glints on the ground (${glints})`);
colony().map.water = () => true;
assert.equal(draw().filter(call => call.name === "rect").length, 0, "none on water");
colony().stakes.current = null;

// 11. Blight: spreads from the forecast to the harvest, browns a fixed share of plants, gone after the harvest.
colony().farm = { tile: [20, 20], crop: "growing", readyTick: 1000 };
colony().tick = 900;
assert.equal(run("blightShare()"), 0, "no blight, no sick plants");
colony().stakes.more.blight.current = { harvest: 3 };
colony().tick = 980;
const early = run("blightShare()");
colony().tick = 999;
const late = run("blightShare()");
assert.ok(early >= 0.25 && late > early && late <= 1, `it spreads as the harvest nears (${early} to ${late})`);
const sick = share => { let n = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) if (run(`plantBlighted(${share}, colony.farm, ${r}, ${c})`)) n++; return n; };
assert.ok(sick(1) > sick(0.3) && sick(1) < 20, `more plants sicken as it spreads, never all (${sick(0.3)} to ${sick(1)})`);
assert.equal(sick(0.6), sick(0.6), "the same plants every frame");
colony().farm.crop = "harvested";
assert.equal(run("blightShare()"), 0, "after the harvest the field is clean");

console.log("frontier-effect-art: dust, falling trees, build puffs, sparkles, storm haze, pit fire, frost and blight");
