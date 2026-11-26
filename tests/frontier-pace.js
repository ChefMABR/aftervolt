"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PACE, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

// Default pace values.
assert.deepEqual(FRONTIER_PACE, { dayLength: 1, batchDuration: 1, urgency: 1 });

const config = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };

const normal = new Colony(config);
assert.equal(normal.dayTicks(), 151, "default day length is 151 sim-seconds");
assert.equal(normal.workTicks(240), 240, "default batch work is unchanged");
assert.equal(normal.urgencyTicks(600), 600, "default urgency threshold is unchanged");

// Slower pace: 2x day length, 3x batch duration, 2x urgency.
const slowConfig = { ...config, pace: { dayLength: 2, batchDuration: 3, urgency: 2 } };
const slow = new Colony(slowConfig);
assert.equal(slow.dayTicks(), 302, "2x day length gives 302 sim-seconds per day");
assert.equal(slow.workTicks(240), 720, "3x batch duration triples work ticks");
assert.equal(slow.urgencyTicks(600), 1200, "2x urgency doubles the threshold");

// Verify save/load preserves pace configuration.
const saved = slow.exportSave();
const reloaded = Colony.fromSave(saved);
assert.equal(reloaded.dayTicks(), 302, "day length survives save/load");
assert.equal(reloaded.workTicks(240), 720, "batch duration survives save/load");
assert.equal(reloaded.urgencyTicks(600), 1200, "urgency survives save/load");

// Saves at any batch duration load (review on PR #23): built sites, crafting, smelting, farming
// and fabrication all scale with it, and the operator may change it mid-task. Played to tick 30,000
// at batch 2 and at batch 0.5, then switched, saving every 97 ticks.
for (const [first, second] of [[2, 0.5], [0.5, 2]]) {
  const paced = new Colony(config);
  paced.setPace({ batchDuration: first });
  while (paced.tick < 40000) {
    for (let index = 0; index < 97; index++) paced.step();
    if (paced.tick >= 30000 && paced.pace.batchDuration === first) paced.setPace({ batchDuration: second });
    const text = paced.exportSave();
    assert.equal(Colony.fromSave(text).exportSave(), text, `batch ${first} then ${second}, tick ${paced.tick}`);
  }
  assert.equal(paced.project.status, "commissioned");
}

console.log(`Frontier pacing: dayTicks=${slow.dayTicks()}, workTicks(240)=${slow.workTicks(240)}, urgencyTicks(600)=${slow.urgencyTicks(600)}.`);
