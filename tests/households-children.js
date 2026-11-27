"use strict";

// M5.8 Households ticket 6 `children`. v8 seed 197, Rich preset, New Colony flags and `households: true`, played the way
// tests/households-births.js plays it (a settler outside the first household leaves, so it keeps that bed for a baby).
// A child holds their bed, eats half rations from a parent's hands on a short `care` job at home (counted like any other
// meal), and after CHILD_GROW_DAYS grows into a worker with their own name in the bed they grew up in. Saves taken while
// a parent minds the child, and after the child is grown, load and play on to the same state; forged children are refused.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset, CHILD_GROW_DAYS, CHILD_MEAL_DAYS, FRONTIER_CHILDREN, HOUSEHOLD_SETTLE_DAYS } = require("../frontier");

const map = mapgenPreset("rich", 197);
const colony = new Colony({ terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size: "standard", seed: 197,
  patchSettings: map.patchSettings, mapSettings: map, stakes: true, contracts: true, bricks: true, glass: true, salvage: true,
  comforts: true, upkeep: true, households: true, traits: false, skills: false, requests: false });
const day = colony.dayTicks() * 60;
const [pip] = FRONTIER_CHILDREN[0];

const seen = { left: false, born: null, careSave: null, careTicks: 0, hungriest: 0, grown: null };
let child = null;
while (colony.tick < 32 * day && !seen.grown) {
  colony.step();
  const list = colony.householdList();
  if (list.length && !seen.left && colony.tick >= list[0].formedTick + HOUSEHOLD_SETTLE_DAYS * day && colony.freeBed() < 0 && !list.some(entry => entry.birth)) {
    const index = colony.workers.findIndex(worker => colony.bedOf(worker) >= 0 && !list[0].names.includes(worker.name) && !worker.job && !worker.nextTile
      && worker.cargo.Tools === 1 && Object.entries(worker.cargo).every(([item, count]) => ["Tools", "Berries", "Crops", "Stew"].includes(item) || count === 0));
    if (index >= 0) {
      seen.left = true;
      colony.settlerLeaves(colony.workers[index], index);
    }
  }
  child ??= list.flatMap(entry => entry.children)[0] ?? null;
  if (!child) continue;
  seen.born ??= colony.tick;
  if (child.grownTick !== null) {
    seen.grown = colony.tick;
    break;
  }
  assert.ok(colony.heldBeds().has(child.slot) && colony.bedSettler(child.slot) === null, "a child at home holds their bed");
  seen.hungriest = Math.max(seen.hungriest, colony.tick - child.fedTick);
  const carer = colony.workers.find(worker => worker.job?.stage === "care");
  if (carer) {
    seen.careTicks++;
    assert.ok(colony.householdOf(carer.name)?.children.includes(child), "only a parent minds the child");
    assert.deepEqual(carer.job.tile, colony.bedSite(child.slot).entrance, "care is at home, at the child's door");
    if (!seen.careSave && carer.job.work > 0) seen.careSave = colony.exportSave();
  }
}
assert.ok(seen.born, "a child is born");
assert.ok(seen.grown, "the child grows up");
const growTicks = Math.round(CHILD_GROW_DAYS * day);
assert.equal(seen.grown - seen.born, growTicks, "the child grows up CHILD_GROW_DAYS after the birth");
assert.equal(child.grownTick, seen.grown);

// Half rations: about one meal every CHILD_MEAL_DAYS, each one from a parent's care job.
const fed = colony.events.filter(entry => entry.type === "child-fed");
assert.ok(child.meals >= Math.floor(CHILD_GROW_DAYS / CHILD_MEAL_DAYS) - 2 && child.meals <= Math.ceil(CHILD_GROW_DAYS / CHILD_MEAL_DAYS) + 1,
  `about ${CHILD_GROW_DAYS / CHILD_MEAL_DAYS} meals while growing (${child.meals})`);
assert.ok(seen.careTicks > 0 && seen.careSave, "a parent goes home to mind the child");
assert.ok(fed.every(entry => entry.child === pip), "the child-fed events name the child");

// Grown: a worker with the child's own name, in the bed they grew up in, at its door with hand tools.
const grown = colony.workers.find(worker => worker.name === pip);
assert.ok(grown, `${pip} is a worker`);
assert.equal(grown.color, FRONTIER_CHILDREN[0][1]);
assert.equal(colony.bedOf(grown), child.slot);
assert.equal(grown.cargo.Tools, 1);
assert.ok(!colony.heldBeds().has(child.slot), "a grown child no longer holds a kept bed");
assert.equal(colony.peopleCount(), colony.workers.length + colony.heldBeds().size);
assert.ok(colony.events.some(entry => entry.type === "child-grown" && entry.worker === pip));
assert.match(colony.messages.find(entry => /is grown and takes up a set of hand tools/.test(entry.message)).message, new RegExp(`^${pip}, child of `));
const parent = colony.workers.find(worker => colony.householdOf(worker.name)?.children.includes(child));
assert.match(colony.householdLabel(parent), new RegExp(`child ${pip} \\(grown\\)`));

// The save taken while a parent minds the child round-trips and plays on to the same state, through the growing up.
const fromCare = Colony.fromSave(seen.careSave);
assert.equal(fromCare.exportSave(), seen.careSave, "a save with a care job round-trips");
while (fromCare.tick < colony.tick) fromCare.step();
assert.equal(fromCare.exportSave(), colony.exportSave(), "the loaded run reaches the same state, with the child grown");
const grownSave = colony.exportSave();
assert.equal(Colony.fromSave(grownSave).exportSave(), grownSave, "a save with a grown child round-trips");

// A grown child's save still loads after the operator changes the day length (Codex review on #131), and so does a
// child at home when the days get shorter.
for (const dayLength of [3, 0.25]) {
  const paced = Colony.fromSave(grownSave);
  paced.setPace({ dayLength });
  const save = paced.exportSave();
  assert.equal(Colony.fromSave(save).exportSave(), save, `a grown child loads at day length ${dayLength}`);
  const young = Colony.fromSave(seen.careSave);
  young.setPace({ dayLength });
  const youngSave = young.exportSave();
  assert.equal(Colony.fromSave(youngSave).exportSave(), youngSave, `a child at home loads at day length ${dayLength}`);
}

// Forged children are refused.
const forge = (save, change) => {
  const record = JSON.parse(save);
  change(record);
  return () => Colony.fromSave(JSON.stringify(record));
};
const careChild = save => save.households.flatMap(entry => entry.children)[0];
const carerOf = save => save.workers.find(worker => worker.job?.stage === "care");
// A grown child in a bed nobody else ever slept in (0 occupants) loads (Codex review on #131), in a shelter or a bunkhouse.
const fresh = JSON.parse(grownSave);
const slot = careChild(fresh).slot;
const bedOfChild = slot < 4 ? fresh.shelters[slot] : fresh.bunkhouses[Math.floor((slot - 4) / 4)].beds[(slot - 4) % 4];
assert.equal(bedOfChild.settler, pip);
bedOfChild.occupants = 0;
assert.equal(Colony.fromSave(JSON.stringify(fresh)).workers.filter(worker => worker.name === pip).length, 1, "a grown child in a never-used bed loads");
const freshShelter = JSON.parse(grownSave);
const shelterIndex = freshShelter.shelters.findIndex(record => record.status === "commissioned");
Object.assign(freshShelter.shelters[shelterIndex], { settler: pip, occupants: 0, vacantSince: null });
assert.doesNotThrow(() => { try { Colony.fromSave(JSON.stringify(freshShelter)); } catch (error) { if (error instanceof TypeError) throw error; } },
  "a shelter naming a child at 0 occupants is checked, not a crash");

assert.throws(forge(seen.careSave, save => { careChild(save).meals++; }), /meal accounting/);
assert.throws(forge(seen.careSave, save => { careChild(save).fedTick = save.tick + 1; }), /household child/);
assert.throws(forge(seen.careSave, save => { careChild(save).bornTick = save.tick - growTicks * 3; }), /household child/);
assert.throws(forge(seen.careSave, save => { carerOf(save).job.child = 1; }), /care job/);
assert.throws(forge(seen.careSave, save => { carerOf(save).job.tile = [...save.project.entrance]; }), /care job/);
assert.throws(forge(seen.careSave, save => { carerOf(save).job.extra = 1; }), /care job/);
assert.throws(forge(grownSave, save => { careChild(save).grownTick = null; }), /household child|grown child/);
assert.throws(forge(grownSave, save => { careChild(save).grownTick = careChild(save).bornTick + 1; }), /household child/);
// A child saved by ticket 5 (child, slot, bornTick) loads as just fed and still at home.
const old = JSON.parse(seen.careSave);
const entry = careChild(old);
delete entry.fedTick;
delete entry.grownTick;
const meals = entry.meals;
delete entry.meals;
old.workers.forEach(worker => { if (worker.job?.stage === "care") worker.job = null; });
old.departedMeals = (old.departedMeals ?? 0) + meals;
const upgraded = Colony.fromSave(JSON.stringify(old));
assert.deepEqual(upgraded.households.flatMap(record => record.children)[0], { child: 0, slot: entry.slot, bornTick: entry.bornTick,
  fedTick: entry.bornTick, meals: 0, grownTick: null });

// A parent still minding the child when they grow up drops the care job, so a save at that moment loads (Codex review on #131).
const minding = Colony.fromSave(seen.careSave);
const due = careChild(JSON.parse(seen.careSave)).bornTick + growTicks;
const mindChild = minding.householdList().flatMap(record => record.children)[0];
// Step a copy to the tick before, find a parent free to go home, and send them to mind the child as it grows up.
let parentOf = null;
while (minding.tick < due - 1) {
  minding.step();
  if (minding.tick >= due - 4000 && !parentOf) parentOf = minding.workers.find(worker => minding.householdOf(worker.name)?.children.includes(mindChild) && !worker.job) ?? null;
  if (parentOf) parentOf.job = parentOf.job?.stage === "care" ? { ...parentOf.job, work: 0 } : { stage: "care", purpose: "care", tile: [...minding.bedSite(mindChild.slot).entrance], child: mindChild.child, work: 0 };
}
assert.ok(parentOf, "a parent is free near the end of childhood");
assert.equal(parentOf.job?.stage, "care");
const beforeGrowing = minding.exportSave();
minding.step();
assert.notEqual(mindChild.grownTick, null);
assert.ok(!minding.workers.some(worker => worker.job?.stage === "care"), "no care job outlives the child's growing up");
const mindSave = minding.exportSave();
assert.equal(Colony.fromSave(mindSave).exportSave(), mindSave, "a save on the tick the child grows up loads");

// A ticket 5 child already 6 days old (saved at the last tick before growing up, one tick later) loads at home and
// grows up on the next tick (Codex review on #131).
const aged = JSON.parse(beforeGrowing);
aged.workers.forEach(worker => { if (worker.job?.stage === "care") worker.job = null; });
const agedChild = careChild(aged);
aged.departedMeals = (aged.departedMeals ?? 0) + agedChild.meals;
for (const key of ["fedTick", "meals", "grownTick"]) delete agedChild[key];
aged.tick++;
aged.workers.forEach(worker => { if (worker.job?.stage === "care") worker.job = null; });
const agedRun = Colony.fromSave(JSON.stringify(aged));
agedRun.step();
assert.ok(agedRun.workers.some(worker => worker.name === pip), "an old enough legacy child grows up on the next tick");
const agedSave = agedRun.exportSave();
assert.equal(Colony.fromSave(agedSave).exportSave(), agedSave);

console.log(`households-children ok: ${pip} born day ${(seen.born / day).toFixed(1)}, ${child.meals} meals, hungriest `
  + `${(seen.hungriest / day).toFixed(2)} days, grown day ${(seen.grown / day).toFixed(1)}, crew ${colony.workers.length}`);
