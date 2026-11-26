"use strict";

// Stakes ticket 2: morale is real with `stakes: true`. It is saved and checked, moves with meals,
// hunger, long stretches without a break and rest, slows a low worker a little, and opens the
// "Lift spirits" goal. With stakes off nothing changes (frontier-morale checks the ledger preview).
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, MORALE_PULL, MORALE_STRETCH_DAYS } = require("../frontier");

const base = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };
const roundTrip = colony => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, `save round-trip at tick ${colony.tick}`);
  return text;
};
const refused = (text, edit) => {
  const save = JSON.parse(text);
  edit(save);
  assert.throws(() => Colony.fromSave(JSON.stringify(save)), /Invalid Frontier save: morale/);
};

// Off: no flag, no morale block, full effort. `stakes: false` is the same as leaving it out.
const off = new Colony({ ...base, stakes: false });
const plain = new Colony(base);
for (let tick = 0; tick < 600; tick++) { off.step(); plain.step(); }
assert.equal(off.exportSave(), plain.exportSave());
assert.equal(JSON.parse(off.exportSave()).morale, undefined);
assert.equal(off.configuration.stakes, undefined);
assert.equal(off.moraleEffort(off.workers[0]), 1);

// On: one record per worker, starting at 70.
const colony = new Colony({ ...base, stakes: true });
assert.equal(colony.configuration.stakes, true);
// This suite is about morale alone: events (ticket 4, tests/frontier-events.js) are switched off here.
colony.advanceStakes = () => {};
const day = colony.dayTicks() * 60;
assert.deepEqual(colony.moraleRecords().map(record => record.score), [70, 70, 70, 70]);

// Effort: 1 while Content, down to 85% at 0.
const record = colony.moraleRecords()[0];
record.score = 0;
assert.equal(colony.moraleEffort(colony.workers[0]), 0.85);
record.score = 30;
assert.ok(Math.abs(colony.moraleEffort(colony.workers[0]) - 0.925) < 1e-9);
record.score = 60;
assert.equal(colony.moraleEffort(colony.workers[0]), 1);
record.score = 70;

// A meal lifts morale at once; a long stretch of jobs with no break pulls it down.
colony.moraleMeal(colony.workers[0]);
assert.equal(record.score, 73);
record.score = 70;
const busy = { ...colony.workers[0], job: { stage: "gather" } };
const tired = colony.moraleRest(busy, { stretch: Math.ceil(MORALE_STRETCH_DAYS * day), breakUntil: null });
assert.equal(tired.pull, MORALE_PULL.overworked);
assert.match(tired.text, /no break/);
assert.equal(colony.moraleRest(busy, { stretch: 0, breakUntil: null }).pull, 0);

// The default map with stakes on: morale moves, someone dips below their start and recovers,
// and saves round-trip all the way. Ticks to the drive: morale changes the run a little.
const lowest = colony.workers.map(() => 100);
const recovered = colony.workers.map(() => false);
let saved = null;
for (let tick = 1; tick <= 4 * day; tick++) {
  colony.step();
  colony.moraleRecords().forEach((entry, index) => {
    lowest[index] = Math.min(lowest[index], entry.score);
    if (lowest[index] < 60 && entry.score >= 70) recovered[index] = true;
  });
  if (tick % 2000 === 0) saved = roundTrip(colony);
}
assert.ok(colony.continuity.startedTick !== null, "the drive is stored");
assert.ok(lowest.some(score => score < 60), `someone dips to Low (lowest ${lowest.map(Math.round)})`);
assert.ok(recovered.some(Boolean), "a low worker recovers");
const ledger = colony.moraleLedger();
ledger.forEach((entry, index) => assert.equal(entry.score, Math.round(colony.morale[index].score)));

// Save checks: a score out of range, a missing block, or morale in a stakes-off save are refused.
refused(saved, save => { save.morale[0].score = 120; });
refused(saved, save => { delete save.morale; });
refused(saved, save => { save.morale.pop(); });
refused(saved, save => { save.morale[0].breakUntil = save.tick + 2 * day; });
refused(off.exportSave(), save => { save.morale = []; });

// Lift spirits: with the crew Low, the goal opens above growth, sends workers to rest in turns
// (never more than half at once), and closes once everyone is Content again.
for (const entry of colony.moraleRecords()) entry.score = 40;
colony.continuity.spiritsCooldown = 0;
colony.continuity.dirty = "test: low spirits";
colony.step();
assert.equal(colony.continuity.active?.kind, "spirits");
assert.equal(colony.continuity.decision.chosen, "spirits");
assert.match(colony.continuity.decision.why, /low on morale/);
assert.ok(colony.continuity.decision.choices.some(choice => choice.action === "Lift spirits" && choice.feasible));
let rested = 0;
let label = null;
let closed = null;
let shortened = false;
for (let tick = 0; tick < day && !closed; tick++) {
  colony.step();
  const breaks = colony.workers.filter((worker, index) => colony.morale[index].breakUntil > colony.tick);
  assert.ok(breaks.length <= Math.floor(colony.workers.length / 2), "half the crew keeps working");
  rested = Math.max(rested, breaks.length);
  if (breaks.length && !label) label = colony.waitStatus(breaks.find(worker => !worker.job))?.label ?? null;
  if (tick === 300) roundTrip(colony);
  // A break set at one pace still loads after the day is shortened (Codex review on #58).
  if (breaks.length && !shortened) {
    shortened = true;
    colony.setPace({ dayLength: 0.25 });
    roundTrip(colony);
    colony.setPace({ dayLength: 1 });
  }
  closed = colony.continuity.history.findLast(goal => goal.kind === "spirits") ?? null;
}
assert.ok(rested > 0, "someone took a break");
assert.equal(label, "Taking a break by the fire to lift spirits");
assert.ok(closed, "the goal closes within a day");
assert.match(closed.outcome, /Spirits lifted/);
assert.ok(colony.moraleLedger().every(entry => entry.state === "content"));
assert.ok(colony.continuity.spiritsCooldown > colony.tick);
roundTrip(colony);
console.log(`frontier-morale-effects ok (lowest ${lowest.map(Math.round).join(", ")}; up to ${rested} resting; lift took ${((closed.finishedTick - closed.startedTick) / day).toFixed(2)} days)`);
