"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_POWER, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

assert.equal(FRONTIER_POWER.splitterWatts, 5);
assert.equal(FRONTIER_POWER.splitterMinimumWatts, 0);
assert.deepEqual(FRONTIER_POWER.splitterCost, {});
assert.equal(FRONTIER_POWER.splitterDivertTicks, 30);

// Since the pressure goal (pressure ticket 3), kit making uses up the ore in reach on the default
// seed-197 map before the fuel line's late stages run, so this suite plays a map with twice the ore.
const richOre = { ...FRONTIER_PATCH_DEFAULTS, Ore: { ...FRONTIER_PATCH_DEFAULTS.Ore, richness: 200 } };
const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: richOre };

const colony = new Colony(configuration);
// Run until the fuel belt is commissioned and the splitter is proposed.
let guard = 0;
while (guard < 300000 && !(colony.logistics.leg && colony.logistics.leg.status === "commissioned")) {
  colony.step();
  guard++;
}
assert.ok(guard < 300000, `fuel belt never commissioned in ${guard} ticks`);
assert.equal(colony.logistics.leg.status, "commissioned");

// The splitter should be proposed after the leg commissions.
guard = 0;
while (guard < 300000 && !colony.logistics.splitter) {
  colony.step();
  guard++;
}
assert.ok(colony.logistics.splitter, "splitter never proposed");
assert.ok(["supplying", "building"].includes(colony.logistics.splitter.status), "splitter not proposed");

// Build the splitter: a diverter plate on the existing belt, so no materials to stage.
guard = 0;
while (guard < 300000 && colony.logistics.splitter.status !== "commissioned") {
  colony.step();
  guard++;
}
assert.ok(guard < 300000, `splitter never commissioned in ${guard} ticks`);
assert.equal(colony.logistics.splitter.status, "commissioned");

// The splitter should divert charcoal to the furnace buffer.
// Run until furnace has fuel from the splitter.
guard = 0;
const furnaceFuelStart = colony.industry.furnace.fuel;
while (guard < 100000 && colony.industry.furnace.fuel === furnaceFuelStart) {
  colony.step();
  guard++;
}
assert.ok(colony.industry.furnace.fuel > furnaceFuelStart, "splitter did not divert charcoal to furnace");

// Save / reload parity.
const saved = colony.exportSave();
assert.equal(Colony.fromSave(saved).exportSave(), saved);
const reloaded = Colony.fromSave(saved);
assert.equal(reloaded.logistics.splitter.status, "commissioned");
assert.equal(reloaded.logistics.splitter.diverted, colony.logistics.splitter.diverted);

console.log(`Frontier splitter: commissioned at tick ${colony.tick}, diverted ${colony.logistics.splitter.diverted} charcoal to furnace.`);
