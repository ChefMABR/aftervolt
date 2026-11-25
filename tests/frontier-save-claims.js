"use strict";

// A stand of wood must never be promised to more gatherers than it holds. The wood-yield goal
// ("move to the next stand") used to pick a stand by what was left on it and send a worker for 3,
// without counting what other gatherers had already claimed there. On v6 seed 42 (before the
// eat-on-the-way change shifted its timing) a pit's wood run and the wood-yield goal both took 3
// from a stand of 5 at tick 19,654; the stand went negative and every later save was refused
// ("resource overclaimed", then "resource node" from tick 30,000 on).
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 6,
  size: "standard", seed: 42, patchSettings: FRONTIER_PATCH_DEFAULTS };
const overclaimed = colony => colony.nodes.filter(node => colony.nodeClaims(node) > node.remaining || node.remaining < 0);

// 1. The failing case, set up directly. One worker is cutting a stand that is nearly gone, so the
// wood-yield goal looks for the next one. The only other stand in reach holds 4, and a pit's wood
// run has already claimed 3 of them. The goal must not send anyone there for 3 more.
{
  const colony = new Colony(configuration);
  while (colony.continuity.startedTick === null && colony.tick < 40000) colony.step();
  assert.ok(colony.continuity.startedTick !== null, "the drive is stored");
  const camp = [8, 8];
  const wood = colony.nodes.filter(node => node.item === "Wood")
    .sort((a, b) => Math.abs(a.tile[0] - camp[0]) + Math.abs(a.tile[1] - camp[1])
      - Math.abs(b.tile[0] - camp[0]) - Math.abs(b.tile[1] - camp[1]));
  const [cutting, next] = wood;
  for (const node of wood.slice(2)) node.remaining = 0;
  cutting.remaining = 2;
  next.remaining = 4;
  const [cutter, hauler, ...idle] = colony.workers;
  for (const worker of colony.workers) Object.assign(worker, { job: null, nextTile: null });
  cutter.job = { stage: "gather", purpose: "storage", item: "Wood", count: 2, node: cutting.id, work: 0 };
  hauler.job = { stage: "gather", purpose: "industry-input", item: "Wood", count: 3, node: next.id, work: 0, machine: "charcoal" };
  for (const worker of idle) worker.energy = Math.max(worker.energy, 60);
  assert.ok(idle.some(worker => colony.route(worker.tile, next.tile) !== null), "an idle worker can reach the next stand");
  Object.assign(colony.continuity, { active: null, dirty: "test" });
  colony.reassessColony(); // opens the wood-yield goal
  colony.continuity.dirty = "test";
  colony.reassessColony(); // the open goal sends an idle worker
  console.log(`next stand ${next.id}: ${next.remaining} left, ${colony.nodeClaims(next)} claimed`);
  assert.equal(colony.nodeClaims(next), 3, "the wood-yield goal claimed wood that was already promised");
  assert.deepEqual(overclaimed(colony).map(node => node.id), []);
}

// 2. The map that showed it: saves from v6 seed 42 load and round-trip up to tick 60,000.
{
  const colony = new Colony(configuration);
  for (let checkpoint = 10000; checkpoint <= 60000; checkpoint += 10000) {
    while (colony.tick < checkpoint) {
      colony.step();
      assert.deepEqual(overclaimed(colony).map(node => node.id), [], `stand overclaimed at tick ${colony.tick}`);
    }
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `save at tick ${checkpoint} round-trips`);
  }
  console.log("v6 seed 42: saves load at every 10,000 ticks to 60,000");
}
console.log("frontier-save-claims: pass");
