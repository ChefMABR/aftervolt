"use strict";

// Space ticket 4: opening the district. After the operator approves, the crew builds the
// waystation from its staged kit. Past it lies a neighbouring district with deposits fixed by
// the seed and the edge; a worker gathering there is away for SPACE_DISTRICT_TRIP extra ticks and
// hauls home like any other gatherer. On v5 seed 197, ore runs out at about tick 73,800.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };
const landShort = why => why === "No reachable wood or ore for kits. The crew needs new land."
  || ["The waystation kit is staged", "You declined", "District approved", "The new district"].some(text => why?.startsWith(text));
const end = 100000;

const colony = new Colony(configuration);
let driveTick = null;
let short = 0;
let kitsAtOpen = null;
let openTick = null;
let awaySave = null;
let buildSave = null;
let lowestEnergy = Infinity;
let awaySeen = false;
let openedEvent = false;
let lastWork = 0;
let builtOnSite = false;
while (colony.tick < end) {
  colony.step();
  if (driveTick === null && colony.continuity.startedTick !== null) driveTick = colony.tick;
  // The operator approves at the first Ready.
  if (colony.district?.status === "awaiting") assert.equal(colony.approveDistrict(), true);
  if (driveTick !== null && landShort(colony.continuity.decision?.why)) short++;
  // The builder works at the waystation site, not at a stockpile.
  const builder = colony.workers.find(worker => worker.job?.purpose === "waystation-build");
  if (builder && colony.district.site.work > lastWork) {
    assert.ok(builder.tile.join() === colony.district.site.entrance.join(), `waystation built from ${builder.tile} at ${colony.tick}`);
    builtOnSite = true;
  }
  lastWork = colony.district?.site.work ?? 0;
  if (!buildSave && builder && colony.district.site.work > 0) buildSave = colony.exportSave();
  if (openTick === null && colony.district?.status === "open") {
    openTick = colony.tick;
    kitsAtOpen = colony.fabrication.kitsUsed ?? 0;
    openedEvent = colony.events.some(event => event.type === "district-opened" && event.tick === colony.tick);
  }
  if (colony.workers.some(worker => colony.workerAway(worker))) {
    awaySeen = true;
    if (!awaySave && colony.workers.some(worker => colony.workerAway(worker) && worker.job.work > 600)) awaySave = colony.exportSave();
  }
  if (driveTick !== null) for (const worker of colony.workers) lowestEnergy = Math.min(lowestEnergy, worker.energy);
}
const deposits = colony.nodes.filter(node => node.district);
const drawn = deposits.reduce((sum, node) => sum + node.gathered, 0);
const oreDrawn = deposits.find(node => node.item === "Ore").gathered;
const kitsSince = (colony.fabrication.kitsUsed ?? 0) - kitsAtOpen;
console.log(`v5 seed 197: district open at tick ${openTick}; ${drawn} items drawn from it (${oreDrawn} ore); `
  + `${kitsSince} kits fitted since; land short ${(short / (end - driveTick) * 100).toFixed(1)}% of post-drive time.`);

// Before forestry it opened by tick ~79,000. Planted stands now keep the crew supplied longer, so on
// this map the shortage that calls for a district comes later (about tick 94,600).
assert.ok(openTick !== null && openTick < 97000, "the district never opened");
assert.equal(colony.district.status, "open");
assert.equal(colony.district.site.status, "commissioned");
assert.ok(openedEvent, "no district-opened event");
assert.ok(builtOnSite, "no waystation work seen on site");
// The deposits are the ones the seed and edge fix, at the waystation entrance.
assert.deepEqual(deposits.map(node => [node.id, node.item, node.capacity]),
  colony.districtDeposits().map(entry => [entry.id, entry.item, entry.capacity]));
assert.ok(deposits.every(node => node.tile.join() === colony.district.site.entrance.join()));
// The pass marks: ore is drawn from the district, kits are fitted again, and the crew is short
// of land under 3% of post-drive time.
assert.ok(oreDrawn > 0, "no ore drawn from the district");
assert.ok(kitsSince > 0, "no kit fitted after the district opened");
assert.ok(short / (end - driveTick) < 0.03, `land short ${short / (end - driveTick)}`);
assert.ok(awaySeen, "nobody went past the edge");
// The staged kit was used once: the waystation holds exactly its bill.
assert.deepEqual(colony.district.site.staged, { Wood: 4, Stone: 6 });
assert.ok(lowestEnergy > 0, "a worker starved on a trip");
for (const pile of colony.piles()) assert.ok(colony.stockpileFree(pile.id) >= 0);

// Saves taken while building and while a worker is past the edge reload and replay the same.
for (const save of [buildSave, awaySave, colony.exportSave()]) {
  assert.ok(save, "missing save");
  assert.equal(Colony.fromSave(save).exportSave(), save);
  const a = Colony.fromSave(save);
  const b = Colony.fromSave(save);
  for (let tick = 0; tick < 4000; tick++) { a.step(); b.step(); }
  assert.equal(a.exportSave(), b.exportSave());
}

// Forged saves are refused: a bigger district deposit, a deposit before the district is open,
// and a gather past the edge that has run longer than the trip.
const forge = (save, change) => {
  const value = JSON.parse(save);
  change(value);
  return JSON.stringify(value);
};
const final = colony.exportSave();
const index = JSON.parse(final).nodes.findIndex(node => node.district);
assert.throws(() => Colony.fromSave(forge(final, save => { save.nodes[index].capacity += 5; })), /district deposit/);
assert.throws(() => Colony.fromSave(forge(final, save => { save.district.status = "approved"; })), /waystation kit|district/);
assert.throws(() => Colony.fromSave(forge(awaySave, save => {
  const worker = save.workers.find(member => member.job?.stage === "gather" && String(member.job.node).startsWith("district-"));
  worker.job.work = 105 * 3 + 1200 + 1; // past the longest trip at the slowest batch duration
})), /Invalid Frontier save/);

console.log("District open passed: waystation built, district deposits drawn, kits fitted, saves hold.");
