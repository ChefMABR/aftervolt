"use strict";

// M5.8 Households ticket 5 `households`. v8 seed 197, Rich preset, New Colony flags and `households: true`.
// Two adults who sleep in a cabin or bunkhouse bed form a household (seeded, named "A and B", stable ids). A household
// with a free bed and a food forecast that holds expects a child: the bed is kept (no settler walks in to it), the
// birth is forecast on the radio and saved with its due tick, and it is applied exactly once. A save taken while the
// birth is pending loads and plays on to the same state, with no duplicate people or beds; forged households,
// children and births are refused; a member who leaves leaves the household and the birth stays.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset, BIRTH_DAYS, FRONTIER_CHILDREN, HOUSEHOLD_CREW_CAP, HOUSEHOLD_SETTLE_DAYS } = require("../frontier");

const map = mapgenPreset("rich", 197);
const flags = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size: "standard", seed: 197,
  patchSettings: map.patchSettings, mapSettings: map, stakes: true, contracts: true, bricks: true, glass: true, salvage: true,
  comforts: true, upkeep: true };
const colony = new Colony({ ...flags, households: true, traits: false, skills: false, requests: false });
const day = colony.dayTicks() * 60;
const people = target => target.workers.length + target.households.reduce((sum, entry) => sum + entry.children.length, 0);

// Nobody pairs up in the founders' huts or plain shelters, and a run with no household saves as before.
assert.equal(colony.householdList().length, 0);
assert.equal(colony.peopleCount(), 4);
assert.equal(JSON.parse(colony.exportSave()).households, undefined);

const seen = { formed: null, left: null, pending: null, pendingSave: null, slot: null, born: null };
while (colony.tick < 24 * day && !seen.born) {
  colony.step();
  const list = colony.householdList();
  if (!seen.formed && list.length) {
    seen.formed = colony.tick;
    const [first] = list;
    assert.ok(first.names.every(name => colony.householdHome(colony.workers.find(worker => worker.name === name))),
      "both adults sleep in a cabin or bunkhouse bed");
    assert.equal(first.id, "household-1");
    assert.match(colony.messages[0].message, new RegExp(`^${first.names[0]} and ${first.names[1]} have made a home together`));
  }
  // Every bed is taken on this map until a second bunkhouse, so once the first household has settled in, a settler from
  // outside it leaves (the Stakes way out, at an idle moment with nothing but tools and food in hand). The household acts
  // before arrivals, so it keeps the freed bed for a baby before a newcomer can walk in to it.
  if (seen.formed && !seen.left && colony.tick >= seen.formed + HOUSEHOLD_SETTLE_DAYS * day && colony.freeBed() < 0 && !list.some(entry => entry.birth)) {
    const index = colony.workers.findIndex(worker => colony.bedOf(worker) >= 0 && !list[0].names.includes(worker.name) && !worker.job && !worker.nextTile && worker.cargo.Tools === 1
      && Object.entries(worker.cargo).every(([item, count]) => ["Tools", "Berries", "Crops", "Stew"].includes(item) || count === 0));
    if (index >= 0) {
      seen.left = colony.workers[index].name;
      colony.settlerLeaves(colony.workers[index], index);
    }
  }
  const expecting = list.find(entry => entry.birth);
  if (expecting && !seen.pending) {
    seen.pending = colony.tick;
    seen.slot = expecting.birth.slot;
    seen.due = expecting.birth.dueTick;
    assert.equal(seen.due - colony.tick, BIRTH_DAYS * day, "the birth is due in BIRTH_DAYS days");
    assert.match(colony.messages[0].message, /are expecting a child, due on day \d+\. We are keeping the free bed in .+ for the baby\.$/);
    assert.equal(colony.events.at(-1).type, "birth-expected");
    assert.ok(colony.heldBeds().has(seen.slot) && colony.freeBed() !== seen.slot, "the kept bed is not free for a settler");
    seen.peopleAtForecast = colony.peopleCount();
  }
  // Mid-way through the wait, save: the birth is pending and its bed still kept.
  if (seen.pending && !seen.pendingSave && colony.tick === seen.pending + day) {
    assert.ok(colony.households.some(entry => entry.birth));
    seen.pendingSave = colony.exportSave();
  }
  if (seen.pending) assert.equal(colony.bedSettler(seen.slot), null, "no settler takes the baby's bed");
  if (list.some(entry => entry.children.length)) seen.born = colony.tick;
}
assert.ok(seen.formed, "a household forms");
assert.ok(seen.pending, "a household expects a child");
assert.equal(seen.born, seen.due, "the child is born on the forecast tick");
const parents = colony.households.find(entry => entry.children.length);
assert.equal(parents.birth, null);
assert.deepEqual(parents.children, [{ child: 0, slot: seen.slot, bornTick: seen.due, fedTick: seen.due, meals: 0, grownTick: null }], "one child, in the kept bed");
assert.equal(colony.events.at(-1).type, "child-born");
assert.match(colony.messages.find(entry => /had a baby/.test(entry.message)).message, new RegExp(`had a baby, ${FRONTIER_CHILDREN[0][0]}, in `));
assert.ok(colony.peopleCount() <= HOUSEHOLD_CREW_CAP);
assert.equal(colony.peopleCount(), people(colony), "children count as people, a born child once");
const label = colony.householdLabel(colony.workers.find(worker => worker.name === parents.members[0]));
assert.match(label, new RegExp(`^household with ${parents.members[1]}, child ${FRONTIER_CHILDREN[0][0]} \\(day 1 of 6\\)$`));

// Applied exactly once: the run goes on without a second child from that birth.
const after = colony.tick + 600;
while (colony.tick < after) colony.step();
assert.equal(colony.households.reduce((sum, entry) => sum + entry.children.length, 0), 1);
assert.equal(colony.events.filter(entry => entry.type === "child-born").length, 1);

// The pending save round-trips, and plays on through the birth to the same state as the run itself.
const loaded = Colony.fromSave(seen.pendingSave);
assert.equal(loaded.exportSave(), seen.pendingSave, "a save with a pending birth round-trips");
while (loaded.tick < colony.tick) loaded.step();
assert.equal(loaded.exportSave(), colony.exportSave(), "the loaded run reaches the same state, with one child");

// Forged households, births and children are refused.
const forge = (save, change) => {
  const record = JSON.parse(save);
  change(record);
  return () => Colony.fromSave(JSON.stringify(record));
};
const pendingOf = save => save.households.find(entry => entry.birth);
// A save with a child: the pending save with its birth moved to the save's own tick. (Saves from this run after the
// birth are refused for a known storage bug, STATUS.md: the main stockpile holds one slot too many.)
const done = JSON.stringify((save => {
  const entry = pendingOf(save);
  entry.children.push({ child: entry.birth.child, slot: entry.birth.slot, bornTick: save.tick, fedTick: save.tick, meals: 0, grownTick: null });
  entry.birth = null;
  return save;
})(JSON.parse(seen.pendingSave)), null, 2);
assert.equal(Colony.fromSave(done).exportSave(), done, "a save with a child round-trips");
assert.throws(forge(seen.pendingSave, save => { pendingOf(save).birth.dueTick = save.tick; }), /pending birth/);
assert.throws(forge(seen.pendingSave, save => { pendingOf(save).birth.child = 1; }), /household children/);
assert.throws(forge(seen.pendingSave, save => { save.households[0].id = "household-7"; }), /household/);
assert.throws(forge(seen.pendingSave, save => { save.households[0].members.push("Morrow"); }), /household/);
assert.throws(forge(seen.pendingSave, save => { save.configuration.households = false; }), /./);
assert.throws(forge(done, save => { save.households.find(entry => entry.children.length).children.push(
  { child: 1, slot: seen.slot, bornTick: save.tick, fedTick: save.tick, meals: 0, grownTick: null }); }), /household child/);
assert.throws(forge(done, save => { save.households.find(entry => entry.children.length).children[0].bornTick = save.tick + 1; }), /household child/);

// At a fractional day length the due tick is still a whole tick, so the pending save loads (Codex review on #126).
const paced = Colony.fromSave(seen.pendingSave);
const again = paced.households.find(entry => entry.birth);
again.birth = null;
paced.setPace({ dayLength: 0.333 });
paced.expectChild(again);
assert.ok(Number.isSafeInteger(again.birth.dueTick));
const pacedSave = paced.exportSave();
assert.equal(Colony.fromSave(pacedSave).exportSave(), pacedSave, "a pending birth at a fractional pace round-trips");

// A member who leaves leaves the household; the other stays, and a birth on the way stays too.
const left = Colony.fromSave(seen.pendingSave);
const household = left.households.find(entry => entry.birth);
const leaver = household.members[1];
// They go at an idle moment with only their tools and food in hand, as a settler who leaves does.
const ready = () => { const worker = left.workers.find(entry => entry.name === leaver);
  return !worker.job && !worker.nextTile && worker.cargo.Tools === 1
    && Object.entries(worker.cargo).every(([item, count]) => ["Tools", "Berries", "Crops", "Stew"].includes(item) || count === 0); };
while (!ready() && household.birth) left.step();
assert.ok(household.birth, "the leaver is ready before the birth");
left.settlerLeaves(left.workers.find(worker => worker.name === leaver), left.workers.findIndex(worker => worker.name === leaver));
assert.deepEqual(household.members, [household.names[0]]);
assert.ok(household.birth, "the birth stays");
assert.equal(left.householdExpectWait(household), "Only one of them is still at the camp.");
const leftSave = left.exportSave();
assert.equal(Colony.fromSave(leftSave).exportSave(), leftSave, "a household that lost a member round-trips");

console.log(`households-births ok: household formed day ${(seen.formed / day).toFixed(1)}, birth forecast day ${(seen.pending / day).toFixed(1)}, `
  + `${FRONTIER_CHILDREN[0][0]} born day ${(seen.born / day).toFixed(1)}, ${colony.peopleCount()} people`);
