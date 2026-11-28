"use strict";

// M6 Research ticket 3 `paper-instruments`: Paper (the loom's second weave, from reeds) and Instruments (glass
// and fittings at the workshop) are made only when the field lab asks. No lab stands yet, so a run never makes
// either; this suite forges the lab's asks once the loom and workshop stand and checks the crew makes them, the
// loom goes back to clothing, saves round-trip and refuse forged supplies, and a schema 14 save loads.
const assert = require("node:assert/strict");
const { FrontierColony, LAB_SUPPLIES, FITTINGS_BATCH_TARGET } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, roundTrip, forge } = require("./helpers");

// Crew picks off (ticket 7): no project is picked, so no lab ever asks on its own.
const flags = { ...NEW_COLONY, research: true, crewPicks: false };

// Research off: the loom has no weave, nothing is owed and the save has no weave.
const off = new Colony(frontierConfig({ flags: NEW_COLONY }));
assert.equal(off.labOwed("Paper"), 0);
assert.deepEqual(off.loomRecord(), {});

// Research on with no lab: nothing is owed, so nothing is made.
const quiet = new Colony(frontierConfig({ flags }));
assert.deepEqual(quiet.labAsks(), { Paper: 0, Instruments: 0 });
assert.equal(quiet.labOwed("Paper") + quiet.labOwed("Instruments"), 0);

// A forged lab: once the loom and the workshop both stand, it asks for 4 paper and 6 instruments in hand. Six instruments
// take more fittings than the drive's line leaves spare, so the bench (and the furnace behind it) makes more.
const ASKS = { Paper: 4, Instruments: 6 };
const original = FrontierColony.prototype.labAsks;
FrontierColony.prototype.labAsks = function () {
  const ready = this.industry.loom?.status === "commissioned" && this.workshop?.status === "commissioned";
  return ready ? ASKS : { Paper: 0, Instruments: 0 };
};
try {
  const colony = new Colony(frontierConfig({ flags }));
  let askedTick = null;
  let paperTick = null;
  let instrumentsTick = null;
  let clothingAfter = null;
  let weavingSave = null;
  while (colony.tick < 260000 && (instrumentsTick === null || paperTick === null || clothingAfter === null)) {
    colony.step();
    const loom = colony.industry.loom;
    if (askedTick === null && colony.labAsks().Paper) {
      askedTick = colony.tick;
      assert.equal(loom.woven.Paper, 0, "no paper before the lab asks");
      assert.equal(colony.fabrication.batches.instruments, 0, "no instruments before the lab asks");
    }
    if (!weavingSave && loom?.weave === "Paper" && colony.industryOperator("loom")?.job.started) weavingSave = colony.exportSave();
    if (paperTick === null && colony.stored("Paper") >= ASKS.Paper) paperTick = colony.tick;
    if (instrumentsTick === null && colony.stored("Instruments") >= ASKS.Instruments) instrumentsTick = colony.tick;
    if (paperTick !== null && clothingAfter === null && loom.weave === "Clothing" && loom.woven.Clothing > 0) clothingAfter = colony.tick;
    if (colony.tick % 20000 === 0) roundTrip(colony, `round trip at ${colony.tick}`);
  }
  assert.ok(askedTick, "the loom and workshop stand");
  assert.ok(paperTick, `the loom weaves the lab's paper (asked at ${askedTick})`);
  assert.ok(instrumentsTick, `the workshop makes the lab's instruments (asked at ${askedTick})`);
  assert.ok(clothingAfter, "the loom goes back to clothing");
  const loom = colony.industry.loom;
  assert.equal(loom.woven.Clothing + loom.woven.Paper, loom.batches);
  assert.equal(loom.woven.Paper, Math.ceil(ASKS.Paper / 2), "no more paper than asked");
  assert.equal(colony.fabrication.batches.instruments, ASKS.Instruments, "no more instruments than asked");
  assert.ok(colony.fabrication.batches.fittings > FITTINGS_BATCH_TARGET, "the bench made fittings for the lab");
  assert.equal(colony.labOwed("Paper") + colony.labOwed("Instruments"), 0);
  console.log(`lab asks at ${askedTick}: paper by ${paperTick}, instruments by ${instrumentsTick}, clothing again by ${clothingAfter}, fittings batches ${colony.fabrication.batches.fittings}, glass batches ${colony.industry.glassworks.batches}`);

  // A save taken mid-weave replays the same.
  assert.ok(weavingSave, "a save mid paper batch");
  const replay = Colony.fromSave(weavingSave);
  const reference = Colony.fromSave(weavingSave);
  for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
  assert.equal(replay.exportSave(), reference.exportSave());

  // Forged supplies are refused.
  const refused = (change, label, reason = /lab supplies accounting/) => assert.throws(forge(colony, change), reason, label);
  const pile = save => [save.storage, ...save.extraPiles.map(entry => entry.inventory)].find(inventory => inventory?.Paper && inventory.Instruments);
  refused(save => { pile(save).Paper -= 1; }, "a sheet of paper lost");
  refused(save => { pile(save).Instruments -= 1; }, "an instrument lost");
  refused(save => { save.fabrication.batches.instruments += 1; }, "an instrument made and lost", /Invalid Frontier save/);
  refused(save => { save.industry.loom.woven.Paper += 1; }, "woven batches that do not add up", /loom weave/);
  refused(save => { save.industry.loom.weave = "Rope"; }, "an unknown weave", /loom weave/);
  refused(save => { save.harvested.Paper = 1; save.storage.Paper += 1; }, "paper gathered", /Invalid Frontier save/);

  // A schema 14 research save (before this ticket) loads: no weave, no supplies, no instrument slots.
  const early = new Colony(frontierConfig({ flags }));
  while (early.industry.loom?.status !== "commissioned" || !early.workshop) early.step();
  const legacy = JSON.parse(early.exportSave());
  legacy.schemaVersion = 14;
  delete legacy.industry.loom.weave;
  delete legacy.industry.loom.woven;
  delete legacy.fabrication.batches.instruments;
  delete legacy.workshop.input.Glass;
  delete legacy.workshop.output.Instruments;
  for (const inventory of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) for (const item of LAB_SUPPLIES) delete inventory[item];
  assert.equal(Colony.fromSave(JSON.stringify(legacy)).exportSave(), early.exportSave(), "a schema 14 save upgrades");

  // A research-off save with a weave is refused.
  const plain = new Colony(frontierConfig({ flags: NEW_COLONY }));
  while (plain.industry.loom?.status !== "commissioned") plain.step();
  assert.equal(JSON.parse(plain.exportSave()).industry.loom.weave, undefined);
  assert.throws(forge(plain, save => { save.industry.loom.weave = "Clothing"; save.industry.loom.woven = { Clothing: save.industry.loom.batches, Paper: 0 }; }), /loom weave/);
} finally {
  FrontierColony.prototype.labAsks = original;
}
console.log("lab-supplies ok");
