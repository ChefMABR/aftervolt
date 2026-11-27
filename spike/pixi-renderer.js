"use strict";

// PixiJS spike (2026-11-27, not for main). A second renderer that draws the same scene through
// WebGL with PixiJS v8, reusing the code-drawn art by baking it into textures:
//   ground   the existing ground chunks (frontier-art.js groundChunk) become textures as-is
//   props    each chunk's props and cliffs bake into a second texture drawn above all floors
//   objects  each structure's paint() bakes into a texture, rebaked on a stagger (state changes)
//   workers  drawWorker() bakes per colour, facing, stride frame and cargo into a sprite cache
//   belt     belt tiles and charcoal are sprites, slid between slots every frame
//   items    item-art.js icons become one texture each
// The 2D #map canvas stays on top, transparent, for overlays, night and labels.
//
// Toggle with ?renderer=pixi or the button in the header. Benchmarks: spike/bench.js.

const pixiState = { ready: false, on: false, app: null, layers: null, chunks: new Map(), props: new Map(),
  bakes: new Map(), workers: new Map(), items: new Map(), stats: { bakes: 0 }, gl: null };
const PIXI_REBAKE_MS = 400;

async function startPixi() {
  const host = canvas.parentElement;
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  const el = document.createElement("canvas");
  el.id = "pixi-map";
  el.style.cssText = "position:absolute;pointer-events:none;";
  host.insertBefore(el, canvas);
  const app = new PIXI.Application();
  await app.init({ canvas: el, width: canvas.width, height: canvas.height, backgroundColor: 0x1b1d1a,
    antialias: false, autoStart: false, preference: "webgl", resolution: 1, autoDensity: false });
  app.ticker.stop();
  const world = new PIXI.Container();
  const ground = new PIXI.Container();
  const props = new PIXI.Container();
  const objects = new PIXI.Container();
  world.addChild(ground, props, objects);
  app.stage.addChild(world);
  pixiState.app = app;
  pixiState.gl = app.renderer.gl;
  pixiState.layers = { world, ground, props, objects };
  pixiState.ready = true;
}

function pixiPlace() {
  const el = pixiState.app.canvas;
  const r = canvas.getBoundingClientRect(), host = canvas.parentElement.getBoundingClientRect();
  el.style.left = `${r.left - host.left}px`;
  el.style.top = `${r.top - host.top}px`;
  el.style.width = `${r.width}px`;
  el.style.height = `${r.height}px`;
  if (pixiState.app.renderer.width !== canvas.width || pixiState.app.renderer.height !== canvas.height) {
    pixiState.app.renderer.resize(canvas.width, canvas.height);
  }
}

// Bake any pen drawing into a texture: the box is in map (iso) units, scale is pixels per unit.
function bakeTexture(left, top, width, height, scale, paint) {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.ceil(width * scale));
  el.height = Math.max(1, Math.ceil(height * scale));
  const g = el.getContext("2d");
  g.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  const outer = pen;
  pen = g;
  try { paint(); } finally { pen = outer; }
  pixiState.stats.bakes++;
  return PIXI.Texture.from(el);
}

function pixiSprite(texture, left, top, scale) {
  const sprite = new PIXI.Sprite(texture);
  sprite.position.set(left, top);
  sprite.scale.set(1 / scale);
  return sprite;
}

// Ground: the canvas path's own chunk cache, uploaded once per chunk canvas.
function pixiGround(scale, far) {
  const { ground, props } = pixiState.layers;
  ground.removeChildren();
  props.removeChildren();
  const map = colony.map;
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  const across = Math.ceil(map.width / GROUND_CHUNK), down = Math.ceil(map.height / GROUND_CHUNK);
  const tiles = groundTiles();
  for (let cy = 0; cy < down; cy++) for (let cx = 0; cx < across; cx++) {
    const x0 = cx * GROUND_CHUNK, y0 = cy * GROUND_CHUNK, x1 = x0 + GROUND_CHUNK, y1 = y0 + GROUND_CHUNK;
    const sx0 = iso(x0, y1)[0], sx1 = iso(x1, y0)[0], sy0 = iso(x0, y0)[1] - 12, sy1 = iso(x1, y1)[1] + 12;
    if (sx1 < left - 32 || sx0 > right + 32 || sy1 < top - 40 || sy0 > bottom + 10) continue;
    const chunk = groundChunk(cx, cy, scale, far);
    let sprite = pixiState.chunks.get(chunk.canvas);
    if (!sprite) {
      sprite = new PIXI.Sprite(PIXI.Texture.from(chunk.canvas));
      sprite.position.set(chunk.left, chunk.top);
      sprite.width = chunk.width;
      sprite.height = chunk.height;
      pixiState.chunks.set(chunk.canvas, sprite);
    }
    ground.addChild(sprite);
    if (far) continue;
    const key = `${cx},${cy},${scale}`;
    let propSprite = pixiState.props.get(key);
    if (propSprite === undefined) {
      const list = [];
      for (let y = y0; y < Math.min(map.height, y1); y++) for (let x = x0; x < Math.min(map.width, x1); x++) {
        const tile = tiles[y * map.width + x];
        if (tile.cliff || tile.prop) list.push(tile);
      }
      propSprite = null;
      if (list.length) {
        const pl = chunk.left, pt = chunk.top - 60;
        const texture = bakeTexture(pl, pt, chunk.width, chunk.height + 60, scale, () => {
          for (const tile of list) tile.cliff ? drawCliff(tile) : drawGroundProp(tile.x, tile.y, tile.prop);
        });
        propSprite = pixiSprite(texture, pl, pt, scale);
      }
      pixiState.props.set(key, propSprite);
    }
    if (propSprite) props.addChild(propSprite);
  }
  if (pixiState.chunks.size > 600) pixiState.chunks.clear();
}

// Capture the canvas path's own draw list (same order, same paint closures) without drawing it.
function captureObjects(selectedWorker) {
  const order = groundDrawOrder;
  const shadows = drawFrontierShadows;
  let captured = [];
  groundDrawOrder = (structures, workers) => (captured = order(structures, workers), []);
  drawFrontierShadows = () => {};
  try { drawFrontierObjects(selectedWorker); } finally {
    groundDrawOrder = order;
    drawFrontierShadows = shadows;
  }
  return captured;
}

function boundsBox({ x, y, w, d }, height = 40) {
  const pts = [iso(x, y), iso(x + w, y), iso(x, y + d), iso(x + w, y + d)];
  const left = Math.min(...pts.map(p => p[0])) - 24, right = Math.max(...pts.map(p => p[0])) + 24;
  const top = Math.min(...pts.map(p => p[1])) - height - 50, bottom = Math.max(...pts.map(p => p[1])) + 14;
  return { left, top, width: right - left, height: bottom - top };
}

function workerTexture(worker, active, scale) {
  const stride = worker.nextTile && !reduced ? Math.round(Math.sin(colony.time * 18) * 4) : 0;
  const { facing } = workerPose(worker);
  const cargo = worker.haul?.pickedUp ? worker.haul.item : worker.job?.stage === "deliver" ? worker.job.item : "";
  const key = `${worker.color}|${facing}|${stride}|${cargo}|${active}|${scale}`;
  let found = pixiState.workers.get(key);
  if (found) return found;
  // Bake the worker standing at map (0, 0) with the stride frozen to the quantised frame.
  const ghost = { ...worker, x: 0, y: 0 };
  const [ox, oy] = iso(0, 0);
  const frozen = Math.asin(stride / 4) / 18;
  Object.defineProperty(colony, "time", { value: frozen, configurable: true, writable: true });
  try {
    found = { texture: bakeTexture(ox - 24, oy - 56, 48, 68, scale, () => drawWorker(ghost, active)), dx: -24, dy: -56 };
  } finally { delete colony.time; }
  pixiState.workers.set(key, found);
  return found;
}

function beltTextures(scale) {
  const key = `belt|${scale}`;
  let found = pixiState.items.get(key);
  if (found) return found;
  const [ox, oy] = iso(0, 0);
  const tile = bakeTexture(ox - 34, oy - 8, 68, 44, scale, () => {
    floor(0.4, 0.26, 0.2, 0.48, 1, LOOK.earth[1]);
    floor(0, 0.28, 1, 0.1, 3, LOOK.plank[1], LOOK.plank[2]);
    floor(0, 0.62, 1, 0.1, 3, LOOK.plank[1], LOOK.plank[2]);
    floor(0.08, 0.38, 0.84, 0.24, 2, "#c4a15a", "#f0d7a4");
  });
  const coal = bakeTexture(ox - 20, oy - 24, 40, 40, scale, () => drawItemSprite(pen, "Charcoal", ox, oy, 14));
  found = { tile, coal, ox, oy };
  pixiState.items.set(key, found);
  return found;
}

const beltPool = { tiles: [], coal: [] };
function pixiBelt(leg, scale, layer) {
  const t = beltTextures(scale);
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  let ti = 0, ci = 0;
  // Slots slide toward the next tile by the sub-tick fraction (what B4 asks for).
  const slide = (frameClock.ticksDue % 1);
  leg.tiles.forEach(([x, y], index) => {
    const [sx, sy] = iso(x, y);
    if (sx < left - 40 || sx > right + 40 || sy < top - 40 || sy > bottom + 40) return;
    const s = beltPool.tiles[ti] ?? (beltPool.tiles[ti] = new PIXI.Sprite(t.tile));
    s.texture = t.tile; s.scale.set(1 / scale);
    s.position.set(sx - 34, sy - 8);
    layer.addChild(s); ti++;
    if (!leg.belt[index]) return;
    const next = leg.tiles[index + 1] ?? [x, y];
    const mx = x + 0.5 + (next[0] - x) * slide, my = y + 0.5 + (next[1] - y) * slide;
    const [cx, cy] = iso(mx, my, 3);
    const c = beltPool.coal[ci] ?? (beltPool.coal[ci] = new PIXI.Sprite(t.coal));
    c.texture = t.coal; c.scale.set(1 / scale);
    c.position.set(cx - 20, cy - 24);
    pixiState.beltItems.push(c); ci++;
  });
}

function pixiObjects(scale, now) {
  const layer = pixiState.layers.objects;
  layer.removeChildren();
  pixiState.beltItems = [];
  const worker = crewSelected ? colony.workers[selected] : undefined;
  const leg = colony.logistics?.leg;
  const seen = new Set();
  for (const entry of captureObjects(worker)) {
    if (entry.worker) {
      const w = entry.worker;
      const tex = workerTexture(w, (w.source ?? w) === worker, scale);
      const [sx, sy] = iso(w.x, w.y);
      const sprite = new PIXI.Sprite(tex.texture);
      sprite.scale.set(1 / scale);
      sprite.position.set(sx + (tex.dx), sy + (tex.dy));
      layer.addChild(sprite);
      continue;
    }
    const s = entry.structure;
    const b = s.bounds;
    if (leg && b.w === 1 && b.d === 1 && b.x === leg.tile[0] && b.y === leg.tile[1] && s.height === 12 && leg.tiles?.length > 1) {
      pixiBelt(leg, scale, layer);
      for (const c of pixiState.beltItems) layer.addChild(c);
    }
    const key = `${b.x},${b.y},${b.w},${b.d},${s.height ?? 0},${scale},${farView()}`;
    seen.add(key);
    let bake = pixiState.bakes.get(key);
    if (!bake || now - bake.at > PIXI_REBAKE_MS + (bake.jitter ?? 0)) {
      const box = boundsBox(b, s.height ?? 40);
      const texture = bakeTexture(box.left, box.top, box.width, box.height, scale, s.paint);
      if (bake) { bake.sprite.texture.destroy(true); bake.sprite.texture = texture; bake.at = now; }
      else {
        bake = { sprite: pixiSprite(texture, box.left, box.top, scale), at: now, jitter: Math.random() * PIXI_REBAKE_MS };
        pixiState.bakes.set(key, bake);
      }
    }
    layer.addChild(bake.sprite);
  }
  for (const [key, bake] of pixiState.bakes) if (!seen.has(key)) { bake.sprite.destroy({ texture: true, textureSource: true }); pixiState.bakes.delete(key); }
}

function pixiRender() {
  if (!pixiState.ready) return canvasRender();
  pixiPlace();
  const now = performance.now();
  const scale = groundChunkScale();
  const far = farView();
  const { world } = pixiState.layers;
  // Same camera transform as applyCamera(), in device pixels.
  world.scale.set(camera.zoom * view.scale);
  world.position.set(canvas.viewW / 2 * view.scale - camera.x * camera.zoom * view.scale,
    canvas.viewH / 2 * view.scale - camera.y * camera.zoom * view.scale);
  pixiGround(scale, far);
  pixiObjects(scale, now);
  pixiState.app.renderer.render(pixiState.app.stage);
  // The 2D canvas on top: clear to transparent, then the overlays that stay 2D.
  pen = ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  ctx.save();
  applyCamera(ctx);
  drawPowerOverlay(Date.now());
  ctx.restore();
  drawNight();
  drawFrontierLabels();
}

// Force the GPU (or SwiftShader) to finish, for honest timings.
function pixiSync() {
  const gl = pixiState.gl;
  if (gl) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  ctx.getImageData(0, 0, 1, 1);
}

const canvasRender = render;
function setRenderer(kind) {
  pixiState.on = kind === "pixi";
  render = pixiState.on ? pixiRender : canvasRender;
  if (pixiState.app) pixiState.app.canvas.style.display = pixiState.on ? "" : "none";
  canvas.style.background = pixiState.on ? "transparent" : "";
  const button = document.getElementById("renderer-toggle");
  if (button) button.textContent = pixiState.on ? "Renderer: Pixi" : "Renderer: Canvas";
}

const pixiStarted = startPixi().then(() => {
  const button = document.createElement("button");
  button.id = "renderer-toggle";
  button.type = "button";
  button.onclick = () => setRenderer(pixiState.on ? "canvas" : "pixi");
  document.querySelector("header .controls")?.prepend(button);
  setRenderer(new URLSearchParams(location.search).get("renderer") === "pixi" ? "pixi" : "canvas");
});
