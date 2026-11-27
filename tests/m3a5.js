"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_MAP_DEFAULTS, FRONTIER_WORKSHOP_BUDGET } = require("../frontier");

const settings = { ...FRONTIER_MAP_DEFAULTS, terrain: "frontier-generated", scenario: "frontier", generatorVersion: 4 };
const low = { ...settings, seed: 197, woodAbundance: 6, stoneAbundance: 4, clayAbundance: 14, oreAbundance: 9, forageAbundance: 13 };
const high = { ...settings, seed: 9001, woodAbundance: 100, stoneAbundance: 100, clayAbundance: 100, oreAbundance: 100, forageAbundance: 100 };
const finished = colony => colony.stored("Alloy") === 4;
for (const generatorVersion of [2, 3, 4]) {
  const source = new Colony({ ...settings, generatorVersion, seed: 197,
    ...(generatorVersion === 2 ? { woodAbundance: "standard", stoneAbundance: "standard" } : {}) });
  for (let i = 0; i < 1400; i++) source.step();
  const current = source.exportSave();
  const legacy = JSON.parse(current);
  legacy.schemaVersion = 4;
  delete legacy.industry;
  delete legacy.workshop;
  delete legacy.fabrication;
  const inventories = [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)];
  for (const inventory of inventories.filter(Boolean)) {
    delete inventory.Charcoal;
    delete inventory.Alloy;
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
  const migrated = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(migrated.exportSave(), current);
  assert.deepEqual(migrated.map.nodes, source.map.nodes);
}
const fuelCarrier = colony => colony.workers.find(({ job }) => job?.purpose === "industry-fuel" && job.stage === "deliver");

function advanceUntil(colony, condition, budget = 70000) {
  const end = colony.tick + budget;
  while (!condition(colony) && colony.tick < end) {
    colony.step();
    for (const kind of ["charcoal", "furnace"]) {
      assert(colony.workers.filter(({ job }) => job?.machine === kind && job.stage === "process").length <= 1);
      const site = colony.industry[kind];
      if (!site) continue;
      assert(site.input <= 8 && site.output <= 4 && site.fuel <= 4);
    }
  }
  assert(condition(colony), `Condition not reached at tick ${colony.tick}`);
}

function portClear(colony, entrance) {
  return colony.workers.every(worker =>
    [worker.tile, worker.nextTile].every(tile => !tile || tile[0] !== entrance[0] || tile[1] !== entrance[1]));
}

for (const configuration of [{ ...settings, seed: 1 }, low, high]) {
  const colony = new Colony(configuration);
  if (configuration === low) assert.deepEqual(colony.map.totals, { ...FRONTIER_WORKSHOP_BUDGET, Forage: 4 });
  if (configuration === high) assert(colony.nodes.some(node => node.id.startsWith("ore-extra")));
  advanceUntil(colony, finished);
  const { charcoal, furnace } = colony.industry;
  assert.deepEqual(charcoal.staged, { Stone: 4, Clay: 2 });
  assert.deepEqual(furnace.staged, { Stone: 6, Clay: 4 });
  assert.equal(charcoal.batches, 1);
  assert.equal(furnace.batches, 2);
  assert.equal(furnace.fuel, 0);
  assert.equal(furnace.output, 0);
  if (configuration !== high) {
    assert(colony.farm.harvests >= 1);
    assert(colony.route(furnace.entrance, colony.farm.entrance));
  }
  assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());
  console.log(`Seed ${configuration.seed} at wood slider ${configuration.woodAbundance} stored four alloy by tick ${colony.tick}.`);
}

const starved = new Colony(high);
advanceUntil(starved, colony => colony.industry.furnace?.status === "commissioned"
  && colony.industry.charcoal.output > 0 && portClear(colony, colony.industry.charcoal.entrance));
const pitPort = starved.industry.charcoal.entrance;
starved.setTileClosed(...pitPort, true);
advanceUntil(starved, colony => colony.industry.furnace.input === 6, 2500);
const starvationTick = starved.tick;
assert.equal(starved.industry.furnace.fuel, 0);
assert.equal(starved.industryOperator("furnace"), undefined);
assert.match(starved.industryView("furnace").waiting, /charcoal fuel.*route blocked/i);
starved.setTileClosed(...pitPort, false);
advanceUntil(starved, fuelCarrier, 2500);
const midFuel = Colony.fromSave(starved.exportSave());
assert.equal(fuelCarrier(midFuel).cargo.Charcoal, fuelCarrier(starved).cargo.Charcoal);
advanceUntil(starved, colony => colony.industryOperator("furnace")?.job.started, 2500);
const midBatch = Colony.fromSave(starved.exportSave());
assert(midBatch.industryOperator("furnace").job.work > 0);
advanceUntil(starved, finished, 4000);
for (const restored of [midFuel, midBatch]) {
  while (restored.tick < starved.tick) restored.step();
  assert.equal(restored.exportSave(), starved.exportSave());
}
console.log(`Furnace starved with six delivered ore at tick ${starvationTick}. Fuel delivery and batch saves both replayed to tick ${starved.tick}.`);

const blocked = new Colony(high);
advanceUntil(blocked, colony => {
  const furnace = colony.industry.furnace;
  if (furnace?.status !== "commissioned" || furnace.batches !== 0) return false;
  return furnace.input + colony.industryClaims("furnace", "industry-input", "Ore", "deliver")
    + (colony.industryOperator("furnace")?.job.started ? 3 : 0) >= 6
    && colony.piles().every(site => portClear(colony, site.entrance));
});
for (const pile of blocked.piles()) blocked.setTileClosed(...pile.entrance, true);
advanceUntil(blocked, colony => colony.industry.furnace.output === 4, 4000);
const fullTick = blocked.tick;
assert.equal(blocked.stored("Alloy"), 0);
assert.match(blocked.industryView("furnace").waiting, /output buffer full/i);
const full = Colony.fromSave(blocked.exportSave());
for (const colony of [blocked, full]) {
  for (const pile of colony.piles()) colony.setTileClosed(...pile.entrance, false);
  colony.step();
  assert(colony.workers.some(worker => worker.job?.purpose === "industry-store"),
    "An eligible worker should claim alloy on the first tick after storage access returns");
  advanceUntil(colony, finished, 2500);
}
assert.equal(full.exportSave(), blocked.exportSave());
console.log(`Output filled at tick ${fullTick}. Reopening storage routes cleared it by tick ${blocked.tick} with no loss or duplication.`);
