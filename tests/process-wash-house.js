"use strict";

// I1 Process ticket 8 `wash-house` (frontier/wash-house.js).
// - With `process: true`, Wash house known and the leach standing, the crew builds a wash house near the water tank (a
//   spur reaches it). Its operator boils lamp oil and lye from the vat into soap, kept on its shelf; the press presses
//   the oil it takes.
// - A worker starting a rest break washes there: soap and water are used, morale lifts and the ledger says so.
// - Every soap, lye, water and lamp oil unit is counted through saves (running batch too); forged saves are refused. A
//   schema 24 process save loads. Process off: nothing to build, no record.
// The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { SOAP_OIL, SOAP_LYE, SOAP_BATCH, WASH_SOAP, WASH_WATER, WASH_LIFT } = require("../frontier");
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
assert.equal(colony.washHouseWanted(), false, "no wash house before Wash house");
assert.match(colony.industryView("wash").waiting, /Needs Wash house/);

// A process save from before this ticket (schema 24: no soap, no wash house slot, no record) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 24;
  delete legacy.industry.wash;
  delete legacy.washHouse;
  for (const entry of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) delete entry.Soap;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.wash, null);
  assert.deepEqual(loaded.washHouse, { washes: 0, fresh: {} });
  roundTrip(loaded, "a schema 24 process save loads");
}

teach(colony, "wash-house");
assert.ok(runUntil(colony, run => run.washLive(), colony.tick + 6 * day), "the crew builds the wash house");
const wash = colony.industry.wash;
assert.ok(runUntil(colony, run => run.waterReach(run.industry.wash), colony.tick + day), "a spur of the pipe reaches the wash house");
roundTrip(colony, "the wash house round-trips");

// Soap: lamp oil and lye in, soap on the shelf.
assert.ok(runUntil(colony, run => run.soapRunning(), colony.tick + 16 * day), "a soap batch goes on (once the press and the leach have run)");
assert.equal(colony.fluids.used.soap, (wash.batches + 1) * SOAP_LYE, "the running batch took its lye");
assert.ok(runUntil(colony, run => run.industry.wash.batches >= 1, colony.tick + 2 * day), "soap is boiled");
assert.ok(wash.output + colony.washHouse.washes === wash.batches * SOAP_BATCH, "every bar is on the shelf or used");
assert.ok(wash.output <= WASH_SOAP, "the shelf holds at most its soap");
assert.match(colony.washStatus(), /Soap/);

// Washing: a worker starting a break washes when soap and water wait.
assert.ok(runUntil(colony, run => run.washHouse.washes >= 1, colony.tick + 4 * day), "someone washes after a shift");
const name = Object.keys(colony.washHouse.fresh)[0];
const washer = colony.workers.find(worker => worker.name === name);
assert.ok(colony.moraleReasons(washer, colony.moraleRecords()[colony.workers.indexOf(washer)]).some(reason => reason.id === "wash"), "the ledger says they washed");
assert.equal(colony.fluids.used.wash, colony.washHouse.washes * WASH_WATER, "a wash takes its water");
assert.deepEqual(colony.eveningSpot(), wash.entrance, "the crew meets at the wash house after dark");
roundTrip(colony, "soap and washes round-trip (soap, lye, water and lamp oil accounting)");

// A direct wash: soap and water used, morale lifted.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.industry.wash.output = 0;
  const worker = probe.workers.find(entry => !entry.job) ?? probe.workers[0];
  const record = probe.moraleRecords()[probe.workers.indexOf(worker)];
  assert.equal(probe.washAfterShift(worker, record), false, "no soap, no wash");
  probe.industry.wash.output = 1;
  record.score = 50;
  const water = probe.fluidHeld("Water");
  if (water >= WASH_WATER && probe.route(worker.nextTile || worker.tile, probe.industry.wash.entrance) !== null) {
    assert.equal(probe.washAfterShift(worker, record), true);
    assert.equal(record.score, 50 + WASH_LIFT);
    assert.equal(probe.industry.wash.output, 0);
    assert.equal(probe.fluidHeld("Water"), water - WASH_WATER);
  }
}

// Forged saves.
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "wash-house"); }), /industry site|wash house/, "no wash house without Wash house");
assert.throws(forge(colony, save => { save.industry.wash.output++; }), /wash house accounting/, "every bar was boiled");
assert.throws(forge(colony, save => { save.washHouse.washes++; }), /wash house/, "every wash used a bar");
assert.throws(forge(colony, save => { save.washHouse.fresh.Nobody = 0; }), /wash house record/, "washes name the crew");
assert.throws(forge(colony, save => { save.industry.wash.input += SOAP_OIL; }), /accounting/, "oil in the wash house was pressed");
console.log(`wash house: ${wash.tile} by tank ${colony.industry.tank.tile}, ${wash.batches} soap batches, shelf ${wash.output}, ${colony.washHouse.washes} washes`);

// Process off: nothing to build, no record.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  runUntil(off, () => false, 600);
  const save = JSON.parse(off.exportSave());
  assert.equal(save.industry.wash, null);
  assert.equal(save.washHouse, undefined);
  assert.equal(off.washOn(), false);
  assert.equal(off.washOil(), 0);
}
console.log("process-wash-house ok");
