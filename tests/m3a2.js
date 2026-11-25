"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const configuration = { scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 };
const legacy = fs.readFileSync(path.join(__dirname, "fixtures", "frontier-m3a1-full.json"), "utf8");
assert.equal(JSON.parse(legacy).schemaVersion, 1);

function snapshot(colony) {
  const saved = colony.exportSave();
  const restored = Colony.fromSave(saved);
  assert.equal(restored.exportSave(), saved);
  return restored;
}

function verify(colony, label) {
  const checkpoints = {};
  const restores = [];
  const started = colony.tick;
  assert.equal(colony.bench, null);
  let occupiedAtProposal;
  let operatorFound = false;
  while (colony.storage?.Boards !== 6) {
    colony.step();
    assert(colony.tick - started < 10000, "board goal stalled");
    if (!checkpoints.construction && colony.bench?.status === "building" && colony.bench.work > 0) {
      checkpoints.construction = colony.tick;
      restores.push(snapshot(colony));
      const damaged = JSON.parse(colony.exportSave());
      damaged.bench.staged.Wood--;
      assert.throws(() => Colony.fromSave(JSON.stringify(damaged)), /incomplete bill/);
    }
    if (!checkpoints.crafting && colony.benchOperator()?.job.started) {
      checkpoints.crafting = colony.tick;
      restores.push(snapshot(colony));
      const damaged = JSON.parse(colony.exportSave());
      damaged.bench.input++;
      assert.throws(() => Colony.fromSave(JSON.stringify(damaged)), /material accounting/);
    }
    if (!checkpoints.boardsInTransit && colony.workers.some(worker => worker.cargo.Boards > 0)) {
      checkpoints.boardsInTransit = colony.tick;
      restores.push(snapshot(colony));
      assert(colony.claimed("board-store") > 0);
    }
    for (const restored of restores) if (restored.tick < colony.tick) restored.step();
    occupiedAtProposal ??= colony.events.find(event => event.type === "bench-proposed")?.occupied;
    const workers = colony.workers.filter(worker => worker.job?.stage === "craft");
    assert(workers.length <= 1);
    operatorFound ||= workers.length === 1;
    if (colony.storage) assert(colony.stockpileFree() >= 0);
    if (colony.bench) {
      assert(colony.bench.input + colony.claimed("bench-input") <= 8);
      assert(colony.bench.output + 3 * workers.length <= 4);
    }
    for (const worker of colony.workers) assert(Object.values(worker.cargo).reduce((a, b) => a + b) <= 8);
  }
  assert(operatorFound);
  assert.deepEqual(colony.bench.staged, { Wood: 4, Stone: 2 });
  assert.equal(colony.bench.batches, 2);
  assert.equal(colony.bench.output, 0);
  assert.equal(colony.claimed("board-store"), 0);
  assert(colony.route(colony.project.entrance, colony.bench.entrance)?.length > 0);
  assert(!colony.walkable(colony.bench.tile));
  const events = colony.events.filter(event => ["bench-fed", "boards-crafted", "boards-stored"].includes(event.type));
  assert.equal(events.filter(event => event.type === "bench-fed").reduce((sum, event) => sum + event.count, 0), 4);
  assert.equal(events.filter(event => event.type === "boards-stored").reduce((sum, event) => sum + event.count, 0), 6);
  assert(events.findIndex(event => event.type === "bench-fed") < events.findIndex(event => event.type === "boards-crafted"));
  assert(events.findIndex(event => event.type === "boards-crafted") < events.findIndex(event => event.type === "boards-stored"));
  for (const restored of restores) assert.equal(restored.exportSave(), colony.exportSave());
  assert.equal(restores.length, 3);
  const finishedAt = colony.tick;
  for (let i = 0; i < 1200; i++) colony.step();
  assert.equal(colony.storage.Boards, 6);
  assert.equal(colony.bench.batches, 2);
  assert.match(colony.boardGoalView().blocker, /Board goal met/);
  console.log(`${label}: proposed at tick ${colony.bench.proposedTick} with ${occupiedAtProposal}/24 slots filled; six boards stored at tick ${finishedAt}. Restore checkpoints ${Object.values(checkpoints).join(", ")}.`);
  return occupiedAtProposal;
}

assert(verify(new Colony(configuration), "Fresh Frontier") < 24);
const oldRun = Colony.fromSave(legacy);
assert.equal(Object.values(oldRun.storage).reduce((a, b) => a + b), 24);
assert.equal(verify(oldRun, "M3A.1 full-stockpile save"), 24);

const hungry = Colony.fromSave(legacy);
for (const worker of hungry.workers) {
  worker.energy = 35;
  worker.cargo.Rations = 0;
}
hungry.step();
assert.equal(hungry.bench, null);
assert.match(hungry.boardGoalView().blocker, /replenishing food/);
console.log("Food readiness, capacity, independent buffers, operator exclusivity, and material conservation passed.");
