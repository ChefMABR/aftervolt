"use strict";

// M5.8 Households ticket 10 `settler-candidates`. v8 seed 197, Rich preset, New Colony flags and `households: true`.
// When a bed is free (or a home is going up), the radio offers two candidates on a crew question card: the bed's own
// entry and its FRONTIER_CANDIDATES entry, each with a name, a trait (never the same one) and a best skill. The
// operator's pick walks in; with no answer in half a day the crew picks the one whose best skill it is least practised
// at. A newcomer arrives fully practised in their best skill. Saves keep the open question and the pick.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, runTo, roundTrip, forge } = require("./helpers");
const { FRONTIER_CANDIDATES, FRONTIER_NAMES, FRONTIER_CHILDREN, SKILL_FULL_DAYS, SHELTER_CAP, BUNK_BEDS, BUNKHOUSE_CAP } = require("../frontier");

const config = frontierConfig({ version: 8, preset: "rich", flags: { ...NEW_COLONY, households: true } });
const colony = new Colony(config);
const day = dayTicks(colony);

// Off without households, with traits off, or with candidates false.
assert.equal(new Colony(frontierConfig({ version: 8, preset: "rich", flags: NEW_COLONY })).candidatesOn(), false, "households off: no candidates");
assert.equal(new Colony({ ...config, traits: false }).candidatesOn(), false, "traits off: no candidates");
const pinned = new Colony({ ...config, candidates: false });
assert.equal(pinned.candidatesOn(), false, "candidates false: none");
assert.equal(pinned.configuration.candidates, false, "candidates false is kept in the configuration");
assert.equal(colony.candidatesOn(), true);

// Every bed entry offers two different people with different traits, and no candidate can be two beds' entry.
const offered = [];
for (let slot = 0; slot < SHELTER_CAP + BUNKHOUSE_CAP * BUNK_BEDS; slot++) {
  for (let k = 0; k < 3; k++) {
    const [own, other] = colony.candidateEntries(slot, k).map(([name]) => name);
    assert.notEqual(colony.traitOf(own), colony.traitOf(other), `bed ${slot} sleeper ${k}: ${own} and ${other} have different traits`);
    assert.ok(colony.bedNameFits(slot, k, own) && colony.bedNameFits(slot, k, other));
    assert.equal(pinned.bedNameFits(slot, k, other), false, "with candidates off only the bed's own entry fits");
    offered.push(own, other);
  }
}
assert.equal(new Set(offered).size, offered.length, "every candidate is offered for one bed entry only");
assert.equal(FRONTIER_CANDIDATES.length, 36);
assert.ok(FRONTIER_CANDIDATES.every(([name]) => !FRONTIER_CHILDREN.some(([child]) => child === name)));
assert.equal(new Set(FRONTIER_NAMES.map(([name]) => name)).size, FRONTIER_NAMES.length, "every name is unique");
assert.match(colony.candidateLine("Wren"), /^Wren, a Homebody \(keeps to near work\), best at \w+ \(\+25%\)\.$/);

const candidateOpen = run => run.continuity.questions?.open?.kind === "candidate" ? run.continuity.questions.open : null;

// The first bed asks: two options, the crew's pick recommended, a half-day deadline, both people on the card.
assert.ok(runUntil(colony, run => candidateOpen(run), 20 * day), "a candidate question comes within 20 days");
const first = candidateOpen(colony);
const card = colony.questionCard().open;
assert.equal(card.kind, "candidate");
assert.equal(card.options.length, 2);
assert.deepEqual(card.options, first.options.map(option => `Take ${option.name}`));
for (const option of first.options) assert.ok(card.text.includes(colony.candidateLine(option.name)), `${option.name} is described on the card`);
assert.equal(first.deadline - first.askedTick, Math.round(day / 2), "half a day to answer");
const askedDay = first.askedTick / day;

// A save with the question open round-trips; a forged option or bed is refused.
roundTrip(colony, "an open candidate question round-trips");
assert.throws(forge(colony, save => { save.continuity.questions.open.options[1].name = "Morrow"; }), /crew questions/);
assert.throws(forge(colony, save => { save.continuity.questions.open.slot = 99; }), /crew questions/);
assert.throws(forge(colony, save => { save.continuity.questions.open.options[0].action = "go"; }), /crew questions/);
assert.throws(forge(colony, save => { save.continuity.questions.candidate = { slot: first.slot, k: first.k, name: "Pip" }; }), /crew questions/);

// The operator takes the candidate the crew did not recommend; that person walks in, fully practised in their best skill.
const choice = 1 - first.recommended;
const chosen = first.options[choice].name;
assert.equal(colony.answerQuestion(choice), true);
assert.deepEqual(colony.continuity.questions.candidate, { slot: first.slot, k: first.k, name: chosen });
assert.equal(colony.continuity.questions.log.at(-1).by, "operator");
const picked = roundTrip(colony, "a pick waiting for its bed round-trips");
assert.ok(runUntil(colony, run => run.workers.some(worker => worker.name === chosen), 20 * day), `${chosen} walks in`);
const arrived = colony.workers.find(worker => worker.name === chosen);
const family = colony.bestSkill(chosen);
assert.equal(arrived.skills[family], SKILL_FULL_DAYS[family], `${chosen} arrives fully practised at ${family}`);
assert.equal(colony.bedRecord(first.slot).settler, chosen, "the bed record names the operator's pick");
assert.equal(colony.continuity.questions.candidate, null, "the pick is used up");
const arrivedDay = colony.tick / day;
runTo(picked, colony.tick);
assert.equal(picked.exportSave(), colony.exportSave(), "the loaded pick plays on to the same arrival");

// A save with that settler loads, and a forged bed name is refused.
roundTrip(colony, "a candidate settler round-trips");
assert.throws(forge(colony, save => {
  const site = first.slot < SHELTER_CAP ? save.shelters[first.slot] : save.bunkhouses[Math.floor((first.slot - SHELTER_CAP) / BUNK_BEDS)].beds[(first.slot - SHELTER_CAP) % BUNK_BEDS];
  site.settler = "Ezra";
}), /camp shelter occupant|bunkhouse beds|crew/);

// The next bed asks too; left unanswered, the crew picks at the deadline, with its reason on the radio.
assert.ok(runUntil(colony, run => candidateOpen(run), 20 * day), "the next bed asks");
const second = candidateOpen(colony);
const why = colony.messages.find(message => message.message.startsWith("Question for the operator: Two people")).message;
assert.match(why, new RegExp(`^Question for the operator: Two people on the radio want the (free|new) bed in .+ We will take ${second.options[second.recommended].name} unless you say otherwise: `), why);
runTo(colony, second.deadline + 60);
assert.equal(colony.continuity.questions.log.at(-1).by, "crew");
const crewPick = second.options[second.recommended].name;
const pending = colony.continuity.questions.candidate;
assert.ok(pending === null && colony.workers.some(worker => worker.name === crewPick) || pending?.name === crewPick, "the crew's pick stands");
assert.ok(colony.messages.some(message => message.message === `No answer, so we told ${crewPick} the bed in ${colony.bedLabel(second.slot)} is theirs.`));

console.log(`households-candidates: first asked day ${askedDay.toFixed(2)}, ${chosen} arrived day ${arrivedDay.toFixed(2)}, `
  + `crew picked ${crewPick} on day ${(second.deadline / day).toFixed(2)}`);
console.log("households-candidates passed");
