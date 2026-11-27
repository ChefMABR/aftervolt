"use strict";
// Spike: in-page benchmark for a real browser with a real GPU. Adds a panel with a live frame
// meter and a "Run benchmark" button that times Canvas vs Pixi on the same scenes as bench.js.

function benchStressBelt(colony, items) {
  const { width, height } = colony.map;
  const leg = colony.logistics.leg;
  const poles = [];
  for (let y = 2; y < height; y += 5) for (let x = 2; x < width; x += 5) {
    poles.push({ id: `stress-${x}-${y}`, tier: "short", tile: [x, y], entrance: [x, y], orientation: 0, sponsor: "stress",
      status: "commissioned", proposedTick: 0, reason: "stress", staged: {}, work: 0, trips: 0, commissionedTick: 0 });
  }
  colony.power.poles = [...colony.power.poles, ...poles];
  const tiles = [];
  for (let y = 0; y < height; y++) for (let s = 0; s < width; s++) tiles.push([y % 2 ? width - 1 - s : s, y]);
  const count = Math.min(items, tiles.length);
  leg.tiles = tiles;
  leg.belt = tiles.map((t, i) => Math.floor((i + 1) * count / tiles.length) > Math.floor(i * count / tiles.length) ? "Charcoal" : null);
}

const BENCH_SCENES = [
  { name: "Standard map, zoom 1, still", save: "standard", zoom: 1 },
  { name: "Standard map, zoom 1, panning", save: "standard", zoom: 1, pan: true },
  { name: "Standard map, zoom 0.4, panning", save: "standard", zoom: 0.4, pan: true },
  { name: "Huge map, zoom 0.3, panning", save: "huge", zoom: 0.3, pan: true },
  { name: "Huge map, zoom 0.18, panning", save: "huge", zoom: 0.18, pan: true },
  { name: "Belt with 2,700 items, zoom 0.55", save: "belt", zoom: 0.55, stress: 2700 },
];

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
const median = list => Math.round([...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] * 10) / 10;
const p95 = list => Math.round([...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95)] * 10) / 10;

async function benchScene(scene, kind, frames = 120) {
  replaceColony(Colony.fromSave(BENCH_SAVES[scene.save]));
  if (scene.stress) benchStressBelt(colony, scene.stress);
  setRenderer(kind);
  camera.zoom = scene.zoom;
  const cx = camera.x, cy = camera.y;
  const work = [], gaps = [];
  let last;
  for (let i = 0; i < frames + 30; i++) {
    const now = await nextFrame();
    colony.step();
    frameClock.ticksDue = (i % 10) / 10;
    if (scene.pan) {
      const t = (i % frames) / (frames - 1);
      const span = (colony.map.width + colony.map.height);
      camera.x = scene.save === "huge" ? 500 + (t - 0.5) * span * 31 : cx + Math.sin(t * 6.28) * 300;
      camera.y = scene.save === "huge" ? 145 + span * 8 + (t - 0.5) * 200 : cy + Math.cos(t * 6.28) * 150;
    }
    const a = performance.now();
    render();
    pixiSync();
    const b = performance.now();
    if (i >= 30) { work.push(b - a); gaps.push(now - last); }
    last = now;
  }
  return { work: median(work), work95: p95(work), fps: Math.round(1000 / median(gaps)) };
}

async function benchDensity(n, frames = 60) {
  const textures = [...pixiState.workers.values()].map(w => w.texture);
  const sources = textures.map(t => t.source.resource);
  const w = canvas.width, h = canvas.height;
  const pts = Array.from({ length: n }, (_, i) => ({ x: (i * 37) % w, y: (i * 53) % h, k: i % sources.length, v: (i % 7) - 3 }));
  setRenderer("canvas");
  const c2 = [];
  for (let f = 0; f < frames; f++) {
    await nextFrame();
    const a = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const p of pts) ctx.drawImage(sources[(p.k + f) % sources.length], (p.x + f * p.v + w) % w, p.y, 24, 34);
    ctx.getImageData(0, 0, 1, 1);
    c2.push(performance.now() - a);
  }
  setRenderer("pixi");
  const stage = new PIXI.Container();
  const sprites = pts.map(p => { const s = new PIXI.Sprite(textures[p.k]); s.width = 24; s.height = 34; stage.addChild(s); return s; });
  const px = [];
  for (let f = 0; f < frames; f++) {
    await nextFrame();
    const a = performance.now();
    sprites.forEach((s, i) => { const p = pts[i]; s.texture = textures[(p.k + f) % textures.length]; s.position.set((p.x + f * p.v + w) % w, p.y); });
    pixiState.app.renderer.render(stage);
    pixiSync();
    px.push(performance.now() - a);
  }
  stage.destroy({ children: true });
  return { canvas: median(c2), pixi: median(px) };
}

function benchPanel() {
  const panel = document.createElement("section");
  panel.id = "bench-panel";
  panel.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:50;max-width:min(560px,calc(100vw - 24px));background:#141814ee;color:#e8e4d8;border:1px solid #3d463d;border-radius:8px;padding:10px 12px;font:13px/1.4 system-ui,sans-serif;max-height:70vh;overflow:auto";
  panel.innerHTML = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><strong>Renderer trial</strong><span id="bench-fps"></span>
    <button type="button" id="bench-run">Run benchmark</button><button type="button" id="bench-copy" hidden>Copy results</button><button type="button" id="bench-hide">Hide</button></div>
    <p id="bench-note" style="margin:6px 0 0;color:#b8b3a5">Time per frame to draw the map (lower is better). The benchmark takes about a minute; keep this tab in front.</p>
    <table id="bench-table" style="width:100%;border-collapse:collapse;margin-top:6px;font-variant-numeric:tabular-nums"></table>`;
  document.body.append(panel);
  const table = panel.querySelector("#bench-table");
  const cell = (t, head) => `<${head ? "th" : "td"} style="text-align:${head ? "left" : "right"};padding:2px 6px;border-bottom:1px solid #2c332c">${t}</${head ? "th" : "td"}>`;
  panel.querySelector("#bench-hide").onclick = () => panel.remove();
  panel.querySelector("#bench-run").onclick = async event => {
    event.target.disabled = true;
    const wasPaused = paused;
    paused = true;
    table.innerHTML = `<tr>${["Scene", "Canvas ms", "Pixi ms", "Faster"].map(t => cell(t, true)).join("")}</tr>`;
    const gl = pixiState.gl;
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    panel.querySelector("#bench-note").textContent = `GPU: ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown"}. Running…`;
    const rows = [];
    for (const scene of BENCH_SCENES) {
      const c = await benchScene(scene, "canvas");
      const p = await benchScene(scene, "pixi");
      rows.push({ scene: scene.name, canvas: c, pixi: p });
      table.insertAdjacentHTML("beforeend", `<tr>${cell(scene.name, true)}${cell(c.work)}${cell(p.work)}${cell((c.work / p.work).toFixed(1) + "×")}</tr>`);
    }
    for (const n of [1000, 5000, 20000]) {
      const d = await benchDensity(n);
      rows.push({ scene: `${n} animated sprites`, ...d });
      table.insertAdjacentHTML("beforeend", `<tr>${cell(`${n.toLocaleString()} moving sprites`, true)}${cell(d.canvas)}${cell(d.pixi)}${cell((d.canvas / d.pixi).toFixed(1) + "×")}</tr>`);
    }
    globalThis.benchResults = rows;
    const copy = panel.querySelector("#bench-copy");
    copy.hidden = false;
    copy.onclick = () => navigator.clipboard?.writeText(`${panel.querySelector("#bench-note").textContent}\n${JSON.stringify(rows)}`)
      .then(() => { copy.textContent = "Copied"; }, () => { copy.textContent = "Copy blocked: select the table"; });
    panel.querySelector("#bench-note").textContent = panel.querySelector("#bench-note").textContent.replace("Running…", "Done. Under 16.7 ms is 60 fps.");
    replaceColony(Colony.fromSave(BENCH_SAVES.standard));
    setRenderer("pixi");
    paused = wasPaused;
    event.target.disabled = false;
  };
  let frames = 0, since = performance.now();
  const meter = panel.querySelector("#bench-fps");
  const tick = now => {
    frames++;
    if (now - since > 500) { meter.textContent = `${Math.round(frames * 1000 / (now - since))} fps`; frames = 0; since = now; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

pixiStarted.then(benchPanel);
