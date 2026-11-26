"use strict";

// Idle labels tell the truth with a big crew. An idle worker names a held machine slot only when
// that machine has more work queued than the batch on it; when every station has met its target
// the label says so. Measured 2026-11-26 on v7 seed 197 with 8 workers: the stations were free
// and at target in most idle moments, so "X holds the operator slot" was the wrong reason.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
let held = 0;
let atTarget = 0;
while (colony.tick < 130000) {
  colony.step();
  if (colony.tick < 90000 || colony.tick % 60) continue;
  for (const worker of colony.workers) {
    if (worker.job) continue;
    const wait = colony.waitStatus(worker);
    if (/holds the operator slot$/.test(wait.label)) {
      held++;
      const holder = colony.workers.find(member => member.name === wait.holder);
      assert.ok(colony.slotQueued(holder), `${wait.label} at tick ${colony.tick}, but that station has nothing queued`);
    }
    if (wait.label.endsWith("Every station has made what it was asked for.")) {
      atTarget++;
      assert.ok(colony.stationsAtTarget());
    }
  }
}
assert.ok(colony.workers.length > 4, "settlers joined");

// A started kit is already left out of kitDemand(), so one more owed is a kit queued behind it;
// before it starts, the kit on the bench is still counted, so it takes two.
const kitOperator = { job: { stage: "fabricate", recipe: "replacement", started: true } };
const kitDemand = colony.kitDemand;
colony.kitDemand = () => 1;
assert.equal(colony.slotQueued(kitOperator), true);
colony.kitDemand = () => 0;
assert.equal(colony.slotQueued(kitOperator), false);
kitOperator.job.started = false;
colony.kitDemand = () => 1;
assert.equal(colony.slotQueued(kitOperator), false);
colony.kitDemand = () => 2;
assert.equal(colony.slotQueued(kitOperator), true);
colony.kitDemand = kitDemand;
assert.ok(atTarget > 0, "the at-target label was never shown");
console.log(`Ticks 90,000-130,000, ${colony.workers.length} workers: ${held} idle samples named a held slot with work queued, ${atTarget} said every station met its target.`);
