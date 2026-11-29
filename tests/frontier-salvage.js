"use strict";

// M5.6 ticket 4: ruin salvage. With `salvage: true` the foundry ruins near camp hold scrap piles, the crew
// builds a salvage bench once the furnace runs and makes radio parts from the scrap. With salvage off
// nothing changes. Saves keep the bench, the scrap and the parts, refuse forged ones, and a schema 10 save
// still loads.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, SCRAP_PILES, SALVAGE_BATCHES } = require("../frontier");

const configuration = extra => ({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, ...extra });

// Salvage off: no scrap, no bench.
const plain = new Colony(configuration({}));
assert.equal(plain.nodes.some(node => node.item === "Scrap"), false);
assert.equal(plain.industry.salvage, null);
assert.equal(plain.salvageOn(), false);
assert.equal(plain.salvageBatchTarget(), 0);

const colony = new Colony(configuration({ salvage: true }));
assert.equal(colony.configuration.salvage, true);

// Scrap piles: SCRAP_PILES of them, on ruin ground, apart from each other, reachable and finite.
const piles = colony.nodes.filter(node => node.item === "Scrap");
assert.equal(piles.length, SCRAP_PILES);
for (const pile of piles) {
  assert.equal(colony.map.biomeAt(...pile.tile), "foundry", "a pile is in the ruins");
  assert.ok(colony.walkable(pile.tile));
  assert.ok(colony.workers.every(worker => colony.route(worker.tile, pile.tile) !== null), "a pile is reachable");
  assert.equal(pile.recovery, 0, "ruins do not grow back");
}

let furnaceTick = null;
let benchTick = null;
let midSave = null;
while (colony.tick < 40000) {
  colony.step();
  if (furnaceTick === null && colony.industry.furnace?.status === "commissioned") furnaceTick = colony.tick;
  if (benchTick === null && colony.industry.salvage?.status === "commissioned") benchTick = colony.tick;
  if (!midSave && colony.industry.salvage?.batches === 1) midSave = colony.exportSave();
  if (colony.tick % 10000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}
assert.ok(furnaceTick !== null && benchTick > furnaceTick, "the bench follows the furnace");
const bench = colony.industry.salvage;
assert.equal(bench.status, "commissioned");
assert.match(bench.reason, /scrap/i);
assert.equal(bench.batches, SALVAGE_BATCHES);
assert.equal(colony.salvageBatchTarget(), SALVAGE_BATCHES);
assert.equal(bench.output + colony.stored("Radio parts") + colony.workers.reduce((sum, worker) => sum + worker.cargo["Radio parts"], 0),
  SALVAGE_BATCHES * 2, "every part is accounted for");
assert.equal(colony.nodes.filter(node => node.item === "Scrap").reduce((sum, node) => sum + node.gathered, 0), SALVAGE_BATCHES * 3 + bench.input);

// Resuming from a mid-run save is deterministic.
assert.ok(midSave, "a mid-run save was taken");
const replay = Colony.fromSave(midSave);
const reference = Colony.fromSave(midSave);
for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
assert.equal(replay.exportSave(), reference.exportSave());

// A schema 10 save (no salvage) still loads and upgrades.
const older = new Colony(configuration({}));
while (older.tick < 20000) older.step();
const legacy = JSON.parse(older.exportSave());
legacy.schemaVersion = 10;
delete legacy.industry.salvage;
for (const kind of ["joinery", "loom", "press"]) delete legacy.industry[kind]; delete legacy.industry.kitchen; delete legacy.industry.jetty;
for (const inventory of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) { delete inventory.Scrap; delete inventory["Radio parts"]; for (const item of ["Reeds", "Furniture", "Clothing", "Lamp oil", "Fish", "Stew"]) delete inventory[item]; }
const migrated = Colony.fromSave(JSON.stringify(legacy));
assert.equal(JSON.parse(migrated.exportSave()).schemaVersion, 21);
assert.equal(migrated.industry.salvage, null);
assert.equal(migrated.exportSave(), older.exportSave());

// Forged saves are refused.
const save = colony.exportSave();
const forged = (change, label) => {
  const copy = JSON.parse(save);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.storage["Radio parts"] += 1; }, "a part from nowhere");
forged(copy => { copy.workers[0].cargo.Scrap = 1; copy.workers[0].cargo.Wood = 0; }, "scrap from nowhere");
forged(copy => { copy.industry.salvage.batches += 1; }, "a batch with no parts");
forged(copy => { copy.industry.salvage.input += 3; }, "scrap from nowhere in the bench");
forged(copy => { delete copy.configuration.salvage; }, "a bench with salvage off");
forged(copy => { copy.industry.furnace.status = "supplying"; }, "a bench before the furnace");

console.log(`salvage: bench ${benchTick}, ${bench.batches} batches, ${colony.stored("Radio parts")} stored, ${piles.length} piles`);
