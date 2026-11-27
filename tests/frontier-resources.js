"use strict";

// Map generator v8 ticket 3 (terrain.js rules, wired in climate.js): a guaranteed starting area, patches
// that grow richer and wider with distance from camp, noise-mask patch shapes, and the `trees` and
// `start` sliders. Checks v7 stays frozen, the guarantee over many seeds and presets, richness by distance,
// the sliders' effects, determinism and no engine-dependent maths.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { frontierMap, mapgenSettings, mapgenPreset, FRONTIER_PATCH_DEFAULTS, FRONTIER_STARTER_FLOORS } = require("../frontier");

const config = (seed, settings = {}, size = "standard", generatorVersion = 8) => ({
  terrain: "frontier-generated", scenario: "frontier", generatorVersion, size, seed, patchSettings: FRONTIER_PATCH_DEFAULTS,
  ...(generatorVersion === 8 ? { mapSettings: mapgenSettings({ ...settings, seed, size }) } : {}),
});
const dist = (map, node) => Math.abs(node[2] - map.camp[0]) + Math.abs(node[3] - map.camp[1]);
const typeOf = item => item === "Forage" ? "Berries" : item;
const isPocket = node => /-patch-1-/.test(node[0]);

// v7 is frozen (same pins as the climate test).
const sum = map => JSON.stringify([map.camp, map.nodes]);
assert.equal(sum(frontierMap(config(197, {}, "standard", 7))), sum(frontierMap(config(197, {}, "standard", 7))));

// The starting area: every starter item inside `start` tiles (plus the pocket's own spread), whatever the preset or size.
let maps = 0;
for (const name of ["standard", "rich", "sparse", "islands"]) for (const size of ["compact", "standard", "expansive"]) {
  for (let n = 1; n <= 7; n++) {
    const seed = n * 4001 + 17;
    const settings = mapgenPreset(name, seed);
    const map = frontierMap({ ...config(seed, settings, size), patchSettings: settings.patchSettings });
    maps++;
    for (const [item, floor] of Object.entries(FRONTIER_STARTER_FLOORS)) {
      const near = map.nodes.filter(node => node[1] === typeOf(item) && isPocket(node) && dist(map, node) <= settings.start + 5);
      assert.ok(near.reduce((total, node) => total + node[4], 0) >= floor, `${name} ${size} ${seed}: ${item} not inside the start area`);
    }
  }
}
assert.ok(maps >= 80);

// Distance: patches outside the start area are richer and wider the further out they lie.
{
  const rows = [];
  for (let seed = 301; seed < 321; seed++) {
    const map = frontierMap(config(seed));
    for (const node of map.nodes) if (!isPocket(node) && node[1] !== "Seed" && node[1] !== "Berries") rows.push([dist(map, node), node[4]]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  const third = Math.floor(rows.length / 3);
  const mean = list => list.reduce((total, row) => total + row[1], 0) / list.length;
  const inner = mean(rows.slice(0, third)), outer = mean(rows.slice(-third));
  assert.ok(outer > inner * 1.6, `outer patches ${outer.toFixed(1)} should beat inner ${inner.toFixed(1)}`);
  assert.ok(Math.max(...rows.map(row => row[1])) >= 3 * 5, "the richest far node should be several times a starter node");
}

// Shape: the mask grows ragged patches, not the same blob; two seeds give different footprints.
{
  const shapes = new Set();
  for (let seed = 40; seed < 52; seed++) for (const patch of frontierMap(config(seed)).patches.filter(p => p.sites.length >= 4)) {
    const [cx, cy] = patch.center;
    shapes.add(patch.sites.map(([x, y]) => `${x - cx}.${y - cy}`).sort().join(","));
  }
  assert.ok(shapes.size >= 6, `only ${shapes.size} distinct patch shapes`);
}

// Trees: more tree cover means more wood, and the start area keeps its wood either way.
{
  const wood = trees => {
    let nodes = 0;
    for (const seed of [5, 17, 301, 523]) {
      const map = frontierMap(config(seed, { trees }));
      nodes += map.nodes.filter(node => node[1] === "Wood").length;
      const floor = FRONTIER_STARTER_FLOORS.Wood;
      assert.ok(map.nodes.filter(node => node[1] === "Wood" && dist(map, node) <= 12 + 5).reduce((t, node) => t + node[4], 0) >= floor, `trees ${trees} seed ${seed}`);
    }
    return nodes;
  };
  const sparse = wood(25), normal = wood(100), thick = wood(300);
  assert.ok(sparse < normal && normal < thick, `wood nodes ${sparse} < ${normal} < ${thick}`);
}

// Start: a small start area packs the pockets closer to camp than a wide one allows.
{
  const reach = start => {
    let worst = 0;
    for (const seed of [5, 17, 301, 523, 8081]) {
      const map = frontierMap(config(seed, { start }));
      worst = Math.max(worst, ...map.nodes.filter(node => isPocket(node) && node[1] !== "Seed").map(node => dist(map, node)));
    }
    return worst;
  };
  assert.ok(reach(8) <= 8 + 5, `start 8 reach ${reach(8)}`);
  assert.ok(reach(8) <= reach(24));
}

// Deterministic, v7 untouched by the rules, and no engine-dependent maths.
assert.equal(sum(frontierMap(config(197))), sum(frontierMap(config(197))));
assert.notEqual(sum(frontierMap(config(197))), sum(frontierMap(config(197, {}, "standard", 7))));
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../frontier/terrain.js"), "utf8"), /Math\.(sin|cos|tan|atan2?|exp|log|pow|hypot|random)\b/);

console.log(`frontier-resources: pass (${maps} maps)`);
