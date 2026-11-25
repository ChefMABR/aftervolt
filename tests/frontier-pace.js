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

console.log(`Frontier pacing: dayTicks=${slow.dayTicks()}, workTicks(240)=${slow.workTicks(240)}, urgencyTicks(600)=${slow.urgencyTicks(600)}.`);
