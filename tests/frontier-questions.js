"use strict";

// Operator voice ticket 1: crew questions. The crew asks about the goals it had a real choice
// over (tool kits, clearing land, growing the camp, a growth target) on the radio and on a card,
// with two or three answers, its own pick recommended, and a deadline. Unanswered, it keeps its
// own pick, so play is unchanged. Gate: on the default map the crew asks at least one question
// every sim day after the drive, and the answer shows on the goal (the Goals pane's history).

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const UNTIL = 120000;
const fresh = () => new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
const dayOf = (colony, tick) => Math.floor(tick / 60 / colony.dayTicks());
const roundTrip = (colony, label) => {
  const save = colony.exportSave();
  assert.equal(Colony.fromSave(save).exportSave(), save, label);
  return save;
};

// Run A: nobody answers.
const quiet = fresh();
const askedDays = new Set();
let lastId = 0;
let openSave = null;
while (quiet.tick < UNTIL) {
  quiet.step();
  const open = quiet.continuity.questions?.open;
  // Saves load at any tick, including the tick a goal closes (or is dropped for food or a jam)
  // while it is still being asked about.
  const pending = quiet.continuity.questions?.pending;
  const goalId = quiet.continuity.active?.id;
  if (quiet.tick % 2999 === 0 || open && open.goal !== null && open.goal !== goalId || pending && pending.goal !== goalId) {
    roundTrip(quiet, `round trip at ${quiet.tick}`);
  }
  if (open && open.id !== lastId) {
    lastId = open.id;
    askedDays.add(dayOf(quiet, quiet.tick));
    assert.ok(open.options.length >= 2 && open.options.length <= 3, "two or three answers");
    assert.equal(open.recommended, 0);
    assert.ok(open.deadline > quiet.tick);
    assert.equal(quiet.messages[0].from, open.from);
    assert.match(quiet.messages[0].message, /^Question for the operator: /);
    openSave ??= roundTrip(quiet, "a save with an open question");
  }
}
const driveDay = dayOf(quiet, quiet.continuity.startedTick);
const lastDay = dayOf(quiet, UNTIL) - 1;
for (let day = driveDay; day <= lastDay; day++) assert.ok(askedDays.has(day), `a question on sim day ${day}`);
const log = quiet.continuity.questions.log;
assert.ok(log.length > 0 && log.every(entry => entry.by === "crew" && entry.recommended));
// Every goal that was asked about carries the crew's own pick as its answer.
const answered = quiet.continuity.history.filter(goal => goal.answer);
assert.ok(answered.length >= 3, `${answered.length} goals with an answer`);
for (const goal of answered) assert.match(goal.answer, /^(No answer in time|The goal closed before an answer)/);
roundTrip(quiet, "unanswered run");

// Run B: the operator answers: go ahead, then "do another first", then "hold off".
const run = fresh();
const plan = ["go", "first", "hold"];
const seen = [];
let steer = null;
let hold = null;
let steeredGoal = null;
lastId = 0;
while (run.tick < 200000 && seen.length < plan.length) {
  run.step();
  const state = run.continuity;
  const active = state.active;
  // A held kind does not open again until the hold runs out.
  if (hold && active && active.startedTick === run.tick) {
    assert.ok(active.kind !== hold.kind || run.tick >= hold.until, `${hold.kind} opened during the hold`);
  }
  if (steer && active && active.startedTick === run.tick && active.kind === steer && !steeredGoal) {
    steeredGoal = active;
    assert.match(active.answer, /^Operator chose this over /);
  }
  const open = state.questions?.open;
  if (!open || open.id === lastId) continue;
  lastId = open.id;
  const want = plan[seen.length];
  // A goal can close in the same tick its question is put (it is then settled next tick).
  if (!want || open.goal === null || open.goal !== active?.id) continue;
  const index = open.options.findIndex((_, i) => want === "go" ? i === 0 : want === "hold" ? i === open.options.length - 1
    : open.options.length === 3 && i === 1);
  if (index < 0) continue;
  const goal = active;
  const kind = open.kind;
  const option = state.questions.open.options[index];
  assert.equal(run.answerQuestion(index), true);
  assert.equal(run.messages[0].from, "Operator");
  assert.equal(state.questions.open, null);
  assert.equal(state.questions.log.at(-1).by, "operator");
  seen.push({ want, kind, tick: run.tick });
  if (want === "go") {
    assert.equal(state.active, goal, "go ahead keeps the goal");
    assert.match(goal.answer, /^Operator chose: .+\(The crew's own pick\.\)$/);
  } else {
    const closed = state.history.at(-1);
    assert.equal(closed.id, goal.id);
    assert.match(closed.answer, /^Operator chose: /);
    if (want === "first") {
      steer = option.kind;
      assert.match(closed.outcome, /^Set aside: the operator asked for /);
    } else {
      hold = { kind, until: state.questions.holds[kind] };
      assert.ok(hold.until > run.tick);
      assert.match(closed.outcome, /^Held off on the operator's answer/);
    }
  }
  roundTrip(run, `after answering ${want}`);
}
assert.deepEqual(seen.map(entry => entry.want), plan, "the operator answered go, first and hold");
// An unanswered check-in on a goal the operator already answered keeps the operator's answer.
{
  const check = fresh();
  let answeredGoal = null;
  let checked = false;
  let id = 0;
  // 260,000: since the storage-jam fix the crew builds a third stockpile near camp on day ~9, and the first check-in on
  // an answered goal comes at tick ~204,000 instead of ~186,000.
  while (check.tick < 260000 && !checked) {
    check.step();
    const open = check.continuity.questions?.open;
    if (open && open.id !== id) {
      id = open.id;
      const goal = check.continuity.active;
      if (open.goal !== null && goal?.answer?.startsWith("Operator")) {
        answeredGoal = goal;
        checked = true;
      } else if (open.goal !== null) check.answerQuestion(0);
    }
  }
  assert.ok(checked, "the crew checked in on a goal the operator had answered");
  {
    while (check.continuity.questions.open) check.step();
    const goal = check.continuity.active?.id === answeredGoal.id ? check.continuity.active
      : check.continuity.history.find(entry => entry.id === answeredGoal.id);
    assert.match(goal.answer, /^Operator chose: /, "a check-in left unanswered keeps the operator's answer");
  }
}
assert.ok(steeredGoal || run.continuity.questions.steer === null, "the steered goal opened, or the steer ran out");
assert.equal(run.answerQuestion(9), false, "no answer without an open question");

// Forged questions are refused.
const forged = (change, label) => {
  const copy = JSON.parse(openSave);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.continuity.questions.open.options.length = 1; }, "one answer");
forged(copy => { copy.continuity.questions.open.options[0].action = "burn"; }, "unknown action");
forged(copy => { copy.continuity.questions.open.from = "Stranger"; }, "unknown asker");
forged(copy => { copy.continuity.questions.open.goal = copy.continuity.nextId; }, "question about a goal that is not open");
forged(copy => { copy.continuity.questions.steer = { kind: "food", until: 1, answer: "" }; }, "steer to food");

console.log(`questions: asked on days ${[...askedDays].sort((a, b) => a - b).join(",")} (drive day ${driveDay}); `
  + `${log.length} logged unanswered; operator answers ${seen.map(entry => `${entry.want} ${entry.kind}`).join(", ")}`
  + `${steeredGoal ? `; steered ${steeredGoal.kind} opened` : ""}`);
