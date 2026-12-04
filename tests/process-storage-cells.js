"use strict";

// I1 Process ticket 9 `storage-cells` (frontier/storage-cells.js).
// - With `process: true`, Storage cells known and the leach standing, the crew builds a cell bench beside the generator: an
//   alloy plate and a unit of lye from the vat make one cell, four in all; then a battery bank from the cells, glass and stone.
// - The bank charges from spare watts while the generator holds fuel to spare, gives to a brownout, and a full bank asks
//   nothing of the generator.
// - Every cell, alloy plate and lye unit is counted through saves; forged saves are refused. A schema 25 process save
//   loads. Process off: nothing to build, no record.
// The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { BANK_CELLS, BANK_WT, BANK_WATTS, BANK_CHARGE_WATTS, CELL_LYE } = require("../frontier");
const GENERATOR_FUEL = 4;
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, process: true, crewPicks: false };
const teach = (colony, ...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};

const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day), "the kitchen cooks and the workshop has power");
teach(colony, "drainage", "water-works", "leaching");
assert.ok(runUntil(colony, run => run.leachLive() && run.waterReach(run.industry.leach), colony.tick + 8 * day), "the leach stands on the pipe");
assert.equal(colony.cellBenchWanted(), false, "no cell bench before Storage cells");
assert.match(colony.industryView("cell").waiting, /Needs Storage cells/);

// A process save from before this ticket (schema 25: no cells, no bench or bank slot, no record) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 25;
  delete legacy.industry.cell;
  delete legacy.industry.bank;
  delete legacy.cellBank;
  for (const entry of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) delete entry.Cells;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.cell, null);
  assert.equal(loaded.industry.bank, null);
  assert.deepEqual(loaded.cellBank, { charge: 0, charged: 0, drawn: 0 });
  roundTrip(loaded, "a schema 25 process save loads");
}

teach(colony, "radio-repair", "storage-cells");
assert.ok(runUntil(colony, run => run.cellBenchLive(), colony.tick + 8 * day), "the crew builds the cell bench beside the generator");
const bench = colony.industry.cell;
assert.ok(colony.kingDistance(bench.entrance, colony.power.generator.entrance) <= 5, "the bench stands beside the generator");
roundTrip(colony, "the cell bench round-trips");

// Cells: an alloy plate and lye in, a cell out, four in all; the furnace's alloy target covers their plates.
assert.ok(runUntil(colony, run => run.cellRunning(), colony.tick + 24 * day), "a cell batch goes on");
assert.equal(colony.fluids.used.cell, (bench.batches + 1) * CELL_LYE, "the running batch took its lye");
assert.ok(runUntil(colony, run => run.industry.cell.batches >= BANK_CELLS || run.bankLive(), colony.tick + 24 * day), "cells are made");
roundTrip(colony, "cells round-trip (cell, alloy and lye accounting)");

// The battery bank is built from the cells.
assert.ok(runUntil(colony, run => run.bankLive(), colony.tick + 16 * day), "the crew builds the battery bank");
const bank = colony.industry.bank;
assert.ok(colony.kingDistance(bank.entrance, colony.power.generator.entrance) <= 5, "the bank stands beside the generator");
assert.equal(bank.staged.Cells, BANK_CELLS, "the bank took its cells");
assert.ok(bench.batches <= BANK_CELLS, "no more cells than the bank needs");
assert.match(colony.industryView("bank").waiting, /Charge \d+%/);
roundTrip(colony, "the bank round-trips");

// Charging: spare watts burn charcoal into the bank, while the generator holds fuel to spare.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.cellBank = { charge: 0, charged: 0, drawn: 0 };
  probe.power.generator.fuel = GENERATOR_FUEL;
  probe.power.burnWt = 0;
  const burned = probe.power.burned;
  probe.settlePower();
  assert.equal(probe.power.reading.chargeW, BANK_CHARGE_WATTS, "a bank with room takes spare watts");
  assert.equal(probe.cellBank.charge, BANK_CHARGE_WATTS);
  assert.equal(probe.power.burned, burned + 1, "the generator burned a charcoal for it");
  // A generator with no fuel to spare does not burn for the bank.
  probe.cellBank = { charge: 0, charged: 0, drawn: 0 };
  probe.power.generator.fuel = 1;
  probe.power.burnWt = 0;
  probe.settlePower();
  assert.equal(probe.power.reading.chargeW, 0, "the last charcoal is kept for the load");
  // A full bank asks nothing: with no load the generator idles.
  probe.workshopBatchRunning = () => false;
  probe.cellBank = { charge: BANK_WT, charged: BANK_WT, drawn: 0 };
  probe.power.generator.fuel = GENERATOR_FUEL;
  probe.power.burnWt = 0;
  const idleBurned = probe.power.burned;
  probe.settlePower();
  assert.equal(probe.power.reading.chargeW, 0);
  assert.equal(probe.power.burned, idleBurned, "a full bank leaves the generator idle");
  assert.equal(probe.power.generator.fuel, GENERATOR_FUEL);
}

// A brownout: the generator is empty and the pump and workshop still run on the bank; without it they would starve.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.power.generator.fuel = 0;
  probe.power.burnWt = 0;
  probe.cellBank = { charge: BANK_WT, charged: BANK_WT, drawn: 0 };
  probe.pumpPowerDemand = () => 15;
  probe.workshopBatchRunning = () => true;
  const reading = probe.previewPower();
  assert.ok(reading.bankW > 0 && reading.bankW <= BANK_WATTS, "the bank gives to the shortfall");
  assert.notEqual(reading.connection, "fuel-starved");
  assert.equal(reading.pumpAllocatedW, 15, "the pump keeps running");
  probe.settlePower();
  assert.equal(probe.cellBank.charge, BANK_WT - probe.power.reading.bankW);
  assert.equal(probe.cellBank.drawn, probe.power.reading.bankW);
  const bare = Colony.fromSave(colony.exportSave());
  bare.power.generator.fuel = 0;
  bare.power.burnWt = 0;
  bare.industry.bank = null;
  bare.cellBank = { charge: 0, charged: 0, drawn: 0 };
  bare.pumpPowerDemand = () => 15;
  bare.workshopBatchRunning = () => true;
  assert.equal(bare.previewPower().connection, "fuel-starved", "no bank, no power");
}

// The bank pays for itself as the run goes on: it charges and gives, and the books stay balanced through a save.
assert.ok(runUntil(colony, run => run.cellBank.charged > 0, colony.tick + 8 * day), "the bank charges from spare watts");
assert.equal(colony.cellBank.charged - colony.cellBank.drawn, colony.cellBank.charge);
assert.ok(colony.cellBank.charge <= BANK_WT);
roundTrip(colony, "a charged bank round-trips");

// Forged saves.
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "storage-cells"); }), /industry site|cell sites/, "no bench without Storage cells");
assert.throws(forge(colony, save => { save.industry.cell.output++; }), /cell accounting/, "every cell was made");
assert.throws(forge(colony, save => { save.industry.bank.staged.Cells--; }), /bill|accounting/, "the bank took its cells");
assert.throws(forge(colony, save => { save.cellBank.charge++; }), /cell bank record/, "charge is what went in less what came out");
assert.throws(forge(colony, save => { save.cellBank.charged += BANK_WT; save.cellBank.charge += BANK_WT; }), /cell bank record/, "the bank holds only its capacity");
assert.throws(forge(colony, save => { save.industry.cell.input++; }), /accounting/, "alloy in the bench was made");
console.log(`storage cells: bench ${bench.tile}, bank ${bank.tile}, ${bench.batches} cells, charge ${colony.cellBank.charge} of ${BANK_WT}`);

// Process off: nothing to build, no record.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  runUntil(off, () => false, 600);
  const save = JSON.parse(off.exportSave());
  assert.equal(save.industry.cell, null);
  assert.equal(save.industry.bank, null);
  assert.equal(save.cellBank, undefined);
  assert.equal(off.cellsOn(), false);
  assert.equal(off.cellAlloyShort(), 0);
  assert.equal(off.bankGlass(), 0);
}
console.log("process-storage-cells ok");
