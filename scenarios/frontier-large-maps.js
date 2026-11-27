"use strict";

// Map generator v8 ticket 6: budget check for the Large (128 x 88) and Huge (192 x 132) sizes.
// A benchmark, not a rule: nothing here is saved.
//
//   node scenarios/frontier-large-maps.js                 build, sim, save and load times (Node)
//   node scenarios/frontier-large-maps.js --browser       also time panning render() in headless Chromium
//   node scenarios/frontier-large-maps.js --ticks 20000 --frames 60
//
// Budget (checked by tests/frontier-large-maps.js, which uses the same numbers): build under 3 s,
// load under 3 s, a sim tick under 5 ms, a save under 250 KB, a panning frame under 40 ms.
const path = require("node:path");
const Colony = require("../simulation");
const { mapgenSettings, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : process.argv[index + 1];
};
const SIZES = ["standard", "expansive", "large", "huge"];
const tickCount = Number(argument("--ticks", "20000"));
const frameCount = Number(argument("--frames", "60"));
const config = size => ({ terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, seed: 197, size, stakes: true,
  patchSettings: FRONTIER_PATCH_DEFAULTS, mapSettings: mapgenSettings({ seed: 197, size }) });

function measure(size) {
  let start = performance.now();
  const colony = new Colony(config(size));
  const build = performance.now() - start;
  start = performance.now();
  for (let i = 0; i < tickCount; i++) colony.step();
  const tick = (performance.now() - start) / tickCount;
  const saved = colony.exportSave();
  start = performance.now();
  Colony.fromSave(saved);
  const load = performance.now() - start;
  const round = value => Math.round(value * 100) / 100;
  return { size, tiles: colony.map.width * colony.map.height, buildMs: Math.round(build), tickMs: round(tick), saveKB: Math.round(saved.length / 1024), loadMs: Math.round(load), saved };
}

async function timePanning(rows) {
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.goto(`file://${path.join(__dirname, "..", "index.html")}?renderer=canvas`); // Canvas baseline (the page default is WebGL since R6)
    await page.waitForFunction(() => typeof gameReady !== "undefined" && gameReady);
    const out = [];
    for (const row of rows) {
      out.push(await page.evaluate(({ save, size, frames }) => {
        replaceColony(Colony.fromSave(save));
        const result = { size, zooms: {} };
        for (const zoom of [0.3, 0.6, 1]) {
          camera.zoom = zoom;
          // Pan along the map's diagonal, one render per step; the first pass fills the chunk cache.
          const run = () => {
            const times = [];
            for (let i = 0; i < frames; i++) {
              const t = i / (frames - 1);
              camera.x = 500 + (t - 0.5) * (colony.map.width + colony.map.height) * 31;
              camera.y = 145 + (colony.map.width + colony.map.height) * 8 + (t - 0.5) * 200;
              const start = performance.now();
              render();
              times.push(performance.now() - start);
            }
            return times.sort((a, b) => a - b);
          };
          run();
          const warm = run();
          result.zooms[zoom] = { p50: Math.round(warm[Math.floor(warm.length / 2)] * 10) / 10, max: Math.round(warm.at(-1) * 10) / 10 };
        }
        return result;
      }, { save: row.saved, size: row.size, frames: frameCount }));
    }
    return out;
  } finally {
    await browser.close();
  }
}

(async () => {
  const rows = SIZES.map(measure);
  console.table(rows.map(({ saved, ...rest }) => rest));
  if (process.argv.includes("--browser")) for (const row of await timePanning(rows)) console.log(row.size, JSON.stringify(row.zooms));
})();
