"use strict";

// M6 Research ticket 7 `crew-picks`: with research on and nothing picked, once the field lab can be built the crew asks
// "Research next: X or Y?" on a question card, each option with its reason. Unanswered for half a day, the crew picks
// the one that answers its worst bottleneck and says why; the operator can pick on the card, say "Not yet" (half a day),
// or pick in the Research pane, which closes the card. The card round-trips in saves; forged cards are refused.
// Tinkerers prefer lab work. `crewPicks: false` keeps the card off.
const assert = require("node:assert/strict");
const { FrontierColony } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, roundTrip, forge, runUntil } = require("./helpers");

const LIMIT = 300000;
const flags = { ...NEW_COLONY, research: true };
const colony = new Colony(frontierConfig({ flags }));
const day = Math.round(colony.dayTicks() * 60);
const open = run => run.continuity.questions?.open;

// Nothing is asked before the lab's stations stand.
assert.ok(runUntil(colony, run => open(run)?.kind === "research", LIMIT), "the crew asks what to research");
const card = open(colony);
assert.equal(colony.researchPickReady(), true, "asked once the lab can be built");
assert.equal(colony.research.pick, null);
assert.match(card.text, /^Research next: .+\?/);
assert.equal(card.deadline - card.askedTick, day / 2, "half a day to answer");
const techs = card.options.filter(option => option.action === "research");
assert.ok(techs.length >= 1 && techs.length <= 2, "one or two projects offered");
assert.equal(card.options.at(-1).label, "Not yet");
for (const option of techs) assert.ok(card.text.includes(option.why), `the card says why for ${option.tech}`);
assert.deepEqual(techs.map(option => option.tech), colony.researchNeeds().slice(0, 2).map(entry => entry.row.id), "worst bottleneck first");
assert.ok(colony.questionCard().open.options.includes(techs[0].label), "the Goals pane shows the card");
roundTrip(colony, "round trip with the research card open");
const asked = colony.exportSave();
console.log(`asked at ${card.askedTick}: ${card.text}`);

// Unanswered: at the deadline the crew picks its own and says why on the radio.
assert.ok(runUntil(colony, run => run.research.pick, card.deadline + 1), "the crew picks at the deadline");
assert.equal(colony.research.pick, techs[0].tech);
assert.equal(open(colony)?.kind === "research", false, "the card closed");
const entry = colony.continuity.questions.log.at(-1);
assert.deepEqual([entry.kind, entry.by, entry.recommended, entry.choice], ["research", "crew", true, techs[0].label]);
assert.ok(colony.messages.some(message => message.message?.includes("No answer, so we start on") && message.message.includes(techs[0].why)), "the crew says why");
roundTrip(colony, "round trip after the crew's pick");

// The operator answers on the card: the second option (or the first when only one was offered).
const answered = Colony.fromSave(asked);
const choice = techs.length - 1;
assert.equal(answered.answerQuestion(choice), true);
assert.equal(answered.research.pick, techs[choice].tech);
assert.equal(open(answered), null);
assert.deepEqual([answered.continuity.questions.log.at(-1).by, answered.continuity.questions.log.at(-1).choice], ["operator", techs[choice].label]);

// "Not yet": no pick, and no card again for half a day; then the crew asks again.
const later = Colony.fromSave(asked);
assert.equal(later.answerQuestion(later.continuity.questions.open.options.length - 1), true);
assert.equal(later.research.pick, null);
const holdUntil = later.continuity.questions.holds.research;
assert.equal(holdUntil, later.tick + day / 2);
roundTrip(later, "round trip with the research hold");
assert.ok(!runUntil(later, run => open(run)?.kind === "research", holdUntil - 1), "held off for half a day");
assert.ok(runUntil(later, run => open(run)?.kind === "research", holdUntil + day), "asked again after the hold");

// A pick in the Research pane closes the card, naming the tech even when it was not offered.
const pane = Colony.fromSave(asked);
const other = pane.researchTechs().find(row => pane.researchPickable(row) && !techs.some(option => option.tech === row.id));
assert.ok(other, "a project the card did not offer");
assert.equal(pane.pickResearch(other.id).ok, true);
assert.equal(open(pane), null);
assert.deepEqual([pane.continuity.questions.log.at(-1).by, pane.continuity.questions.log.at(-1).choice], ["operator", `Research ${other.label}`]);

// Forged cards are refused.
const refused = (change, label) => assert.throws(forge(Colony.fromSave(asked), change), /Invalid Frontier save/, label);
refused(save => { save.continuity.questions.open.options[0].tech = "rocketry"; }, "an unknown tech");
refused(save => { save.continuity.questions.open.options[0].tech = "workshop"; }, "a known-tier tech");
refused(save => { save.continuity.questions.open.options.pop(); }, "no Not yet");
refused(save => { save.continuity.questions.open.kind = "candidate"; }, "research options on another card");
refused(save => { save.configuration.crewPicks = false; }, "a research card with crew picks off");
refused(save => { save.continuity.questions.holds.drill = 5; }, "an unknown hold");

// Crew picks off: nothing is asked and nothing is picked.
const off = new Colony(frontierConfig({ flags: { ...flags, crewPicks: false } }));
assert.ok(!runUntil(off, run => open(run)?.kind === "research" || run.research?.pick, card.deadline + 600), "no card with crew picks off");

// Reasons come from the pressure ledger: wood running dry puts Coppicing first, spare radio parts rank Radio repair.
const ledger = new Colony(frontierConfig({ flags }));
const original = FrontierColony.prototype.pressureLedger;
try {
  ledger.pressureLedger = function () {
    return original.call(this).map(row => row.id === "wood" ? { ...row, state: "dry", stateLabel: "runs dry", detail: "9 wood owed." } : row);
  };
  const [first] = ledger.researchNeeds();
  assert.equal(first.row.id, "coppicing");
  assert.match(first.why, /^Wood runs dry: 9 wood owed\./);
} finally {
  delete ledger.pressureLedger;
}
ledger.freeStock = item => item === "Radio parts" ? 6 : 0;
const radio = ledger.researchNeeds().find(entry => entry.row.id === "radio-repair");
assert.equal(radio.score, 2);
assert.match(radio.why, /^6 radio parts sit unused/);

// Tinkerers prefer lab work: anyone else leaves a lab shift to a free Tinkerer later in the order.
const crew = new Colony(frontierConfig({ flags: { ...flags, households: true } }));
const tinkerer = crew.workers.find(worker => crew.hasTrait(worker, "tinkerer"));
assert.ok(tinkerer, "a Tinkerer in the crew");
const before = crew.workers.slice(0, crew.workers.indexOf(tinkerer)).find(worker => !crew.hasTrait(worker, "tinkerer"));
const after = crew.workers.slice(crew.workers.indexOf(tinkerer) + 1).find(worker => !crew.hasTrait(worker, "tinkerer"));
crew.industry.lab = { status: "commissioned", entrance: [...crew.map.camp] };
crew.researchState().project = { tech: "drainage", stage: "bench", testers: [], writers: [] };
for (const worker of crew.workers) worker.job = null;
assert.equal(crew.labLeftToTinkerer(before, "bench"), true, "an earlier worker leaves the bench to the Tinkerer");
assert.equal(crew.labLeftToTinkerer(tinkerer, "bench"), false, "the Tinkerer takes it");
assert.equal(crew.labLeftToTinkerer(after, "bench"), false, "nobody later to leave it to");
assert.equal(crew.setFocus(tinkerer.name, "haul"), true);
assert.equal(crew.labLeftToTinkerer(before, "bench"), false, "a Tinkerer kept to hauling is not waited for");
crew.setFocus(tinkerer.name, null);
assert.equal(crew.labLeftToTinkerer(before, "bench"), true);
tinkerer.job = { stage: "haul" };
assert.equal(crew.labLeftToTinkerer(before, "bench"), false, "a busy Tinkerer is not waited for");
console.log("research-crew-picks ok");
