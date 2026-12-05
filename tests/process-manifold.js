"use strict";

// I1 Process ticket 10 `fuel-manifold` (frontier/manifold.js).
// - With `process: true`, the fuel belt, its splitter and the retort standing, the crew fits a manifold: a second belt tap
//   with a 60-tick inserter that lays charcoal in the retort's fire box, only while the generator and furnace have theirs.
// - A retort batch that burns a fire box charcoal runs 160 ticks, not 240. Charcoal is counted through saves; forged saves
//   are refused; a schema 26 process save loads; process off has no record.
const assert = require("node:assert/strict");
const { RETORT_FIRE_CAP, RETORT_FIRED_WORK, MANIFOLD_GENERATOR_FLOOR, MANIFOLD_ARM_TICKS } = require("../frontier");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");
const { Colony, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

// The fuel belt needs a map with twice the ore (as frontier-splitter). The first run teaches the retort's tech after the
// belt stands; the last (I1 gate) before.
const richOre = { ...FRONTIER_PATCH_DEFAULTS, Ore: { ...FRONTIER_PATCH_DEFAULTS.Ore, richness: 200 } };
const flags = { research: true, process: true, crewPicks: false };
const config = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5, size: "standard", seed: 197, patchSettings: richOre, ...flags };
const teach = (colony, ...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};

const colony = new Colony(config);
const day = dayTicks(colony);
assert.equal(colony.manifoldWanted(), false, "no manifold before the belt, splitter and retort");
assert.ok(runUntil(colony, run => run.logistics.splitter?.status === "commissioned", 30 * day), "the belt and splitter stand");
assert.equal(colony.manifoldWanted(), false, "no manifold before the retort");
teach(colony, "drainage", "water-works", "coppicing", "wood-distilling");
assert.ok(runUntil(colony, run => run.retortLive(), colony.tick + 20 * day), "the retort stands");

// A process save from before this ticket (schema 26: no record) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 26;
  delete legacy.manifold;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.manifold.status, loaded.manifoldLive() ? "commissioned" : "none");
  roundTrip(loaded, "a schema 26 process save loads");
}

assert.ok(runUntil(colony, run => run.workers.some(({ job }) => job?.purpose === "manifold-build"), colony.tick + 10 * day), "a worker goes to build the manifold");
const builder = colony.workers.find(({ job }) => job?.purpose === "manifold-build");
assert.deepEqual(colony.jobTile(builder), colony.logistics.leg.tiles[colony.manifold.tileIndex], "the builder walks to the belt tap");
colony.manifold.work = 0.8338805333333403;
roundTrip(colony, "a manifold under construction round-trips with fractional work");
colony.manifold.work = 0;
assert.ok(runUntil(colony, run => run.manifoldLive(), colony.tick + 10 * day), "the crew fits the manifold");
roundTrip(colony, "the manifold round-trips");
assert.ok(runUntil(colony, run => run.manifold.fed > 0, colony.tick + 10 * day), "the tap lays charcoal in the fire box");
let fired = false;
let guard = 0;
while (!fired && guard++ < 20 * day) {
  colony.step();
  assert.ok(colony.manifold.fire <= RETORT_FIRE_CAP, "the box holds at most its cap");
  assert.ok(colony.manifold.fire === 0 || colony.power.generator.fuel >= MANIFOLD_GENERATOR_FLOOR || colony.manifold.fed > 0, "the generator keeps its floor");
  fired = colony.manifold.burning;
}
assert.ok(fired, "a retort batch burns a fire box charcoal");
assert.equal(colony.retortWork(), RETORT_FIRED_WORK, "a fired batch is short");
assert.match(colony.retortStatus(), /Fired by the belt/);
roundTrip(colony, "a fired batch round-trips");
assert.ok(runUntil(colony, run => !run.manifold.burning, colony.tick + 2 * day), "the fired batch ends");
assert.equal(colony.retortWork(), 240);
roundTrip(colony, "charcoal is counted after a fired batch");
assert.ok(colony.manifold.fed === colony.manifold.fire + colony.manifold.burned);
assert.ok(MANIFOLD_ARM_TICKS === 60);

// Forged saves.
assert.throws(forge(colony, save => { save.manifold.fire++; }), /manifold record|charcoal accounting/, "every charcoal fed is in the box or burned");
assert.throws(forge(colony, save => { save.manifold.burned += 1; save.manifold.fed += 1; }), /manifold accounting|charcoal accounting/, "no charcoal from nowhere");
assert.throws(forge(colony, save => { save.manifold.status = "none"; }), /manifold/, "a record without a manifold holds nothing");
assert.throws(forge(colony, save => { save.manifold.tileIndex = 999; }), /manifold sites/, "the tap sits on a belt tile");
console.log(`manifold: tile ${colony.manifold.tileIndex}, fed ${colony.manifold.fed}, burned ${colony.manifold.burned}`);

// Process off: no record.
{
  const off = new Colony({ ...config, process: false });
  runUntil(off, () => false, 600);
  assert.equal(JSON.parse(off.exportSave()).manifold, undefined);
  assert.equal(off.manifoldWanted(), false);
}
// I1 ticket 11: Wood distilling taught first. The retort, its tar tank and the pump's pole keep off the belt's tiles
// (retort.js processBlocked), so the belt still finds its site and the manifold follows (it was skipped for good).
{
  const early = new Colony(config);
  teach(early, "drainage", "water-works", "coppicing", "wood-distilling");
  assert.ok(runUntil(early, run => run.retortLive(), 30 * day), "the retort stands first");
  assert.equal(early.logistics.leg, null, "before the belt");
  assert.ok(runUntil(early, run => run.manifoldLive() || run.logistics.skipped, early.tick + 20 * day), "the belt, splitter and manifold follow");
  assert.equal(early.logistics.skipped, false, "the belt is never skipped");
  const belt = [early.logistics.leg.tile, ...early.logistics.leg.tiles];
  const taken = [early.industry.retort, early.industry.tar, early.industry.tank].filter(Boolean).flatMap(site => early.siteTiles(site))
    .concat(early.power.poles.map(pole => pole.tile));
  assert.ok(!belt.some(tile => taken.some(other => other[0] === tile[0] && other[1] === tile[1])), "nothing stands on the belt");
  roundTrip(early, "an early retort with the manifold round-trips");
  console.log(`manifold after an early retort: day ${(early.tick / day).toFixed(1)}`);
}
console.log("process-manifold ok");
