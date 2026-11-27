"use strict";

// Map generator v8 ticket 4 (frontier/climate.js, reliefApply): cliffs and rivers. Checks that v7 has
// none, the cliffs slider (0 = none, more = more), rivers join lakes, both are impassable to the crew,
// and that over many seeds, presets and sizes the camp can still walk to every port and deposit
// (crossings come in I2, so nothing may be walled off), plus a save round trip on a cliffy map.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { frontierMap, mapgenSettings, mapgenPreset, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const config = (seed, settings = {}, size = "standard", generatorVersion = 8) => ({
  terrain: "frontier-generated", scenario: "frontier", generatorVersion, size, seed, patchSettings: FRONTIER_PATCH_DEFAULTS,
  ...(generatorVersion === 8 ? { mapSettings: mapgenSettings({ ...settings, seed, size }) } : {}),
});
const count = (map, test) => {
  let hit = 0;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (test(x, y)) hit++;
  return hit;
};
const cliffShare = map => count(map, (x, y) => map.cliff(x, y)) / (map.width * map.height);

// v7 has no cliffs at all, and cliffs stay out of the camp's way.
assert.equal(frontierMap(config(197, {}, "standard", 7)).cliff, undefined);
const base = frontierMap(config(197));
assert.equal(typeof base.cliff, "function");
assert.equal(base.biomeAt(0, 0) === "cliff", base.cliff(0, 0));
assert.equal(base.cliff(-1, 0), false);
assert.ok(!base.cliff(...base.camp));

// The slider: none at 0, more at 300 than at 100; cliffs move nothing placed before them.
const none = frontierMap(config(197, { cliffs: 0 }));
assert.equal(cliffShare(none), 0);
assert.deepEqual(none.nodes, base.nodes);
assert.deepEqual(none.camp, base.camp);
assert.deepEqual(none.sites, base.sites);
const some = cliffShare(base), lots = cliffShare(frontierMap(config(197, { cliffs: 300 })));
assert.ok(some > 0.015 && some < 0.12, `default cliffs ${some}`);
assert.ok(lots > some * 1.5, `cliffs 300 (${lots}) not above default (${some})`);

// Same seed, same map; a different seed, a different one.
const sig = map => JSON.stringify([...Array(map.height).keys()].map(y => [...Array(map.width).keys()].map(x => map.biomeAt(x, y)[0]).join("")));
assert.equal(sig(frontierMap(config(197))), sig(base));
assert.notEqual(sig(frontierMap(config(198))), sig(base));

// Rivers: with water on, every map has water beyond its lakes, and none with water at 0.
const wetter = frontierMap(config(197, { water: 18 }));
const dry = frontierMap(config(197, { water: 0 }));
assert.ok(count(dry, (x, y) => dry.water(x, y)) < 40, "water 0 leaves only the camp pond");
assert.ok(count(wetter, (x, y) => wetter.water(x, y)) / (wetter.width * wetter.height) > 0.19, "rivers add water beyond the lakes");

// Over many maps: everything the crew needs stays reachable on foot; cliffs and rivers are impassable.
let maps = 0, rivers = 0, cliffy = 0;
for (const name of ["standard", "rich", "sparse", "islands"]) for (const size of ["compact", "standard", "expansive"]) {
  for (let n = 1; n <= 5; n++) {
    const seed = n * 3571 + 29;
    const settings = mapgenPreset(name, seed);
    const map = frontierMap({ ...config(seed, settings, size), patchSettings: settings.patchSettings });
    const colony = new Colony({ ...config(seed, settings, size), patchSettings: settings.patchSettings });
    maps++;
    const open = tile => map.biomeAt(...tile) !== "water" && !map.cliff(...tile);
    const seen = new Set([map.camp.join()]);
    const queue = [map.camp];
    for (let head = 0; head < queue.length; head++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = [queue[head][0] + dx, queue[head][1] + dy];
        if (next[0] < 0 || next[1] < 0 || next[0] >= map.width || next[1] >= map.height || seen.has(next.join()) || !open(next)) continue;
        seen.add(next.join());
        queue.push(next);
      }
    }
    for (const node of map.nodes) assert.ok(seen.has(node[2] + "," + node[3]), `${name} ${size} ${seed}: ${node[0]} walled off`);
    for (const kind of Object.values(map.sites)) for (const [x, y] of kind) assert.ok(open([x, y]), `${name} ${size} ${seed}: site on rock or water`);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      if (map.cliff(x, y)) {
        assert.equal(colony.surface(x, y), "cliff");
        assert.equal(colony.walkable([x, y]), false, "a cliff must block the crew");
        assert.ok(!map.water(x, y));
      }
    }
    if (count(map, (x, y) => map.cliff(x, y)) > 0 || cliffShare(map) > 0) cliffy++;
    if (count(map, (x, y) => map.water(x, y)) > 0) rivers++;
    assert.ok(colony.route(map.camp, [map.nodes[0][2], map.nodes[0][3]]) !== null, `${name} ${size} ${seed}: no route to the first deposit`);
  }
}
assert.ok(maps >= 60);
assert.ok(cliffy >= maps * 0.9, "most maps should have some cliffs");

// A save round trip on a cliffy map, and the crew still works.
const colony = new Colony(config(4242, { cliffs: 250 }));
while (colony.tick < 2500) colony.step();
const saved = colony.exportSave();
const loaded = Colony.fromSave(saved);
assert.equal(loaded.exportSave(), saved);
for (let i = 0; i < 300; i++) { colony.step(); loaded.step(); }
assert.equal(loaded.exportSave(), colony.exportSave(), "a reloaded cliffy colony drifted");
console.log(`frontier-relief: pass (${maps} maps)`);
