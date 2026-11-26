"use strict";

// Space ticket 1: the space survey (read-only). When the crew waits on "needs new land", the
// survey compares compacting the layout, clearing land and proposing a district, and names
// the one the crew would take. The two reference worlds run dry for different reasons, so they
// get different answers: v6 seed 4242 runs out of wood and has timber verge to clear; v5 seed
// 197 runs out of ore, and v5 scrub gives no ore, so only a district would help.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, SPACE_CLEAR_RADIUS } = require("../frontier");

const config = (generatorVersion, seed) => ({ terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion,
  size: "standard", seed, patchSettings: FRONTIER_PATCH_DEFAULTS });
const dry = "No reachable wood or ore for kits. The crew needs new land.";

// Steps until the decision says dry on the tick it is made, with a shortfall the survey can
// see. (The decision can outlive the shortfall by a few ticks when a batch lands.)
function firstDry(colony, end) {
  while (colony.tick < end) {
    colony.step();
    const decision = colony.continuity.decision;
    // Since clearing (space ticket 2), a dry check that can clear land opens the space goal instead of
    // waiting, and since districts (space ticket 3) one that cannot opens the district goal.
    const isDry = decision?.chosen === "wait" && decision.why === dry || ["space", "district"].includes(colony.continuity.active?.kind);
    if (colony.tick % 50 === 0) assert.equal(colony.spaceSurvey().active, isDry, `active at ${colony.tick}`);
    if (isDry && decision.tick === colony.tick) {
      const survey = colony.spaceSurvey();
      if (survey.short.length) return survey;
    }
  }
  assert.fail(`no dry survey before tick ${end}`);
}

const byId = survey => Object.fromEntries(survey.options.map(option => [option.id, option]));

// Before anything is dry the survey is inactive and recommends nothing.
const early = new Colony(config(5, 197));
while (early.tick < 3000) early.step();
const idle = early.spaceSurvey();
assert.equal(idle.active, false);
assert.equal(idle.recommended, null);
assert.match(idle.summary, /Land is not short/);
assert.deepEqual(idle.options.map(option => option.id), ["compact", "clear", "trade", "district"]);

// v6 seed 4242: wood runs out with timber verge still standing, so the crew would clear land.
const wood = new Colony(config(6, 4242));
const woodSurvey = firstDry(wood, 40000);
const woodOptions = byId(woodSurvey);
assert.deepEqual(woodSurvey.short.map(entry => entry.item), ["Wood"], JSON.stringify(woodSurvey.short));
assert.equal(woodSurvey.recommended, "clear", woodSurvey.summary);
assert.equal(woodOptions.clear.verdict, "recommended");
assert.ok(woodOptions.clear.biomes.timber > 0, JSON.stringify(woodOptions.clear.biomes));
assert.ok(woodOptions.clear.yield.Wood >= woodSurvey.short[0].missing);
assert.ok(woodOptions.clear.tilesNeeded >= 1);
assert.match(woodOptions.clear.reason, /timber verge.*covers? the shortfall\.$/);
assert.equal(woodOptions.compact.verdict, "declined");
assert.equal(woodOptions.compact.reason, "Every built structure is still in use.");
assert.equal(woodOptions.district.verdict, "declined");
assert.equal(woodOptions.district.needsOperator, true);
assert.match(woodSurvey.summary, /wood short\. Clear land\.$/);
console.log(`v6 seed 4242 dry at tick ${wood.tick}: ${woodSurvey.summary} ${woodOptions.clear.reason}`);

// Every clearable tile is in reach of camp, on land, and not a deposit, structure or site.
const tiles = wood.spaceClearTiles();
const [cx, cy] = wood.map.camp;
const deposits = new Set(wood.nodes.map(node => node.tile.join(",")));
for (const { tile: [x, y], biome } of tiles) {
  assert.ok(Math.abs(x - cx) + Math.abs(y - cy) <= SPACE_CLEAR_RADIUS);
  assert.ok(!wood.map.water(x, y) && !deposits.has(x + "," + y));
  assert.notEqual(biome, "water");
}
for (const box of wood.structureFootprints()) {
  const taken = new Set(tiles.map(entry => entry.tile.join(",")));
  for (let dx = 0; dx < Math.max(box.width, box.depth); dx++) assert.ok(!taken.has([box.tile[0] + dx, box.tile[1]].join(",")));
}

// Read-only: two copies of the same save, one surveyed every tick, stay byte-identical.
const save = wood.exportSave();
const plain = Colony.fromSave(save);
const watched = Colony.fromSave(save);
for (let tick = 0; tick < 3000; tick++) {
  plain.step();
  watched.step();
  watched.spaceSurvey();
}
assert.equal(watched.exportSave(), plain.exportSave());

// Land the crew cannot walk to does not count: wall a clearable tile in with closed tiles.
const walled = Colony.fromSave(save);
const target = walled.spaceClearTiles().find(({ tile: [x, y] }) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
  .every(next => walled.walkable(next) && !walled.workers.some(worker => worker.tile.join() === next.join()
    || worker.nextTile?.join() === next.join())));
for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [target.tile[0] + dx, target.tile[1] + dy])) walled.setTileClosed(x, y, true);
assert.ok(walled.workers.every(worker => walled.route(worker.tile, target.tile) === null));
assert.ok(!walled.spaceClearTiles().some(({ tile }) => tile.join() === target.tile.join()), "walled-in land still counted");

// v5 seed 197: ore runs out, and scrub clearing gives only wood, so the crew would propose a
// district, which needs the operator.
const ore = new Colony(config(5, 197));
const oreSurvey = firstDry(ore, 84000);
const oreOptions = byId(oreSurvey);
assert.ok(oreSurvey.short.some(entry => entry.item === "Ore"), JSON.stringify(oreSurvey.short));
assert.equal(oreSurvey.recommended, "district", oreSurvey.summary);
assert.equal(oreOptions.district.verdict, "recommended");
assert.equal(oreOptions.clear.verdict, "declined");
assert.deepEqual(Object.keys(oreOptions.clear.biomes), ["scrub"]);
assert.equal(oreOptions.clear.yield.Ore, 0);
assert.match(oreOptions.clear.reason, /not enough ore\.$/);
assert.equal(oreOptions.compact.verdict, "declined");
assert.match(oreSurvey.summary, /Propose a new district\.$/);
console.log(`v5 seed 197 dry at tick ${ore.tick}: ${oreSurvey.summary} ${oreOptions.clear.reason}`);

console.log("Space survey passed: inactive until dry, clear land on 4242, a district on 197, read-only.");
