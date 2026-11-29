"use strict";

// I1 Process ticket 1 `research-pace`. v8 seed 5150 stops at 4 people: no field ground, so no shelter, so the kiln and
// glassworks behind the field lab never came. Now the stalled camp's crew picks a project with only the workshop up,
// the pick calls the kiln and glassworks, the stations leave the sand bars in reach, and the crew learns Drainage
// unattended and grows past 4. The bench test takes its two testers at once; saves with both at the bench, and as the
// bench test ends, load.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo } = require("./helpers");

const DAYS = 30;
const flags = { ...NEW_COLONY, households: true, research: true, fog: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 5150, preset: "standard", flags }));
const day = dayTicks(colony);
let pair = null;
let stalledPick = false;
let stage = null;
let handoffs = 0;
runTo(colony, DAYS * day, run => {
  // When the bench test ends, no tester keeps a bench job, so a save taken then loads.
  const now = run.labProject()?.stage ?? null;
  if (stage === "bench" && now === "write-up") {
    handoffs++;
    assert.ok(!run.workers.some(worker => worker.job?.purpose === "bench-test"), "no bench job left once the bench test is done");
    const save = run.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, "a save as the bench test ends loads");
  }
  stage = now;
  if (!stalledPick && run.researchPick() && !run.shelters.length && !run.industry.kiln) stalledPick = true;
  const testers = run.workers.filter(worker => worker.job?.purpose === "bench-test");
  assert.ok((run.labProject()?.testers.length ?? 0) <= 2, "no more than two testers on a project");
  assert.ok(testers.length <= 2 && run.workers.filter(worker => worker.job?.stage === "lab").length === testers.length
    || !testers.length, "at most two at the bench, and nobody writes while they test");
  if (!pair && testers.length === 2) pair = run.exportSave();
});

assert.ok(stalledPick, "the stalled camp picks a project before any shelter or kiln");
assert.equal(colony.industry.lab?.status, "commissioned", "the field lab stands");
assert.ok(colony.researchState().known.includes("drainage"), "Drainage is learned unattended");
assert.ok(colony.peopleCount() > 4, `the camp grows past 4 (${colony.peopleCount()})`);
assert.ok(colony.nodes.some(node => node.item === "Sand" && colony.route(colony.map.camp, node.tile) !== null), "a sand bar is still in reach");

assert.ok(pair, "two testers work the bench at once");
assert.ok(handoffs > 0, "a bench test ends during the run");
assert.equal(Colony.fromSave(pair).exportSave(), pair, "a save with two at the bench round-trips");

console.log(`research-pace passed: lab day ${(colony.industry.lab.commissionedTick / day).toFixed(1)}, people ${colony.peopleCount()}, known ${colony.researchState().known.filter(id => colony.researchTechs().find(row => row.id === id).tier === 3).join(", ")}`);
