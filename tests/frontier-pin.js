"use strict";

// Operator voice ticket 2: pin a priority. The operator names food, alloy, timber, power, growth or
// trade; the matching goal opens ahead of the other growth goals (never ahead of a shortage), carries
// "Operator pinned X first." as its answer, and the pin lapses after two days. No pin, no change.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const fresh = () => new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
const roundTrip = (colony, label) => {
  const save = colony.exportSave();
  assert.equal(Colony.fromSave(save).exportSave(), save, label);
  return save;
};
const SHORTAGE = ["food", "logistics", "wood-yield", "pressure", "space", "district"];

const cases = [["alloy", "ambition", 32000], ["trade", "trade", 40000], ["power", "ambition", 47000]];
const seen = [];
let pinnedSave = null;
for (const [id, goal, at] of cases) {
  const run = fresh();
  assert.equal(run.pinPriority("sleep"), false, "unknown pin refused");
  assert.equal(run.pinPriority(null), false, "nothing to clear");
  while (run.tick < at) run.step();
  assert.equal(run.pinPriority(id), true);
  assert.equal(run.messages[1].from, "Operator");
  assert.equal(run.pinCard().pinned.id, id);
  pinnedSave ??= roundTrip(run, "a save with a pin");
  const until = run.continuity.questions.pin.until;
  let opened = null;
  while (run.tick < until + 20) {
    run.step();
    const active = run.continuity.active;
    if (!opened && active?.kind === goal && active.startedTick > at && active.answer?.startsWith("Operator pinned")) opened = active;
    if (run.tick % 2999 === 0) roundTrip(run, `round trip at ${run.tick}`);
  }
  assert.ok(opened, `${id}: the ${goal} goal opened with the pin as its answer`);
  assert.equal(opened.answer, `Operator pinned ${id} first.`);
  if (goal === "ambition") assert.match(opened.why, /^Pinned by the operator/);
  assert.equal(run.continuity.questions.pin, null, `${id}: the pin lapsed`);
  assert.equal(run.pinCard().pinned, null);
  assert.ok(run.messages.some(entry => /has lapsed/.test(entry.message)), "a lapse is said on the radio");
  seen.push(`${id} -> ${goal} at ${opened.startedTick}`);
}

// Clearing a pin; a shortage goal is never held for a pin.
const run = fresh();
while (run.tick < 40000) run.step();
assert.equal(run.pinPriority("growth"), true);
assert.equal(run.pinPriority(null), true);
assert.equal(run.continuity.questions.pin, null);
assert.equal(run.pinGoalKind(), null);
assert.equal(run.pinPriority("timber"), true);
const shortages = new Set();
while (run.tick < 60000) {
  run.step();
  const active = run.continuity.active;
  if (active && SHORTAGE.includes(active.kind)) {
    shortages.add(active.id);
    assert.equal(active.answer?.startsWith("Operator pinned") ?? false, false, "a shortage goal does not carry a pin");
  }
}
assert.ok(shortages.size > 0, "shortage goals still opened while a pin stood");
roundTrip(run, "after a pin lapsed");

// A pinned timber goal is not closed and reopened over and over by camp or trade work it outranks.
{
  const churn = fresh();
  while (churn.tick < 51210) churn.step();
  const before = churn.continuity.history.length;
  assert.equal(churn.pinPriority("timber"), true);
  while (churn.tick < 52210) churn.step();
  const paused = churn.continuity.history.slice(before).filter(goal => goal.kind === "replant" && /^Paused/.test(goal.outcome));
  assert.ok(paused.length <= 2, `${paused.length} replant goals paused in 1000 ticks`);
  // A held growth target is not counted as ready when it is pinned: the other growth goals carry on.
  const held = fresh();
  while (held.tick < 51210) held.step();
  held.questionState().holds.ambition = held.tick + 5000;
  assert.equal(held.pinPriority("alloy"), true);
  while (held.tick < 52210) held.step();
  assert.notEqual(held.continuity.decision.chosen, "wait", "a held pin does not stall the other growth goals");
}

// Forged pins are refused.
const forged = (change, label) => {
  const copy = JSON.parse(pinnedSave);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.continuity.questions.pin.id = "gold"; }, "unknown pin");
forged(copy => { copy.continuity.questions.pin.until = -1; }, "negative lapse tick");
forged(copy => { copy.continuity.questions.pin = "alloy"; }, "pin not an object");

console.log(`pin: ${seen.join("; ")}; ${shortages.size} shortage goals opened under a pin`);
