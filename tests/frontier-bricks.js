"use strict";

// M5.6 ticket 2: clay bricks and the cabin. With `bricks: true`, once a shelter stands the crew
// builds a brick kiln near camp (Clay in, Bricks out), fires bricks, stores them, and upgrades the
// shelter to a cabin in place. With bricks off nothing changes. Saves keep the kiln, the bricks
// and the cabins, and refuse forged ones.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, CABIN_COST } = require("../frontier");

const configuration = bricks => ({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, ...(bricks ? { bricks: true } : {}) });

// Bricks off: no kiln, no cabin, and the save says so.
const plain = new Colony(configuration(false));
while (plain.tick < 90000) plain.step();
assert.ok(plain.shelters.some(site => site.status === "commissioned"), "plain run has a shelter");
assert.equal(plain.industry.kiln, null);
assert.deepEqual(plain.cabins, []);
assert.equal(plain.stored("Bricks"), 0);
assert.equal(plain.configuration.bricks, undefined);

const colony = new Colony(configuration(true));
assert.equal(colony.configuration.bricks, true);
const log = [];
let midSave = null;
let kilnSave = null;
while (colony.tick < 90000) {
  colony.step();
  for (const event of colony.events.filter(entry => entry.tick === colony.tick)) {
    if (["shelter-commissioned", "cabin-proposed", "cabin-commissioned"].includes(event.type)
      || event.machine === "kiln" && ["industry-proposed", "industry-commissioned"].includes(event.type)) log.push({ type: event.type, tick: colony.tick });
  }
  if (!kilnSave && colony.industry.kiln?.status === "commissioned" && colony.industry.kiln.batches === 1) kilnSave = colony.exportSave();
  if (!midSave && colony.cabins[0]?.status === "supplying" && colony.cabins[0].staged.Bricks > 0) midSave = colony.exportSave();
  if (colony.tick % 15000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}
const first = type => log.find(entry => entry.type === type)?.tick;
assert.ok(first("shelter-commissioned") < log.find(entry => entry.type === "industry-proposed")?.tick, "the kiln follows the first shelter");
assert.ok(first("industry-commissioned") < first("cabin-proposed"), "bricks are fired before the cabin is marked");
assert.ok(first("cabin-proposed") < first("cabin-commissioned"), "the cabin goes up");

// The kiln: near camp, 2 x 2, Clay in and Bricks out, and its reason says why.
const kiln = colony.industry.kiln;
assert.equal(kiln.status, "commissioned");
assert.match(kiln.reason, /shelter/i);
assert.equal(kiln.batches, 2, "two batches make a cabin's four bricks");
assert.equal(colony.industryBatchTarget("kiln"), 2, "one commissioned shelter, one cabin's bricks");

// The cabin upgrades shelter 1 in place and holds the whole bill.
const cabin = colony.cabins[0];
const shelter = colony.shelters[0];
assert.equal(cabin.id, "cabin-1");
assert.deepEqual(cabin.tile, shelter.tile);
assert.deepEqual(cabin.entrance, shelter.entrance);
assert.equal(cabin.status, "commissioned");
assert.equal(cabin.staged.Bricks, CABIN_COST.Bricks);
assert.match(cabin.reason, /Wren's shelter can become a cabin/);
assert.equal(colony.stored("Bricks"), 0, "every brick went into the cabin");
assert.equal(colony.workers.length, 5, "a cabin adds no settler");

// With stakes on, a cabin lifts its settler's morale; a shelter alone does not.
const wren = colony.workers.find(worker => worker.name === "Wren");
const housed = colony.moraleReasons(wren).find(reason => reason.id === "shelter");
assert.match(housed.text, /cabin 1/);
assert.ok(housed.pull > 0 && housed.delta > 0);

// Saves round trip mid-supply and mid-kiln, and replay to the same state.
for (const save of [kilnSave, midSave]) {
  assert.ok(save, "a mid-run save was taken");
  const replay = Colony.fromSave(save);
  const reference = Colony.fromSave(save);
  for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
  assert.equal(replay.exportSave(), reference.exportSave());
}

// Forged saves are refused.
const save = colony.exportSave();
const forged = (change, label) => {
  const copy = JSON.parse(save);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.storage.Bricks += 1; }, "a brick from nowhere");
forged(copy => { copy.workers[0].cargo.Bricks = 1; copy.workers[0].cargo.Wood = 0; }, "a brick in a pack");
forged(copy => { copy.cabins[0].tile = [copy.cabins[0].tile[0] + 1, copy.cabins[0].tile[1]]; }, "a cabin off its shelter");
forged(copy => { copy.cabins[0].id = "cabin-2"; }, "cabin id");
forged(copy => { copy.cabins.push({ ...copy.cabins[0], id: "cabin-2" }); }, "a cabin with no shelter of its own");
forged(copy => { copy.configuration.bricks = false; delete copy.configuration.bricks; }, "a kiln with bricks off");
forged(copy => { copy.industry.kiln.batches += 1; }, "a batch with no bricks");
forged(copy => { copy.industry.kiln.proposedTick = 0; }, "a kiln before any shelter");
forged(copy => { copy.industry.kiln.input += 3; }, "clay from nowhere");

console.log(`bricks: kiln ${first("industry-commissioned")}, cabin ${first("cabin-commissioned")}; ${kiln.batches} batches, `
  + `${colony.cabins.length} cabin, ${colony.stored("Bricks")} bricks stored`);
