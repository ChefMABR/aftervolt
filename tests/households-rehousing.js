"use strict";

// M5.8 Households ticket 7 `rehousing`. v8 seed 197, Rich preset, New Colony flags and `households: true`. A home's roof
// wears ROOF_WEAR_DAYS after it is built; while it leaks its people sleep at the campfire (a morale reason), growth
// pauses (no settler walks in, no birth is forecast), the Crew pane and an alert say "Rehousing" with Locate, and the
// crew pays the boards and one worker mends the roof at the door. A run with no boards to spare waits for the bench.
// Saves during a leak and during a mend load and play on to the same state; forged roof records are refused.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");
const { ROOF_WEAR_DAYS, ROOF_MEND_WORK } = require("../frontier");
const { AlertLog, refreshRehousingRow } = require("../alerts");

const colony = new Colony(frontierConfig({ version: 8, preset: "rich", flags: { ...NEW_COLONY, households: true, skills: false, candidates: false } }));
const day = dayTicks(colony);
assert.ok(colony.rehousingOn(), "households with upkeep turn rehousing on");

// The first roof to wear leaks exactly ROOF_WEAR_DAYS after its home was built.
assert.ok(runUntil(colony, c => c.leakingHomes().length > 0, 20 * day), "a roof wears within 20 days");
const home = colony.leakingHomes()[0];
assert.equal(colony.tick - home.commissionedTick, Math.round(ROOF_WEAR_DAYS * day), "the roof wears ROOF_WEAR_DAYS after the home is built");
const sleepers = colony.homeSleepers(home);
assert.ok(sleepers.length > 0, "somebody sleeps in the first home to leak");
const leakTick = colony.tick;
const leakSave = colony.exportSave();

// Its people sleep at the campfire, growth waits and the Crew pane says why with Locate.
for (const name of sleepers) {
  const reason = colony.moraleReasons(colony.workers.find(worker => worker.name === name), null).find(entry => entry.id === "shelter");
  assert.match(reason.text, /^sleeping at the campfire: the roof of (shelter|cabin|bunkhouse) \d+ leaks$/, reason.text);
  assert.ok(reason.pull < 0, "sleeping at the campfire pulls morale down");
}
assert.match(colony.householdShelterWait(), /^Rehousing: the roof of .+ leaks, so growth waits until it is mended/);
assert.match(colony.householdArrivalWait(), /^(Rehousing|Every bed)/, "no settler walks in while a roof leaks");
const card = colony.rehousingCard();
assert.deepEqual(card.tile, home.entrance, "Locate goes to the leaking home's door");
assert.match(card.text, new RegExp(`^Rehousing: the roof of .+ leaks\\. ${sleepers.join(" and ")} sleeps? at the campfire\\.`), card.text);
const alerts = new AlertLog();
alerts.scan(colony);
const alert = alerts.feed.find(entry => entry.kind === "rehousing");
assert.ok(alert && alert.label === "Rehousing" && alert.sticky && alert.link === "crew", "a sticky Rehousing alert opens the crew");
assert.deepEqual(alert.locate, { tile: home.entrance });
// The Crew pane line: shown while a roof leaks, Locate goes to the door.
const nodes = { "crew-rehousing": { hidden: true }, "crew-rehousing-text": { textContent: "" }, "crew-rehousing-locate": { onclick: null } };
const located = [];
refreshRehousingRow({ getElementById: id => nodes[id] ?? null }, colony, target => located.push(target));
assert.equal(nodes["crew-rehousing"].hidden, false);
assert.equal(nodes["crew-rehousing-text"].textContent, card.text);
nodes["crew-rehousing-locate"].onclick();
assert.deepEqual(located, [{ tile: home.entrance }]);

// The crew pays the boards, one worker mends it at the door, and everyone sleeps at home again.
const repairs = colony.upkeep.repairs;
const boards = colony.upkeep.boards;
let mendSave = null;
let menders = 0;
assert.ok(runUntil(colony, c => {
  const job = c.workers.filter(worker => worker.job?.stage === "roof");
  menders = Math.max(menders, job.length);
  if (!mendSave && job[0]?.job.work > 0) {
    assert.deepEqual(job[0].job.tile, c.homeSites().find(site => site.id === job[0].job.site).entrance, "the roof is mended at the door");
    mendSave = c.exportSave();
  }
  return !c.roofLeaks(home);
}, colony.tick + day), "the roof is mended within a day");
assert.ok(mendSave, "a worker mends the roof");
assert.equal(menders, 1, "one worker a roof");
assert.equal(colony.upkeep.repairs, repairs + 1, "a roof mend counts as a repair");
assert.equal(colony.upkeep.boards, boards + colony.repairCost().Boards, "the mend takes the repair's boards from a stockpile");
assert.equal(colony.rehousing.roofs[home.id], colony.tick, "the roof is sound from the mend");
assert.ok(colony.tick - home.commissionedTick - Math.round(ROOF_WEAR_DAYS * day) >= ROOF_MEND_WORK, "the mend takes its work");
assert.ok(colony.events.some(entry => entry.type === "roof-mended" && entry.site === home.id));
assert.ok(!colony.campfireSleeper(colony.workers.find(worker => worker.name === sleepers[0])), "back home once mended");
const mendedTick = colony.tick;
const after = colony.exportSave();

// A save taken during the mend plays on to the same state.
const fromMend = Colony.fromSave(mendSave);
runTo(fromMend, mendedTick);
assert.equal(fromMend.exportSave(), after, "a save during the mend plays on to the same state");
roundTrip(colony, "a mended roof round-trips");

// No boards to spare: the leak waits for the bench, and growth waits with it. The boards are taken out of the loaded
// copy by hand (a test-only shortcut), so this copy is not saved.
const short = Colony.fromSave(leakSave);
while (short.freeStock("Boards") > 0) short.takeStored("Boards");
const owedBefore = short.upkeepBoardsNeeded();
assert.ok(short.roofBoardsOwed() >= short.repairCost().Boards, "the bench owes the roof's boards");
assert.equal(owedBefore - short.upkeep.boards >= short.repairCost().Boards, true);
const shortStart = short.tick;
let waited = 0;
runUntil(short, c => {
  if (c.roofLeaks(home)) {
    waited++;
    assert.ok(!c.events.some(entry => entry.tick > shortStart && (entry.type === "settler-arrived" || entry.type === "birth-expected")),
      "no settler or birth while a roof leaks");
  }
  return !c.roofLeaks(home);
}, shortStart + 3 * day);
assert.ok(waited > 60, `the leak waits for boards (${waited} ticks)`);
assert.ok(!short.roofLeaks(home), "the bench makes the boards and the roof is mended within 3 days");

// Loading: a save from before ticket 7 (no roof record) loads; forged records are refused.
const legacy = JSON.parse(leakSave);
delete legacy.rehousing;
assert.equal(Colony.fromSave(JSON.stringify(legacy)).exportSave(), leakSave, "a save with no roof record loads as nothing mended");
assert.throws(forge(colony, save => { save.rehousing.mending.push("shelter-9"); }), /rehousing/);
assert.throws(forge(colony, save => { save.rehousing.roofs[home.id] = save.tick + 1; }), /rehousing/);
assert.throws(forge(colony, save => { save.rehousing.extra = 1; }), /rehousing/);
assert.throws(forge(colony, save => { delete save.configuration.upkeep; delete save.upkeep; }), /rehousing record/);
const mendCopy = JSON.parse(mendSave);
const mender = mendCopy.workers.find(worker => worker.job?.stage === "roof");
mendCopy.rehousing.mending = [];
assert.throws(() => Colony.fromSave(JSON.stringify(mendCopy)), /roof job/);
mender.job.work = ROOF_MEND_WORK * 10;
assert.throws(() => Colony.fromSave(JSON.stringify(mendCopy)), /roof job/);

console.log(`households-rehousing: ${home.id} leaked on day ${(leakTick / day).toFixed(2)}, mended day ${(mendedTick / day).toFixed(2)}; `
  + `with no boards it waited ${(waited / day).toFixed(2)} days.`);
