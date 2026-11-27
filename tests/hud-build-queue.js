"use strict";

// P1 ticket 4 `blueprint-queue`, the Build pane (build-queue.js, display only): one row per waiting
// blueprint and per site under way, with its state; Locate hands the page a tile; Move reorders the line;
// Cancel drops a waiting blueprint; Veto on a crew proposal cancels it and holds it for a day; a failed
// cancel says why; the tab shows how many rows there are; watching changes nothing in the save.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { startBuildQueue, refreshBuildQueue } = require("../build-queue");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

function node(tag) {
  const self = {
    tag, children: [], className: "", dataset: {}, attributes: {}, hidden: false, textContent: "", style: {}, disabled: false, onclick: null,
    append(...kids) { self.children.push(...kids); },
    replaceChildren(...kids) { self.children = [...kids]; },
    setAttribute(name, value) { self.attributes[name] = String(value); },
    all() { return [self, ...self.children.flatMap(kid => kid.all())]; },
  };
  return self;
}
const ids = Object.fromEntries(["dock-build-panel", "build-queue-list", "build-queue-empty", "build-queue-note", "dock-build"].map(id => [id, node("div")]));
const doc = { createElement: node, getElementById: id => ids[id] };
const located = [];
let changes = 0;
startBuildQueue({ document: doc, locate: target => located.push(target), changed: () => { changes++; } });

const configuration = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true, bricks: true, glass: true, salvage: true, comforts: true, upkeep: true };
const colony = new Colony(configuration);
const rows = () => ids["build-queue-list"].children;
const button = (row, label) => row.all().find(entry => entry.tag === "button" && entry.textContent === label);
const step = () => colony.step();

// Empty at first: the hint shows and the tab has no count.
refreshBuildQueue(colony);
assert.equal(rows().length, 0);
assert.equal(ids["build-queue-empty"].hidden, false);
assert.equal(ids["dock-build"].textContent, "Build");

while (colony.industry.furnace?.status !== "commissioned") step();
while (!colony.industry.salvage) step();
// An order for a kiln and the crew's own salvage bench.
const [cx, cy] = colony.map.camp;
let tile = null;
for (let y = cy - 8; y <= cy + 8 && !tile; y++) for (let x = cx - 8; x <= cx + 8 && !tile; x++) if (colony.blueprintFit("kiln", [x, y], 0).ok) tile = [x, y];
assert.ok(colony.placeBlueprint("kiln", tile, 0).ok);
assert.ok(colony.placeBlueprint("joinery", (() => { for (let y = cy - 8; y <= cy + 8; y++) for (let x = cx - 8; x <= cx + 8; x++) if (colony.blueprintFit("joinery", [x, y], 0).ok) return [x, y]; })(), 0).ok);
step();
refreshBuildQueue(colony);
assert.equal(rows().length, 3, "salvage under way, then two waiting blueprints");
assert.equal(ids["build-queue-empty"].hidden, true);
assert.equal(ids["dock-build"].textContent, "Build (3)");
const salvage = rows()[0];
assert.equal(salvage.dataset.source, "crew");
assert.ok(button(salvage, "Veto") && !button(salvage, "Cancel"), "a crew proposal is vetoed, not cancelled");
assert.ok(salvage.all().some(entry => entry.className === "queue-bar"), "a site under way shows progress");
assert.ok(!button(salvage, "▲"), "only waiting blueprints move");
const [kiln, joinery] = [rows()[1], rows()[2]];
assert.equal(kiln.dataset.source, "operator");
assert.equal(kiln.all().find(entry => entry.className === "queue-badge").textContent, "1");
assert.equal(button(kiln, "▲").disabled, true, "the first in line cannot move up");
assert.equal(button(joinery, "▼").disabled, true, "the last cannot move down");

// Locate hands over the tile; Move reorders.
button(kiln, "Locate").onclick();
assert.deepEqual(located.at(-1), { tile });
button(joinery, "▲").onclick();
assert.equal(changes, 1);
assert.deepEqual(colony.blueprintList().map(entry => entry.kind), ["joinery", "kiln"]);
assert.equal(rows()[1].all().find(entry => entry.className === "queue-name").textContent, "Joinery");

// Cancel a waiting blueprint, then veto the crew's bench.
button(rows()[1], "Cancel").onclick();
assert.deepEqual(colony.blueprintList().map(entry => entry.kind), ["kiln"]);
assert.match(ids["build-queue-note"].textContent, /cancelled/);
button(rows()[0], "Veto").onclick();
assert.equal(colony.industry.salvage, null);
assert.ok(colony.buildVetoed("salvage"));
assert.match(ids["build-queue-note"].textContent, /for a day/);
assert.equal(rows().length, 1);
assert.equal(ids["dock-build"].textContent, "Build (1)");

// A cancel that cannot happen says why and changes nothing.
const failed = colony.cancelBuild("salvage");
assert.equal(failed.ok, false);
assert.match(failed.reason, /not under way/);

// Wiring: the page has the tab, the panel and loads the script before world.js; world.js starts it.
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
for (const id of ["dock-build", "dock-build-panel", "build-queue-list", "build-queue-empty", "build-queue-note"]) assert.ok(html.includes(`id="${id}"`), id);
assert.ok(html.indexOf('src="build-queue.js"') > -1 && html.indexOf('src="build-queue.js"') < html.indexOf('src="world.js"'));
const world = fs.readFileSync(path.join(__dirname, "..", "world.js"), "utf8");
assert.ok(world.includes("startBuildQueue({") && world.includes("refreshBuildQueue(colony)") && world.includes('build: "Build queue"'));

// Watching changes nothing: the colony that was watched (and had nothing cancelled) saves as the one that was not.
const watched = new Colony(configuration);
const unwatched = new Colony(configuration);
for (let i = 0; i < 1500; i++) { watched.step(); unwatched.step(); if (i % 15 === 0) { refreshBuildQueue(watched); watched.buildQueue(); } }
assert.equal(watched.exportSave(), unwatched.exportSave());
console.log("hud-build-queue passed");
