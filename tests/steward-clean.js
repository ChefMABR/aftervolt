"use strict";

// Steward ticket 2 `clean-screen` (docs/context/steward.md): the screen keeps only the goal plaque, crew faces, a short
// resource strip and the menu bar until the player turns Stats on in the View panel (key I, remembered like the
// other layers). Checks the wiring: the switch, the key, the default, the body class and the rules that hide the rest.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const html = read("index.html");
const world = read("world.js");
const css = read("ledger.css");

assert.match(html, /<input type="checkbox" role="switch" data-layer="stats"><span>Stats<\/span><kbd>I<\/kbd>/, "the View panel has a Stats switch");
assert.match(read("frontier-art.js"), /const mapView = \{[^}]*stats: false/, "Stats start off");
assert.match(world, /LAYER_KEYS = \{[^}]*i: "stats"/, "key I toggles Stats");
assert.equal((world.match(/document\.body\?\.classList\.toggle\("show-stats", mapView\.stats\)/g) ?? []).length, 2, "the body class follows Stats on load and on toggle");

// With Stats off these are hidden; the goal plaque and player verbs (questions, pins, contracts) are not.
const hidden = ["\\.colony-hud button:not\\(#hud-goal\\)", "\\.fuel-line", "#map-inventory", "#map-plan", "#frontier-pressure", "#frontier-charts", "#frontier-continuity", "\\.res-status", "\\.res-trend"];
for (const selector of hidden) assert.match(css, new RegExp(`body:not\\(\\.show-stats\\) ${selector}`), `${selector} hides with Stats off`);
for (const kept of ["#hud-goal{", "#frontier-question", "#frontier-pin", "#frontier-contract"]) {
  assert.ok(!css.includes(`body:not(.show-stats) ${kept}`), `${kept} stays on the clean screen`);
}
assert.match(css, /body:not\(\.show-stats\) \.res-chip:not\(\[data-core=true\]\):not\(\[data-state=short\]\):not\(\[data-state=dry\]\)\{display:none\}/,
  "only core chips and items running short show");

console.log("Steward clean-screen checks passed.");
