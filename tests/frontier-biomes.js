"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { frontierMap, paintFrontierPreview, FRONTIER_PATCH_DEFAULTS, FRONTIER_BIOMES, FRONTIER_BIOME_OF, FRONTIER_STARTER_FLOORS } = require("../frontier");

const legal = { Wood: "timber", Stone: "brine", Clay: "silt", Ore: "foundry", Berries: "silt", Seed: "silt" };
assert.deepEqual({ ...FRONTIER_BIOME_OF }, legal);
assert.deepEqual({ ...FRONTIER_BIOMES }, {
  silt: "Silt gardens", timber: "Timber verge", brine: "Brine flats", foundry: "Foundry ruins",
});
assert.deepEqual({ ...FRONTIER_STARTER_FLOORS }, { Wood: 16, Stone: 21, Clay: 6, Ore: 6, Forage: 4 });

function config(seed, size = "standard", patchSettings = FRONTIER_PATCH_DEFAULTS) {
  return { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 6, size, seed, patchSettings };
}

function snapshot(map) {
  const biomes = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) biomes.push(map.biomeAt(x, y));
  return JSON.stringify({ camp: map.camp, nodes: map.nodes, sites: map.sites, biomes });
}

const map = frontierMap(config(197));
assert.equal(snapshot(map), snapshot(frontierMap(config(197))), "same seed rebuilt a different map");
assert.notEqual(snapshot(map), snapshot(frontierMap(config(198))), "a different seed rebuilt the same map");

const names = new Set(Object.values(FRONTIER_BIOMES));
for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
  const biome = map.biomeAt(x, y);
  assert.ok(biome === "water" || names.has(FRONTIER_BIOMES[biome]), biome);
}
let run = 1;
let wide = false;
for (let y = 0; y < map.height; y++) {
  run = 1;
  for (let x = 1; x < map.width; x++) {
    run = map.biomeAt(x, y) === map.biomeAt(x - 1, y) ? run + 1 : 1;
    if (run >= 8) wide = true;
  }
}
assert.ok(wide, "biomes are single-tile rolls");

for (const [, item, x, y] of map.nodes) {
  assert.equal(map.biomeAt(x, y), legal[item], `${item} at ${x},${y}`);
  if (Math.abs(x - map.camp[0]) + Math.abs(y - map.camp[1]) > 18) assert.equal(map.biomeAt(x, y), legal[item]);
}

const colony = new Colony(config(197));
const [cx, cy] = colony.map.camp;
const ring = colony.nodes.filter(node => Math.abs(node.tile[0] - cx) + Math.abs(node.tile[1] - cy) <= 18);
const total = item => ring.filter(node => node.item === item).reduce((sum, node) => sum + node.capacity, 0);
assert.ok(total("Wood") >= 16 && total("Stone") >= 21 && total("Clay") >= 6 && total("Ore") >= 6 && total("Berries") >= 4);
for (const item of ["Wood", "Stone", "Clay", "Ore", "Berries"]) {
  const node = ring.find(entry => entry.item === item);
  assert.ok(node, item);
  assert.ok(colony.workers.some(worker => colony.route(worker.tile, node.tile)));
}
const [fx, fy] = colony.map.sites.farm[0];
assert.ok(colony.farmWaterAccess([fx + 1, fy + 2]));
assert.ok([[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => colony.map.biomeAt(fx + dx, fy + dy) === "silt"));

const busySettings = JSON.parse(JSON.stringify(FRONTIER_PATCH_DEFAULTS));
busySettings.Ore.frequency = 600;
busySettings.Wood.frequency = 600;
const busy = frontierMap(config(9001, "expansive", busySettings));
for (const [, item, x, y] of busy.nodes) assert.equal(busy.biomeAt(x, y), legal[item], `${item} left its biome`);
assert.ok(busy.patchStats.Wood.limitedPatches > 0);
assert.ok(busy.nodes.filter(node => node[1] === "Berries").every(([, , x, y]) => busy.biomeAt(x, y) === "silt"));
assert.ok(busy.nodes.filter(node => node[1] === "Ore").every(([, , x, y]) => busy.biomeAt(x, y) === "foundry"));
assert.ok(busy.nodes.filter(node => node[1] === "Wood").every(([, , x, y]) => busy.biomeAt(x, y) === "timber"));
assert.ok(busy.nodes.filter(node => node[1] === "Stone").every(([, , x, y]) => busy.biomeAt(x, y) === "brine"));

const saved = JSON.parse(colony.exportSave());
assert.equal(saved.configuration.generatorVersion, 6);
assert.equal(saved.schemaVersion, 30);
const loaded = Colony.fromSave(colony.exportSave());
assert.deepEqual(loaded.nodes.map(node => [node.id, ...node.tile, node.capacity]), colony.nodes.map(node => [node.id, ...node.tile, node.capacity]));

let fills = 0;
paintFrontierPreview({
  fillStyle: "", fillRect() { fills++; }, beginPath() {}, arc() {}, fill() {}, strokeRect() {},
}, map, 560);
assert.ok(fills >= map.width * map.height, "preview left a tile unpainted");
// Look-map-views: the preview wears the game map's sunlit colours and edges shores with sand and shallows.
const previewInks = new Set();
paintFrontierPreview({ set fillStyle(value) { previewInks.add(value); }, fillRect() {}, beginPath() {}, arc() {}, fill() {}, strokeRect() {} }, map, 560);
assert.ok(previewInks.has("#93b068") && previewInks.has("#3f8591"), "preview uses the map's silt and water colours");
assert.ok(previewInks.has("#dcc891") && previewInks.has("#7fc0b8"), "preview edges shores with sand and shallows");

const version5 = frontierMap({ terrain: "frontier-generated", scenario: "frontier", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
assert.equal(version5.biomeAt, undefined);
assert.throws(() => frontierMap(config(197, "gigantic")), /map size/);

console.log(`Frontier biomes: seed 197 camp ${map.camp.join(",")}, ${map.nodes.length} deposits, preview filled ${fills} rects.`);
