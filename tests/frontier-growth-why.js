"use strict";

// Pitch step 4: the observer shows why each growth choice was made. A goal keeps the reason it
// opened with (why), and a growth goal also the wood, ore and power facts behind it (basis),
// in the live goal and in the goal history. Observer-only: the crew plays exactly as before.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
const opened = new Map();
while (colony.tick < 80000) {
  colony.step();
  const goal = colony.continuity.active;
  if (goal && !opened.has(goal.id)) {
    // Recorded the tick it opened: the reason is the decision's, the basis is the ledger's.
    assert.equal(goal.startedTick, colony.tick);
    assert.equal(goal.why, colony.continuity.decision.why, `${goal.kind} at ${colony.tick}`);
    // A replant goal opens when a seed is kept or planted, which re-checks goals partway through a
    // tick; the crew members after that one may move stock before the tick ends, so only its form is checked.
    if (goal.kind === "replant") assert.match(goal.basis, /^Wood .+\. Ore .+\. Power .+\.$/);
    else if (["ambition", "wood-yield", "pressure", "space", "district", "camp"].includes(goal.kind)) assert.equal(goal.basis, colony.growthBasis());
    else assert.equal(goal.basis, undefined);
    opened.set(goal.id, { kind: goal.kind, tick: colony.tick });
  }
}

const kinds = [...opened.values()].map(goal => goal.kind);
assert.ok(kinds.includes("pressure") && kinds.includes("ambition") && kinds.includes("district"), kinds.join(" "));
const history = colony.continuity.history;
const pressure = history.find(goal => goal.kind === "pressure");
assert.match(pressure.why, /^1 tool kit owed \(1 for worn tools\)\. Wood owed 5, 0 on hand, 49 in reach\. Ore owed 3, 0 on hand, 30 in reach\.$/);
assert.match(pressure.basis, /^Wood 5 owed, 0 on hand, 49 in reach \(needs gathering\)\. Ore 3 owed, 0 on hand, 30 in reach \(needs gathering\)\. Power no load, 1 charcoal held\.$/);
const district = history.find(goal => goal.kind === "district");
assert.match(district.why, /No ore is left in reach, and clearing land near camp gives none\./);
assert.match(district.basis, /Ore none owed, 0 on hand, 0 in reach\./);
// The first workshop entry predates goals and has no reason of its own.
assert.equal(history.find(goal => goal.kind === "workshop")?.why, undefined);
assert.ok(history.every(goal => goal.kind === "workshop" || typeof goal.why === "string"));

// Saves keep both, and older saves without them still load.
const save = colony.exportSave();
assert.equal(Colony.fromSave(save).exportSave(), save);
const old = JSON.parse(save);
for (const goal of [...old.continuity.history, old.continuity.active].filter(Boolean)) {
  delete goal.why;
  delete goal.basis;
}
const loaded = Colony.fromSave(JSON.stringify(old));
for (let index = 0; index < 600; index++) loaded.step();
Colony.fromSave(loaded.exportSave());

const forged = (change, message) => {
  const copy = JSON.parse(save);
  change(copy.continuity.history);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), new RegExp(message), message);
};
forged(list => { list.find(goal => goal.kind === "pressure").why = 7; }, "continuous");
forged(list => { list.find(goal => goal.kind === "pressure").basis = "x".repeat(1201); }, "continuous");
forged(list => { Object.assign(list[0], { kind: "food", basis: "Wood none owed." }); }, "continuous");

console.log(`frontier-growth-why ok: ${opened.size} goals opened, ${history.length} in history`);
