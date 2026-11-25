"use strict";

// Space ticket 2: clearing land. When the kits owed cannot be made from the wood and ore in
// reach and the space survey says cleared ground covers the shortfall, the space goal opens and
// workers with Tools clear untouched tiles near camp. Each cleared tile becomes a small deposit
// of its biome's item and wears Tools by one use. v6 seed 4242 runs out of wood early and used
// to wait on "needs new land" for about 86% of post-drive time.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, SPACE_CLEAR_RADIUS, SPACE_CLEAR_YIELD } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 6,
  size: "standard", seed: 4242, patchSettings: FRONTIER_PATCH_DEFAULTS };
const dry = "No reachable wood or ore for kits. The crew needs new land.";
const end = 84000;

const colony = new Colony(configuration);
let driveTick = null;
let dryTicks = 0;
let spaceTicks = 0;
let clearSave = null;
let spaceGoals = 0;
let lastActive = null;
let lowestEnergy = Infinity;
while (colony.tick < end) {
  colony.step();
  if (driveTick === null && colony.continuity.startedTick !== null) driveTick = colony.tick;
  if (driveTick === null) continue;
  const decision = colony.continuity.decision;
  if (decision?.why === dry) dryTicks++;
  if (decision?.chosen === "space") spaceTicks++;
  const active = colony.continuity.active;
  if (active?.kind === "space" && active.id !== lastActive) spaceGoals++;
  lastActive = active?.id ?? null;
  for (const worker of colony.workers) lowestEnergy = Math.min(lowestEnergy, worker.energy);
  if (!clearSave && colony.workers.some(worker => worker.job?.stage === "clear" && worker.job.work > 0)) clearSave = colony.exportSave();
}
const post = end - driveTick;
const cleared = colony.nodes.filter(node => node.cleared !== undefined);
console.log(`v6 seed 4242: ${(dryTicks / post * 100).toFixed(1)}% of post-drive time waiting on new land, `
  + `${(spaceTicks / post * 100).toFixed(1)}% on the space goal, ${spaceGoals} space goals, ${cleared.length} tiles cleared, `
  + `${colony.fabrication.kitsUsed ?? 0} kits fitted.`);

// The pass mark: "needs new land" under 30% of post-drive time (about 86% before clearing).
assert.ok(dryTicks / post < 0.3, `dry share ${dryTicks / post}`);
assert.ok(spaceGoals >= 1 && cleared.length >= 3, `${spaceGoals} goals, ${cleared.length} cleared`);
assert.ok((colony.fabrication.kitsUsed ?? 0) >= 3, "kits keep being fitted");
assert.ok(lowestEnergy > 0, "a worker starved");
for (const pile of colony.piles()) assert.ok(colony.stockpileFree(pile.id) >= 0);

// Every cleared tile was untouched land within reach of camp, and gives its biome's item.
const [cx, cy] = colony.map.camp;
const mapTiles = new Set(colony.map.nodes.map(([, , x, y]) => x + "," + y));
const seen = new Set();
for (const node of cleared) {
  const [x, y] = node.tile;
  assert.ok(Math.abs(x - cx) + Math.abs(y - cy) <= SPACE_CLEAR_RADIUS, node.id);
  assert.ok(!colony.map.water(x, y) && !mapTiles.has(x + "," + y) && !seen.has(x + "," + y), node.id);
  seen.add(x + "," + y);
  assert.equal(node.biome, colony.map.biomeAt(x, y));
  assert.deepEqual({ [node.item]: node.capacity }, SPACE_CLEAR_YIELD[node.biome]);
  assert.equal(node.gathered, node.capacity - node.remaining);
  assert.ok(colony.walkable(node.tile), `${node.id} under a structure`);
}
// Wood ran short first, so the first clears are timber; later, ore runs out too and the crew
// clears foundry ground. Stone and clay were never short, so no brine or silt is cleared.
assert.equal(cleared[0].item, "Wood");
assert.ok(cleared.every(node => ["timber", "foundry"].includes(node.biome)), cleared.map(node => node.biome).join(","));
// The balance check: one set of Tools (3 clears) gives more than a kit costs. A kit takes one
// board (2/3 of a 2-wood bench batch) and one alloy (half a 3-ore furnace batch, burning half a
// charcoal from a 3-wood, 2-charcoal pit batch): about 1.4 wood and 1.5 ore.
const kitWood = 2 / 3 + 0.5 * 0.5 * 3;
const kitOre = 0.5 * 3;
assert.ok(3 * SPACE_CLEAR_YIELD.timber.Wood > kitWood && 3 * SPACE_CLEAR_YIELD.foundry.Ore > kitOre);

// Saves: a save taken mid-clear reloads and replays the same 10,000 ticks.
assert.ok(clearSave, "no save mid-clear");
const original = Colony.fromSave(clearSave);
const copy = Colony.fromSave(clearSave);
assert.equal(copy.exportSave(), clearSave);
for (let tick = 0; tick < 10000; tick++) {
  original.step();
  copy.step();
}
assert.equal(copy.exportSave(), original.exportSave());
assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());

// Forged saves are refused: a cleared deposit with the wrong size, one on water, and a clearing
// job on an existing deposit.
const forge = (save, change) => {
  const value = JSON.parse(save);
  change(value);
  return JSON.stringify(value);
};
const final = colony.exportSave();
const firstCleared = JSON.parse(final).nodes.findIndex(node => node.cleared !== undefined);
assert.throws(() => Colony.fromSave(forge(final, save => { save.nodes[firstCleared].capacity += 1; })), /cleared land/);
const water = (() => {
  for (let y = 0; y < colony.map.height; y++) for (let x = 0; x < colony.map.width; x++) if (colony.map.water(x, y)) return [x, y];
  return null;
})();
assert.throws(() => Colony.fromSave(forge(final, save => {
  save.nodes[firstCleared].tile = water;
  save.nodes[firstCleared].id = `cleared-${water[0]}-${water[1]}`;
})), /cleared land/);
assert.throws(() => Colony.fromSave(forge(clearSave, save => {
  const worker = save.workers.find(member => member.job?.stage === "clear");
  worker.job.tile = [...save.nodes[0].tile];
})), /land clearing job|unreachable job/);

// A cleared tile that is later closed (or built round) still loads: saves check cleared land
// against the fixed clearing rules, not against whether it could be cleared again today.
const closing = Colony.fromSave(final);
const closable = closing.nodes.find(node => node.cleared !== undefined
  && !closing.workers.some(worker => worker.tile.join() === node.tile.join() || worker.nextTile?.join() === node.tile.join()));
closing.setTileClosed(closable.tile[0], closable.tile[1], true);
assert.equal(Colony.fromSave(closing.exportSave()).exportSave(), closing.exportSave());
// Two deposits on one cleared tile are refused.
assert.throws(() => Colony.fromSave(forge(final, save => {
  const extra = { ...save.nodes[firstCleared] };
  save.nodes.push(extra);
})), /cleared land/);

console.log("Clear land passed: the crew clears timber when wood runs out, kits keep coming, saves hold.");
