"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_DEFAULTS, FRONTIER_WORKSHOP_BUDGET, frontierMap } = require("../frontier");

const config = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 2, seed: 197, ...FRONTIER_DEFAULTS };
const signature = map => ({
  width: map.width, height: map.height, camp: map.camp, nodes: map.nodes, sites: map.sites,
  water: Array.from({ length: map.height }, (_, y) =>
    Array.from({ length: map.width }, (_, x) => map.water(x, y))),
});
const defaultMap = frontierMap(config);
assert.deepEqual(signature(frontierMap(config)), signature(defaultMap));
assert.notDeepEqual(signature(frontierMap({ ...config, seed: 198 })), signature(defaultMap));
for (const [size, width, height] of [["compact", 40, 30], ["standard", 64, 44], ["expansive", 88, 60]]) {
  const map = frontierMap({ ...config, size });
  assert.deepEqual([map.width, map.height], [width, height]);
  const colony = new Colony({ ...config, size });
  assert(colony.walkable([width - 1, height - 1]));
  assert(!colony.walkable([width, height - 1]));
  assert(colony.route(colony.map.camp, [width - 1, height - 1]));
}
for (const [item, field, amounts] of [["Wood", "woodAbundance", [12, 42, 72]], ["Stone", "stoneAbundance", [18, 56, 96]]]) {
  for (const [index, abundance] of ["low", "standard", "high"].entries()) {
    const settings = { ...config, [field]: abundance };
    const map = frontierMap(settings);
    const nodes = map.nodes.filter(([, type]) => type === item);
    assert.equal(nodes.reduce((sum, node) => sum + node[4], 0), amounts[index]);
    assert.deepEqual(map.nodes.map(node => node.slice(0, 4)), defaultMap.nodes.map(node => node.slice(0, 4)));
    assert.equal(map.totals[item], amounts[index]);
    if (abundance === "low") {
      assert.match(map.error, new RegExp(`Raise ${item.toLowerCase()} abundance`));
      assert.throws(() => new Colony(settings), /for the first workshop/);
    } else {
      const colony = new Colony(settings);
      assert.equal(colony.nodes.filter(node => node.item === item).reduce((sum, node) => sum + node.remaining, 0), amounts[index]);
      assert(colony.nodes.filter(node => node.item === item).every(node => node.recovery === 0));
    }
  }
}

for (let seed = 0; seed < 50; seed++) {
  for (const size of ["compact", "standard", "expansive"]) assert.equal(frontierMap({ ...config, size, seed }).error, "");
}

for (const [seed, size] of [[0, "compact"], [197, "standard"], [9001, "expansive"], [4294967295, "standard"]]) {
  const settings = { ...config, seed, size };
  const colony = new Colony(settings);
  assert.deepEqual(signature(colony.map), signature(frontierMap(settings)));
  for (const item of ["Wood", "Stone"]) {
    const nodes = colony.nodes.filter(node => node.item === item);
    const paths = nodes.map(node => colony.route(colony.map.camp, node.tile));
    assert(paths.every(Boolean));
    const nearby = nodes.filter((_, index) => paths[index].length <= 10);
    assert(nearby.reduce((sum, node) => sum + node.capacity, 0) >= 4);
    assert(paths.some(path => path.length >= 20));
    assert(colony.map.totals[item] > 2 * FRONTIER_WORKSHOP_BUDGET[item]);
  }
  const initial = colony.exportSave();
  let checkpoint;
  for (let i = 0; i < 50000; i++) {
    colony.step();
    if (!checkpoint && colony.project?.status === "building") checkpoint = colony.exportSave();
    if (colony.farm?.harvests && colony.stored("Boards") === 6) break;
  }
  assert(checkpoint && colony.farm?.harvests && colony.stored("Boards") === 6);
  const restored = Colony.fromSave(colony.exportSave());
  assert.equal(restored.exportSave(), colony.exportSave());
  assert.deepEqual(signature(restored.map), signature(colony.map));
  assert.equal(new Colony(restored.configuration).exportSave(), initial);
  for (const [kind, [tile]] of Object.entries(colony.map.sites)) {
    if (!["charcoal", "furnace", "workshop"].includes(kind)) continue;
    const entrance = [tile[0] + 1, tile[1] + 2];
    assert(colony.route(colony.project.entrance, entrance));
  }
  const resumed = Colony.fromSave(checkpoint);
  while (resumed.tick < colony.tick) resumed.step();
  assert.equal(resumed.exportSave(), colony.exportSave());
  console.log(`Seed ${seed}, ${size}: stockpile, six boards, and first harvest by tick ${colony.tick}; restart and mid-build replay matched.`);
}
console.log("150 layouts validated; dimensions, seed topology, independent finite yields, low-setting errors, and reachable reserves passed.");
