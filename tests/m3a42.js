"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { frontierMap, paintFrontierPreview, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const options = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 3, seed: 197, ...FRONTIER_MAP_DEFAULTS };
const layout = map => ({
  water: Array.from({ length: map.width * map.height }, (_, i) => map.water(i % map.width, Math.floor(i / map.width))),
  camp: map.camp, nodes: map.nodes.map(node => node.slice(0, 4)), sites: map.sites,
});
const original = layout(frontierMap(options));
assert.deepEqual(layout(frontierMap(options)), original);
for (const [setting, item, amounts] of [
  ["woodAbundance", "Wood", [12, 42, 72]], ["stoneAbundance", "Stone", [18, 56, 94]],
  ["clayAbundance", "Clay", [3, 14, 25]], ["oreAbundance", "Ore", [3, 18, 33]],
  ["forageAbundance", "Forage", [2, 8, 14]],
]) {
  for (const [index, abundance] of [0, 50, 100].entries()) {
    const config = { ...options, [setting]: abundance };
    const map = frontierMap(config);
    assert.deepEqual(layout(map), original);
    const type = item === "Forage" ? "Berries" : item;
    assert.equal(map.nodes.filter(node => node[1] === type).reduce((sum, node) => sum + node[4], 0), amounts[index]);
    assert.equal(map.totals[item], amounts[index]);
    if (!abundance) assert.match(map.error, new RegExp(`Raise ${item.toLowerCase()} abundance`));
    else {
      assert.equal(map.error, "");
      assert.equal(new Colony(config).nodes.filter(node => node.item === type).reduce((sum, node) => sum + node.remaining, 0), amounts[index]);
    }
  }
}
for (const size of ["compact", "standard", "expansive"]) {
  for (let seed = 0; seed < 50; seed++) assert.equal(frontierMap({ ...options, seed, size }).error, "");
}
const denseSettings = { ...options, generatorVersion: 4 };
const normal = new Colony(denseSettings);
const rich = new Colony({ ...denseSettings, woodAbundance: 100, stoneAbundance: 100,
  clayAbundance: 100, oreAbundance: 100, forageAbundance: 100 });
assert.deepEqual(layout(normal.map), original);
assert.deepEqual(rich.map.camp, normal.map.camp);
assert.deepEqual(rich.map.sites, normal.map.sites);
for (const [item, total] of [["Wood", 72], ["Stone", 94], ["Clay", 25], ["Ore", 33], ["Berries", 14]]) {
  const nodes = rich.nodes.filter(node => node.item === item);
  assert(nodes.length > normal.nodes.filter(node => node.item === item).length);
  assert(nodes.every(node => rich.route(rich.map.camp, node.tile)));
  assert.equal(nodes.reduce((sum, node) => sum + node.remaining, 0), total);
}
assert.equal(Colony.fromSave(rich.exportSave()).exportSave(), rich.exportSave());
const seeds = [1, 197, 9001];
const maps = seeds.map(seed => frontierMap({ ...options, seed }));
for (let i = 0; i < maps.length; i++) {
  const first = layout(maps[i]);
  for (const other of maps.slice(i + 1).map(layout)) {
    assert(first.water.filter((tile, index) => tile !== other.water[index]).length >= 100);
    assert.notDeepEqual(first.camp, other.camp);
    assert.notDeepEqual(first.nodes, other.nodes);
    assert.notDeepEqual(first.sites.farm, other.sites.farm);
  }
  const colony = new Colony({ ...options, seed: seeds[i] });
  for (const node of colony.nodes) assert(colony.route(colony.map.camp, node.tile));
  const initial = colony.exportSave();
  while (colony.tick < 50000 && (!colony.farm?.harvests || colony.stored("Boards") < 6)) colony.step();
  assert(colony.farm?.harvests);
  assert.equal(colony.stored("Boards"), 6);
  assert(colony.farmWaterAccess(colony.farm.entrance));
  const restored = Colony.fromSave(colony.exportSave());
  assert.equal(restored.exportSave(), colony.exportSave());
  assert.equal(new Colony(restored.configuration).exportSave(), initial);
  console.log(`Seed ${seeds[i]} camp ${colony.map.camp}, stockpile ${colony.project.tile}, farm ${colony.farm.tile}: six boards and first harvest by tick ${colony.tick}.`);
}

if (process.argv.includes("--capture")) {
  const panels = maps.map((map, i) => {
    const content = [];
    const painter = {
      fillRect(x, y, w, h) { content.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${this.fillStyle}"/>`); },
      beginPath() {},
      arc(x, y, radius) { this.circle = [x, y, radius]; },
      fill() {
        const [x, y, r] = this.circle;
        content.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${this.fillStyle}"/>`);
      },
      strokeRect(x, y, w, h) {
        content.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${this.strokeStyle}" stroke-width="${this.lineWidth}"/>`);
      },
    };
    paintFrontierPreview(painter, map, 320);
    return `<g transform="translate(${16 + i * 336},64)"><text y="-12">Seed ${seeds[i]} · Camp ${map.camp.join(", ")}</text>${content.join("")}</g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="328" viewBox="0 0 1024 328" role="img" aria-label="Three Frontier previews at 64 by 44 tiles">
<rect width="1024" height="328" fill="#17212b"/>
<g fill="#e3e8e7" font-family="Segoe UI,sans-serif" font-size="15">
<text x="16" y="25" font-size="20">Frontier previews · 64 × 44 tiles · 50 abundance</text>
${panels.join("\n")}
<text x="16" y="307">□ Camp</text>
<text x="110" y="307" fill="#7fb7d1">Water</text>
<text x="195" y="307" fill="#7ede93">Wood</text>
<text x="280" y="307" fill="#d3d8e1">Stone</text>
<text x="365" y="307" fill="#ff9c6d">Clay</text>
<text x="450" y="307" fill="#91befa">Ore</text>
<text x="510" y="307" fill="#f08bb3">Berries</text>
<text x="605" y="307" fill="#f5d269">Seed</text>
</g></svg>`;
  fs.writeFileSync(path.resolve(__dirname, "../docs/aftervolt/frontier-seed-previews.svg"), svg + "\n");
}
console.log("150 layouts, independent min/mid/max yields, exact restart, and save round-trip passed.");
