"use strict";

// M5.6 ticket 3: sand and glass. With `glass: true` (and bricks on) the shore near camp holds sand bars,
// the crew builds a glassworks once the kiln fires, fires panes of glass, and each cabin is glazed with
// them (CABIN_GLASS more on its bill). With glass off nothing changes. Saves keep the glassworks, the
// glass and the sand, refuse forged ones, and a schema 9 save still loads.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, CABIN_COST, CABIN_GLASS, SAND_BARS } = require("../frontier");

const configuration = extra => ({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, ...extra });

// Glass off, or glass without bricks: no sand, no glassworks, the cabin bill is bricks alone.
for (const extra of [{ bricks: true }, { glass: true }]) {
  const plain = new Colony(configuration(extra));
  assert.equal(plain.nodes.some(node => node.item === "Sand"), false);
  assert.equal(plain.industry.glassworks, null);
  assert.deepEqual(plain.cabinCost(), CABIN_COST);
  assert.equal(plain.glassOn(), false);
}

const colony = new Colony(configuration({ bricks: true, glass: true }));
assert.equal(colony.configuration.glass, true);
assert.equal(colony.glassOn(), true);

// Sand bars: SAND_BARS of them, on land beside water, apart from each other, reachable, and they wash back.
const bars = colony.nodes.filter(node => node.item === "Sand");
assert.equal(bars.length, SAND_BARS);
for (const bar of bars) {
  const [x, y] = bar.tile;
  assert.ok(colony.walkable(bar.tile), "a bar is on land");
  assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => colony.map.water(x + dx, y + dy)), "a bar is on the shore");
  assert.ok(colony.workers.every(worker => colony.route(worker.tile, bar.tile) !== null), "a bar is reachable");
  assert.ok(bar.recovery > 0);
}

const log = [];
let works = null;
let midSave = null;
while (colony.tick < 90000) {
  colony.step();
  for (const event of colony.events.filter(entry => entry.tick === colony.tick)) {
    if (["cabin-proposed", "cabin-commissioned"].includes(event.type)
      || ["kiln", "glassworks"].includes(event.machine) && ["industry-proposed", "industry-commissioned"].includes(event.type)) {
      log.push({ type: event.type, machine: event.machine, tick: colony.tick });
    }
  }
  if (!works && colony.industry.glassworks?.status === "commissioned" && colony.industry.glassworks.batches === 1) works = colony.exportSave();
  if (!midSave && colony.cabins[0]?.status === "supplying" && colony.cabins[0].staged.Glass > 0) midSave = colony.exportSave();
  if (colony.tick % 15000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}
const at = (type, machine) => log.find(entry => entry.type === type && entry.machine === machine)?.tick;
assert.ok(at("industry-commissioned", "kiln") < at("industry-proposed", "glassworks"), "the glassworks follows the kiln");
assert.ok(at("industry-commissioned", "glassworks") < at("cabin-proposed"), "glass is fired before the cabin is marked");

// The glassworks: 2 x 2, Sand in and Glass out, and one cabin's panes per shelter.
const glassworks = colony.industry.glassworks;
assert.equal(glassworks.status, "commissioned");
assert.match(glassworks.reason, /glass/i);
assert.equal(glassworks.batches, 1, "one batch makes a cabin's two panes");
assert.equal(colony.glassBatchTarget(), 1);

// The first cabin holds bricks and glass.
const cabin = colony.cabins[0];
assert.equal(cabin.status, "commissioned");
assert.equal(cabin.staged.Bricks, CABIN_COST.Bricks);
assert.equal(cabin.staged.Glass, CABIN_GLASS);
assert.match(cabin.reason, /panes of glass/);
assert.equal(colony.stored("Glass"), 0, "every pane went into the cabin");

for (const save of [works, midSave]) {
  assert.ok(save, "a mid-run save was taken");
  const replay = Colony.fromSave(save);
  const reference = Colony.fromSave(save);
  for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
  assert.equal(replay.exportSave(), reference.exportSave());
}

// A schema 9 save (bricks, no glass) still loads and upgrades.
const bricksOnly = new Colony(configuration({ bricks: true }));
while (bricksOnly.tick < 20000) bricksOnly.step();
const legacy = JSON.parse(bricksOnly.exportSave());
legacy.schemaVersion = 9;
delete legacy.industry.glassworks;
delete legacy.industry.salvage;
for (const kind of ["joinery", "loom", "press"]) delete legacy.industry[kind]; delete legacy.industry.kitchen; delete legacy.industry.jetty;
for (const inventory of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) { delete inventory.Sand; delete inventory.Glass; delete inventory.Scrap; delete inventory["Radio parts"]; for (const item of ["Reeds", "Furniture", "Clothing", "Lamp oil", "Fish", "Stew"]) delete inventory[item]; }
const migrated = Colony.fromSave(JSON.stringify(legacy));
assert.equal(JSON.parse(migrated.exportSave()).schemaVersion, 26);
assert.equal(migrated.industry.glassworks, null);
assert.equal(migrated.exportSave(), bricksOnly.exportSave());

// Forged saves are refused.
const save = colony.exportSave();
const forged = (change, label) => {
  const copy = JSON.parse(save);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.storage.Glass += 1; }, "a pane from nowhere");
forged(copy => { copy.workers[0].cargo.Sand = 1; copy.workers[0].cargo.Wood = 0; }, "sand from nowhere");
forged(copy => { copy.industry.glassworks.batches += 1; }, "a batch with no glass");
forged(copy => { copy.industry.glassworks.input += 3; }, "sand from nowhere in the works");
forged(copy => { delete copy.configuration.glass; }, "a glassworks with glass off");
forged(copy => { copy.industry.kiln.status = "supplying"; }, "a glassworks before the kiln fires");
forged(copy => { copy.cabins[0].staged.Glass = 0; }, "a cabin with panes missing");

console.log(`glass: works ${at("industry-commissioned", "glassworks")}, cabin ${at("cabin-commissioned")}; ${glassworks.batches} batch, `
  + `${bars.length} bars, ${colony.stored("Glass")} glass stored`);

// Seed 31: a building used to box in the first sand bar before the glassworks was sited; since I1 ticket 1 sites
// keep every reachable bar in reach. The works must still be placed (beside a bar the camp can reach) rather than
// crash or search every tick, and no bar is boxed in.
const boxed = new Colony(configuration({ bricks: true, glass: true, seed: 31 }));
while (boxed.tick < 130000 && boxed.industry.glassworks?.status !== "commissioned") boxed.step();
assert.equal(boxed.industry.glassworks?.status, "commissioned", "the glassworks is built on seed 31");
assert.ok(boxed.nodes.filter(node => node.item === "Sand").every(node => boxed.route(boxed.map.camp, node.tile) !== null), "no sand bar is boxed in");
