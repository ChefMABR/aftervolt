"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { frontierMap, paintFrontierPreview, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const base = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5, seed: 197,
  size: "expansive", patchSettings: FRONTIER_PATCH_DEFAULTS };
const resources = Object.keys(FRONTIER_PATCH_DEFAULTS);
const normal = frontierMap(base);
const coordinates = map => map.nodes.map(node => node.slice(0, 4));
for (const item of resources) {
  for (const axis of ["frequency", "size", "richness"]) {
    const reports = [25, 100, 600].map(value => {
      const map = frontierMap({ ...base, patchSettings: { ...base.patchSettings,
        [item]: { ...base.patchSettings[item], [axis]: value } } });
      assert.deepEqual(map.camp, normal.camp);
      assert.deepEqual(map.sites, normal.sites);
      for (const neighbor of resources.filter(type => type !== item)) assert.deepEqual(map.patchStats[neighbor], normal.patchStats[neighbor]);
      if (axis === "richness") assert.deepEqual(coordinates(map), coordinates(normal));
      return map.patchStats[item];
    });
    const measure = { frequency: "patches", size: "sites", richness: "yield" }[axis];
    assert(reports[0][measure] < reports[1][measure] && reports[1][measure] < reports[2][measure]);
    if (axis !== "frequency") assert(reports.every(report => report.patches === reports[1].patches));
  }
}

const cases = [
  ["Sparse small patches", 25, 25, 25],
  ["Few large rich patches", 25, 600, 600],
  ["Many large patches", 600, 600, 100],
];
const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const previews = [];
for (const [name, frequency, size, richness] of cases) {
  const config = { ...base, patchSettings: Object.fromEntries(resources.map(item => [item, { frequency, size, richness }])) };
  const map = frontierMap(config);
  const colony = new Colony(config);
  assert.deepEqual(colony.nodes.map(({ id, item, tile, capacity, recovery }) => [id, item, ...tile, capacity, recovery]), map.nodes);
  const reachable = new Set([String(map.camp)]);
  const queue = [map.camp];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of directions) {
      const tile = [x + dx, y + dy], key = String(tile);
      if (reachable.has(key) || !colony.walkable(tile)) continue;
      reachable.add(key);
      queue.push(tile);
    }
  }
  for (const item of resources) {
    const nodes = colony.nodes.filter(node => node.item === (item === "Forage" ? "Berries" : item));
    assert(nodes.every(node => reachable.has(String(node.tile))));
    const pending = new Set(nodes.map(node => String(node.tile)));
    assert.equal(pending.size, nodes.length);
    let patches = 0;
    for (const node of nodes) {
      if (!pending.delete(String(node.tile))) continue;
      patches++;
      const region = [node.tile];
      for (let i = 0; i < region.length; i++) {
        const [x, y] = region[i];
        for (const [dx, dy] of directions) {
          const tile = [x + dx, y + dy];
          if (pending.delete(String(tile))) region.push(tile);
        }
      }
    }
    assert.equal(map.patchStats[item].patches, patches);
    assert.equal(map.patchStats[item].sites, nodes.length);
    assert.equal(map.patchStats[item].yield, nodes.reduce((sum, node) => sum + node.remaining, 0));
  }
  previews.push({ name, map });
  console.log(name, colony.nodes.length - 1, "sites; wood", map.patchStats.Wood);
  if (frequency === 600) {
    assert(map.patchStats.Wood.limitedPatches > 0);
    const start = colony.exportSave();
    while (colony.tick < 16000 && colony.stored("Alloy") < 4) colony.step();
    assert.equal(colony.stored("Alloy"), 4);
    assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());
    assert.equal(new Colony(colony.configuration).exportSave(), start);
    console.log("Unattended extreme reached four stored alloy at tick", colony.tick);
  }
}

if (process.argv.includes("--capture")) {
  const panels = previews.map(({ name, map }, index) => {
    const marks = [];
    const painter = {
      fillRect(x, y, w, h) { marks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${this.fillStyle}"/>`); },
      beginPath() {},
      arc(x, y, radius) {
        marks.push(`<circle cx="${x}" cy="${y}" r="${radius.toFixed(2)}" fill="${this.fillStyle}"/>`);
      },
      fill() {},
      strokeRect(x, y, w, h) {
        marks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${this.strokeStyle}" stroke-width="${this.lineWidth}"/>`);
      },
    };
    paintFrontierPreview(painter, map, 352);
    const rows = Object.entries(map.patchStats).map(([item, { patches, sites, yield: units }], i) =>
      `<text y="${266 + i * 20}">${item} · ${patches} patches · ${sites} sites · ${units} ${item === "Forage" ? "portions" : "units"}</text>`);
    return `<g transform="translate(${16 + index * 368},65)"><text y="-10" font-size="17">${name}</text>${marks.join("")}${rows.join("")}</g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="445" viewBox="0 0 1120 445" role="img" aria-label="Three Frontier patch presets on seed 197">
<rect width="1120" height="445" fill="#17212b"/>
<g fill="#e3e8e7" font-family="Segoe UI,sans-serif" font-size="14">
<text x="16" y="28" font-size="21">Frontier patch settings · seed 197 · 88 × 60 tiles</text>
${panels.join("\n")}
</g></svg>`;
  fs.writeFileSync(path.resolve(__dirname, "../docs/aftervolt/frontier-patch-previews.svg"), svg + "\n");
}
