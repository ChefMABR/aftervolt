"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const patches = (frequency, size, richness) => Object.fromEntries(Object.keys(FRONTIER_PATCH_DEFAULTS)
  .map(item => [item, { frequency, size, richness }]));
const config = { terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5 };
const until = (colony, goal, max = 80000) => {
  const end = colony.tick + max;
  while (!goal(colony) && colony.tick < end) {
    colony.step();
    assert(colony.workers.filter(({ job }) => job?.stage === "craft" || job?.stage === "fabricate" && job.station === "bench").length <= 1);
    assert(colony.workers.filter(({ job }) => job?.stage === "fabricate" && job.station === "workshop").length <= 1);
  }
  assert(goal(colony), `Frontier milestone did not complete by tick ${colony.tick}`);
};

for (const [seed, size, patchSettings] of [[197, "compact", patches(25, 25, 25)], [9001, "expansive", patches(200, 300, 100)]]) {
  const colony = new Colony({ ...config, seed, size, patchSettings });
  until(colony, run => run.workshop?.status === "building" && run.workshop.work > 0);
  const construction = Colony.fromSave(colony.exportSave());
  until(colony, run => run.fabricationOperator("workshop")?.job.work > 0);
  const crafting = Colony.fromSave(colony.exportSave());
  until(colony, run => run.goalComplete());
  const finishedTick = colony.tick;
  assert.deepEqual(colony.workshop.staged, { Boards: 6, Stone: 4, Fittings: 4 });
  assert(colony.workshop.trips >= 5);
  assert(colony.route(colony.workshop.entrance, colony.farm.entrance));
  assert(colony.route(colony.workshop.entrance, colony.project.entrance));
  assert.equal(colony.stored("Drive assemblies"), 1);
  // The unattended charcoal pit now yields one more furnace batch than the pre-pit run.
  assert.equal(colony.industry.furnace.batches, 4);
  assert.equal(colony.fabrication.batches.fittings, 2);
  assert.equal(colony.fabrication.batches.replacement, 0);
  assert.equal(colony.stored("Fittings"), 2);
  for (const restored of [construction, crafting]) {
    while (restored.tick < finishedTick) restored.step();
    assert.equal(restored.exportSave(), colony.exportSave());
  }
  until(colony, run => {
    if (run.farm.harvests || run.farm.plantedTick !== null)
      assert.equal(run.farm.seed + Number(run.farm.plantedTick !== null), 1);
    assert(run.workers.every(worker => worker.energy > 0));
    return run.farm.harvests >= 3 && run.cropMeals > 0;
  });
  assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());
  console.log(`Seed ${seed} ${size}: drive stored at tick ${finishedTick}, three harvests and crop meals at tick ${colony.tick}. Construction and crafting restore matched.`);
}

const latest = new Colony({ ...config, seed: 197, size: "standard", patchSettings: FRONTIER_PATCH_DEFAULTS });
until(latest, run => run.stored("Alloy") === 2 && !run.workshop);
const older = JSON.parse(latest.exportSave());
older.schemaVersion = 5;
delete older.workshop;
delete older.fabrication;
for (const inventory of [older.harvested, older.storage, ...older.workers.map(worker => worker.cargo),
  ...older.extraPiles.map(pile => pile.inventory)].filter(Boolean)) {
  delete inventory.Fittings;
  delete inventory["Tool kits"];
  delete inventory["Drive assemblies"];
  delete inventory.Bricks;
  delete inventory.Sand;
  delete inventory.Glass;
  delete inventory.Scrap;
  delete inventory["Radio parts"];
  delete inventory["Reeds"];
  delete inventory["Furniture"];
  delete inventory["Clothing"];
  delete inventory["Lamp oil"];
  delete inventory.Fish;
  delete inventory.Stew;
}
const loaded = Colony.fromSave(JSON.stringify(older));
assert.equal(loaded.exportSave(), latest.exportSave());
until(loaded, run => Boolean(run.fabricationOperator("workshop")));
const lastInput = loaded.events.filter(event => event.type === "fabrication-delivered" && event.purpose === "fabrication-input"
  && event.station === "workshop").at(-1);
assert(lastInput && loaded.tick - lastInput.tick <= 1, "Available drive work should be claimed within one tick");
until(loaded, run => run.goalComplete());
while (latest.tick < loaded.tick) latest.step();
assert.equal(loaded.exportSave(), latest.exportSave());
assert(loaded.requestSpareTool());
assert(!loaded.requestSpareTool());
const spareRequest = Colony.fromSave(loaded.exportSave());
// After the drive the spare is made at the powered workshop when the shop has power, else at the bench.
const kitJob = run => run.workers.find(({ job }) => job?.stage === "fabricate" && job.recipe === "replacement")?.job;
until(loaded, run => kitJob(run)?.started === true);
const spareCrafting = Colony.fromSave(loaded.exportSave());
until(loaded, run => run.stored("Tool kits") === 1);
while (spareRequest.tick < loaded.tick) spareRequest.step();
assert.equal(spareRequest.exportSave(), loaded.exportSave());
while (spareCrafting.tick < loaded.tick) spareCrafting.step();
assert.equal(spareCrafting.exportSave(), loaded.exportSave());
// The spare tool kit needs fresh boards and alloy, so the bench and furnace each run one more batch.
assert.equal(loaded.bench.batches, 4);
assert.equal(loaded.industry.furnace.batches, 5);
console.log(`M3A.5 state migrated exactly. Drive operator took the slot within one tick of final input. Requested spare stored at tick ${loaded.tick}.`);

const pressured = new Colony({ ...config, seed: 197, size: "standard", patchSettings: FRONTIER_PATCH_DEFAULTS });
until(pressured, run => run.workshop?.status === "commissioned" && run.workers.some(worker => !worker.job && !worker.nextTile));
const eligible = pressured.workers.filter(worker => !worker.job && !worker.nextTile);
for (const worker of eligible) {
  worker.energy = 30;
  for (const [item, ledger] of [["Rations", "rationMeals"], ["Berries", "berryMeals"], ["Crops", "cropMeals"]]) {
    pressured[ledger] += worker.cargo[item];
    worker.meals += worker.cargo[item];
    worker.cargo[item] = 0;
  }
}
assert(!pressured.foodReserve().ready);
const pressureTick = pressured.tick;
pressured.step();
assert(eligible.every(worker => !worker.job || ["forage", "farm-meal", "stock-meal"].includes(worker.job.purpose)));
until(pressured, run => run.goalComplete());
assert(pressured.events.some(event => event.type === "fabricated" && event.recipe === "drive" && event.tick > pressureTick));
assert.equal(Colony.fromSave(pressured.exportSave()).exportSave(), pressured.exportSave());
console.log(`Food took priority at tick ${pressureTick + 1}; industry resumed and stored a drive by ${pressured.tick}.`);
