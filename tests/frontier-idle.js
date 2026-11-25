"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const nextTickBound = 1;
const farm = new Colony({ scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 });
farm.enableIdleTrace();
while (farm.tick < 55000 && (!farm.farm?.readyTick || farm.tick + 1 < farm.farm.readyTick)) farm.step();
assert.equal(farm.tick + 1, farm.farm.readyTick);
const blocked = Colony.fromSave(farm.exportSave());
const ready = farm.farm.readyTick;
farm.step();
assert.equal(farm.tick, ready);
assert(farm.workers.some(worker => worker.job?.stage === "harvest"));
assert(farm.idleReport().some(interval => interval.reason === "harvest" && interval.endTick === ready
  && interval.wake?.stage === "harvest" && interval.lastRecheckTick === ready));

blocked.enableIdleTrace();
const port = blocked.farm.entrance;
blocked.setTileClosed(...port, true);
for (let i = 0; i < 120; i++) blocked.step();
assert.equal(blocked.farm.crop, "ready");
assert(blocked.workers.every(worker => worker.job?.stage !== "harvest"));
const openTick = blocked.tick;
blocked.setTileClosed(...port, false);
blocked.step();
assert(blocked.tick - openTick <= nextTickBound);
assert(blocked.workers.some(worker => worker.job?.stage === "harvest"));
assert(blocked.idleReport().some(interval => interval.reason === "blocked-route" && interval.wake?.stage === "harvest"
  && interval.wake.trigger === "route opened" && interval.endTick === openTick + nextTickBound));

const sparse = Object.fromEntries(Object.keys(FRONTIER_PATCH_DEFAULTS).map(item => [item, { frequency: 25, size: 25, richness: 25 }]));
const run = new Colony({ scenario: "frontier", terrain: "frontier-generated", size: "standard", seed: 197,
  generatorVersion: 5, patchSettings: sparse });
run.enableIdleTrace();
while (run.tick < 16000 && !run.goalComplete()) run.step();
assert(run.goalComplete(), "Nine reachable forage portions must not deadlock industry behind a farm that isn't needed");
const finished = run.tick;
for (let i = 0; i < 2000; i++) run.step();
// With nothing left to build, the crew waits on either a growth goal or plain upkeep. Both are
// legitimate: what must not happen is a goal that hides work or a worker with no reason at all.
// Since tool wear, a worker can also be fetching or waiting for a fresh kit, which is a real reason too,
// and since the pressure goal a worker can wait on its stated reason or on "needs new land".
assert(run.workers.every(worker => ["Raise food output.", "Routine upkeep", "Fetching a fresh tool kit",
  "Tools worn out. Waiting for a fresh kit from the bench"].includes(run.farmWait(worker))
  || / holds the (operator|farm) slot$/.test(run.farmWait(worker))
  || ["follow-on-goal", "resource-pressure"].includes(run.waitStatus(worker)?.reason)
  || worker.job), run.workers.map(worker => `${worker.name}: ${worker.job?.purpose ?? run.farmWait(worker)}`).join(", "));
assert(run.workers.every(worker => !["storage", "workshop"].includes(worker.job?.purpose)));
const trace = run.idleReport();
assert(trace.some(interval => interval.reason === "reserved-workstation" && interval.evidence.some(sample =>
  sample.jobs.some(job => job.state === "reserved" && job.holder))));
assert(trace.some(interval => ["follow-on-goal", "routine-upkeep"].includes(interval.reason) && interval.startTick >= finished));
console.log(`Ripe crop claimed on tick ${ready}; reopening the route at ${openTick} woke a harvester at ${blocked.tick}. Sparse goal completed at ${finished}.`);
