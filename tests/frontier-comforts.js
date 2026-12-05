"use strict";

// M5.6 ticket 5: goods the crew uses. With `comforts: true` (and glass on) reed beds grow on the shore, and once
// the glassworks fires the crew builds a joinery, a loom and a lamp press, then uses the goods: furniture once for
// each worker, clothes that wear out, lamps (a pane of glass each) that burn oil every night. With stakes on each
// comfort lifts morale. Off, nothing changes. Saves keep it all, refuse forged ones, and a schema 11 save loads.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, REED_BEDS, CLOTHES_DAYS, COMFORT_KINDS } = require("../frontier");

const configuration = extra => ({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, ...extra });

// Comforts off, or comforts without glass: no reeds, no stations.
for (const extra of [{ bricks: true, glass: true }, { comforts: true }, { bricks: true, comforts: true }]) {
  const plain = new Colony(configuration(extra));
  assert.equal(plain.nodes.some(node => node.item === "Reeds"), false);
  assert.equal(plain.comfortsOn(), false);
  assert.equal(plain.comfortBatchTarget("loom"), 0);
  assert.equal(plain.moraleComforts(plain.workers[0]), null);
}

const colony = new Colony(configuration({ bricks: true, glass: true, comforts: true, stakes: true }));
assert.equal(colony.comfortsOn(), true);
const beds = colony.nodes.filter(node => node.item === "Reeds");
assert.equal(beds.length, REED_BEDS);
for (const bed of beds) {
  const [x, y] = bed.tile;
  assert.ok(colony.walkable(bed.tile) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => colony.map.water(x + dx, y + dy)), "a bed is on the shore");
  assert.ok(colony.workers.every(worker => colony.route(worker.tile, bed.tile) !== null) && bed.recovery > 0);
}
assert.equal(new Set(colony.nodes.map(node => node.tile.join(","))).size, colony.nodes.length, "no two nodes share a tile");

const built = {};
let glassworksTick = null;
let midSave = null;
let lampSave = null;
let lowest = 100;
let comfortable = 0;
while (colony.tick < 220000) {
  colony.step();
  for (const kind of COMFORT_KINDS) if (!built[kind] && colony.industry[kind]?.status === "commissioned") built[kind] = colony.tick;
  if (glassworksTick === null && colony.industry.glassworks?.status === "commissioned") glassworksTick = colony.tick;
  const c = colony.comforts;
  if (!midSave && c.furnished > 0 && c.issued > 0) midSave = colony.exportSave();
  if (!lampSave && c.lit > 0) lampSave = colony.exportSave();
  if (colony.tick % 20000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
  if (colony.tick % 500 === 0 && colony.tick > 100000) {
    for (const worker of colony.workers) {
      const reason = colony.moraleComforts(worker);
      if (reason.pull > 0) comfortable++;
    }
  }
}
for (const kind of COMFORT_KINDS) assert.ok(built[kind] > glassworksTick, `${kind} is built after the glassworks (${built[kind]} vs ${glassworksTick})`);
const c = colony.comforts;
assert.ok(c.furnished >= 1, "someone is furnished");
assert.ok(c.issued >= 1, "clothes were issued");
assert.ok(c.lamps >= 1, "a lamp went up");
assert.ok(c.burned >= 1, "oil burned at night");
assert.ok(comfortable > 0, "workers feel the comforts");
assert.match(colony.moraleReasons(colony.workers[0], colony.moraleRecords()[0]).map(reason => reason.id).join(), /comforts/);
assert.ok(colony.cabins.every(cabin => cabin.status === "commissioned" || colony.cabins.length < 3));
// Clothes wear out: more sets were issued than are worn at once, and each worn set is younger than CLOTHES_DAYS.
assert.ok(c.worn.every(issued => colony.tick - issued < CLOTHES_DAYS * colony.dayTicks() * 60));
assert.ok(c.issued > c.worn.length || colony.tick < 5 * 151 * 60 * CLOTHES_DAYS, "sets wear out and are replaced");

for (const save of [midSave, lampSave]) {
  assert.ok(save, "a mid-run save was taken");
  const replay = Colony.fromSave(save);
  const reference = Colony.fromSave(save);
  for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
  assert.equal(replay.exportSave(), reference.exportSave());
}

// A schema 11 save (glass, no comforts) still loads and upgrades.
const glassOnly = new Colony(configuration({ bricks: true, glass: true }));
while (glassOnly.tick < 20000) glassOnly.step();
const legacy = JSON.parse(glassOnly.exportSave());
legacy.schemaVersion = 11;
for (const kind of COMFORT_KINDS) delete legacy.industry[kind]; delete legacy.industry.kitchen; delete legacy.industry.jetty;
for (const inventory of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) for (const item of ["Reeds", "Furniture", "Clothing", "Lamp oil", "Fish", "Stew"]) delete inventory[item];
const migrated = Colony.fromSave(JSON.stringify(legacy));
assert.equal(JSON.parse(migrated.exportSave()).schemaVersion, 30);
assert.equal(migrated.exportSave(), glassOnly.exportSave());

// Forged saves are refused.
const save = colony.exportSave();
const forged = (change, label) => {
  const copy = JSON.parse(save);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.storage.Furniture += 1; }, "furniture from nowhere");
forged(copy => { copy.storage["Lamp oil"] += 1; }, "oil from nowhere");
forged(copy => { copy.comforts.furnished += 1; }, "a worker furnished with no furniture");
forged(copy => { copy.comforts.burned += 2; }, "oil burned that was never pressed");
forged(copy => { copy.comforts.issued += 1; }, "clothes issued that were never woven");
forged(copy => { copy.comforts.lamps += 1; }, "a lamp with no glass");
forged(copy => { copy.industry.loom.batches += 1; }, "a batch of cloth with nothing to show");
forged(copy => { delete copy.comforts; }, "comforts record missing");
forged(copy => { delete copy.configuration.comforts; }, "comforts record with comforts off");
forged(copy => { copy.comforts.worn.push(copy.tick + 1); }, "clothes issued in the future");

console.log(`comforts: joinery ${built.joinery}, loom ${built.loom}, press ${built.press}; furnished ${c.furnished}, clothes issued ${c.issued} (${c.worn.length} worn), `
  + `lamps ${c.lamps}, oil burned ${c.burned}`);
