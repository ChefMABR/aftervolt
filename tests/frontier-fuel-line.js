"use strict";

// M4.1 fuel-line diagnostics: each automated stage reports its state, the ledger counts
// charcoal moved per day, a blocked output shows up and clears, and reading any of it
// leaves ticks and saves unchanged.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { ColonyFrameClock } = Colony;
const { FuelLineLedger, FUEL_LINE_STATES, FRONTIER_POWER, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

// Since the pressure goal (pressure ticket 3), kit making uses up the ore in reach on the default
// seed-197 map before the fuel line's late stages run, so this suite plays a map with twice the ore.
const richOre = { ...FRONTIER_PATCH_DEFAULTS, Ore: { ...FRONTIER_PATCH_DEFAULTS.Ore, richness: 200 } };
const configuration = { terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: richOre };
const ids = ["pit", "belt", "splitter", "generator", "furnace"];
const states = colony => Object.fromEntries(colony.fuelLineStages().map(stage => [stage.id, stage.state]));

// A fresh colony has nothing on the line yet.
const colony = new Colony(configuration);
const fresh = colony.fuelLineStages();
assert.deepEqual(fresh.map(stage => stage.id), ids);
assert.ok(fresh.every(stage => stage.state === "absent" && stage.stateLabel === "not built"));
for (const stage of fresh) assert.equal(stage.stateLabel, FUEL_LINE_STATES[stage.state]);

// Run through the page's frame clock with the ledger on its per-tick hook, as world.js does,
// until the belt has fed both the furnace (through the splitter) and the generator.
const ledger = new FuelLineLedger();
const clock = new ColonyFrameClock(colony);
clock.onStep = stepped => ledger.observe(stepped);
const seen = new Set();
// Since tool wear the crew often hand-fills the generator while making kits, so the belt may only
// feed the furnace on this seed. Since kits moved to the powered workshop the generator burns that
// fuel down instead of sitting full, so a generator holding fuel counts as fed; the recovery case
// below forces a belt delivery into the generator.
const generatorFed = () => ledger.total.generator > 0 || colony.power.generator?.fuel > 0;
while (colony.tick < 90000 && !(colony.logistics.splitter?.diverted >= 2 && generatorFed())) {
  clock.advance(500, 1);
  for (const [id, state] of Object.entries(states(colony))) seen.add(`${id}:${state}`);
}
assert.ok(colony.logistics.splitter?.diverted >= 2, `splitter diverted only ${colony.logistics.splitter?.diverted} by tick ${colony.tick}`);
for (const expected of ["pit:running", "belt:running", "splitter:running", "furnace:waiting"]) {
  assert.ok(seen.has(expected), `never saw ${expected}; saw ${[...seen].join(", ")}`);
}

// Conservation: everything loaded onto the belt was delivered or is still on it, and the
// furnace count matches the splitter's own saved counter.
const report = ledger.report(colony);
assert.equal(report.sinceDay, 1);
assert.ok(report.total.pulled > 0 && report.total.furnace > 0 && generatorFed(), JSON.stringify(report.total));
assert.equal(report.total.pulled, report.total.generator + report.total.furnace + colony.legCharcoal());
assert.equal(report.total.furnace, colony.logistics.splitter.diverted);
assert.equal(report.today.day, FuelLineLedger.day(colony));
assert.ok(report.today.pulled + (report.yesterday?.pulled ?? 0) <= report.total.pulled);
console.log(`Fuel line: by tick ${colony.tick} (day ${report.today.day}) loaded ${report.total.pulled}, `
  + `${report.total.generator} to the generator, ${report.total.furnace} to the furnace.`);

// Read-only: two copies of the same save, one read every tick, stay byte-identical.
const saved = colony.exportSave();
const plain = Colony.fromSave(saved);
const watched = Colony.fromSave(saved);
const watcher = new FuelLineLedger();
for (let tick = 0; tick < 3000; tick++) {
  plain.step();
  watched.step();
  watched.fuelLineStages();
  watcher.observe(watched);
  watcher.report(watched);
}
assert.equal(watched.exportSave(), plain.exportSave());
assert.equal(Colony.fromSave(saved).exportSave(), saved);

// Blocked output: both buffers full and charcoal waiting on the belt.
const blocked = Colony.fromSave(saved);
const leg = blocked.logistics.leg;
blocked.power.generator.fuel = FRONTIER_POWER.fuelBuffer;
blocked.industry.furnace.fuel = 4;
leg.belt.fill(null);
leg.belt[leg.belt.length - 1] = "Charcoal";
leg.inserter.cargo = "Charcoal";
leg.inserter.state = "carrying";
blocked.industry.charcoal.output = 4;
blocked.industry.charcoal.autoFed = false;
blocked.power.burnWt = 360000;
const blockedLedger = new FuelLineLedger();
blockedLedger.observe(blocked);
for (let tick = 0; tick < 120; tick++) {
  blocked.step();
  blockedLedger.observe(blocked);
}
let view = states(blocked);
assert.equal(view.belt, "blocked", JSON.stringify(view));
assert.equal(view.generator, "full");
assert.equal(view.furnace, "full");
assert.equal(view.splitter, "blocked");
assert.equal(view.pit, "blocked");
const beltStage = blocked.fuelLineStages().find(stage => stage.id === "belt");
assert.equal(beltStage.stateLabel, "output full");
assert.match(beltStage.detail, /generator buffer is full/);
assert.equal(blockedLedger.report(blocked).total.generator, 0, "nothing moves while the output is full");

// Clear the blockage: the generator burns its buffer down, the belt delivers and the
// ledger counts the recovery.
blocked.power.generator.fuel = 0;
blocked.power.burnWt = 360000;
let recovered = false;
for (let tick = 0; tick < 600 && !recovered; tick++) {
  blocked.step();
  blockedLedger.observe(blocked);
  recovered = blockedLedger.report(blocked).total.generator > 0;
}
assert.ok(recovered, "the belt delivered after the generator buffer drained");
view = states(blocked);
assert.notEqual(view.belt, "blocked");
assert.notEqual(view.generator, "full");

// Unpowered: charcoal on the belt and no fuel or stored energy left.
const dark = Colony.fromSave(saved);
dark.logistics.leg.belt[0] = "Charcoal";
dark.power.burnWt = 0;
dark.power.generator.fuel = 0;
dark.step();
view = states(dark);
assert.equal(view.belt, "unpowered", JSON.stringify(view));
assert.equal(view.generator, "waiting");

// A splitter with charcoal waiting but too little power to move it reports unpowered.
const starved = Colony.fromSave(saved);
starved.industry.furnace.fuel = 0;
starved.logistics.leg.belt[starved.logistics.splitter.tileIndex] = "Charcoal";
starved.logistics.splitter.divertWork = 0;
starved.power.reading = { ...starved.power.reading, splitterAllocatedW: 0 };
assert.equal(states(starved).splitter, "unpowered");
starved.power.reading.splitterAllocatedW = FRONTIER_POWER.splitterWatts;
assert.equal(states(starved).splitter, "running");

// Changing the day length restarts the per-day counts instead of moving them to another day.
const paced = Colony.fromSave(saved);
const pacedLedger = new FuelLineLedger();
pacedLedger.observe(paced);
paced.step();
pacedLedger.observe(paced);
pacedLedger.days.set(FuelLineLedger.day(paced), { day: FuelLineLedger.day(paced), pulled: 1, generator: 1, furnace: 0 });
paced.setPace({ dayLength: 2 });
paced.step();
pacedLedger.observe(paced);
assert.equal(pacedLedger.days.size, 0);
assert.equal(pacedLedger.report(paced).sinceDay, FuelLineLedger.day(paced));

// A reload or gap in ticks restarts the counts instead of inventing moves.
const restarted = new FuelLineLedger();
restarted.observe(colony);
const reloaded = Colony.fromSave(saved);
restarted.observe(reloaded);
assert.deepEqual(restarted.report(reloaded).total, { pulled: 0, generator: 0, furnace: 0 });
assert.deepEqual(restarted.report(colony).total, { pulled: 0, generator: 0, furnace: 0 }, "a stale colony reports nothing");

console.log("Fuel-line diagnostics passed: stage states, per-day charcoal counts, blocked output and recovery, unpowered belt, read-only.");
