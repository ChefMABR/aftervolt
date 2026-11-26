"use strict";

// Pressure follow-up: after the drive, tool kits are made at the electrified workshop. Each kit
// takes SHOP_KIT_WORK times the bench recipe's work and holds the workshop's 60 W load while it
// runs, so kit demand turns into generator fuel. The bench makes kits while the shop has no power.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };
const colony = new Colony(configuration);
let shopKitSave = null;
let shopKits = 0;
let benchKitsAfterDrive = 0;
let loadTicks = 0;
let postDrive = 0;
let burnedAtDrive = null;
while (colony.tick < 60000) {
  const before = new Map(colony.workers.map(worker => [worker.name, worker.job]));
  colony.step();
  if (colony.continuity.startedTick === null) {
    // Before the drive every kit is a bench kit, exactly as before.
    assert.equal(colony.kitStation(), "bench");
    continue;
  }
  burnedAtDrive ??= colony.power.burned;
  postDrive++;
  if ((colony.power.reading?.demandW ?? 0) > 0) loadTicks++;
  for (const worker of colony.workers) {
    const job = worker.job;
    if (job?.stage !== "fabricate" || job.recipe !== "replacement" || job === before.get(worker.name)) continue;
    if (job.station === "workshop") shopKits++;
    else benchKitsAfterDrive++;
  }
  const running = colony.workers.find(({ job }) => job?.stage === "fabricate" && job.station === "workshop" && job.started);
  if (!shopKitSave && running && running.job.work > 0) shopKitSave = colony.exportSave();
}
assert.ok(shopKits >= 5, `only ${shopKits} kits started at the workshop`);
assert.ok(shopKits > benchKitsAfterDrive, `${shopKits} workshop kits vs ${benchKitsAfterDrive} bench kits after the drive`);
assert.ok(loadTicks > postDrive * 0.15, `power drawn in ${loadTicks}/${postDrive} post-drive ticks`);
assert.ok(colony.power.burned - burnedAtDrive >= 2, `only ${colony.power.burned - burnedAtDrive} charcoal burned after the drive`);
console.log(`Workshop kits: ${shopKits} kits at the workshop and ${benchKitsAfterDrive} at the bench after the drive; `
  + `power drawn in ${loadTicks}/${postDrive} post-drive ticks; ${colony.power.burned - burnedAtDrive} charcoal burned.`);

// A save taken on the tick a workshop kit starts, before any power is allocated to it, still loads.
const zeroWork = new Colony(configuration);
let zeroSave = null;
while (zeroWork.tick < 40000 && !zeroSave) {
  zeroWork.step();
  const job = zeroWork.workers.find(worker => worker.job?.stage === "fabricate" && worker.job.station === "workshop"
    && worker.job.recipe === "replacement")?.job;
  if (job?.started && job.work === 0) zeroSave = zeroWork.exportSave();
}
assert.ok(zeroSave, "never saw a workshop kit started with zero work");
assert.equal(Colony.fromSave(zeroSave).exportSave(), zeroSave);

// Only one kit is made at a time across the two stations, even when the bench takes over.
const overlap = Colony.fromSave(zeroSave);
overlap.power.generator.fuel = 0;
overlap.power.burnWt = 0;
const idle = overlap.workers.find(worker => !worker.job) ?? overlap.workers.find(worker => worker.job?.stage !== "fabricate");
idle.job = null;
assert.equal(overlap.chooseWorkshopWork(idle) && idle.job?.recipe === "replacement", false);

// A save taken mid-kit at the workshop reloads and replays to the same state.
assert.ok(shopKitSave, "never saved with a kit running at the workshop");
const replayA = Colony.fromSave(shopKitSave);
assert.equal(replayA.exportSave(), shopKitSave);
const replayB = Colony.fromSave(shopKitSave);
for (let tick = 0; tick < 5000; tick++) {
  replayA.step();
  replayB.step();
}
assert.equal(replayA.exportSave(), replayB.exportSave());
assert.equal(Colony.fromSave(replayA.exportSave()).exportSave(), replayA.exportSave());

// A worn-out generator sends kit making back to the bench.
const dark = Colony.fromSave(shopKitSave);
assert.equal(dark.kitStation(), "workshop");
dark.power.generator.fuel = 0;
dark.power.burnWt = 0;
assert.equal(dark.kitStation(), "bench");
assert.equal(dark.kitShopInput("Boards"), 0);

// Kit inputs already in the bench buffer are finished at the bench.
const benchHeld = Colony.fromSave(shopKitSave);
benchHeld.fabrication.input.Boards = 1;
assert.equal(benchHeld.kitStation(), "bench");

// A workshop saved before kits moved there (no Boards input, no Tool kits output) still loads.
const legacy = JSON.parse(shopKitSave);
const runningJob = legacy.workers.find(worker => worker.job?.stage === "fabricate").job;
assert.equal(runningJob.station, "workshop");
assert.equal(legacy.workshop.input.Boards, 0);
delete legacy.workshop.input.Boards;
if (!legacy.workshop.output["Tool kits"]) delete legacy.workshop.output["Tool kits"];
const loaded = Colony.fromSave(JSON.stringify(legacy));
assert.equal(loaded.workshop.input.Boards, 0);
assert.ok(Object.hasOwn(loaded.workshop.output, "Tool kits"));

// Forged: a kit job at the workshop cannot claim more work than the shop recipe allows at the
// slowest batch duration (3).
const forged = JSON.parse(shopKitSave);
forged.workers.find(worker => worker.job?.stage === "fabricate").job.work = 240 * 5 * 3;
assert.throws(() => Colony.fromSave(JSON.stringify(forged)), /fabrication batch/);
console.log("Workshop kits passed: kits move to the workshop after the drive, power is drawn, save replay, "
  + "bench fallback without power, legacy workshops load, and forged work rejected.");
