"use strict";

const assert = require("node:assert/strict");
const countSlots = inventory => Object.values(inventory).reduce((sum, count) => sum + count, 0);
const Colony = require("../simulation");
const { FRONTIER_POWER, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };

assert.equal(FRONTIER_POWER.legWatts, 20);
assert.equal(FRONTIER_POWER.legMinimumWatts, 10);
assert.equal(FRONTIER_POWER.beltTicks, 60);
assert.equal(FRONTIER_POWER.inserterTicks, 30);
assert.deepEqual(FRONTIER_POWER.legCost, { Fittings: 2 });
assert.equal(FRONTIER_POWER.beltFittings, 1);
assert.equal(FRONTIER_POWER.inserterFittings, 1);

const colony = new Colony(configuration);
while (colony.tick < 80000 && colony.logistics.leg?.status !== "commissioned") colony.step();
const leg = colony.logistics.leg;
assert.equal(leg.status, "commissioned");
assert.equal(colony.logistics.skipped, false);
assert.equal(colony.stored("Drive assemblies"), 1);
assert.ok(colony.tick < 70000, `fuel belt commissioned at ${colony.tick}`);
assert.deepEqual(leg.staged, { Fittings: 2 });
assert.equal(colony.workshop.staged.Fittings, 4);
assert.equal(colony.fabrication.batches.drive, 1);
assert.ok(colony.legInsideSupply(), "the belt sits inside a live stake square");
assert.ok(leg.tiles.every(tile => colony.walkable(tile) && colony.route(tile, colony.project.entrance)));
assert.equal(colony.power.poles.length, 1);
const live = colony.livePoles();
assert.ok([leg.tile, ...leg.tiles].every(tile => live.some(pole => colony.poleCovers(pole, tile))));

const saved = colony.exportSave();
assert.equal(Colony.fromSave(saved).exportSave(), saved);

const moving = Colony.fromSave(saved);
const pit = moving.industry.charcoal;
const generator = moving.power.generator;
assert.ok(generator.fuel >= 1, "the generator is holding a charcoal the belt can carry");
// Move generator charcoal back to the pit: one for the belt, plus any the furnace has reserved (since
// tool wear the furnace can be waiting on fuel for a kit's alloy at this point).
const lift = Math.min(generator.fuel, 1 + moving.furnaceCharcoalReserve(), 4 - pit.output);
generator.fuel -= lift;
pit.output += lift;
const before = pit.output;
let guard = 0;
while (guard < 400 && moving.legCharcoal() === 0) {
  moving.step();
  guard++;
}
assert.ok(moving.legCharcoal() > 0 || moving.power.generator.fuel > generator.fuel, "powered belt moved charcoal");
assert.notEqual(moving.logistics.leg.inserter.state, "unpowered");
const carried = moving.exportSave();
const reloaded = Colony.fromSave(carried);
assert.equal(reloaded.exportSave(), carried);
assert.equal(reloaded.legCharcoal(), moving.legCharcoal());
assert.deepEqual(reloaded.logistics.leg.belt, moving.logistics.leg.belt);
assert.equal(reloaded.logistics.leg.inserter.cargo, moving.logistics.leg.inserter.cargo);

const blocked = Colony.fromSave(carried);
const blockedLeg = blocked.logistics.leg;
const slot = blockedLeg.belt.findIndex(Boolean);
const hold = slot >= 0 ? slot : 0;
if (!blockedLeg.belt[hold] && blockedLeg.inserter.cargo) {
  blockedLeg.belt[hold] = blockedLeg.inserter.cargo;
  blockedLeg.inserter.cargo = null;
}
assert.ok(blockedLeg.belt.some(Boolean) || blockedLeg.inserter.cargo);
blocked.power.generator.fuel = FRONTIER_POWER.fuelBuffer;
blocked.power.burnWt = 360000;
const stuck = blockedLeg.belt.map(item => item);
const arm = blockedLeg.inserter.cargo;
let blockedState = false;
for (let tick = 0; tick < 120; tick++) {
  blocked.step();
  if (blocked.logistics.leg.inserter.state === "blocked" || blocked.logistics.leg.belt.some(Boolean)) blockedState = true;
}
assert.equal(blockedState, true);
assert.ok(blocked.logistics.leg.belt.some(Boolean), "a full generator leaves the charcoal on the belt");
assert.equal(blocked.power.generator.fuel, FRONTIER_POWER.fuelBuffer);

const resumed = Colony.fromSave(carried);
// Make room in the generator for the belt's load. The charcoal taken out counts as burned, so the
// save still balances when the generator happens to be holding fuel at this point.
const making = Math.min(resumed.power.generator.fuel, resumed.legCharcoal());
resumed.power.generator.fuel -= making;
resumed.power.burned += making;
const returned = resumed.recoverLegHold();
assert.ok(returned >= 1);
assert.equal(resumed.legCharcoal(), 0);
assert.ok(resumed.industry.charcoal.output >= 1);
const recovered = resumed.exportSave();
assert.equal(Colony.fromSave(recovered).exportSave(), recovered);

const quiet = Colony.fromSave(carried);
const quietLeg = quiet.logistics.leg;
if (!quietLeg.belt.some(Boolean) && quietLeg.inserter.cargo) {
  quietLeg.belt[0] = quietLeg.inserter.cargo;
  quietLeg.inserter.cargo = null;
  quietLeg.inserter.state = "idle";
}
const frozen = quietLeg.belt.slice();
quiet.power.burnWt = 0;
quiet.power.generator.fuel = 0;
quiet.step();
assert.equal(quiet.logistics.leg.inserter.state, "unpowered");
assert.deepEqual(quiet.logistics.leg.belt, frozen);
// Since tool wear the crew is often busy after the drive, so free up the least-loaded worker if nobody is idle.
const hauler = quiet.workers.find(worker => !worker.job)
  ?? quiet.workers.slice().sort((a, b) => countSlots(a.cargo) - countSlots(b.cargo))[0];
hauler.job = null;
hauler.nextTile = null;
quiet.industry.furnace.input = 0;
quiet.industry.furnace.fuel = 0;
// A running furnace batch keeps its charcoal reserve in the pit, so leave one more than that.
quiet.industry.charcoal.output = Math.max(quiet.industry.charcoal.output, 1 + quiet.furnaceCharcoalReserve());
assert.equal(quiet.choosePowerFuel(hauler), true);
assert.equal(hauler.job.purpose, "power-fuel");

console.log(`Frontier fuel belt: commissioned at ${colony.tick}, ${leg.tiles.length} rollers, inserter ${leg.tile.join(",")}, ${guard} ticks to first cargo.`);
