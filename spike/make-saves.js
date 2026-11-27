// Spike: writes spike/bench-saves.js (the bench scenes' saves) so the page needs no long sim run.
const fs = require("node:fs");
const path = require("node:path");
const Colony = require("../simulation");
const { mapgenSettings, FRONTIER_PATCH_DEFAULTS } = require("../frontier");
const { baseSave } = require("../scenarios/frontier-perf");
const v8 = (size, ticks) => {
  const c = new Colony({ terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, seed: 197, size, stakes: true,
    patchSettings: FRONTIER_PATCH_DEFAULTS, mapSettings: mapgenSettings({ seed: 197, size }), bricks: true, glass: true, salvage: true, comforts: true, upkeep: true, contracts: true });
  for (let i = 0; i < ticks; i++) c.step();
  return c.exportSave();
};
const saves = { standard: v8("standard", 60000), huge: v8("huge", 20000), belt: baseSave() };
fs.writeFileSync(path.join(__dirname, "bench-saves.js"), `const BENCH_SAVES = ${JSON.stringify(saves)};\n`);
console.log(Object.fromEntries(Object.entries(saves).map(([k, v]) => [k, Math.round(v.length / 1024) + " KB"])));
