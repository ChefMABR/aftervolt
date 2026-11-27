"use strict";

// Look 2 A1 `art-item-icons`: every item has its own drawn shape, not a recolour. The recording
// context keeps the geometry of each icon (colours left out), so two icons that are the same
// shape in different colours would show up as equal signatures.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { FRONTIER_ITEMS } = require("../frontier");

const root = path.join(__dirname, "..");

function recorder() {
  const geometry = [];
  const g = { fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "butt", fills: 0, colors: new Set() };
  for (const name of ["beginPath", "moveTo", "lineTo", "closePath", "ellipse", "quadraticCurveTo", "fill", "stroke", "save", "restore", "translate", "scale"]) {
    g[name] = (...args) => {
      geometry.push(`${name}(${args.map(a => typeof a === "number" ? a.toFixed(2) : a).join(",")})`);
      if (name === "fill") { g.fills++; g.colors.add(g.fillStyle); }
      if (name === "stroke") { g.fills++; g.colors.add(g.strokeStyle); }
    };
  }
  g.geometry = geometry;
  return g;
}

const sandbox = { document: { createElement: () => ({ getContext: () => null }) }, console };
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
// The palette comes from frontier-art.js; a stand-in with the same keys is enough here.
vm.runInContext(`const frontierItemColor = ${JSON.stringify(Object.fromEntries(FRONTIER_ITEMS.map(item => [item, ["#d0d0d0", "#909090", "#505050"]])))};`, context);
vm.runInContext(fs.readFileSync(path.join(root, "item-art.js"), "utf8"), context, { filename: "item-art.js" });
const { ITEM_ART } = vm.runInContext("({ ITEM_ART })", context);

const signatures = new Map();
for (const item of FRONTIER_ITEMS) {
  assert.equal(typeof ITEM_ART[item], "function", `${item} has an ITEM_ART row`);
  const g = recorder();
  context.g = g;
  vm.runInContext(`drawItemIcon(g, ${JSON.stringify(item)}, 0, 0, 32)`, context);
  assert.ok(g.fills >= 4, `${item} icon is more than a block (${g.fills} fills)`);
  assert.ok(g.colors.size >= 3, `${item} icon uses at least three tones`);
  const signature = g.geometry.join("|");
  assert.ok(!signatures.has(signature), `${item} icon differs from ${signatures.get(signature)}`);
  signatures.set(signature, item);
}
assert.equal(Object.keys(ITEM_ART).filter(item => !FRONTIER_ITEMS.includes(item)).length, 0, "no ITEM_ART row for a missing item");

// An unknown item falls back to a crate rather than throwing; no canvas means no URL, not an error.
const crate = recorder();
context.g = crate;
vm.runInContext(`drawItemIcon(g, "Mystery", 0, 0, 20)`, context);
assert.ok(crate.fills > 0, "unknown items draw a crate");
assert.equal(vm.runInContext(`itemIconUrl("Stone")`, context), "", "no canvas, no URL");
assert.equal(vm.runInContext(`itemIconHtml("Stone")`, context), "");

// The map sprite adds a ground shadow under the icon.
const sprite = recorder();
context.g = sprite;
vm.runInContext(`drawItemSprite(g, "Wood", 100, 100, 20)`, context);
assert.ok(sprite.geometry[1].startsWith("ellipse("), "sprite shadow first");

console.log(`frontier-item-art: ${FRONTIER_ITEMS.length} distinct icons ok`);
