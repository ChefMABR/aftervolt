"use strict";

// M5.6 ticket 6: upgrades and upkeep. With `upkeep: true` the kiln, glassworks, salvage bench, joinery, loom and lamp
// press wear out after WEAR_BATCHES batches and stop until the crew mends them (boards from a stockpile, then a short
// downtime). Once a station has worn, the workbench is upgraded in place to a carpentry shop that makes repairs cheaper.
// Off, nothing changes. Saves keep it all and refuse forged ones.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, WEAR_BATCHES, REPAIR_COST, SHOP_REPAIR_COST, SHOP_COST, REPAIR_TICKS } = require("../frontier");

const configuration = extra => ({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, ...extra });
const chains = { bricks: true, glass: true, salvage: true, comforts: true };

// Off: nothing wears, nothing is saved.
const plain = new Colony(configuration(chains));
assert.equal(plain.upkeepOn(), false);
assert.equal(plain.stationDown("kiln"), false);
assert.equal(plain.upkeepBoardsNeeded(), 0);
assert.equal(JSON.parse(plain.exportSave()).upkeep, undefined);

const colony = new Colony(configuration({ ...chains, upkeep: true }));
assert.equal(colony.upkeepOn(), true);
let shopTick = null;
let firstRepair = null;
let repairsAtShop = null;
let midSave = null;
const worn = new Set();
while (colony.tick < 260000) {
  colony.step();
  for (const kind of ["kiln", "glassworks", "salvage", "joinery", "loom", "press"]) {
    if (colony.stationWorn(kind)) worn.add(kind);
    // A worn or mended station never starts a batch.
    if (colony.stationDown(kind)) assert.equal(colony.industryOperator(kind)?.job.started === true && colony.industryOperator(kind).job.work === 0, false);
  }
  const u = colony.upkeep;
  if (firstRepair === null && u.repairs > 0) firstRepair = { tick: colony.tick, boards: u.boards };
  if (shopTick === null && u.shop) { shopTick = colony.tick; repairsAtShop = u.repairs; }
  if (!midSave && u.repairs > 0) midSave = colony.exportSave();
  if (colony.tick % 20000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}
assert.ok(worn.size > 0, "a station wore out");
assert.ok(firstRepair, "a worn station was repaired");
assert.equal(firstRepair.boards, REPAIR_COST.Boards, "the first repair costs the full bill");
assert.ok(shopTick !== null && shopTick > firstRepair.tick, "the shop is built after the first wear");
assert.equal(colony.upkeep.shop, true);
const u = colony.upkeep;
assert.equal(u.boards, repairsAtShop * REPAIR_COST.Boards + SHOP_COST.Boards + (u.repairs - repairsAtShop) * SHOP_REPAIR_COST.Boards, "boards spent add up");
assert.ok(u.boards >= u.repairs * SHOP_REPAIR_COST.Boards + SHOP_COST.Boards);
for (const [kind, batches] of Object.entries(u.repaired)) assert.ok(batches <= colony.industry[kind].batches);
assert.ok(Object.values(u.until).every(until => until <= colony.tick + REPAIR_TICKS));

// A repair stands the station down for REPAIR_TICKS: repaired and untouched means it can work again.
const mended = Object.keys(u.until).find(kind => u.until[kind] > 0);
if (mended) assert.equal(colony.stationDown(mended), colony.tick < u.until[mended] || colony.stationWorn(mended));

// Saves round trip, load mid-run, and refuse forged records.
const final = colony.exportSave();
assert.equal(Colony.fromSave(final).exportSave(), final);
assert.ok(Colony.fromSave(midSave));
const forge = change => { const save = JSON.parse(final); change(save); return JSON.stringify(save); };
assert.throws(() => Colony.fromSave(forge(save => { delete save.upkeep; })), /upkeep record/);
assert.throws(() => Colony.fromSave(forge(save => { save.upkeep.boards += 1; })), /upkeep|board accounting/);
assert.throws(() => Colony.fromSave(forge(save => { save.upkeep.repaired.kiln = 9999; })), /upkeep/);
assert.throws(() => Colony.fromSave(forge(save => { save.upkeep.until.nonsense = 1; })), /upkeep/);
assert.throws(() => Colony.fromSave(forge(save => { save.upkeep.boards = 0; })), /upkeep/);
assert.throws(() => Colony.fromSave(JSON.stringify({ ...JSON.parse(plain.exportSave()), upkeep: u })), /upkeep record/);
console.log(`frontier-upkeep ok: worn ${[...worn].join(", ")}; ${u.repairs} repairs, ${u.boards} boards; shop at ${shopTick}`);
