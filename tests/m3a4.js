"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");

const fixture = name => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");
const slots = inventory => Object.values(inventory).reduce((sum, count) => sum + count, 0);

function until(colony, condition, limit = 8500) {
  const end = colony.tick + limit;
  while (!condition() && colony.tick < end) colony.step();
  assert(condition(), `Condition not reached at tick ${colony.tick}`);
}

const temporary = Colony.fromSave(fixture("frontier-m3a1-full.json"));
assert.equal(slots(temporary.storage), 24);
until(temporary, () => temporary.stored("Boards") === 6);
assert.equal(temporary.piles().length, 1);
assert.equal(temporary.bench.staged.Wood, 4);

const legacy = fixture("frontier-m3a3-full.json");
const colony = Colony.fromSave(legacy);
assert.equal(colony.piles().length, 1);
const previous = JSON.parse(legacy);
assert.deepEqual(colony.storage, { ...previous.storage, Charcoal: 0, Alloy: 0, Fittings: 0, "Tool kits": 0, "Drive assemblies": 0, Bricks: 0, Sand: 0, Glass: 0, Scrap: 0, "Radio parts": 0, Reeds: 0, Furniture: 0, Clothing: 0, "Lamp oil": 0, Fish: 0, Stew: 0, Paper: 0, Instruments: 0, "Roofing felt": 0, "Insulated wire": 0, Ash: 0, Grit: 0, Soap: 0, Cells: 0, "Signal valves": 0 });
assert.deepEqual(colony.workers, previous.workers.map(worker => ({
  ...worker, cargo: { ...worker.cargo, Charcoal: 0, Alloy: 0, Fittings: 0, "Tool kits": 0, "Drive assemblies": 0, Bricks: 0, Sand: 0, Glass: 0, Scrap: 0, "Radio parts": 0, Reeds: 0, Furniture: 0, Clothing: 0, "Lamp oil": 0, Fish: 0, Stew: 0, Paper: 0, Instruments: 0, "Roofing felt": 0, "Insulated wire": 0, Ash: 0, Grit: 0, Soap: 0, Cells: 0, "Signal valves": 0 },
})));
assert.equal(slots(colony.storage), 24);
assert.equal(colony.farm.harvests, 2);
assert.equal(colony.stored("Boards"), 6);

const id = "stockpile-2";
const target = () => colony.pile(id);
const checkpoints = [];
until(colony, () => colony.workers.some(({ job }) => job?.purpose === "pile-supply" && job.stage === "pickup"));
const farmPort = colony.farm.entrance;
assert(colony.route(colony.project.entrance, farmPort));
assert(colony.route(target().entrance, farmPort));
assert.equal(colony.piles().length, 2);
assert.equal(colony.freeStock("Wood", "stockpile-1"), 0);
assert.equal(colony.stagingClaims(target(), "Wood"), 1);
assert.equal(colony.stagingClaims(target(), "Stone"), 3);

const duplicate = JSON.parse(colony.exportSave());
const wood = duplicate.workers.find(({ job }) => job?.purpose === "pile-supply" && job.item === "Wood");
const idle = duplicate.workers.find(worker => worker !== wood && !worker.job);
assert(idle);
idle.job = { ...wood.job };
assert.throws(() => Colony.fromSave(JSON.stringify(duplicate)), /overclaimed/);

until(colony, () => target().status === "building" && target().work > 0);
assert.equal(target().trips, 2);
checkpoints.push(colony.exportSave());
until(colony, () => target().inventory && colony.workers.filter(({ job }) => job?.pileId === id).length >= 2);
const concurrentTick = colony.tick;
assert(colony.stockpileFree(id) < 24);
assert.equal(colony.stockpileFree(id) + slots(target().inventory)
  + colony.workers.filter(({ job }) => job?.pileId === id).reduce((sum, { job }) => sum + job.count, 0), 24);
until(colony, () => colony.workers.some(({ job }) => job?.pileId === id && job.stage === "deliver"));
checkpoints.push(colony.exportSave());
const interrupted = Colony.fromSave(colony.exportSave());
const carrier = interrupted.workers.find(({ job }) => job?.pileId === id && job.stage === "deliver");
const { item, count } = carrier.job;
const entrance = target().entrance;
interrupted.setTileClosed(...entrance, true);
for (let i = 0; i < 240; i++) interrupted.step();
assert.equal(carrier.cargo[item], count);
assert.equal(carrier.job.pileId, id);
assert.match(interrupted.farmWait(carrier), /route blocked/i);
assert(interrupted.events.some(event => event.type === "pile-haul-released"));
const restoredBlocked = Colony.fromSave(interrupted.exportSave());
interrupted.setTileClosed(...entrance, false);
restoredBlocked.setTileClosed(...entrance, false);
until(interrupted, () => interrupted.pile(id).inventory[item] >= count);
while (restoredBlocked.tick < interrupted.tick) restoredBlocked.step();
assert.equal(restoredBlocked.exportSave(), interrupted.exportSave());

until(colony, () => target().inventory.Ore > 0 && target().inventory.Clay > 0);
const useTick = colony.tick;
until(colony, () => colony.farm.harvests >= 3, 15000);
assert.equal(colony.piles().length, 2);
assert.equal(colony.stored("Boards"), 6);
assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());
for (const checkpoint of checkpoints) {
  const restored = Colony.fromSave(checkpoint);
  while (restored.tick < colony.tick) restored.step();
  assert.equal(restored.exportSave(), colony.exportSave());
}
console.log(`Temporary crunch: workbench consumed stock and stored six boards at tick ${temporary.tick}, with one stockpile.`);
console.log(`Migrated full M3A.3 tick 49905. Stockpile 2 proposed at ${target().proposedTick}, commissioned at ${target().commissionedTick}, concurrent hauls at ${concurrentTick}, ore and clay stored by ${useTick}; third harvest at ${colony.tick}.`);
console.log(`Construction and mid-haul restore match; duplicate claims rejected; blocked haul retained ${count} ${item} and delivered after reopening.`);
