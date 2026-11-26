"use strict";
// Deselecting a worker is wired in world.js and index.html: a close button, Esc, an empty-ground
// click and a second click on the selected worker. The browser code cannot run under Node, so this
// checks the wiring in source, and frontier-render.js checks the map draws no badge when deselected.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const world = read("world.js");
const html = read("index.html");

assert.match(html, /id="deselect-worker"/, "the worker card has a close button");
assert.match(html, /id="worker-inspector-tabs"/, "the worker tabs can be hidden with the card");
assert.match(world, /function deselectCrew\(\)/);
assert.match(world, /byId\("deselect-worker"\)\.onclick = deselectCrew/, "close button deselects");
assert.match(world, /event\.key === "Escape" && crewSelected/, "Esc deselects");
assert.match(world, /index === selected\) \{ deselectCrew\(\)/, "clicking the selected worker again deselects");
const up = world.slice(world.indexOf('canvas.addEventListener("pointerup"'), world.indexOf('canvas.addEventListener("lostpointercapture"'));
assert.match(up, /deselectCrew\(\);\r?\n\s*\} else deselectCrew\(\)/, "a click on empty ground deselects");
assert.match(world, /crewSelected \? colony\.workers\[selected\]/, "the map highlights no worker when deselected");
assert.match(world, /byId\("map-plan"\)\.onclick = \(\) => \{\r?\n  crewSelected = true/, "the map Plan button re-selects");
assert.match(world, /No worker selected/, "the card says nothing is selected");
console.log("frontier-deselect: ok");
