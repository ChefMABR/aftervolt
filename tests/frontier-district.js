"use strict";

// Space ticket 3: the district proposal. When the item that ran dry cannot come from clearing
// land (v5 seed 197 runs out of ore, and v5 scrub gives none), the crew marks a waystation site on
// the map edge nearest camp, stages its kit there, and asks the operator to open a new district.
// Nothing opens without the operator's Approve; Decline rests the proposal three sim days.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const config = (generatorVersion, seed) => ({ terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion,
  size: "standard", seed, patchSettings: FRONTIER_PATCH_DEFAULTS });
const waiting = "The waystation kit is staged. Waiting for your approval to open a new district.";
const resting = "You declined the district. The crew waits before asking again.";

const colony = new Colony(config(5, 197));
let stagingSave = null;
let haulSave = null;
let earlySave = null;
// Since forestry the kit is staged by about tick 93,800 (planted stands delay the shortage).
while (colony.tick < 97000 && colony.district?.status !== "awaiting") {
  colony.step();
  if (colony.tick === 50000) earlySave = colony.exportSave();
  // The operator cannot approve or decline before the kit is staged.
  if (colony.tick % 1000 === 0) assert.equal(colony.approveDistrict() || colony.declineDistrict(), false);
  if (colony.district?.status === "staging" && !stagingSave) stagingSave = colony.exportSave();
  // District pickups reserve their stock, so two haulers never claim the same stone.
  if (colony.tick % 10 === 0) for (const pile of colony.piles()) for (const item of ["Wood", "Stone"]) {
    assert.ok((pile.inventory?.[item] ?? 0) >= 0 && colony.freeStock(item, pile.id) >= 0, `${item} over-claimed in pile ${pile.id} at ${colony.tick}`);
  }
  if (!haulSave && colony.workers.some(worker => worker.job?.purpose === "district-supply" && worker.job.stage === "deliver")) haulSave = colony.exportSave();
}
const card = colony.districtCard();
console.log(`v5 seed 197: proposed at tick ${colony.district.proposedTick}, kit staged by tick ${colony.tick}. ${card.reason}`);
assert.equal(card.status, "awaiting");
assert.ok(colony.tick < 97000, "never ready before tick 97,000");
assert.equal(colony.district.item, "Ore");
assert.equal(card.kit, "Wood 4/4, Stone 6/6");
assert.ok(card.ready && card.canDecide);
assert.ok(colony.spaceEdgeSites().some(tile => tile.join() === card.tile.join()));
assert.equal(colony.spaceEdgeOf(card.tile), card.edge);
assert.ok(colony.workers.every(worker => colony.route(worker.nextTile || worker.tile, colony.district.site.entrance) !== null));
assert.ok(stagingSave && haulSave, "no staging saves");
// The proposal can be older than the last 64 events (planted stands stretch the staging out).
assert.ok(colony.events.some(event => event.type === "district-proposed") || colony.district.proposedTick < colony.events[0].tick);
for (const type of ["district-staged", "district-ready"]) {
  assert.ok(colony.events.some(event => event.type === type), type);
}

// While it waits, the crew says so and keeps its local work: nothing opens on its own.
const waitCopy = Colony.fromSave(colony.exportSave());
let worked = 0;
let samples = 0;
for (let tick = 0; tick < 6000; tick++) {
  waitCopy.step();
  assert.equal(waitCopy.district.status, "awaiting");
  if (tick % 10) continue;
  samples += waitCopy.workers.length;
  worked += waitCopy.workers.filter(worker => worker.job).length;
}
assert.ok(waitCopy.continuity.decision.why === waiting || waitCopy.continuity.decision.chosen !== "wait",
  waitCopy.continuity.decision.why);
assert.ok(worked > 0, "the crew stopped all work while waiting");
assert.ok(waitCopy.workers.some(worker => waitCopy.waitStatus(worker)?.label === waiting) || worked / samples > 0.5);

// Approve: the proposal records the operator's choice once.
const approved = Colony.fromSave(colony.exportSave());
assert.equal(approved.approveDistrict(), true);
assert.equal(approved.district.status, "approved");
assert.equal(approved.district.decidedTick, approved.tick);
assert.equal(approved.approveDistrict(), false);
assert.equal(approved.declineDistrict(), false);
for (let tick = 0; tick < 2000; tick++) approved.step();
// Since ticket 4 the crew then builds the waystation and the district opens.
assert.ok(["approved", "open"].includes(approved.district.status), approved.district.status);

// Decline: the proposal rests three sim days, then the crew asks again if land is still short.
const declined = Colony.fromSave(colony.exportSave());
assert.equal(declined.declineDistrict(), true);
const rest = declined.dayTicks() * 60 * 3;
assert.equal(declined.district.restUntil, declined.tick + rest);
const declinedAt = declined.tick;
let asked = null;
while (declined.tick < declinedAt + rest + 4000) {
  declined.step();
  if (declined.tick < declinedAt + rest) assert.equal(declined.district.status, "declined", `asked again at ${declined.tick}`);
  else if (asked === null && declined.district.status === "awaiting") asked = declined.tick;
}
assert.ok(asked !== null && asked >= declinedAt + rest, "never asked again");
assert.ok(declined.district.site.staged.Stone === 6, "the staged kit moved");

// Saves in every status reload the same and replay the same.
for (const save of [stagingSave, haulSave, colony.exportSave(), approved.exportSave()]) {
  assert.equal(Colony.fromSave(save).exportSave(), save);
  const a = Colony.fromSave(save);
  const b = Colony.fromSave(save);
  for (let tick = 0; tick < 3000; tick++) { a.step(); b.step(); }
  assert.equal(a.exportSave(), b.exportSave());
}
const restingSave = Colony.fromSave(colony.exportSave());
restingSave.declineDistrict();
for (let tick = 0; tick < 600; tick++) restingSave.step();
assert.equal(restingSave.continuity.decision.why === resting || restingSave.continuity.decision.chosen !== "wait", true);
assert.equal(Colony.fromSave(restingSave.exportSave()).exportSave(), restingSave.exportSave());
// The rest was fixed when declined, so a shorter day afterwards still loads.
restingSave.setPace({ dayLength: 0.25 });
assert.equal(Colony.fromSave(restingSave.exportSave()).exportSave(), restingSave.exportSave());

// Forged saves are refused.
const forge = (save, change) => {
  const value = JSON.parse(save);
  change(value);
  return JSON.stringify(value);
};
const ready = colony.exportSave();
assert.throws(() => Colony.fromSave(forge(ready, save => { save.district.status = "approved"; })), /district proposal/);
assert.throws(() => Colony.fromSave(forge(ready, save => { save.district.site.staged.Stone = 7; })), /waystation site/);
assert.throws(() => Colony.fromSave(forge(ready, save => { save.district.site.tile = [...save.district.site.entrance]; })), /district proposal|waystation site/);
assert.throws(() => Colony.fromSave(forge(stagingSave, save => { save.district.status = "awaiting"; })), /waystation kit/);
// Older saves without a district still load.
const legacy = JSON.parse(earlySave);
assert.equal(legacy.district, null);
delete legacy.district;
assert.equal(Colony.fromSave(JSON.stringify(legacy)).district, null);

// v6 seed 4242 clears land instead and never proposes a district.
const wood = new Colony(config(6, 4242));
while (wood.tick < 40000) wood.step();
assert.equal(wood.district, null);

console.log("District proposal passed: staged kit, operator approval, decline rest, saves.");
