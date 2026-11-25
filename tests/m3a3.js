"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");

function frontier() {
  return new Colony({ scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 });
}

function until(colony, condition, limit = 85000) {
  for (let i = 0; i < limit && !condition(); i++) colony.step();
  assert(condition(), `Condition not reached at tick ${colony.tick}`);
}

const colony = frontier();
const wild = colony.nodes.find(node => node.id === "wild-seed");
assert(colony.workers.every(worker => colony.route(worker.tile, wild.tile) !== null));
until(colony, () => colony.farm?.crop === "growing");
const growTick = colony.tick;
const berryMealsAtStart = colony.berryMeals;
const { tile, entrance } = colony.farm;
assert.equal(colony.surface(entrance[0] + 1, entrance[1]), "water");
assert(colony.walkable(entrance));
assert(colony.route(colony.project.entrance, entrance));
for (const dx of [0, 1]) for (const dy of [0, 1]) assert(!colony.walkable([tile[0] + dx, tile[1] + dy]));
assert.deepEqual(colony.farm.staged, { Wood: 2 });
assert.equal(colony.harvested.Seed, 1);
assert.equal(colony.farm.seed, 0);
assert.equal(colony.foodReserve().expected, 0);
assert.equal(colony.foodReserve().ready, false);
assert.match(colony.farm.reason, /reachable berries/);

const waiting = new Set();
let usefulWhileGrowing = false;
let resumedWorkshopAt;
let checkpoint;
while (!colony.farm.harvests) {
  colony.step();
  assert(colony.tick < growTick + 14000);
  for (const worker of colony.workers) {
    if (!worker.job && /^Harvest ready in \d+ seconds$/.test(colony.farmWait(worker))) waiting.add(worker.name);
    if (colony.farm.crop === "growing" && colony.foodReserve().ready
      && ["survey", "deliver"].includes(worker.job?.stage)) usefulWhileGrowing = true;
    if (colony.farm.crop === "growing" && colony.foodReserve().ready && worker.job?.stage === "survey") {
      resumedWorkshopAt ??= colony.tick;
    }
  }
  if (colony.tick === growTick + 2400) {
    checkpoint = colony.exportSave();
    assert.equal(colony.foodReserve().expected, 6);
    assert.equal(colony.foodReserve().harvestSeconds, 140);
  }
}
const first = colony.farm.harvestTick;
assert(usefulWhileGrowing && waiting.size);
assert(resumedWorkshopAt > growTick && resumedWorkshopAt < first);
const firstHarvest = colony.events.find(event => event.type === "farm-harvested");
assert(waiting.has(firstHarvest.worker), "a waiting worker should resume at harvest");
const berryMeals = colony.berryMeals - berryMealsAtStart;
assert(berryMeals > 0);
assert(colony.events.some(event => event.type === "gathered" && event.item === "Berries"
  && event.tick > growTick && event.tick < first));
assert(colony.events.some(event => event.type === "surveyed" && event.tick > growTick && event.tick < first));
assert.equal(colony.farm.seed, 1);
assert.equal(colony.farm.food, 6);

const restored = Colony.fromSave(checkpoint);
assert.equal(restored.exportSave(), checkpoint);
const altered = JSON.parse(checkpoint);
altered.farm.seed++;
assert.throws(() => Colony.fromSave(JSON.stringify(altered)), /planted seed|material accounting/);
for (const run of [colony, restored]) {
  until(run, () => run.farm.harvests === 2);
  assert.equal(run.farm.seed, 1);
  assert.equal(run.harvested.Seed, 1);
  assert(run.events.some(event => event.type === "crops-stored"));
  assert.equal(run.storage.Boards, 6);
  assert(run.workers.every(worker => Object.values(worker.cargo).reduce((a, b) => a + b, 0) <= 8));
}
assert.equal(colony.exportSave(), restored.exportSave());
console.log(`Foraging bridged the first grow cycle with ${berryMeals} berry meals. Workshop survey resumed at tick ${resumedWorkshopAt}; harvests at ticks ${first} and ${colony.tick}. Wait and resume, crop hauling, and mid-growth parity passed.`);

const blocked = frontier();
until(blocked, () => blocked.workers.some(worker => worker.job?.purpose === "farm-supply" && worker.job.stage === "deliver"));
const carrier = blocked.workers.find(worker => worker.job?.purpose === "farm-supply" && worker.job.stage === "deliver");
const loaded = carrier.cargo.Wood;
const staging = blocked.farm.staged.Wood;
blocked.setTileClosed(...blocked.farm.entrance, true);
for (let i = 0; i < 180; i++) blocked.step();
assert.equal(blocked.farmView().need, "Farm route blocked.");
assert.equal(blocked.farmWait(carrier), "Farm route blocked");
assert.equal(carrier.cargo.Wood, loaded);
assert.equal(blocked.farm.staged.Wood, staging);
assert.equal(Colony.fromSave(blocked.exportSave()).exportSave(), blocked.exportSave());
blocked.setTileClosed(...blocked.farm.entrance, false);
until(blocked, () => blocked.farm.harvests === 1);
assert.equal(blocked.farm.staged.Wood, 2);
assert.equal(blocked.farm.seed, 1);
console.log(`Closed route held ${loaded} wood in cargo. After reopening, the crew finished construction and harvested at tick ${blocked.tick}.`);
