"use strict";

// Pressure step, ticket 1: the read-only resource pressure ledger. Wood, ore and power each
// report what the colony owes its known targets, what covers it, and what is left in reach.
// Reading it leaves ticks and saves unchanged. The post-drive check below records what tool wear
// (pressure ticket 2) changed: before it, nothing owed ore after the drive and nothing drew power.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { PRESSURE_STATES, FRONTIER_POWER, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

// Since the pressure goal (pressure ticket 3), kit making uses up the ore in reach on the default
// seed-197 map before the fuel line's late stages run, so this suite plays a map with twice the ore.
const richOre = { ...FRONTIER_PATCH_DEFAULTS, Ore: { ...FRONTIER_PATCH_DEFAULTS.Ore, richness: 200 } };
const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: richOre };
const ids = ["wood", "ore", "power"];
const byId = colony => Object.fromEntries(colony.pressureLedger().map(row => [row.id, row]));

// A fresh colony owes nothing and has no generator.
const colony = new Colony(configuration);
const fresh = colony.pressureLedger();
assert.deepEqual(fresh.map(row => row.id), ids);
for (const row of fresh) assert.equal(row.stateLabel, PRESSURE_STATES[row.state]);
assert.equal(byId(colony).wood.state, "none");
assert.equal(byId(colony).ore.state, "none");
assert.equal(byId(colony).power.state, "absent");
assert.ok(byId(colony).wood.inReach > 0 && byId(colony).ore.inReach > 0);

// Every row's state must follow from its own numbers, and the ore owed must match the furnace target.
function checkRow(row) {
  assert.equal(row.stateLabel, PRESSURE_STATES[row.state], `${row.id} state ${row.state}`);
  if (row.id === "power") {
    if (row.state === "absent") return;
    if (row.loadW <= 0) return assert.equal(row.state, "no-load");
    assert.equal(row.coverDays, row.joules / (row.loadW * colony.dayTicks()));
    assert.equal(row.state, row.coverDays < 1 ? "short" : "covered");
    return;
  }
  assert.equal(row.demand, row.owed.reduce((sum, entry) => sum + entry.count, 0));
  assert.ok(row.owed.every(entry => entry.count >= 0));
  const expected = row.demand <= 0 ? "none" : row.onHand >= row.demand ? "covered"
    : row.onHand + row.inReach >= row.demand ? "gathering" : "dry";
  assert.equal(row.state, expected, `${row.id} at tick ${colony.tick}: ${row.detail}`);
}

const seen = new Set();
const postDrive = { ticks: 0, oreOwed: 0, powerLoad: 0 };
let oreSave = null;
let loadSave = null;
let driveTick = null;
while (colony.tick < 64000) {
  colony.step();
  if (colony.tick % 10) continue;
  const rows = byId(colony);
  for (const row of Object.values(rows)) {
    checkRow(row);
    seen.add(`${row.id}:${row.state}`);
  }
  const furnace = colony.industry.furnace;
  if (furnace?.status === "commissioned") {
    // A started batch already took its ore, so it is not owed again.
    const running = Number(colony.industryOperator("furnace")?.job.started === true);
    const owed = Math.max(0, Math.max(0, colony.industryBatchTarget("furnace") - furnace.batches - running) * 3 - furnace.input);
    assert.equal(rows.ore.demand, Math.max(0, owed));
  }
  if (!oreSave && rows.ore.demand > rows.ore.onHand) oreSave = colony.exportSave();
  if (!loadSave && rows.power.loadW > 0 && colony.tick > 58000) loadSave = colony.exportSave();
  if (driveTick === null && colony.stored("Drive assemblies")) driveTick = colony.tick;
  // Baseline of the gap: a sim day after the drive until the fuel line comes online.
  if (driveTick !== null && colony.tick > driveTick + 9060 && colony.tick < 50000) {
    postDrive.ticks++;
    if (rows.ore.demand > 0) postDrive.oreOwed++;
    if (rows.power.loadW > 0) postDrive.powerLoad++;
  }
}
for (const expected of ["wood:gathering", "wood:covered", "ore:gathering", "ore:covered", "power:no-load", "power:covered"]) {
  assert.ok(seen.has(expected), `never saw ${expected}; saw ${[...seen].join(", ")}`);
}
assert.ok(driveTick !== null && driveTick < 20000, `drive stored at ${driveTick}`);
assert.ok(postDrive.ticks > 2000, `only ${postDrive.ticks} post-drive samples`);
// Tool wear: replacement kits need alloy, so ore is owed after the drive. Since kits are made at
// the powered workshop after the drive, power is drawn in this window too (it was 0 before).
assert.ok(postDrive.oreOwed > 0, "tool wear should put ore demand on the ledger after the drive");
assert.ok(postDrive.powerLoad > 0, "workshop kits should draw power after the drive");
console.log(`Pressure ledger: drive stored at tick ${driveTick}; from a day later to tick 50,000, ore owed in `
  + `${postDrive.oreOwed}/${postDrive.ticks} samples and power drawn in ${postDrive.powerLoad}/${postDrive.ticks}.`);

// Dry: with every ore deposit emptied, an ore shortfall cannot be covered.
assert.ok(oreSave, "never saw ore owed beyond stock");
const dry = Colony.fromSave(oreSave);
for (const node of dry.nodes) if (node.item === "Ore") node.remaining = 0;
const dryOre = byId(dry).ore;
assert.equal(dryOre.inReach, 0);
assert.equal(dryOre.state, "dry", dryOre.detail);

// Short: with the fuel gone and only a sliver in the burn buffer, the runway drops under a day.
assert.ok(loadSave, "never saw a power load after tick 58,000");
const short = Colony.fromSave(loadSave);
short.power.generator.fuel = 0;
short.power.burnWt = FRONTIER_POWER.ratedWatts * 60;
short.industry.charcoal.output = 0;
short.logistics.leg.belt = short.logistics.leg.belt.map(() => null);
short.logistics.leg.inserter.cargo = null;
short.power.reading = short.previewPower();
const shortPower = byId(short).power;
assert.ok(shortPower.loadW > 0, "copy lost its load");
assert.equal(shortPower.state, "short", shortPower.detail);
assert.ok(shortPower.coverDays < 1);

// Read-only: two copies of the same save, one read every tick, stay byte-identical. Also on
// the fixed v1 map, where reachability goes through real route checks.
function readOnly(save, ticks) {
  const plain = Colony.fromSave(save);
  const watched = Colony.fromSave(save);
  for (let tick = 0; tick < ticks; tick++) {
    plain.step();
    watched.step();
    watched.pressureLedger();
  }
  assert.equal(watched.exportSave(), plain.exportSave());
}
readOnly(loadSave, 3000);
const fixed = new Colony({ scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 });
while (fixed.tick < 9000) fixed.step();
assert.deepEqual(fixed.pressureLedger().map(row => row.id), ids);
readOnly(fixed.exportSave(), 2000);
console.log("Pressure ledger passed: row states, owed ore, dry deposits, short runway, and read-only on v5 and fixed v1.");
