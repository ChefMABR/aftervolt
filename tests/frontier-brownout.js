"use strict";

// M4 gate: a brownout throttles production and recovers predictably.
// 1. Overload: when the loads ask for more than the generator's 100 W, the fuel belt and splitter
//    are served first and the workshop and charcoal pit share the rest in proportion, so both slow
//    by the same fraction instead of the pit stopping. Full speed returns the tick the load drops.
// 2. Fuel-out: an emptied generator gets a refill pit batch and the crew carries the charcoal
//    back, so powered work resumes on its own, the same way on every run of the same save.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_POWER, FRONTIER_PATCH_DEFAULTS: D } = require("../frontier");

assert.equal(FRONTIER_POWER.ratedWatts, 100);
assert.equal(FRONTIER_POWER.refillBelow, 1);

// Allocation rules on their own.
const probe = new Colony({ terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5, size: "standard", seed: 197,
  patchSettings: D });
const share = (supply, demand) => probe.allocatePower(supply, { leg: 0, splitter: 0, workshop: 0, pit: 0, ...demand });
assert.deepEqual(share(100, { leg: 20, splitter: 5, workshop: 60, pit: 40 }),
  { legAllocatedW: 20, splitterAllocatedW: 5, allocatedW: 45, pitAllocatedW: 30 }, "125 W on 100 W: production at 75%");
assert.deepEqual(share(100, { leg: 20, workshop: 60, pit: 40 }),
  { legAllocatedW: 20, splitterAllocatedW: 0, allocatedW: 48, pitAllocatedW: 32 }, "120 W on 100 W: production at 80%");
assert.deepEqual(share(100, { workshop: 60, pit: 40 }),
  { legAllocatedW: 0, splitterAllocatedW: 0, allocatedW: 60, pitAllocatedW: 40 }, "no shortfall, full power");
assert.deepEqual(share(50, { workshop: 60, pit: 40 }),
  { legAllocatedW: 0, splitterAllocatedW: 0, allocatedW: 50, pitAllocatedW: 0 }, "pit share under 30 W: dropped, workshop takes it");
assert.deepEqual(share(40, { workshop: 60, pit: 40 }),
  { legAllocatedW: 0, splitterAllocatedW: 0, allocatedW: 40, pitAllocatedW: 0 }, "both shares under the minimum: the pit drops first");
assert.deepEqual(share(20, { workshop: 60 }),
  { legAllocatedW: 0, splitterAllocatedW: 0, allocatedW: 20, pitAllocatedW: 0 }, "a lone load keeps its short share");
assert.deepEqual(share(15, { leg: 20, pit: 40 }),
  { legAllocatedW: 15, splitterAllocatedW: 0, allocatedW: 0, pitAllocatedW: 0 }, "the fuel belt is served first");

// The fuel-line suites' map (seed 197, Ore richness 200), where the automated pit and the
// workshop's kits run together late in the run.
const rich = { ...D, Ore: { ...D.Ore, richness: 200 } };
const configuration = { terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: rich };
const colony = new Colony(configuration);
const kitOperator = run => run.workers.find(({ job }) => job?.stage === "fabricate" && job.station === "workshop" && job.started);
const bothRunning = run => {
  const reading = run.power.reading;
  const pit = run.industry.charcoal;
  return reading?.allocatedW === 60 && reading.pitAllocatedW === 40 && pit?.autoFed && pit.output + 2 <= 4
    && pit.autoWork < 200 && run.power.generator.fuel >= 1 && !run.legCharcoal() && !run.legPowerDemand() && kitOperator(run);
};
let underpowered = 0;
let overloads = 0;
while (colony.tick < 90000 && !bothRunning(colony)) {
  colony.step();
  const { connection, demandW } = colony.power.reading;
  if (connection === "underpowered" && demandW <= 100 && colony.power.generator.fuel > 0) underpowered++;
  if (connection === "underpowered" && demandW > 100) overloads++;
}
assert.ok(bothRunning(colony), `workshop and pit never ran together by tick ${colony.tick}`);
// A generator that still holds charcoal tops up before the remainder runs short, so a run that
// never overloads never reads underpowered (it used to for a tick before each new charcoal).
assert.equal(underpowered, 0, "no brownout tick while the generator held fuel");
const before = colony.exportSave();
console.log(`Workshop kit and automated pit both running at tick ${colony.tick}; ${overloads} overload ticks on the way.`);

// 1. Overload. Charcoal from the generator goes onto the fuel belt (accounting still balances),
// so the belt asks for its 20 W on top of the workshop's 60 W and the pit's 40 W.
const spiked = Colony.fromSave(before);
spiked.power.generator.fuel--;
spiked.logistics.leg.belt[0] = "Charcoal";
const twin = Colony.fromSave(before);
const operator = kitOperator(spiked);
const twinOperator = kitOperator(twin);
const work = [operator.job.work, twinOperator.job.work, spiked.industry.charcoal.autoWork, twin.industry.charcoal.autoWork];
spiked.step();
twin.step();
let reading = spiked.power.reading;
assert.ok(reading.demandW > 100, `demand ${reading.demandW} W`);
assert.equal(reading.connection, "underpowered");
assert.equal(reading.legAllocatedW, 20, "the fuel belt keeps full power");
const production = 100 - reading.legAllocatedW - reading.splitterAllocatedW;
assert.equal(reading.allocatedW + reading.pitAllocatedW, production);
assert.ok(reading.pitAllocatedW >= 30, `pit got ${reading.pitAllocatedW} W and keeps running (it stopped at 20 W before)`);
assert.ok(Math.abs(reading.allocatedW / 60 - reading.pitAllocatedW / 40) <= 1 / 40, "both slow by the same fraction");
// The reported speed is production's share (workshop and pit), not the whole grid's.
assert.equal(reading.throttle, Math.floor(production * 100 / (reading.loadsW.workshop + reading.loadsW.pit)));
assert.equal(reading.throttle, Math.floor(reading.pitAllocatedW * 100 / 40));
// Work goes up by the allocated fraction of what the same tick does at full power.
const shopRate = (operator.job.work - work[0]) / (twinOperator.job.work - work[1]);
const pitRate = (spiked.industry.charcoal.autoWork - work[2]) / (twin.industry.charcoal.autoWork - work[3]);
assert.ok(Math.abs(shopRate - reading.allocatedW / 60) < 1e-9, `workshop at ${shopRate}`);
assert.ok(Math.abs(pitRate - reading.pitAllocatedW / 40) < 1e-9, `pit at ${pitRate}`);
const throttled = reading.throttle;

// Mid-brownout save round-trips and replays tick for tick.
const midSave = spiked.exportSave();
const replay = Colony.fromSave(midSave);
assert.equal(replay.exportSave(), midSave);

// Every tick of the spike follows the same rule, and full power returns the tick demand fits.
let spikeTicks = 1;
let recoveredAt = null;
for (let i = 0; i < 3000 && recoveredAt === null; i++) {
  spiked.step();
  replay.step();
  reading = spiked.power.reading;
  const demand = reading.loadsW;
  if (reading.demandW > 100) {
    spikeTicks++;
    assert.equal(reading.connection, "underpowered");
    assert.equal(reading.legAllocatedW, demand.leg);
  } else {
    // Back under the rating: every load gets what it asked for on this very tick.
    assert.equal(reading.allocatedW, demand.workshop);
    assert.equal(reading.pitAllocatedW, demand.pit);
    assert.equal(reading.legAllocatedW, demand.leg);
    assert.equal(reading.throttle, 100);
    recoveredAt = spiked.tick;
  }
}
assert.ok(recoveredAt !== null, "the overload ended");
assert.equal(replay.exportSave(), spiked.exportSave(), "the reloaded copy replays the spike exactly");
console.log(`Overload: ${spikeTicks} ticks at ${throttled}% for the workshop and the pit, full power again at tick ${recoveredAt}.`);

// 2. Fuel-out. Burn off the generator's charcoal (accounting still balances) and let the crew react.
const drain = run => {
  run.power.burned += run.power.generator.fuel;
  run.power.generator.fuel = 0;
  run.power.burnWt = 0;
};
// Wait until the pit is idle with nothing in its output, so no charcoal is already on its way.
const empty = Colony.fromSave(before);
const pitIdle = run => !run.industry.charcoal.autoFed && !run.industryOperator("charcoal") && !run.industry.charcoal.output
  && !run.legCharcoal() && !run.workers.some(({ job }) => job?.purpose === "power-fuel");
while (empty.tick < colony.tick + 20000 && !pitIdle(empty)) empty.step();
assert.ok(pitIdle(empty), "the pit went idle");
const drainedAt = empty.tick;
drain(empty);
assert.equal(Colony.fromSave(empty.exportSave()).exportSave(), empty.exportSave(), "a drained save is valid");
assert.equal(empty.generatorRefillBatches(), 1, "an empty generator owes a refill batch");
const refillTarget = empty.industryBatchTarget("charcoal");
assert.ok(refillTarget > empty.industry.charcoal.batches, "the pit target rises for the refill");
const copy = Colony.fromSave(empty.exportSave());
const states = {};
let refuelled = null;
let resumed = null;
for (let i = 0; i < 12000 && resumed === null; i++) {
  empty.step();
  copy.step();
  states[empty.power.reading.connection] = (states[empty.power.reading.connection] ?? 0) + 1;
  if (refuelled === null && empty.power.generator.fuel > 0) refuelled = empty.tick;
  if (refuelled !== null && empty.power.reading.connection === "burning") resumed = empty.tick;
  if (i % 3000 === 0) assert.equal(Colony.fromSave(empty.exportSave()).exportSave(), empty.exportSave(), "valid save mid-recovery");
}
assert.ok(refuelled !== null, "the crew refuelled the generator");
assert.ok(resumed !== null, "powered work resumed");
assert.ok(refuelled - drainedAt <= 9000, `refuelled ${refuelled - drainedAt} ticks after going empty (one sim day is about 9,000)`);
assert.equal(copy.exportSave(), empty.exportSave(), "two runs of the same drained save recover identically");
console.log(`Fuel-out at tick ${drainedAt}: refuelled after ${refuelled - drainedAt} ticks, powered work back after ${resumed - drainedAt}; `
  + `${Object.entries(states).map(([state, ticks]) => `${state} ${ticks}`).join(", ")}.`);

// A refill is owed only after the drive and only while it is short.
const fresh = new Colony(configuration);
assert.equal(fresh.generatorRefillBatches(), 0, "no refill before the generator exists");
const full = Colony.fromSave(before);
assert.ok(full.power.generator.fuel >= 1);
assert.equal(full.generatorRefillBatches(), 0, "no refill while the generator still holds charcoal");

// Save caps: a forged pit batch count beyond the refills that burned charcoal allows is refused.
const forged = JSON.parse(before);
forged.industry.charcoal.batches += 8 + Math.ceil(forged.power.burned / 2) + 40;
assert.throws(() => Colony.fromSave(JSON.stringify(forged)));

console.log("Frontier brownout: overload throttles by share, fuel-out recovers by a refill batch.");
