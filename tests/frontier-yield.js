"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: require("../frontier").FRONTIER_PATCH_DEFAULTS };

const colony = new Colony(configuration);
// Run until the workshop project is complete so reassessColony is active.
let guard = 0;
while (guard < 200000 && colony.continuity.startedTick === null) colony.step();
assert.ok(colony.continuity.startedTick !== null, "workshop never started");

// Find a wood stand.
let woodNode = null;
guard = 0;
while (guard < 300000 && !woodNode) {
  colony.step();
  guard++;
  woodNode = colony.nodes.find(n => n.item === "Wood" && n.remaining > 0);
}
assert.ok(woodNode, `no wood stand in ${guard} ticks`);

// Drive the stand below 3 remaining with a valid gather claim (count 2 <= remaining 2).
woodNode.remaining = 2;
woodNode.gathered = woodNode.capacity - 2;
colony.harvested.Wood = colony.nodes
  .filter(n => n.item === "Wood")
  .reduce((sum, n) => sum + n.gathered, 0);

// Force reassessment with a worker gathering from the short stand.
colony.continuity.dirty = "test-yield";
colony.continuity.active = null;
const gatherer = colony.workers.find(w => !w.job && !w.nextTile && w.energy >= 48
  && colony.route(w.tile, woodNode.tile) !== null);
assert.ok(gatherer, "no available worker for yield test");
gatherer.job = { stage: "gather", purpose: "wood-yield", item: "Wood", count: 2, node: woodNode.id, work: 0 };
colony.reassessColony();
const decision = colony.continuity.decision;
assert.ok(decision, "no decision recorded");
assert.ok(decision.chosen === "wood-yield" || decision.chosen === "wait",
  `unexpected decision: ${decision.chosen}`);
if (decision.chosen === "wood-yield") {
  assert.ok(decision.why.includes("wood"), `unexpected why: ${decision.why}`);
  assert.ok(colony.continuity.active?.kind === "wood-yield");
}

console.log(`Frontier wood yield: stand ${woodNode.id} at ${woodNode.tile} has ${woodNode.remaining} remaining, decision ${decision.chosen}.`);
