"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: require("../frontier").FRONTIER_PATCH_DEFAULTS };

const colony = new Colony(configuration);
// Run until the workshop is complete and the colony is stable.
let guard = 0;
while (guard < 200000 && !colony.stored("Drive assemblies")) colony.step();
guard = 0;

// Force reassessment until ambition fires (food fine, not blocked, not urgent).
let ambitionSeen = false;
let sawFood = false;
while (guard < 100000 && !sawFood) {
  colony.step();
  guard++;
  colony.continuity.dirty = "test-ambition";
  colony.reassessColony();
  const d = colony.continuity.decision;
  if (d && d.chosen === "ambition" && d.why === "Raise food output.") {
    sawFood = true;
    ambitionSeen = true;
  }
}
assert.ok(ambitionSeen, `food ambition never fired in ${guard} ticks`);

// Run six harvests so the target flips to alloy.
guard = 0;
let harvestsAtStart = colony.farm?.harvests ?? 0;
while (guard < 200000 && (colony.farm?.harvests ?? 0) < harvestsAtStart + 6) colony.step();
guard = 0;
let sawAlloy = false;
let harvestsAtFlip = null;
while (guard < 100000 && !sawAlloy) {
  colony.step();
  guard++;
  colony.continuity.dirty = "test-ambition";
  colony.reassessColony();
  const d = colony.continuity.decision;
  if (d && d.chosen === "ambition" && d.why === "Raise alloy output.") {
    sawAlloy = true;
    harvestsAtFlip = colony.farm?.harvests;
  }
}
assert.ok(sawAlloy, `alloy ambition never fired in ${guard} ticks`);
assert.ok(harvestsAtFlip >= harvestsAtStart + 6,
  `alloy ambition flipped at ${harvestsAtFlip} harvests, expected >= ${harvestsAtStart + 6}`);

// Save / reload parity.
const saved = colony.exportSave();
assert.equal(Colony.fromSave(saved).exportSave(), saved);
const reloaded = Colony.fromSave(saved);
assert.equal(reloaded.continuity.active?.kind, "ambition");
assert.equal(reloaded.continuity.decision.chosen, "ambition");

console.log(`Frontier ambition: food target after ${guard} ticks, alloy target at ${harvestsAtFlip} harvests.`);
