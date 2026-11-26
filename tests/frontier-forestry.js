"use strict";

// Forestry: a felled wood stand sometimes leaves tree seeds. Once the drive is stored the
// "replant" goal plants them on open timber ground near the old stands, each grows through
// seedling, sapling and young tree into a stand of GROVE_WOOD wood, and the crew cuts it like any
// other (a felled planted stand can leave seeds and be planted again). Default map, v7 seed 197.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const frontierKeyOf = tile => tile.join(",");
const settings = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };
const colony = new Colony(settings);
const goals = new Map();
const stages = new Map();
let earlySave = null;
let growingSave = null;
let plantingSave = null;
while (colony.tick < 60000) {
  colony.step();
  // A save from before any stand is felled stands in for one made before forestry existed.
  if (colony.tick === 600) earlySave = colony.exportSave();
  const event = colony.events.at(-1);
  if (event?.tick === colony.tick && event.type === "seeds-kept") {
    // Seeds only come from a felled wood stand, never from scrub.
    const node = colony.nodes.find(entry => entry.id === event.node);
    assert.equal(node.item, "Wood");
    assert.equal(node.remaining, 0);
    assert.ok(node.capacity >= 3 && [1, 2].includes(event.count));
  }
  if (event?.tick === colony.tick && event.type === "tree-planted") {
    // Planting waits for the drive, happens under the replant goal (or finishes a seed already
    // going in), and the new stand is a wood node with nothing to cut yet.
    assert.ok(colony.continuity.startedTick !== null);
    const node = colony.nodes.find(entry => entry.id === event.node);
    assert.equal(node.remaining, 0);
    assert.ok(node.readyTick > colony.tick);
    assert.equal(colony.groveStage(node), "seedling");
  }
  for (const node of colony.groves()) {
    const list = stages.get(node.id) ?? [];
    const stage = colony.groveStage(node);
    if (list.at(-1) !== stage) list.push(stage);
    stages.set(node.id, list);
  }
  const goal = colony.continuity.active;
  if (goal?.kind === "replant" && !goals.has(goal.id)) {
    assert.match(goal.why, /tree seeds? kept from felled stands/);
    assert.ok(goal.basis, "a growth goal keeps its resource basis");
    assert.equal(colony.continuity.decision.chosen, "replant");
    goals.set(goal.id, goal.why);
  }
  if (!growingSave && colony.groves().some(node => node.readyTick !== null) && colony.forestry.seeds) growingSave = colony.exportSave();
  if (!plantingSave && colony.plantingJobs().length) plantingSave = colony.exportSave();
  if (colony.tick % 2999 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}

// Seeds were kept, a goal planted them, and the planted stands grew through every stage.
assert.ok(colony.forestry.dropped >= 4, `${colony.forestry.dropped} seeds dropped`);
assert.ok(goals.size >= 1, "a replant goal opened");
const groves = colony.groves();
assert.ok(groves.length >= 3 && groves.length <= 8, `${groves.length} planted stands`);
for (const node of groves) {
  assert.match(node.id, /^grove-\d+-\d+$/);
  assert.equal(colony.nodes.filter(other => other.tile[0] === node.tile[0] && other.tile[1] === node.tile[1]).length, 1);
}
const grown = [...stages.values()].find(list => list.includes("grown"));
assert.deepEqual(grown.slice(0, 4), ["seedling", "sapling", "young tree", "grown"]);
// Planted wood is real wood: the crew cut at least one grown stand.
assert.ok(groves.some(node => node.gathered > 0), "a planted stand was cut");
assert.ok(colony.continuity.history.some(entry => entry.kind === "replant" && /^Planted \d+ tree seeds?\./.test(entry.outcome)
  && entry.why && entry.basis), "the goal history says what was planted and why");
// The Goals pane lists the replant choice.
assert.ok(colony.continuity.decision.choices.some(choice => choice.action === "Replant felled stands"));
assert.match(colony.forestryLine(), /^Forestry · \d+ tree seeds? kept \(\d+ from felled stands\)\. \d+ planted:/);
// Every seed is accounted for.
assert.equal(colony.forestry.dropped, colony.forestry.seeds + colony.plantingJobs().length
  + groves.reduce((sum, node) => sum + node.plantings, 0));

// The same map drops the same seeds.
const replay = new Colony(settings);
while (replay.tick < 25000) replay.step();
const check = new Colony(settings);
while (check.tick < 25000) check.step();
assert.deepEqual(replay.forestry, check.forestry);

// Older saves (no forestry block) load with no seeds kept.
const old = JSON.parse(earlySave);
assert.deepEqual(old.forestry, { seeds: 0, dropped: 0 });
delete old.forestry;
assert.deepEqual(Colony.fromSave(JSON.stringify(old)).forestry, { seeds: 0, dropped: 0 });

// Saves with seeds, growing stands and a seed going in load; tampered ones are refused.
assert.ok(growingSave && plantingSave);
for (const save of [growingSave, plantingSave]) assert.equal(Colony.fromSave(save).exportSave(), save);
const refuse = (save, change, pattern) => {
  const data = JSON.parse(save);
  change(data);
  assert.throws(() => Colony.fromSave(JSON.stringify(data)), pattern);
};
refuse(growingSave, data => { data.forestry.seeds++; }, /tree seeds/);
refuse(growingSave, data => { data.forestry.dropped--; }, /tree seeds/);
refuse(growingSave, data => { data.nodes.find(node => node.readyTick > data.tick).remaining = 4; }, /planted stand/);
refuse(growingSave, data => { data.nodes.find(node => node.planted !== undefined).capacity = 9; }, /planted stand/);
refuse(growingSave, data => {
  const node = data.nodes.find(entry => entry.planted !== undefined);
  node.tile = [...data.nodes[0].tile];
  node.id = `grove-${node.tile[0]}-${node.tile[1]}`;
}, /planted stand/);
// A planted tile the operator closes later still loads.
{
  const closed = Colony.fromSave(colony.exportSave());
  const grove = closed.groves().find(node => !closed.workers.some(worker => frontierKeyOf(worker.tile) === frontierKeyOf(node.tile)
    || worker.nextTile && frontierKeyOf(worker.nextTile) === frontierKeyOf(node.tile)));
  closed.setTileClosed(...grove.tile, true);
  const save = closed.exportSave();
  assert.equal(Colony.fromSave(save).exportSave(), save);
}
refuse(plantingSave, data => { data.workers.find(worker => worker.job?.stage === "replant").job.work = 1e6; }, /tree planting job/);

console.log(`frontier-forestry: ${colony.forestry.dropped} seeds dropped, ${groves.length} stands planted, ${goals.size} replant goals by tick 60,000`);
