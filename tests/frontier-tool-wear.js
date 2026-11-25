"use strict";

// Pressure ticket 2: tool wear. Tools wear with every tool job, but a set only gives out after the
// drive is stored. A worker without Tools cannot cut wood or work ore until they fit a stored kit,
// and the bench, furnace and pit make the replacement. One set gives out at a time, the last set
// in camp holds, and when no kit can be made the worker patches the old set.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const uses = 3; // TOOL_WEAR_USES
const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };
const toolless = colony => colony.workers.filter(worker => !worker.cargo.Tools);
const ToolJobs = ["process", "craft", "fabricate"];

const colony = new Colony(configuration);
let driveTick = null;
let firstWorn = null;
let firstFitted = null;
let midSave = null;
const plannedFurnace = () => colony.plannedBatchTarget("furnace");
while (colony.tick < 40000) {
  const before = new Map(colony.workers.map(worker => [worker.name, worker.job]));
  colony.step();
  if (driveTick === null && colony.continuity.startedTick !== null) driveTick = colony.tick;
  // Nothing gives out before the drive, and wear never runs past the limit.
  if (driveTick === null) assert.equal(toolless(colony).length, 0, `tools lost before the drive at ${colony.tick}`);
  for (const worker of colony.workers) {
    assert.ok((worker.toolWear ?? 0) <= uses, `${worker.name} wear ${worker.toolWear}`);
    // A worker without Tools never starts cutting wood, working ore, or running a station.
    const job = worker.job;
    if (!worker.cargo.Tools && job && job !== before.get(worker.name)) {
      assert.ok(!(job.stage === "gather" && ["Wood", "Ore"].includes(job.item)), `${worker.name} gathers ${job.item} without tools`);
      assert.ok(!ToolJobs.includes(job.stage), `${worker.name} starts ${job.stage} without tools`);
    }
  }
  // One set at a time, and the last set in camp holds.
  assert.ok(toolless(colony).length <= 1, `${toolless(colony).length} workers without tools at ${colony.tick}`);
  if (firstWorn === null && colony.fabrication.toolsWorn) firstWorn = colony.tick;
  if (!midSave && colony.kitShortfall() > 0 && colony.tick > (firstWorn ?? Infinity) + 500) midSave = colony.exportSave();
  if (firstFitted === null && colony.fabrication.kitsUsed) firstFitted = colony.tick;
  if (colony.tick % 500 === 0) {
    const worn = colony.fabrication.toolsWorn ?? 0;
    assert.equal(toolless(colony).length, worn - (colony.fabrication.kitsUsed ?? 0) - (colony.fabrication.toolsPatched ?? 0));
  }
}
assert.ok(driveTick !== null && firstWorn !== null && firstWorn >= driveTick, `drive ${driveTick}, first worn ${firstWorn}`);
assert.ok(firstFitted !== null, "a worn set was never replaced");
assert.ok(colony.fabrication.batches.replacement >= 2, `only ${colony.fabrication.batches.replacement} kits made`);
assert.ok(colony.industry.furnace.batches > plannedFurnace(), "kits never added a furnace batch");
console.log(`Tool wear: drive at ${driveTick}, first set worn at ${firstWorn}, first kit fitted at ${firstFitted}; `
  + `by tick ${colony.tick}, ${colony.fabrication.toolsWorn} sets worn, ${colony.fabrication.kitsUsed} kits fitted, `
  + `${colony.industry.furnace.batches} furnace batches (planned ${plannedFurnace()}).`);

// A save taken while a kit is owed reloads and replays to the same state.
assert.ok(midSave, "never saved while a kit was owed");
const replayA = Colony.fromSave(midSave);
assert.equal(replayA.exportSave(), midSave);
const replayB = Colony.fromSave(midSave);
for (let tick = 0; tick < 5000; tick++) {
  replayA.step();
  replayB.step();
}
assert.equal(replayA.exportSave(), replayB.exportSave());
assert.equal(Colony.fromSave(replayA.exportSave()).exportSave(), replayA.exportSave());

// Older saves without the wear fields are covered by the fixture loads in m3a2, m3a4 and frontier-power.

// A save that claims a worker lost Tools without any worn set is rejected.
const forged = JSON.parse(Colony.fromSave(midSave).exportSave());
forged.workers.find(worker => worker.cargo.Tools === 1).cargo.Tools = 0;
assert.throws(() => Colony.fromSave(JSON.stringify(forged)), /tool accounting|worker or carry capacity/);

// No kit can be made: with every wood and ore deposit emptied, a worn set holds instead of giving out,
// and a worker already without Tools patches the old set.
const dry = Colony.fromSave(midSave);
for (const node of dry.nodes) if (["Wood", "Ore"].includes(node.item)) node.remaining = 0;
const worn = toolless(dry)[0];
assert.ok(worn, "the saved state has a worker waiting for a kit");
if (!dry.kitsInCamp() && !dry.kitsMakeable(1)) {
  worn.job = null;
  assert.equal(dry.patchTools(worn), true);
  assert.equal(worn.cargo.Tools, 1);
  assert.equal(worn.toolWear, uses - 1);
}
const holder = dry.workers.find(worker => worker.cargo.Tools && worker !== worn);
holder.toolWear = uses;
holder.job = null;
dry.breakWornTools(holder);
assert.equal(holder.cargo.Tools, 1, "a worn set holds while no replacement can be made");

// The run up to the drive is unchanged: the fixed v1 map never wears out a set before the drive either.
const fixed = new Colony({ scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 });
while (fixed.tick < 12000 && fixed.continuity.startedTick === null) {
  fixed.step();
  assert.equal(toolless(fixed).length, 0);
}
console.log("Tool wear passed: no loss before the drive, one set at a time, no tool work without tools, kits replace worn sets, "
  + "save replay, forged saves rejected, and the dry-deposit hold and patch.");
