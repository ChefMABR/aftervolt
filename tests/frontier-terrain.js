"use strict";

// Map generator version 7 (frontier/terrain.js): warped gradient-noise biomes, Poisson-disk patch
// centres and irregular patch shapes. Checks it is deterministic, keeps every guarantee v6 gives
// (legal biomes, starter floors in reach of camp, a farm bank), does not fall back into the old
// 8-tile grid or one repeated patch shape, and leaves the frozen v5 and v6 maps byte-identical.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { frontierMap, FRONTIER_PATCH_DEFAULTS, FRONTIER_BIOME_OF, FRONTIER_STARTER_FLOORS } = require("../frontier");

const config = (seed, size = "standard", patchSettings = FRONTIER_PATCH_DEFAULTS, generatorVersion = 7) =>
  ({ terrain: "frontier-generated", scenario: "frontier", generatorVersion, size, seed, patchSettings });
function fingerprint(map) {
  const biomes = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) biomes.push(map.biomeAt ? map.biomeAt(x, y) : map.water(x, y) ? "w" : "l");
  return crypto.createHash("sha256").update(JSON.stringify({ camp: map.camp, nodes: map.nodes, sites: map.sites, b: biomes })).digest("hex").slice(0, 16);
}

// Older generators are frozen: a save rebuilds its map from the seed.
assert.equal(fingerprint(frontierMap(config(197, "standard", FRONTIER_PATCH_DEFAULTS, 5))), "f37e415917ad9d9d", "v5 seed 197 changed");
assert.equal(fingerprint(frontierMap(config(4242, "standard", FRONTIER_PATCH_DEFAULTS, 6))), "763f1a8461f50219", "v6 seed 4242 changed");
assert.equal(fingerprint(frontierMap(config(197, "standard", FRONTIER_PATCH_DEFAULTS, 6))), "ed0df0efe8ef18a9", "v6 seed 197 changed");

// No engine-dependent maths on the generation path, so a browser rebuilds the same map as Node.
const source = fs.readFileSync(path.join(__dirname, "../frontier/terrain.js"), "utf8");
assert.doesNotMatch(source, /Math\.(sin|cos|tan|atan2?|exp|log|pow|hypot|random)\b/);

const legal = { ...FRONTIER_BIOME_OF };
const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const residues = new Set();
const shapes = new Set();
let fieldPatches = 0;
let slowest = 0;
for (const size of ["compact", "standard", "expansive"]) {
  for (let seed = 1; seed <= 24; seed++) {
    const started = Date.now();
    const map = frontierMap(config(seed * 7919, size));
    slowest = Math.max(slowest, Date.now() - started);
    assert.equal(fingerprint(map), fingerprint(frontierMap(config(seed * 7919, size))), `seed ${seed * 7919} ${size} rebuilt differently`);
    for (const [id, item, x, y] of map.nodes) assert.equal(map.biomeAt(x, y), legal[item], `${size} ${seed * 7919} ${id}`);
    const land = {};
    let tiles = 0;
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const biome = map.biomeAt(x, y);
      if (biome === "water") continue;
      land[biome] = (land[biome] || 0) + 1;
      tiles++;
    }
    for (const biome of ["silt", "timber", "brine", "foundry"]) assert.ok(land[biome] / tiles > 0.04, `${size} ${seed * 7919} has almost no ${biome}`);
    const ring = map.nodes.filter(([, , x, y]) => distance([x, y], map.camp) <= 18);
    for (const [item, floor] of Object.entries(FRONTIER_STARTER_FLOORS)) {
      const type = item === "Forage" ? "Berries" : item;
      const total = ring.filter(([, kind]) => kind === type).reduce((sum, node) => sum + node[4], 0);
      assert.ok(total >= floor, `${size} ${seed * 7919} ${item} ${total} < ${floor}`);
    }
    assert.ok(map.nodes.some(([, item]) => item === "Seed"));
    for (const patch of map.patches) {
      if (patch.id.endsWith("-patch-1")) continue;
      fieldPatches++;
      residues.add(`${patch.center[0] % 8},${patch.center[1] % 8}`);
      const [ox, oy] = [Math.min(...patch.sites.map(([x]) => x)), Math.min(...patch.sites.map(([, y]) => y))];
      if (patch.sites.length >= 3) shapes.add(patch.sites.map(([x, y]) => `${x - ox},${y - oy}`).sort().join(" "));
    }
  }
}
console.log(`v7: ${fieldPatches} field patches, ${residues.size}/64 grid residues, ${shapes.size} distinct shapes, slowest map ${slowest} ms`);
// The old generators put every field patch on one 8-tile lattice per map (a handful of residues).
assert.ok(residues.size >= 40, `patch centres fall on a grid (${residues.size} residues)`);
assert.ok(shapes.size >= 15, `patches repeat one shape (${shapes.size} shapes)`);
assert.ok(slowest < 2000, `slowest map took ${slowest} ms`);

// Busy settings still respect biomes and report what they could not place.
const busySettings = JSON.parse(JSON.stringify(FRONTIER_PATCH_DEFAULTS));
busySettings.Ore.frequency = 600;
busySettings.Wood.frequency = 600;
const busy = frontierMap(config(9001, "expansive", busySettings));
for (const [, item, x, y] of busy.nodes) assert.equal(busy.biomeAt(x, y), legal[item]);
assert.ok(busy.patchStats.Wood.patches > frontierMap(config(9001, "expansive")).patchStats.Wood.patches);

// A v7 colony starts, plays, saves and reloads like a v6 one.
const colony = new Colony(config(197));
assert.deepEqual(colony.configuration.patchSettings, FRONTIER_PATCH_DEFAULTS);
const [fx, fy] = colony.map.sites.farm[0];
assert.ok(colony.farmWaterAccess([fx + 1, fy + 2]));
for (const item of ["Wood", "Stone", "Clay", "Ore", "Berries"]) {
  const node = colony.nodes.find(entry => entry.item === item && distance(entry.tile, colony.map.camp) <= 18);
  assert.ok(node && colony.workers.some(worker => colony.route(worker.tile, node.tile)), item);
}
while (colony.tick < 6000) colony.step();
const saved = colony.exportSave();
assert.equal(JSON.parse(saved).configuration.generatorVersion, 7);
const loaded = Colony.fromSave(saved);
assert.equal(loaded.exportSave(), saved);
for (let i = 0; i < 600; i++) { colony.step(); loaded.step(); }
assert.equal(loaded.exportSave(), colony.exportSave(), "a reloaded v7 colony drifted");
console.log("frontier-terrain: pass");
