"use strict";

// P1 ticket 5 `player-tools-gate`. v7 seed 197 with everything New Colony starts with (stakes, the
// M5.6 content, contracts). On day 2 the player orders a stockpile, a field (camp goal) and a kiln
// (industry loop); the crew builds all three on their tiles by day 6, the food runway never runs dry
// and nobody leaves. All the while the resource bar (resource-bar.js, driven on a small fake page)
// shows a chip for every item the colony holds, and the Build tab lists the orders. The whole run
// saves and loads back identically. An ordered shelter is left out on purpose: it waits for 8 stored
// crops (approved rule), which this map does not reach by day 6.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Colony = require("../simulation");
const { startBuildQueue, refreshBuildQueue } = require("../build-queue");
const { FRONTIER_ITEMS, FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, RESOURCE_GROUPS, ResourceRateLedger, FoodLedger, FOOD_LEDGER_ITEMS } = require("../frontier");

// A small fake page: enough DOM for the resource bar and the Build pane.
function node(tag) {
  const self = {
    tag, children: [], className: "", dataset: {}, attributes: {}, hidden: false, textContent: "", innerHTML: "", style: {}, type: "",
    append(...kids) { self.children.push(...kids); },
    replaceChildren(...kids) { self.children = [...kids]; },
    setAttribute(name, value) { self.attributes[name] = String(value); },
    addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 20, width: 40, height: 20 }),
  };
  return self;
}
const ids = {};
const doc = { createElement: node, getElementById: id => (ids[id] ??= node("div")) };
const page = vm.createContext({ document: doc, RESOURCE_GROUPS, ResourceRateLedger, FoodLedger, FOOD_LEDGER_ITEMS, itemIconHtml: () => "" });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "resource-bar.js"), "utf8"), page);
const bar = vm.runInContext("resourceBar", page); // a top-level const, so not on the context object
const rates = new ResourceRateLedger();
const open = { inventory() {}, food() {}, market() {}, crew() {}, power() {} };
const refreshBar = colony => page.refreshResourceBar(colony, rates, open, id => id);
startBuildQueue({ document: doc, locate() {}, changed() {} });

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true, contracts: true,
  bricks: true, glass: true, salvage: true, comforts: true, upkeep: true });
const day = colony.dayTicks() * 60;
const crew = colony.workers.length;

// Every item held (stored or carried) has a visible chip on the bar.
let barChecks = 0;
const checkBar = () => {
  bar.tick = -Infinity; // the bar redraws at most every 15 ticks; force it for the check
  refreshBar(colony);
  for (const item of FRONTIER_ITEMS) {
    const held = colony.stored(item) + colony.workers.reduce((sum, worker) => sum + (worker.cargo[item] ?? 0), 0);
    if (held <= 0 || item === "Tools" || item === "Seed") continue; // worn tools and seed are not stock
    const chip = bar.chips.get(item)?.chip;
    assert.ok(chip && !chip.hidden, `the bar shows ${item} (${held} held) at tick ${colony.tick}`);
    barChecks++;
  }
};
const food = { worst: Infinity, dry: 0 };
const run = until => {
  while (colony.tick < until) {
    colony.step();
    if (colony.tick % 60 === 0) refreshBar(colony);
    if (colony.tick % 600 === 0) {
      const runway = colony.foodRunway();
      food.worst = Math.min(food.worst, runway.days);
      if (runway.state === "dry") food.dry++;
    }
    if (colony.tick % 3000 === 0) checkBar();
  }
};

run(2 * day);
assert.equal(colony.farm?.status, "commissioned", "the farm stands by day 2, so fields can be ordered");
// The fitting tile farthest from the middle, as tests/frontier-blueprints.js picks it.
const farFit = kind => {
  const centre = kind === "field" ? colony.farm.tile : colony.map.camp;
  for (let r = 9; r >= 0; r--) {
    for (let y = centre[1] - r; y <= centre[1] + r; y++) {
      for (let x = centre[0] - r; x <= centre[0] + r; x++) if (colony.blueprintFit(kind, [x, y], 0).ok) return [x, y];
    }
  }
  throw new Error(`no ${kind} fits on day 2`);
};
const orders = ["stockpile", "field", "kiln"].map(kind => {
  const tile = farFit(kind);
  const placed = colony.placeBlueprint(kind, tile, 0);
  assert.ok(placed.ok, `${kind}: ${placed.reason}`);
  return { kind, tile };
});
refreshBuildQueue(colony);
assert.equal(ids["build-queue-list"].children.length, 3, "the Build tab lists the three orders");
assert.equal(ids["dock-build"].textContent, "Build (3)");

run(6 * day);
assert.equal(colony.blueprints.length, 0, `every order was taken up (left: ${colony.blueprintList().map(entry => entry.kind).join(", ")})`);
const sites = { stockpile: colony.extraPiles, field: colony.fields, kiln: [colony.industry.kiln].filter(Boolean) };
for (const { kind, tile } of orders) {
  const site = sites[kind].find(entry => entry.tile.join() === tile.join());
  assert.ok(site, `the ${kind} stands on its ordered tile ${tile.join(",")}`);
  assert.equal(site.status, "commissioned", `the ${kind} is finished by day 6`);
}
assert.equal(food.dry, 0, `the food runway never ran dry (worst ${food.worst.toFixed(1)} days)`);
assert.ok(colony.workers.length >= crew, "nobody left");
checkBar();
assert.ok(barChecks > 50, `the bar was checked against storage (${barChecks} chips)`);

const text = colony.exportSave();
assert.equal(Colony.fromSave(text).exportSave(), text, "gate run round-trips");
console.log(`player-tools-gate ok: 3 orders finished by day 6, food runway at least ${food.worst.toFixed(1)} days, ${barChecks} bar chips checked`);
