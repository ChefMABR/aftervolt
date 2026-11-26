"use strict";

// Stakes ticket 3: a settler who stays Miserable asks the operator, and leaves a day later if nothing
// changes. Founders never leave. An empty shelter takes a newcomer once food is plentiful.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, LEAVE_BELOW } = require("../frontier");

const base = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true };
const roundTrip = colony => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, `save round-trip at tick ${colony.tick}`);
  return text;
};

// One run to the first settler; each scenario starts from this save.
const first = new Colony(base);
while (first.workers.length < 5 && first.tick < 150000) first.step();
assert.equal(first.workers.length, 5, "a settler arrives");
const start = roundTrip(first);
const day = first.dayTicks() * 60;
const settlerName = first.workers[4].name;
assert.equal(settlerName, "Wren");

const leavingQuestion = colony => colony.continuity.questions?.open?.kind === "leaving" ? colony.continuity.questions.open : null;
const settler = colony => colony.workers.find(worker => worker.name === settlerName);
const score = colony => colony.moraleRecords()[colony.workers.indexOf(settler(colony))].score;

// Control: nobody answers and the cause stays. Founders are held Miserable too and never leave.
const control = Colony.fromSave(start);
let askedTick = null;
let questionText = null;
let gone = null;
for (let tick = 0; tick < 5 * day && !gone; tick++) {
  // The cause nothing fixes: every worker held at 5.
  control.moraleRecords().forEach(record => { record.score = Math.min(record.score, 5); });
  control.step();
  const open = leavingQuestion(control);
  if (open && askedTick === null) {
    askedTick = control.tick;
    questionText = open.text;
    assert.equal(open.from, settlerName);
    assert.deepEqual(open.options.map(option => option.action), ["wait", "rest"]);
    assert.equal(open.recommended, 0);
    roundTrip(control);
  }
  if (!settler(control)) gone = control.tick;
}
assert.ok(askedTick !== null, "the settler asked");
assert.ok(askedTick >= first.tick + day, "only after a day Miserable");
assert.match(questionText, /thinking of leaving/);
assert.ok(gone !== null, "the settler left");
assert.ok(gone - askedTick >= day, `left a day after asking (${gone - askedTick} of ${day})`);
assert.ok(control.workers.length >= 4 && control.workers.length < 5 + 3, "the crew shrank by one");
assert.deepEqual(control.workers.slice(0, 4).map(worker => worker.name), first.workers.slice(0, 4).map(worker => worker.name), "the four founders stay");
assert.equal(control.morale.length, control.workers.length);
const shelter = control.shelters[0];
assert.equal(shelter.settler, null);
assert.equal(shelter.occupants, 1);
assert.equal(shelter.vacantSince, gone);
assert.ok(control.events.some(event => event.type === "settler-left" && event.worker === settlerName));
const vacant = roundTrip(control);

// A newcomer fills the shelter once it has stood empty a day and food is plentiful.
const refill = Colony.fromSave(vacant);
let arrived = null;
for (let tick = 0; tick < 8 * day && !arrived; tick++) {
  refill.step();
  if (refill.shelters[0].settler === "Isla") arrived = refill.tick;
}
assert.ok(arrived !== null, "a newcomer arrives");
assert.ok(arrived - gone >= day, "after a day empty");
assert.equal(refill.workers[4].name, "Isla");
assert.equal(refill.shelters[0].settler, "Isla");
assert.equal(refill.shelters[0].occupants, 2);
assert.equal(refill.shelters[0].vacantSince, null);
assert.equal(refill.morale.length, refill.workers.length);
assert.equal(refill.shelterOf(refill.workers[4]), 0);
const filled = roundTrip(refill);

// Answering keeps them: half a day off lifts the settler past the line and they stay.
const answered = Colony.fromSave(start);
let answeredTick = null;
for (let tick = 0; tick < 5 * day && answeredTick === null; tick++) {
  if (!leavingQuestion(answered)) answered.moraleRecords().forEach((record, index) => { record.score = Math.min(record.score, 5); });
  answered.step();
  if (leavingQuestion(answered)) {
    answeredTick = answered.tick;
    answered.moraleRecords()[4].score = 10;
    assert.ok(answered.answerQuestion(1), "the operator answers");
  }
}
assert.ok(answeredTick !== null, "the settler asked");
assert.ok(score(answered) >= LEAVE_BELOW, `lifted to ${score(answered)}`);
assert.ok(answered.moraleRecords()[4].breakUntil > answered.tick, "a break by the fire");
for (let tick = 0; tick < 4 * day; tick++) answered.step();
assert.ok(settler(answered), "the settler stayed");
assert.ok(answered.workers.length >= 5);
assert.ok(answered.shelters[0].settler === undefined, "the shelter never emptied");
const asked = answered.continuity.questions.log.find(entry => entry.kind === "leaving");
assert.equal(asked.choice, `Give ${settlerName} half a day off`);
assert.equal(asked.by, "operator");
roundTrip(answered);

// A day off set just before saving still loads (its break is longer than a spirits break), and so does a three-field record from ticket 2.
const justAnswered = Colony.fromSave(roundTrip(answered));
justAnswered.giveDayOff(settlerName);
roundTrip(justAnswered);
const oldShape = JSON.parse(start);
oldShape.morale.forEach(entry => { delete entry.miserableSince; delete entry.warnedAt; });
assert.equal(Colony.fromSave(JSON.stringify(oldShape)).exportSave(), start);

// Forged saves are refused.
const refused = (text, edit, pattern) => {
  const save = JSON.parse(text);
  edit(save);
  assert.throws(() => Colony.fromSave(JSON.stringify(save)), pattern);
};
refused(vacant, save => { save.shelters[0].settler = "Wren"; }, /Invalid Frontier save: camp shelter occupant/);
refused(vacant, save => { save.shelters[0].vacantSince = null; }, /Invalid Frontier save: camp shelter occupant/);
refused(vacant, save => { save.shelters[0].occupants = 4; }, /Invalid Frontier save: camp shelter occupant/);
refused(filled, save => { save.shelters[0].settler = "Tamsin"; }, /Invalid Frontier save: camp shelter occupant/);
refused(filled, save => { save.workers[4].name = "Wren"; }, /Invalid Frontier save/);
refused(vacant, save => { save.morale.push({ ...save.morale[0] }); }, /Invalid Frontier save: morale/);
refused(start, save => { save.morale[4].warnedAt = 5; }, /Invalid Frontier save: morale/);
refused(start, save => { save.morale[0].warnedAt = 0; save.morale[0].miserableSince = 0; }, /Invalid Frontier save: morale/);
// Stakes off: a vacancy has no meaning.
refused(vacant, save => { delete save.configuration.stakes; delete save.morale; }, /Invalid Frontier save/);

console.log(`leaving: asked ${askedTick - first.tick} ticks in, left ${gone - askedTick} after; newcomer ${arrived - gone} after; `
  + `answered run kept ${settlerName}`);
