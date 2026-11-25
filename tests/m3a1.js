"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_CAPACITY, STOCKPILE_COST, STOCKPILE_CAPACITY } = require("../frontier");
const configuration = { scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 };
const colony = new Colony(configuration);
assert.equal(colony.project, null);
assert.equal(colony.storage, null);
assert.deepEqual(colony.nodes.map(node => node.item).filter((item, index, all) => all.indexOf(item) === index),
  ["Wood", "Stone", "Clay", "Ore", "Berries", "Seed"]);
for (const worker of colony.workers) {
  assert.deepEqual([worker.cargo.Tools, worker.cargo.Rations], [1, 4]);
  for (const node of colony.nodes) assert.notEqual(colony.route(worker.tile, node.tile), null);
}

let restored;
let maxCarry = 0;
let timberFallback;
let berryRenewed = false;
for (let i = 0; i < 62000; i++) {
  const recovering = colony.nodes.filter(node => node.recoveryTick === colony.tick + 1);
  colony.step();
  berryRenewed ||= recovering.some(node => node.remaining === node.capacity);
  if (!timberFallback) timberFallback = colony.events.find(event => event.type === "gathered" && event.node === "timber-west");
  for (const worker of colony.workers) {
    const used = Object.values(worker.cargo).reduce((sum, count) => sum + count, 0);
    assert(used <= FRONTIER_CAPACITY);
    maxCarry = Math.max(maxCarry, used);
    assert(colony.walkable(worker.tile));
    if (worker.nextTile) assert(colony.walkable(worker.nextTile));
  }
  for (const node of colony.nodes) assert(colony.nodeClaims(node) <= node.remaining);
  if (restored) {
    restored.step();
    if (colony.tick === 2000) {
      assert.equal(restored.exportSave(), colony.exportSave());
      restored = null;
    }
  }
  if (colony.tick === 500) {
    assert.equal(colony.project.status, "supplying");
    assert.equal(colony.project.trips, 2);
    assert(colony.workers.some(worker => worker.job?.stage === "deliver"));
    const saved = colony.exportSave();
    restored = Colony.fromSave(saved);
    assert.equal(restored.exportSave(), saved);
    const invalid = JSON.parse(saved);
    invalid.project.staged.Wood++;
    assert.throws(() => Colony.fromSave(JSON.stringify(invalid)), /project overclaimed|material accounting/);
  }
}
const { project, storage } = colony;
assert.equal(project.status, "commissioned");
assert.deepEqual(project.tile, [9, 8]);
assert(colony.walkable(project.entrance));
for (const dx of [0, 1]) for (const dy of [0, 1]) assert(!colony.walkable([project.tile[0] + dx, project.tile[1] + dy]));
assert.deepEqual(project.staged, STOCKPILE_COST);
assert.equal(project.trips, 3);
assert.equal(Object.values(storage).reduce((sum, count) => sum + count), STOCKPILE_CAPACITY);
assert.equal(maxCarry, FRONTIER_CAPACITY);
assert.equal(colony.nodes.find(node => node.id === "timber-near").remaining, 0);
assert(timberFallback && timberFallback.tick > 201);
assert(berryRenewed && colony.berryMeals > 0);
assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());
console.log(`Frontier passed: stockpile commissioned at tick ${project.commissionedTick} after ${project.trips} trips; ${STOCKPILE_CAPACITY} stored units; ${maxCarry}/8 max carry; timber fallback and renewable berry recovery; exact mid-build save/restore.`);
