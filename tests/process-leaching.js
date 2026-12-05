"use strict";

// I1 Process ticket 7 `leaching` (frontier/leaching.js).
// - With `process: true` and Leaching known the crew builds an ash pan beside the generator; the generator's burn
//   leaves ash in it, a worker empties it into storage (up to its stock), and a leach near the water tank (a spur
//   reaches it) makes grit into its bin and lye into its vat from ash and water.
// - The kiln takes grit while it owes bricks; a grit batch takes 2 clay, not 3. Every ash, grit, lye and water unit is
//   counted through saves (running batch too); forged saves are refused. A schema 23 process save loads.
// - A full lye vat stops the leach and says why. Process off: nothing to build, saves unchanged.
// The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { ASH_PER_CHARCOAL, ASH_PAN, ASH_REACH, LEACH_ASH, LEACH_WATER, LEACH_GRIT, LEACH_LYE, LYE_CAPACITY, GRIT_BRICK_CLAY, PROCESS_STOCK } = require("../frontier");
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
teach(colony, "drainage", "water-works");
assert.ok(runUntil(colony, run => run.pipeLaid(), colony.tick + 5 * day), "the water pipe is laid");
assert.equal(colony.ashPanWanted(), false, "no ash pan before Leaching");
assert.match(colony.industryView("ash").waiting, /Needs Leaching/);

// A process save from before this ticket (schema 23: no ash or grit, no pan or leach slot, no leaching record) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 23;
  delete legacy.industry.ash;
  delete legacy.industry.leach;
  delete legacy.leaching;
  for (const entry of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) { delete entry.Ash; delete entry.Grit; }
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.ash, null);
  assert.deepEqual(loaded.leaching, { kilnGrit: 0, gritFired: 0, gritTipped: 0 });
  roundTrip(loaded, "a schema 23 process save loads");
}

teach(colony, "leaching");
assert.ok(runUntil(colony, run => run.ashPanLive() && run.leachLive(), colony.tick + 6 * day), "the crew builds the ash pan and the leach");
const { ash: pan, leach } = colony.industry;
assert.ok(colony.kingDistance(pan.entrance, colony.power.generator.entrance) <= ASH_REACH, "the pan stands beside the generator");
assert.ok(runUntil(colony, run => run.waterReach(run.industry.leach), colony.tick + day), "a spur of the pipe reaches the leach");
roundTrip(colony, "ash pan and leach round-trip");

// The generator's burn fills the pan: ASH_PER_CHARCOAL ash for each charcoal.
const burned = colony.power.burned;
assert.ok(runUntil(colony, run => run.industry.ash.batches >= 2, colony.tick + 4 * day), "the pan catches ash");
assert.ok(pan.batches <= (colony.power.burned - burned) * ASH_PER_CHARCOAL, "ash follows the burn");
assert.match(colony.ashPanStatus(), /ash/);

// The leach runs: ash and water in, grit into its bin and lye into the vat.
assert.ok(runUntil(colony, run => run.leachRunning(), colony.tick + 6 * day), "a leach batch goes on");
assert.equal(colony.fluids.used.leach, (leach.batches + 1) * LEACH_WATER, "the running batch took its water");
roundTrip(colony, "a running leach batch round-trips");
assert.ok(runUntil(colony, run => run.industry.leach.batches >= 2, colony.tick + 6 * day), "the leach makes batches");
assert.equal(colony.fluids.made.Lye, leach.batches * LEACH_LYE, "one lye a batch");
assert.equal(colony.fluidHeld("Lye"), colony.fluids.made.Lye, "lye stays in the vat (nothing uses it yet)");
assert.ok(colony.stored("Ash") <= PROCESS_STOCK.Ash && colony.stored("Grit") <= PROCESS_STOCK.Grit, "ash and grit never clog the piles");
roundTrip(colony, "leach batches round-trip (ash, grit, lye and water accounting)");

// The kiln takes grit while it owes bricks: a grit batch takes GRIT_BRICK_CLAY clay.
{
  const probe = Colony.fromSave(colony.exportSave());
  const kiln = probe.industry.kiln;
  assert.equal(kiln?.status, "commissioned", "the kiln stands");
  const before = { batches: kiln.batches, fired: probe.leaching.gritFired };
  probe.kilnBatchTarget = () => kiln.batches + 4;
  assert.ok(runUntil(probe, run => run.leaching.gritFired > before.fired, probe.tick + 6 * day), "a kiln batch fires grit bricks");
  assert.equal(probe.industryBatchNeed("kiln"), probe.leaching.kilnGrit > 0 ? GRIT_BRICK_CLAY : 3);
  delete probe.kilnBatchTarget;
  roundTrip(probe, "grit bricks round-trip (clay and grit accounting)");
  console.log(`kiln: ${probe.leaching.gritFired} grit batches, ${probe.industry.kiln.batches - before.batches} batches`);
}

// Forged saves.
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "leaching"); }), /industry site/, "no pan without Leaching");
assert.throws(forge(colony, save => { save.industry.ash.batches++; }), /leaching accounting/, "every ash caught is somewhere");
assert.throws(forge(colony, save => { save.industry.ash.batches = save.power.burned * ASH_PER_CHARCOAL + 1; }), /leaching sites/, "ash comes only from the burn");
assert.throws(forge(colony, save => { save.fluids.made.Lye++; save.fluids.held.Lye++; }), /leaching/, "lye comes only from leach batches");
assert.throws(forge(colony, save => { save.leaching.kilnGrit++; }), /leaching/, "grit in the kiln was made");
console.log(`leaching: pan ${pan.tile} by generator ${colony.power.generator.tile}, leach ${leach.tile}, ${pan.batches} ash, ${leach.batches} batches, lye ${colony.fluidHeld("Lye")}, grit stored ${colony.stored("Grit")}`);

// A full lye vat stops the leach; it says so.
{
  const full = Colony.fromSave(colony.exportSave());
  full.fluids.made.Lye += LYE_CAPACITY - full.fluidHeld("Lye");
  full.fluids.held.Lye = LYE_CAPACITY;
  full.industry.leach.batches = full.fluids.made.Lye / LEACH_LYE;
  assert.equal(full.leachCarries(), false);
  assert.equal(full.leachReady(), false);
  assert.equal(full.leachBatchTarget(), full.industry.leach.batches + Number(full.leachRunning()), "a stopped leach takes no ash");
  if (!full.leachRunning()) assert.match(full.leachStatus(), /lye vat is full/);
}

// A full pan catches nothing more.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.industry.ash.output = ASH_PAN;
  const caught = probe.industry.ash.batches;
  probe.catchAsh(3);
  assert.equal(probe.industry.ash.output, ASH_PAN);
  assert.equal(probe.industry.ash.batches, caught);
  assert.match(probe.ashPanStatus(), /Full/);
}

// I1 ticket 11: a grit bin nothing takes stops the leach (and its lye); the crew tips it on the spoil heap and says so.
{
  const probe = Colony.fromSave(colony.exportSave());
  const storeCount = probe.processStoreCount.bind(probe);
  probe.processStoreCount = kind => kind === "leach" ? 0 : storeCount(kind);
  probe.kilnBatchTarget = () => probe.industry.kiln?.batches ?? 0;
  assert.ok(runUntil(probe, run => run.gritBlocked(), probe.tick + 10 * day), "the grit bin fills and stops the leach");
  assert.match(probe.leachStatus(), /nothing takes grit/);
  const held = probe.industry.leach.output;
  assert.ok(runUntil(probe, run => run.leaching.gritTipped > 0, probe.tick + day), "the crew tips the grit");
  assert.equal(probe.leaching.gritTipped, held);
  assert.ok(probe.events.some(event => event.type === "grit-tipped") && probe.messages.some(({ message }) => /spoil heap/.test(message)), "a worker says so");
  delete probe.processStoreCount;
  delete probe.kilnBatchTarget;
  roundTrip(probe, "tipped grit is counted");
  assert.throws(forge(probe, save => { save.leaching.gritTipped++; }), /leaching/, "grit tipped was made");
}

// Process off: nothing to build, no leaching record.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  runUntil(off, () => false, 600);
  const save = JSON.parse(off.exportSave());
  assert.equal(save.industry.ash, null);
  assert.equal(save.leaching, undefined);
  assert.equal(off.leachingOn(), false);
  assert.equal(off.industryBatchNeed("kiln"), 3);
}
console.log("process-leaching ok");
