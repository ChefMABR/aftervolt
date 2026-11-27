"use strict";
// Spike benchmark: Canvas 2D render() vs the PixiJS spike renderer on the same scenes.
//   node spike/bench.js [--frames 90]
// Each frame: one sim tick (not timed), then render() plus a 1-pixel read-back that forces the
// raster to finish (timed as "synced"). Headless Chromium here has no GPU: WebGL runs on
// SwiftShader (CPU), so absolute numbers are pessimistic for Pixi; compare shapes, not values.
const path = require("node:path");
const Colony = require("../simulation");
const { mapgenSettings, FRONTIER_PATCH_DEFAULTS } = require("../frontier");
const { frontierStressBelt, baseSave } = require("../scenarios/frontier-perf");

const arg = (n, f) => { const i = process.argv.indexOf(n); return i < 0 ? f : process.argv[i + 1]; };
const frames = Number(arg("--frames", "90"));
const v8 = (size, ticks) => {
  const c = new Colony({ terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, seed: 197, size, stakes: true,
    patchSettings: FRONTIER_PATCH_DEFAULTS, mapSettings: mapgenSettings({ seed: 197, size }), bricks: true, glass: true, salvage: true, comforts: true, upkeep: true, contracts: true });
  for (let i = 0; i < ticks; i++) c.step();
  return c.exportSave();
};

async function main() {
  const { chromium } = require("playwright");
  const saves = { standard: v8("standard", 60000), huge: v8("huge", 20000), belt: baseSave() };
  const scenes = [
    { name: "v8 standard, tick 60k, zoom 1, still", save: "standard", zoom: 1 },
    { name: "v8 standard, zoom 1, panning", save: "standard", zoom: 1, pan: true },
    { name: "v8 standard, zoom 0.4, panning", save: "standard", zoom: 0.4, pan: true },
    { name: "v8 huge, tick 20k, zoom 0.3, panning", save: "huge", zoom: 0.3, pan: true },
    { name: "v8 huge, zoom 0.18, panning", save: "huge", zoom: 0.18, pan: true },
    { name: "stress belt 2,700 items, zoom 0.55", save: "belt", zoom: 0.55, stress: 2700 },
  ];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(`file://${path.join(__dirname, "..", "pixi-spike.html")}`);
  await page.waitForFunction(() => typeof gameReady !== "undefined" && gameReady && pixiState.ready);
  await page.evaluate(() => { paused = true; });
  const rows = [];
  for (const scene of scenes) {
    const row = { scene: scene.name };
    for (const kind of ["canvas", "pixi"]) {
      row[kind] = await page.evaluate(({ save, scene, kind, frames, stress }) => {
        replaceColony(Colony.fromSave(save));
        if (scene.stress) new Function(`return (${stress})`)()(colony, scene.stress);
        setRenderer(kind);
        camera.zoom = scene.zoom;
        const cx = camera.x, cy = camera.y;
        const run = () => {
          const submit = [], synced = [];
          for (let i = 0; i < frames; i++) {
            colony.step();
            frameClock.ticksDue = (i % 10) / 10;
            if (scene.pan) {
              const t = i / (frames - 1);
              camera.x = scene.save === "huge" ? 500 + (t - 0.5) * (colony.map.width + colony.map.height) * 31 : cx + Math.sin(t * 6.28) * 300;
              camera.y = scene.save === "huge" ? 145 + (colony.map.width + colony.map.height) * 8 + (t - 0.5) * 200 : cy + Math.cos(t * 6.28) * 150;
            }
            const a = performance.now();
            render();
            const b = performance.now();
            pixiSync();
            submit.push(b - a);
            synced.push(performance.now() - a);
          }
          const st = l => { const s = [...l].sort((x, y) => x - y); const r = v => Math.round(v * 10) / 10; return { p50: r(s[Math.floor(s.length / 2)]), p95: r(s[Math.floor(s.length * 0.95)]) }; };
          return { submit: st(submit), synced: st(synced) };
        };
        run();
        return run();
      }, { save: saves[scene.save], scene, kind, frames, stress: frontierStressBelt.toString() });
    }
    console.log(JSON.stringify(row));
    rows.push(row);
  }
  // Density test: N animated sprites (worker frames and item icons) drawn by Canvas drawImage vs Pixi.
  const density = await page.evaluate(async frames => {
    const textures = [...pixiState.workers.values()].map(w => w.texture);
    const sources = textures.map(t => t.source.resource);
    const out = [];
    for (const n of [1000, 5000, 20000]) {
      const pts = Array.from({ length: n }, (_, i) => ({ x: (i * 37) % 1100, y: (i * 53) % 720, k: i % sources.length, v: (i % 7) - 3 }));
      // Canvas
      const c2 = [];
      for (let f = 0; f < frames; f++) {
        const a = performance.now();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const p of pts) ctx.drawImage(sources[(p.k + f) % sources.length], (p.x + f * p.v) % 1100, p.y, 24, 34);
        ctx.getImageData(0, 0, 1, 1);
        c2.push(performance.now() - a);
      }
      // Pixi
      const stage = new PIXI.Container();
      const sprites = pts.map(p => { const s = new PIXI.Sprite(textures[p.k]); s.width = 24; s.height = 34; stage.addChild(s); return s; });
      const px = [];
      for (let f = 0; f < frames; f++) {
        const a = performance.now();
        sprites.forEach((s, i) => { const p = pts[i]; s.texture = textures[(p.k + f) % textures.length]; s.position.set((p.x + f * p.v) % 1100, p.y); });
        pixiState.app.renderer.render(stage);
        pixiSync();
        px.push(performance.now() - a);
      }
      stage.destroy({ children: true });
      const med = l => Math.round([...l].sort((x, y) => x - y)[Math.floor(l.length / 2)] * 10) / 10;
      out.push({ sprites: n, canvasMs: med(c2), pixiMs: med(px) });
    }
    return out;
  }, Math.min(frames, 40));
  for (const row of density) console.log(JSON.stringify(row));
  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
