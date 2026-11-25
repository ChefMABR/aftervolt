"use strict";

// Before the drive, a worker on a long trip used to carry rations all the way to 0 energy (work then
// runs at 32% effort): mid-job meals only started after the drive. Now a worker eats carried food
// once energy falls under HUNGER_FLOOR at any time. The floor sits under the lowest pre-drive energy
// of the measured maps, so v5 seed 197 and v6 seed 4242 play exactly as before.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const config = (generatorVersion, seed) => ({ terrain: "frontier-generated", scenario: "frontier", generatorVersion,
  size: "standard", seed, patchSettings: FRONTIER_PATCH_DEFAULTS });

function toDrive(configuration, limit = 30000) {
  const colony = new Colony(configuration);
  let lowest = Infinity;
  let earlyMeals = 0;
  let midSave = null;
  while (colony.tick < limit && colony.continuity.startedTick === null) {
    const before = colony.workers.map(worker => worker.meals);
    const jobs = colony.workers.map(worker => Boolean(worker.job));
    colony.step();
    colony.workers.forEach((worker, index) => {
      lowest = Math.min(lowest, worker.energy);
      if (worker.meals > before[index] && jobs[index] && worker.job) {
        earlyMeals++;
        midSave ??= colony.exportSave();
      }
    });
  }
  return { colony, lowest, earlyMeals, midSave };
}

// The maps that reached 0 energy before the drive now stay above it.
for (const seed of [197, 9001]) {
  const { colony, lowest, earlyMeals, midSave } = toDrive(config(7, seed));
  console.log(`v7 seed ${seed}: drive at ${colony.continuity.startedTick}, lowest energy ${lowest.toFixed(2)}, ${earlyMeals} meals on the way`);
  assert.ok(colony.continuity.startedTick !== null, "the drive is stored");
  assert.ok(lowest > 7, `a worker fell to ${lowest} before the drive`);
  assert.ok(earlyMeals >= 1, "nobody ate on the way");
  assert.ok(midSave, "a save right after a meal on the way");
  const loaded = Colony.fromSave(midSave);
  assert.equal(loaded.exportSave(), midSave);
}

// Maps whose workers never get that low are untouched: same drive tick as before this change.
assert.equal(toDrive(config(5, 197)).colony.continuity.startedTick, 13702, "v5 seed 197 drive moved");
assert.equal(toDrive(config(6, 4242)).colony.continuity.startedTick, 16823, "v6 seed 4242 drive moved");
console.log("frontier-hunger: pass");
