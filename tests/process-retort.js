"use strict";

// I1 Process ticket 4 `retort` (frontier/retort.js).
// - With `process: true`, Wood distilling known and the water pipe laid, the crew builds a retort beside the charcoal
//   pit and a tar tank touching it; a spur of the water pipe reaches the retort.
// - A retort batch takes 4 wood and 1 water and gives 3 charcoal into the pit's bin and 1 tar into the tank; while it
//   carries, the pit takes no batch. Every unit is counted through saves (running batch too); forged saves are refused.
// - A full tar tank stops the retort and the pit burns again. A schema 21 process save loads with empty slots.
// The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { RETORT_WATER, RETORT_CHARCOAL, RETORT_TAR, RETORT_REACH, TAR_CAPACITY } = require("../frontier");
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
teach(colony, "drainage", "water-works", "coppicing");
assert.ok(runUntil(colony, run => run.pipeLaid(), colony.tick + 5 * day), "the water pipe is laid");
assert.equal(colony.retortWanted(), false, "no retort before Wood distilling");
assert.match(colony.industryView("retort").waiting, /Wood distilling/);

// A process save from before this ticket (schema 21, no retort or tar tank slot) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 21;
  delete legacy.industry.retort;
  delete legacy.industry.tar;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.retort, null);
  assert.equal(loaded.industry.tar, null);
  roundTrip(loaded, "a schema 21 process save loads");
}

teach(colony, "wood-distilling");
assert.ok(runUntil(colony, run => run.retortLive() && run.tarTankLive(), colony.tick + 5 * day), "the crew builds the retort and its tar tank");
const { retort, tar, charcoal: pit } = colony.industry;
assert.ok(colony.kingDistance(retort.entrance, pit.entrance) <= RETORT_REACH, "the retort stands beside the pit");
assert.ok(colony.siteTiles(tar).some(tile => colony.siteTiles(retort).some(point => colony.kingDistance(tile, point) === 1)), "the tar tank touches the retort");
assert.ok(runUntil(colony, run => run.waterReach(run.industry.retort), colony.tick + day), "a spur of the pipe reaches the retort");
roundTrip(colony, "retort and tar tank round-trip");

// It runs: wood and water in, charcoal into the pit's bin and tar into the tank; the pit waits meanwhile.
assert.ok(runUntil(colony, run => run.retortRunning(), colony.tick + 3 * day), "a retort batch goes on");
const pitBatches = pit.batches;
assert.equal(colony.pitHeld(), true, "the pit waits while the retort runs");
assert.equal(colony.fluids.used.retort, (retort.batches + 1) * RETORT_WATER, "the running batch took its water");
roundTrip(colony, "a running retort batch round-trips");
assert.ok(runUntil(colony, run => run.industry.retort.batches >= 2, colony.tick + 4 * day), "the retort makes batches");
assert.equal(colony.fluids.made.Tar, retort.batches * RETORT_TAR, "one tar a batch");
assert.equal(colony.fluidHeld("Tar"), colony.fluids.made.Tar);
assert.equal(pit.batches, pitBatches, "the pit took no batch while the retort carried");
assert.ok(colony.retortCover() >= Math.floor(2 * RETORT_CHARCOAL / 2), "the retort's charcoal stands in for pit batches");
assert.match(colony.tarTankStatus(), new RegExp(`Holds ${colony.fluidHeld("Tar")} of ${TAR_CAPACITY} tar`));
roundTrip(colony, "retort batches round-trip (charcoal, wood and water accounting)");

// A pit operator on the way holds the retort (its job starts without asking), so the two never run at once.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.industry.charcoal.output = 0;
  const worker = probe.workers.find(w => !probe.retortRunning() || w !== probe.industryOperator("retort"));
  worker.job = { stage: "process", purpose: "industry", machine: "charcoal", started: false, work: 0 };
  assert.equal(probe.retortReady(), false, "an assigned pit operator reserves the bin");
}

// Forged saves.
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "wood-distilling"); }), /industry site/, "no retort without Wood distilling");
assert.throws(forge(colony, save => { save.industry.retort.output = 1; }), /industry site/, "the retort keeps no charcoal of its own");
assert.throws(forge(colony, save => { save.fluids.made.Tar++; save.fluids.held.Tar++; }), /retort/, "tar comes only from retort batches");
assert.throws(forge(colony, save => {
  save.industry.retort.batches++;
  for (const key of ["made", "held"]) save.fluids[key].Tar++;
  save.fluids.used.retort++;
  save.fluids.made.Water++;
}), /accounting/, "a retort batch spent its wood and made its charcoal");
console.log(`retort: ${retort.tile} beside pit ${pit.tile}, tar tank ${tar.tile}, ${retort.batches} batches, tar ${colony.fluidHeld("Tar")}, pipe ${colony.fluids.pipes.length} tiles`);

// A full tar tank stops the retort; it says so and the pit burns again.
{
  const full = Colony.fromSave(colony.exportSave());
  full.fluids.made.Tar = full.fluids.held.Tar = TAR_CAPACITY - RETORT_TAR;
  assert.ok(runUntil(full, run => run.events.some(event => event.type === "tar-full"), full.tick + 4 * day), "the last batch fills the tank");
  assert.equal(full.fluidHeld("Tar"), TAR_CAPACITY);
  assert.equal(full.retortCarries(), false);
  assert.equal(full.retortBatchTarget(), full.industry.retort.batches, "a stopped retort takes no wood");
  assert.match(full.retortStatus(), /tar tank is full/);
  assert.equal(full.pitHeld(), false, "the pit is free to burn");
  assert.doesNotMatch(full.industryView("charcoal").waiting, /retort/);
}

// Process off: nothing to build.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  runUntil(off, () => false, 600);
  assert.equal(JSON.parse(off.exportSave()).industry.retort, null);
  assert.equal(off.retortOn(), false);
  assert.equal(off.pitHeld(), false);
}
console.log("process-retort ok");
