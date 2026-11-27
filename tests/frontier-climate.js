"use strict";

// Map generator v8 ticket 2 (frontier/climate.js): elevation, moisture and temperature fields choose
// the biome; water coverage and lake size shape the lakes. Checks a fingerprint, determinism, that v7
// is untouched, the water share, hot-dry sand and wet-low marsh, slider effects, and a save round trip.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { frontierMap, mapgenSettings, mapgenPreset, climateFields, FRONTIER_BIOMES_V8, FRONTIER_BIOME_OF,
  FRONTIER_PATCH_DEFAULTS, FRONTIER_STARTER_FLOORS } = require("../frontier");

const config = (seed, settings = {}, size = "standard", generatorVersion = 8) => ({
  terrain: "frontier-generated", scenario: "frontier", generatorVersion, size, seed, patchSettings: FRONTIER_PATCH_DEFAULTS,
  ...(generatorVersion === 8 ? { mapSettings: mapgenSettings({ ...settings, seed, size }) } : {}),
});
function fingerprint(map) {
  const biomes = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) biomes.push(map.biomeAt(x, y));
  return crypto.createHash("sha256").update(JSON.stringify({ camp: map.camp, nodes: map.nodes, sites: map.sites, b: biomes })).digest("hex").slice(0, 16);
}
const share = (map, biome) => {
  let hit = 0;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (map.biomeAt(x, y) === biome) hit++;
  return hit / (map.width * map.height);
};
const lakes = map => {
  const seen = new Set();
  const sizes = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (map.biomeAt(x, y) !== "water" || seen.has(x + "," + y)) continue;
    let count = 0;
    const stack = [[x, y]];
    seen.add(x + "," + y);
    while (stack.length) {
      const [px, py] = stack.pop();
      count++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = (px + dx) + "," + (py + dy);
        if (map.biomeAt(px + dx, py + dy) === "water" && !seen.has(key)) { seen.add(key); stack.push([px + dx, py + dy]); }
      }
    }
    sizes.push(count);
  }
  return sizes;
};

// v7 is frozen: the generator hook left its maps byte-identical.
const v7 = (seed) => frontierMap(config(seed, {}, "standard", 7));
assert.equal(fingerprint(v7(197)), "9aefd81d5d2ed7b6", "v7 seed 197 changed");
assert.equal(fingerprint(v7(4242)), "9c286b2180664656", "v7 seed 4242 changed");

// v8 fingerprints and determinism.
assert.equal(fingerprint(frontierMap(config(197))), "004955bd152dad7a", "v8 seed 197 changed");
assert.equal(fingerprint(frontierMap(config(4242))), "32d23a5755dfd426", "v8 seed 4242 changed");
assert.equal(fingerprint(frontierMap(config(197))), fingerprint(frontierMap(config(197))));
assert.notEqual(fingerprint(frontierMap(config(197))), fingerprint(v7(197)));

// No engine-dependent maths in the climate path.
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../frontier/climate.js"), "utf8"), /Math\.(sin|cos|tan|atan2?|exp|log|pow|hypot|random)\b/);

// Fields: ranked 0..1, and the water share is the slider (within a few points after smoothing).
const fields = climateFields(197, 64, 44, mapgenSettings());
for (const name of ["elevation", "moisture", "temperature", "ruin"]) {
  assert.equal(fields[name].length, 64 * 44);
  assert.ok(Math.min(...fields[name]) === 0 && Math.max(...fields[name]) === 1, name);
}
for (const water of [0, 10, 18, 35, 55]) {
  for (const seed of [11, 523, 9001]) {
    const map = frontierMap(config(seed, { water }));
    assert.ok(Math.abs(share(map, "water") - water / 100) < 0.04, `seed ${seed} water ${water}: ${share(map, "water")}`);
  }
}

// Legal biomes, starter floors in reach, and both new biomes appear on ordinary maps.
const sizes = ["compact", "standard", "expansive"];
let slowest = 0;
for (const name of ["standard", "rich", "sparse", "islands"]) {
  for (const size of sizes) for (let n = 1; n <= 4; n++) {
    const seed = n * 7919;
    const settings = mapgenPreset(name, seed);
    const started = Date.now();
    const map = frontierMap({ ...config(seed, settings, size), patchSettings: settings.patchSettings });
    slowest = Math.max(slowest, Date.now() - started);
    for (const [id, item, x, y] of map.nodes) assert.equal(map.biomeAt(x, y), FRONTIER_BIOME_OF[item], `${name} ${size} ${seed} ${id}`);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++)
      assert.ok(Object.hasOwn(FRONTIER_BIOMES_V8, map.biomeAt(x, y)) || map.biomeAt(x, y) === "water", `${name} ${seed} unknown biome`);
    const ring = map.nodes.filter(([, , x, y]) => Math.abs(x - map.camp[0]) + Math.abs(y - map.camp[1]) <= 18);
    for (const [item, floor] of Object.entries(FRONTIER_STARTER_FLOORS)) {
      const type = item === "Forage" ? "Berries" : item;
      assert.ok(ring.filter(([, kind]) => kind === type).reduce((sum, node) => sum + node[4], 0) >= floor, `${name} ${size} ${seed} ${item}`);
    }
    if (name === "standard" && size !== "compact") {
      assert.ok(share(map, "sand") > 0.03, `${size} ${seed} has almost no sand (${share(map, "sand")})`);
      assert.ok(share(map, "marsh") > 0.01, `${size} ${seed} has almost no marsh (${share(map, "marsh")})`);
      for (const biome of ["silt", "timber", "brine", "foundry"]) assert.ok(share(map, biome) > 0.04, `${size} ${seed} ${biome}`);
    }
  }
}
assert.ok(slowest < 2500, `slowest map took ${slowest} ms`);

// Climate rules: sand sits on warmer, drier ground than brine; marsh lies low and wet.
{
  const map = frontierMap(config(197)), f = climateFields(197, map.width, map.height, mapgenSettings());
  const mean = (biome, field) => {
    let sum = 0, n = 0;
    for (let i = 0; i < f[field].length; i++) if (map.biomeAt(i % map.width, Math.floor(i / map.width)) === biome) { sum += f[field][i]; n++; }
    return sum / n;
  };
  assert.ok(mean("sand", "temperature") > mean("brine", "temperature") + 0.1);
  assert.ok(mean("sand", "moisture") < 0.5 && mean("marsh", "moisture") > 0.7);
  assert.ok(mean("marsh", "elevation") < mean("timber", "elevation"));
}

// Lake size: bigger lakes mean fewer, larger bodies of water for the same coverage.
{
  let small = 0, big = 0;
  for (const seed of [5, 17, 301]) {
    const s = lakes(frontierMap(config(seed, { water: 25, lakeSize: 40 }))), b = lakes(frontierMap(config(seed, { water: 25, lakeSize: 250 })));
    small += s.length; big += b.length;
    assert.ok(Math.max(...b) > Math.max(...s), `seed ${seed}: largest lake`);
  }
  assert.ok(big < small, `big lakes ${big} vs small ${small}`);
}

// Roughness changes the shape, not the water share.
assert.notEqual(fingerprint(frontierMap(config(197, { roughness: 250 }))), fingerprint(frontierMap(config(197, { roughness: 40 }))));

// The seed and size in the configuration win; mapSettings may be left out (defaults), and a saved v8 colony reloads and plays on.
assert.equal(fingerprint(frontierMap({ ...config(197), mapSettings: undefined })), fingerprint(frontierMap(config(197))));
const colony = new Colony(config(197));
assert.equal(colony.configuration.generatorVersion, 8);
assert.deepEqual(colony.configuration.mapSettings, mapgenSettings({ seed: 197 }));
while (colony.tick < 3000) colony.step();
const saved = colony.exportSave();
const loaded = Colony.fromSave(saved);
assert.equal(loaded.exportSave(), saved);
for (let i = 0; i < 400; i++) { colony.step(); loaded.step(); }
assert.equal(loaded.exportSave(), colony.exportSave(), "a reloaded v8 colony drifted");
console.log(`frontier-climate: pass (slowest map ${slowest} ms)`);
