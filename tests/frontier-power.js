"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { FRONTIER_POWER, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };

assert.equal(FRONTIER_POWER.charcoalJoules, 12000);
assert.equal(FRONTIER_POWER.efficiency, 0.5);
assert.equal(FRONTIER_POWER.usableJoules, 6000);
assert.equal(FRONTIER_POWER.ratedWatts, 100);
assert.equal(FRONTIER_POWER.workshopWatts, 60);
assert.equal(FRONTIER_POWER.minimumWatts, 30);
assert.equal(FRONTIER_POWER.spareWatts, 40);
assert.equal(FRONTIER_POWER.fullLoadSeconds, 60);
assert.equal(FRONTIER_POWER.workshopSeconds, 100);
assert.equal(FRONTIER_POWER.fuelBuffer, 4);
assert.equal(FRONTIER_POWER.warnJoules, 6000);
assert.equal(FRONTIER_POWER.poleSupply, 5);
assert.equal(FRONTIER_POWER.poleReach, 7);
assert.deepEqual(FRONTIER_POWER.poleCost, { Wood: 2, Boards: 1 });
assert.deepEqual(FRONTIER_POWER.generatorCost, { Alloy: 2, Boards: 2, Stone: 2 });
assert.equal(FRONTIER_POWER.furnaceReserve, 2);
assert.equal(FRONTIER_POWER.lampWatts, undefined);

function stake(id, tile, entrance) {
  return { id, tier: "short", status: "commissioned", tile, entrance };
}

const network = new Colony(configuration);
network.workshop = { status: "commissioned", tile: [10, 10], entrance: [11, 12] };
network.power.generator = { status: "commissioned", tile: [30, 20], entrance: [31, 22], fuel: 0 };
assert.equal(network.workshopElectrified(), false, "a generator has no supply square");
network.power.poles = [stake("pole-1", [33, 21], [34, 21])];
assert.equal(network.poleCovers(network.power.poles[0], [31, 21]), true);
assert.equal(network.workshopElectrified(), false, "one stake on the generator does not cover the workshop");
network.power.poles.push(stake("pole-2", [38, 26], [39, 26]));
assert.equal(network.kingDistance([33, 21], [38, 26]), 5);
assert.ok(Math.hypot(5, 5) > 7);
assert.equal(network.livePoles().length, 2, "king distance 5 links");
network.power.poles[1] = stake("pole-2", [33, 29], [34, 29]);
assert.equal(network.kingDistance([33, 21], [33, 29]), 8);
assert.equal(network.livePoles().length, 1, "king distance 8 does not link");
network.power.poles = [
  stake("pole-1", [33, 21], [34, 21]),
  stake("pole-2", [26, 18], [27, 18]),
  stake("pole-3", [19, 15], [20, 15]),
  stake("pole-4", [12, 12], [13, 12]),
];
assert.equal(network.workshopElectrified(), true, "linked stakes carry power onto the workshop");
network.power.generator.status = "supplying";
assert.equal(network.workshopElectrified(), false);

const colony = new Colony(configuration);
let grew = null;
let midBurn = null;
const started = Date.now();
while (colony.tick < 20000 && !colony.stored("Drive assemblies")) {
  colony.step();
  if (!grew && colony.farm?.crop === "growing") grew = colony.farm.readyTick - colony.farm.plantedTick;
  const burning = colony.workshopElectrified() && colony.power.burnWt > 0
    && colony.workers.some(worker => worker.job?.recipe === "drive" && worker.job.started && !worker.nextTile);
  if (!midBurn && burning) midBurn = colony.exportSave();
}
assert.ok(grew >= 10800 && grew <= 10800 + 180, `crop schedule shifted to ${grew}`);
assert.equal(colony.power.skipped, false);
assert.equal(colony.workshopElectrified(), true);
assert.ok(colony.power.burned >= 1);
assert.ok(colony.power.poles.length >= 1 && colony.power.poles.length <= 4);
assert.ok(colony.power.poles.every(pole => pole.tier === "short"));
assert.deepEqual(colony.power.generator.staged, { Alloy: 2, Boards: 2, Stone: 2 });
assert.ok(!colony.power.poles.some(pole => pole.staged.Alloy || pole.staged.Fittings));
const furnaceTiles = colony.footprintTiles(colony.industry.furnace.tile, 2, 2);
const farmTiles = colony.footprintTiles(colony.farm.tile, 2, 2);
let closest = Infinity;
for (const furnace of furnaceTiles) for (const farm of farmTiles) closest = Math.min(closest, colony.kingDistance(furnace, farm));
assert.ok(closest > 4, `furnace and farm are ${closest} king steps apart`);
for (const pole of colony.power.poles) {
  const coversFurnace = furnaceTiles.some(tile => colony.poleCovers(pole, tile));
  const coversFarm = farmTiles.some(tile => colony.poleCovers(pole, tile));
  assert.equal(coversFurnace && coversFarm, false);
}
assert.ok(midBurn, "the drive batch burned charcoal");
assert.ok(colony.tick < 16000, `drive stored at ${colony.tick}`);

const resumed = Colony.fromSave(midBurn);
const twin = Colony.fromSave(midBurn);
assert.equal(resumed.power.burnWt, JSON.parse(midBurn).power.burnWt);
assert.equal(resumed.exportSave(), midBurn);
resumed.step();
twin.step();
assert.equal(resumed.exportSave(), twin.exportSave());

const starved = Colony.fromSave(midBurn);
const operator = starved.workers.find(worker => worker.job?.recipe === "drive");
const readyBefore = starved.farm.readyTick;
const workBefore = operator.job.work;
starved.power.generator.fuel = 0;
starved.power.burnWt = 0;
starved.step();
assert.equal(operator.job.work, workBefore, "fuel exhaustion stops the workshop batch");
assert.equal(starved.farm.readyTick, readyBefore);
assert.equal(starved.power.reading.connection, "fuel-starved");
assert.equal(starved.power.reading.allocatedW, 0);

starved.power.burnWt = 20;
const held = operator.job.work;
starved.step();
assert.equal(operator.job.work, held);
assert.equal(starved.power.reading.allocatedW, 20);
assert.equal(starved.power.reading.connection, "underpowered");

starved.power.burnWt = 45;
const partial = operator.job.work;
starved.step();
assert.ok(operator.job.work > partial);
assert.equal(starved.power.reading.allocatedW, 45);
assert.equal(starved.power.burnWt, 0);

const idle = Colony.fromSave(midBurn);
idle.workers.forEach(worker => {
  if (worker.job?.recipe === "drive") worker.job = null;
});
idle.power.generator.fuel = 1;
idle.power.burnWt = 0;
idle.step();
assert.equal(idle.power.generator.fuel, 1);
assert.equal(idle.power.burnWt, 0);
assert.equal(idle.power.reading.demandW, 0);

const hauler = Colony.fromSave(midBurn);
const carrier = hauler.workers.find(worker => worker.job?.recipe !== "drive");
carrier.job = null;
carrier.nextTile = null;
carrier.tile = [...hauler.industry.charcoal.entrance];
carrier.x = carrier.tile[0] + 0.5;
carrier.y = carrier.tile[1] + 0.5;
for (const item of Object.keys(carrier.cargo)) if (item !== "Tools" && item !== "Rations") carrier.cargo[item] = 0;
hauler.industry.furnace.input = 3;
hauler.industry.furnace.fuel = 0;
hauler.workers.forEach(worker => {
  if (worker.job?.purpose === "industry-fuel") worker.job = null;
});
assert.equal(hauler.furnaceCharcoalReserve(), 2);
hauler.industry.furnace.input = 0;
assert.equal(hauler.furnaceCharcoalReserve(), 0);
hauler.industry.charcoal.output = Math.max(hauler.industry.charcoal.output, 1);
hauler.power.generator.fuel = 0;
assert.equal(hauler.choosePowerFuel(carrier), true);
assert.equal(carrier.job.purpose, "power-fuel");
assert.equal(carrier.job.machine, undefined);
const taken = carrier.job.count;
hauler.work(carrier, 1);
assert.equal(carrier.cargo.Charcoal, taken);
carrier.tile = [...hauler.power.generator.entrance];
carrier.x = carrier.tile[0] + 0.5;
carrier.y = carrier.tile[1] + 0.5;
hauler.work(carrier, 1);
assert.equal(hauler.power.generator.fuel, taken);
const runner = hauler.workers.find(worker => worker.job?.recipe === "drive");
const before = runner.job.work;
hauler.power.burnWt = 0;
hauler.step();
assert.ok(runner.job.work > before, "hand-hauled charcoal resumes the batch");
assert.equal(hauler.power.generator.fuel, taken - 1);
assert.equal(hauler.power.burnWt, 360000 - 60);
assert.equal(hauler.power.reading.connection, "burning");
assert.equal(hauler.power.reading.spareW, 40);
assert.equal(hauler.power.reading.warn, true);
assert.equal(Math.round(hauler.power.reading.joules), 5999);

const legacy = JSON.parse(new Colony(configuration).exportSave());
legacy.schemaVersion = 7;
delete legacy.power;
const migrated = Colony.fromSave(JSON.stringify(legacy));
assert.equal(migrated.power.generator, null);
assert.equal(migrated.power.poles.length, 0);
migrated.step();
assert.equal(JSON.parse(migrated.exportSave()).schemaVersion, 18);

const fixture = fs.readFileSync(path.join(__dirname, "fixtures", "frontier-m3a3-full.json"), "utf8");
assert.equal(JSON.parse(fixture).schemaVersion, 3);
assert.equal(Colony.fromSave(fixture).power.generator, null);

console.log(`Frontier power: drive stored at ${colony.tick}, ${colony.power.poles.length} stakes, burned ${colony.power.burned}, closest furnace/farm ${closest} king steps, ${Date.now() - started} ms.`);
