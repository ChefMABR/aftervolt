"use strict";

// Look 2 C3 `art-badges`: machine-state badges sit on the roof corner, keep a small size on screen,
// merge when neighbours share a state, and turn into dots in far view. Runs badge-art.js against a
// recording pen; the full map draw is covered by tests/frontier-render.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];

const calls = [];
const pen = {
  fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, font: "", textAlign: "start", textBaseline: "alphabetic",
  scaled: 1, stack: [],
  save() { this.stack.push(this.scaled); }, restore() { this.scaled = this.stack.pop() ?? 1; },
  translate() {}, scale(x) { this.scaled *= x; },
  beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, fill() {}, stroke() {},
  arc(x, y, r) { calls.push({ name: "arc", r: r * this.scaled }); },
  fillText(text) { calls.push({ name: "text", text }); },
};
const states = [];
const sandbox = {
  pen, iso, camera: { zoom: 1 }, Math, String,
  MACHINE_STATE_COLORS: { running: "#5fd08a", idle: "#e3e8e7", waiting: "#f2b84b", blocked: "#ef6a5a" },
  machineStates: () => states,
  structureFrame: site => ({ box: { x: site.tile[0], y: site.tile[1], w: 2, d: 2 } }),
  farView: () => sandbox.camera.zoom < 0.5,
};
const context = vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "badge-art.js"), "utf8"), context, { filename: "badge-art.js" });
const run = code => JSON.parse(JSON.stringify(vm.runInContext(code, context) ?? null));

// 1. Size: about BADGE_SCREEN_RADIUS (6.5) pixels on screen, never bigger than the old 8-unit badge.
for (const zoom of [0.5, 0.72, 1, 1.5, 2, 2.5]) {
  const radius = run(`badgeRadius(${zoom})`);
  assert.ok(radius <= 7 && radius >= 3.5, `zoom ${zoom}: radius ${radius} stays between 3.5 and 7 map units`);
  assert.ok(radius * zoom >= 3 && radius * zoom <= 9, `zoom ${zoom}: about 6 px on screen (${(radius * zoom).toFixed(1)})`);
}
assert.ok(run("badgeRadius(1)") < 8, "smaller than the old badge at zoom 1");

// 2. Place: the east roof corner at eave height, not the roof peak over the chimney.
const box = { x: 10, y: 10, w: 2, d: 2 };
const [px, py] = iso(11, 11, 36); // the old spot: footprint centre at full height
const [ax, ay] = run(`badgeAnchor(${JSON.stringify(box)}, 36)`);
assert.ok(ax > px + 20, "the badge moves off the peak toward the east corner");
assert.ok(ay > py, "and down to the eave");
assert.ok(ax < iso(12, 10)[0], "it stays inside the footprint's east corner");

// 3. Merging: neighbours in the same state with no batch merge; progress rings and other states do not.
const entry = (key, x, y, state, progress = null) => ({ key, state, progress, centre: [x, y], at: iso(x, y, 30) });
const row = [entry("kiln", 10, 10, "waiting"), entry("loom", 13, 10, "waiting"), entry("press", 16, 10, "waiting")];
let badges = run(`machineBadges(${JSON.stringify(row)})`);
assert.equal(badges.length, 1, "a row of three waiting machines is one badge (chained through the middle one)");
assert.equal(badges[0].count, 3, "the badge counts them");
assert.equal(badges[0].pips.length, 2, "the other two get a pip");
assert.deepEqual([badges[0].x, badges[0].y], row[1].at, "it sits on the middle machine's corner");
badges = run(`machineBadges(${JSON.stringify([...row, entry("furnace", 11, 12, "running", 0.4), entry("joinery", 12, 12, "running", 0.7)])})`);
assert.equal(badges.length, 3, "two running batches keep their own progress rings");
assert.deepEqual(badges.filter(item => item.state === "running").map(item => item.progress), [0.4, 0.7]);
badges = run(`machineBadges(${JSON.stringify([entry("kiln", 10, 10, "waiting"), entry("loom", 12, 10, "blocked"), entry("salvage", 30, 30, "waiting")])})`);
assert.equal(badges.length, 3, "different states, or the same state far apart, stay apart");
assert.ok(badges.every(item => item.count === 1));

// 4. Far view: one dot per machine, never merged, so the map still says where each one stands.
const far = run(`machineBadges(${JSON.stringify(row)}, true)`);
assert.equal(far.length, 3, "far view keeps a dot per machine");

// 5. Drawing: a merged badge prints its count; far view draws small dots and no text.
states.length = 0;
for (const [key, x, state] of [["kiln", 10, "waiting"], ["loom", 13, "waiting"], ["press", 16, "waiting"]]) {
  states.push({ key, site: { tile: [x, 10] }, width: 2, depth: 2, height: 36, state, progress: null });
}
states.push({ key: "furnace", site: { tile: [10, 20] }, width: 2, depth: 2, height: 60, state: "running", progress: 0.5 });
calls.length = 0;
run("drawMachineBadges()");
assert.deepEqual(calls.filter(call => call.name === "text").map(call => call.text), ["3"], "the merged badge prints 3");
const arcs = calls.filter(call => call.name === "arc").map(call => +call.r.toFixed(2));
assert.equal(arcs.filter(r => r === 2.73).length, 2, "the two merged kilns keep a pip each");
assert.ok(arcs.filter(r => r !== 2.73).every(r => r === 6.5), "badges draw at 6.5 units at zoom 1");
sandbox.camera.zoom = 0.3;
calls.length = 0;
run("drawMachineBadges()");
assert.equal(calls.filter(call => call.name === "text").length, 0, "far view prints no counts");
assert.equal(calls.filter(call => call.name === "arc").length, 4, "far view draws one dot per machine");
assert.ok(calls.every(call => call.name !== "arc" || Math.abs(call.r * 0.3 - 2.2) < 0.01), "dots are about 2 px on screen");
sandbox.camera.zoom = 1;
for (const state of ["running", "idle", "waiting", "blocked", "none"]) {
  assert.doesNotThrow(() => run(`drawMachineBadge(0, 0, "${state}", ${state === "running" ? 0.5 : null}, 6, 2); drawMachineDot(0, 0, "${state}", 4)`), `the ${state} badge and dot paint`);
}

// 6. Night: badges are drawn before the night pass in render(), so night dims them in both renderers.
const world = fs.readFileSync(path.join(root, "world.js"), "utf8");
const renderBody = world.slice(world.indexOf("function render()"));
assert.ok(renderBody.indexOf("drawPowerOverlay(") < renderBody.indexOf("mapNight()"), "badges are drawn before the night");
assert.match(fs.readFileSync(path.join(root, "frontier-art.js"), "utf8"), /if \(mapView\.machines\) drawMachineBadges\(\);/, "the power overlay draws the badges");

console.log("frontier-badge-art: badges sit on the roof corner, stay small, merge neighbours and dot the far view");
