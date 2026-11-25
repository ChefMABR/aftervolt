"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_POWER } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: require("../frontier").FRONTIER_PATCH_DEFAULTS };

assert.equal(FRONTIER_POWER.pitWatts, 40);
assert.equal(FRONTIER_POWER.pitMinimumWatts, 30);
assert.equal(FRONTIER_POWER.woodFeedCost.Wood, 2);

const colony = new Colony(configuration);
let guard = 0;
while (guard < 300000 && !(colony.industry.charcoal && colony.industry.charcoal.status === "commissioned"
  && colony.industry.charcoal.batches > 0
  && colony.power.poles.length >= 1)) {
  colony.step();
  guard++;
}
assert.ok(guard < 300000, `pit did not commission and run in ${guard} ticks`);
assert.equal(colony.industry.charcoal.status, "commissioned");
assert.ok(colony.industry.charcoal.batches > 0, "pit ran at least one batch");

// The pit needs a live stake square to run unattended.
const pit = colony.industry.charcoal;
assert.ok(colony.power.poles.length >= 1, "at least one camp stake exists");

// Save / reload parity.
const saved = colony.exportSave();
assert.equal(Colony.fromSave(saved).exportSave(), saved);
const reloaded = Colony.fromSave(saved);
assert.equal(reloaded.industry.charcoal.status, "commissioned");
assert.equal(reloaded.industry.charcoal.batches, pit.batches);

// Brownout: no fuel means zero pit power.
const drained = Colony.fromSave(saved);
drained.power.generator.fuel = 0;
drained.power.burnWt = 0;
drained.step();
assert.equal(drained.describePower(false).pitAllocatedW, 0, "pit gets no power when the generator is empty");

// Under floor: one charcoal leaves the pit under its 30 W floor.
const under = Colony.fromSave(saved);
under.power.generator.fuel = 1;
under.power.burnWt = 0;
under.settlePower();
const low = under.describePower(false);
assert.ok(low.pitAllocatedW < 30, `pit allocated ${low.pitAllocatedW} W under a brownout`);

console.log(`Frontier charcoal pit: commissioned at tick ${colony.tick}, ${pit.batches} batches, ${colony.power.poles.length} stakes.`);
