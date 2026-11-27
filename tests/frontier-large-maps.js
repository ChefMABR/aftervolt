"use strict";

// Map generator v8 ticket 6: the Large (128 x 88) and Huge (192 x 132) sizes. Checks the sizes are
// v8 map-code sizes, the older sizes' codes are unchanged, the guarantees from tickets 3 and 4 hold
// on the big maps (starting area, everything walkable from camp), a save round trip, the crew works,
// and the build, load, save and tick budget the benchmark (scenarios/frontier-large-maps.js) reports.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { frontierMap, mapgenSettings, mapgenPreset, mapCode, parseMapCode, FRONTIER_PATCH_DEFAULTS, FRONTIER_STARTER_FLOORS } = require("../frontier");

const config = (seed, settings = {}, size = "large") => ({
  terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size, seed, patchSettings: FRONTIER_PATCH_DEFAULTS,
  mapSettings: mapgenSettings({ ...settings, seed, size }),
});
const typeOf = item => item === "Forage" ? "Berries" : item;
const isPocket = node => /-patch-1-/.test(node[0]);

// Sizes and codes. Appending sizes keeps every older code meaning what it did.
assert.deepEqual(frontierMap(config(197, {}, "large")).width, 128);
assert.equal(frontierMap(config(197, {}, "huge")).height, 132);
for (const size of ["compact", "standard", "expansive", "large", "huge"]) {
  assert.equal(parseMapCode(mapCode({ seed: 77, size })).size, size);
}
assert.equal(mapCode({ seed: 197, size: "standard" }).startsWith("AV8-5h.1."), true, "standard keeps size index 1");
assert.throws(() => mapgenSettings({ seed: 1, size: "gigantic" }), /map size/);

// Same seed, same map (no engine-dependent maths), different seeds differ.
const fingerprint = map => JSON.stringify([map.camp, map.nodes.length, map.nodes.slice(0, 40)]);
assert.equal(fingerprint(frontierMap(config(197, {}, "huge"))), fingerprint(frontierMap(config(197, {}, "huge"))));
assert.notEqual(fingerprint(frontierMap(config(197, {}, "huge"))), fingerprint(frontierMap(config(198, {}, "huge"))));

// The starting area and walkability hold on big maps, over presets and sizes.
let maps = 0;
for (const name of ["standard", "rich", "sparse", "islands"]) for (const size of ["large", "huge"]) {
  for (let n = 1; n <= 2; n++) {
    const seed = n * 4001 + 17;
    const settings = mapgenPreset(name, seed);
    const map = frontierMap({ ...config(seed, settings, size), patchSettings: settings.patchSettings });
    maps++;
    for (const [item, floor] of Object.entries(FRONTIER_STARTER_FLOORS)) {
      const near = map.nodes.filter(node => node[1] === typeOf(item) && isPocket(node)
        && Math.abs(node[2] - map.camp[0]) + Math.abs(node[3] - map.camp[1]) <= settings.start + 5);
      assert.ok(near.reduce((total, node) => total + node[4], 0) >= floor, `${name} ${size} ${seed}: ${item} not inside the start area`);
    }
    const open = (x, y) => map.biomeAt(x, y) !== "water" && !map.cliff(x, y);
    const seen = new Set([map.camp.join()]);
    const queue = [map.camp];
    for (let head = 0; head < queue.length; head++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = queue[head][0] + dx, y = queue[head][1] + dy;
        if (x < 0 || y < 0 || x >= map.width || y >= map.height || seen.has(x + "," + y) || !open(x, y)) continue;
        seen.add(x + "," + y);
        queue.push([x, y]);
      }
    }
    for (const node of map.nodes) assert.ok(seen.has(node[2] + "," + node[3]), `${name} ${size} ${seed}: ${node[0]} walled off`);
  }
}
assert.equal(maps, 16);

// Budget on the biggest map: build, a working crew, save round trip, load.
for (const size of ["large", "huge"]) {
  let start = performance.now();
  const colony = new Colony(config(197, {}, size));
  const build = performance.now() - start;
  start = performance.now();
  while (colony.tick < 4000) colony.step();
  const perTick = (performance.now() - start) / 4000;
  assert.ok(colony.workers.some(worker => worker.job), `${size}: the crew should have work by tick 4000`);
  const saved = colony.exportSave();
  start = performance.now();
  const loaded = Colony.fromSave(saved);
  const load = performance.now() - start;
  assert.equal(loaded.exportSave(), saved, `${size}: save round trip`);
  assert.ok(build < 6000, `${size}: build ${Math.round(build)} ms`);
  assert.ok(load < 6000, `${size}: load ${Math.round(load)} ms`);
  assert.ok(perTick < 5, `${size}: tick ${perTick.toFixed(2)} ms`);
  assert.ok(saved.length < 250 * 1024, `${size}: save ${Math.round(saved.length / 1024)} KB`);
}
console.log("frontier-large-maps: pass");
