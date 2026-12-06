"use strict";

// Renderer R1 `pixi-seam` to R6 `pixi-default` (display only; plan in docs/context/renderer.md).
// A WebGL map base drawn with PixiJS (vendor/pixi.min.js, loaded only when the WebGL map is on)
// on its own canvas under #map. world.js keeps drawing overlays and labels on #map, which
// stays on top and keeps every pointer event, so hit testing does not change.
//
// R2: the ground is chunk textures. Each 12 by 12 block of tiles is painted once by the same art
// functions the Canvas path uses (floors in one texture, props and cliffs in a second one drawn
// above every floor), uploaded, and its 2D canvas freed. A camera move only changes the world
// container's transform, and the 2D terrain layer is no longer redrawn while Pixi is on.
//
// R3: the objects are sprites too. Every structure from frontierObjectList() is its own baked
// texture (the entry's own paint(), rebaked when its signature changes), workers come from a
// frame cache (colour, facing, stride step, cargo), the fuel belt is baked in short segments,
// and shadows are shared parallelogram sprites under one group-alpha filter. The sprites are
// ordered by groundDrawOrder, exactly like the Canvas path. Bakes are spread over frames by a
// time budget; a stale texture keeps showing until its replacement is ready.
//
// R4: belt items are pooled sprites of one baked texture that slide between tiles (positions from
// beltItemPoints() in frontier-art.js, shared with Canvas), and the 2D underlay (grid, routes,
// supply squares, closed tiles) is drawn into a screen layer between the ground and the sprites.
//
// R5: the night is a light map. Each frame of dusk or night, a render texture gets the blue-black
// wash and every light's pool erased out of it (blend "erase", Canvas destination-out); it is drawn
// over the sprites, then the warm glows are added (blend "add", Canvas lighter). The light list,
// colours and gradient stops are world.js's own (nightLightsOnScreen, NIGHT_*), so it matches Canvas.
// #map then darkens only what it drew itself with the same mask (drawOverlayNight).
//
// R6: WebGL is the default. ?renderer=pixi or ?renderer=canvas wins, then the View panel switch
// (remembered in this browser; only a remembered "canvas" keeps Canvas). Canvas is the fallback
// whenever WebGL is missing, Pixi fails to start or the GPU drops the context.

const PIXI_SCRIPT = "vendor/pixi.min.js";
const RENDERER_STORAGE_KEY = "aftervolt-renderer";

function chooseRenderer(query, stored) {
  if (query === "pixi" || query === "canvas") return query;
  return stored === "canvas" ? "canvas" : "pixi";
}

if (typeof module === "object" && module.exports) module.exports = { chooseRenderer, PIXI_SCRIPT, RENDERER_STORAGE_KEY };

if (typeof document !== "undefined" && typeof mapBase === "function") (() => {
  const state = { kind: "canvas", unavailable: "", app: null, world: null, floors: null, props: null, starting: null,
    shadows: null, belts: null, items: null, objects: null, upper: null, underlay: null, campers: [], shadowFilter: null,
    ground: { map: null, scale: 0, far: false, cells: new Map(), pixels: 0, bakes: 0, shown: 0, pending: 0 },
    things: { colony: null, scale: 0, recs: new Map(), segments: new Map(), workerTex: new Map(), shadowTex: new Map(),
      workerSprites: [], shadowSprites: [], itemSprites: [], itemLook: null, items: 0,
      order: [], frame: 0, bakes: 0, reuses: 0, shown: 0, pending: 0, workerBakes: 0 },
    night: { target: null, scene: null, wash: null, pools: [], glows: [], sprite: null, glowLayer: null, poolTex: null, glowTex: null,
      lights: 0, renders: 0 } };
  const pixiCanvas = document.createElement("canvas");
  pixiCanvas.id = "pixi-map";
  pixiCanvas.className = "pixi-map";
  pixiCanvas.hidden = true;
  pixiCanvas.setAttribute("aria-hidden", "true");
  const host = canvas.parentElement;
  host.insertBefore(pixiCanvas, canvas);
  const toggle = document.getElementById("renderer-pixi");
  const toggleNote = document.getElementById("renderer-note");

  function stored() {
    try { return localStorage.getItem(RENDERER_STORAGE_KEY); } catch { return null; }
  }
  function remember(kind) {
    try { localStorage.setItem(RENDERER_STORAGE_KEY, kind); } catch { /* private windows: this visit only */ }
  }

  function webglAvailable() {
    try {
      const probe = document.createElement("canvas");
      return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
    } catch {
      return false;
    }
  }

  function loadPixi() {
    if (globalThis.PIXI) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PIXI_SCRIPT;
      script.onload = () => (globalThis.PIXI ? resolve() : reject(new Error("PixiJS did not load")));
      script.onerror = () => reject(new Error(`Could not load ${PIXI_SCRIPT}`));
      document.head.append(script);
    });
  }

  async function start() {
    if (!webglAvailable()) throw new Error("WebGL is not available");
    await loadPixi();
    const app = new PIXI.Application();
    await app.init({ canvas: pixiCanvas, width: canvas.width, height: canvas.height, backgroundAlpha: 0,
      antialias: false, autoStart: false, preference: "webgl", resolution: 1, autoDensity: false });
    app.ticker.stop();
    pixiCanvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      fallBack("The GPU dropped the WebGL map");
    });
    state.app = app;
    state.world = new PIXI.Container();
    state.floors = new PIXI.Container();
    state.props = new PIXI.Container();
    state.shadows = new PIXI.Container();
    state.shadowFilter = new PIXI.AlphaFilter({ alpha: 1 });
    state.shadows.filters = [state.shadowFilter];
    state.belts = new PIXI.Container();
    state.items = new PIXI.Container();
    state.objects = new PIXI.Container();
    // Two world containers with the same transform: the ground below, the objects above, and
    // the 2D underlay (grid, routes, supply squares) in screen space between them.
    state.world.addChild(state.floors, state.props);
    state.upper = new PIXI.Container();
    state.upper.addChild(state.shadows, state.belts, state.items, state.objects);
    state.underlay = new PIXI.Sprite(PIXI.Texture.EMPTY);
    state.underlay.visible = false;
    app.stage.addChild(state.world, state.underlay, state.upper);
    startNight();
  }

  // R5 night. Two small gradient textures (the pool, NIGHT_POOL_STOPS; the glow, full to clear),
  // a screen-sized render texture for the wash, and pooled sprites for the lights.
  const NIGHT_TEX = 256;
  function gradientTexture(stops) {
    const el = document.createElement("canvas");
    el.width = el.height = NIGHT_TEX;
    const g = el.getContext("2d");
    const half = NIGHT_TEX / 2;
    const gradient = g.createRadialGradient(half, half, 0, half, half, half);
    for (const [stop, alpha] of stops) gradient.addColorStop(stop, `rgba(255, 255, 255, ${alpha})`);
    g.fillStyle = gradient;
    g.fillRect(0, 0, NIGHT_TEX, NIGHT_TEX);
    return new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: el, resizeCanvas: false, autoGarbageCollect: false }) });
  }
  function startNight() {
    const night = state.night;
    night.poolTex = gradientTexture(NIGHT_POOL_STOPS);
    night.glowTex = gradientTexture([[0, 1], [1, 0]]);
    night.scene = new PIXI.Container();
    night.wash = new PIXI.Sprite(PIXI.Texture.WHITE);
    const [r, g, b] = NIGHT_WASH;
    night.wash.tint = (r << 16) | (g << 8) | b;
    night.scene.addChild(night.wash);
    night.sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    night.glowLayer = new PIXI.Container();
    night.sprite.visible = night.glowLayer.visible = false;
    state.app.stage.addChild(night.sprite, night.glowLayer);
  }
  function lightSprite(list, i, texture, blendMode, parent) {
    let sprite = list[i];
    if (!sprite) {
      sprite = list[i] = new PIXI.Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.blendMode = blendMode;
      parent.addChild(sprite);
    }
    sprite.visible = true;
    return sprite;
  }
  function drawNightLight() {
    const night = state.night;
    const depth = nightDepth();
    night.sprite.visible = night.glowLayer.visible = depth > 0;
    if (!depth) return;
    const { width, height } = canvas;
    if (!night.target || night.target.width !== width || night.target.height !== height) {
      night.target?.destroy(true);
      night.target = PIXI.RenderTexture.create({ width, height, resolution: 1 });
      night.sprite.texture = night.target;
    }
    night.wash.width = width;
    night.wash.height = height;
    night.wash.alpha = NIGHT_WASH[3] * depth;
    const lights = nightLightsOnScreen();
    const s = view.scale;
    const [gr, gg, gb, ga] = NIGHT_GLOW;
    let shown = 0;
    for (const { at: [x, y], radius, warmth } of lights) {
      // Off screen: neither its pool nor its glow reaches the view.
      if (x + radius < 0 || y + radius < 0 || x - radius > canvas.viewW || y - radius > canvas.viewH) continue;
      const pool = lightSprite(night.pools, shown, night.poolTex, "erase", night.scene);
      pool.position.set(x * s, y * s);
      pool.width = pool.height = radius * 2 * s;
      const glow = lightSprite(night.glows, shown, night.glowTex, "add", night.glowLayer);
      glow.position.set(x * s, y * s);
      glow.width = glow.height = radius * NIGHT_GLOW_REACH * 2 * s;
      glow.tint = (gr << 16) | (gg << 8) | gb;
      glow.alpha = ga * warmth * depth;
      shown++;
    }
    for (let i = shown; i < night.pools.length; i++) night.pools[i].visible = night.glows[i].visible = false;
    night.lights = shown;
    state.app.renderer.render({ container: night.scene, target: night.target, clear: true, clearColor: [0, 0, 0, 0] });
    night.renders++;
  }

  // Ground chunks. A cell is one chunk's floor sprite and, close up, its props and cliffs sprite.
  // Cells are rebuilt when the map, the quantised chunk scale or the far view changes, and the
  // least recently shown ones are dropped past GROUND_TEXTURE_PIXELS.
  const GROUND_TEXTURE_PIXELS = 48e6;
  const PROP_MARGIN = 32; // props and cliffs rise above their chunk's floor box
  const freshCanvases = [];

  function bakeTexture(left, top, width, height, scale, paint) {
    const el = document.createElement("canvas");
    el.width = Math.max(1, Math.ceil(width * scale));
    el.height = Math.max(1, Math.ceil(height * scale));
    const g = el.getContext("2d");
    g.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    const outer = pen;
    pen = g;
    try { paint(); } finally { pen = outer; }
    freshCanvases.push(el);
    // No texture garbage collection: a freed canvas could not be uploaded again. Cells are dropped
    // (and rebuilt when needed) by the least-recently-shown rule below instead.
    const source = new PIXI.CanvasSource({ resource: el, resizeCanvas: false, autoGarbageCollect: false });
    // Upload now: a chunk baked off screen (the prefetch ring) is not drawn this frame, and its
    // canvas is freed right after the frame.
    state.app.renderer.texture.initSource(source);
    return new PIXI.Texture({ source });
  }

  // Look 2 D1: a sprite sheet that loads (or the ?sprites=off switch) changes this, and every bake
  // made before it counts as stale, so a frame from a sheet replaces the code art it stood in for.
  const sheetVersion = () => (typeof spriteSheetVersion === "function" ? spriteSheetVersion() : 0);

  function dropCell(cell) {
    for (const sprite of [cell.floor, cell.props]) if (sprite) sprite.texture.destroy(true);
    state.ground.pixels -= cell.pixels;
  }

  function clearGround(next) {
    const { ground } = state;
    for (const cell of ground.cells.values()) dropCell(cell);
    ground.cells.clear();
    ground.pixels = 0;
    Object.assign(ground, next);
  }

  function bakeCell(cx, cy, scale, far) {
    const map = colony.map, tiles = groundTiles();
    const x0 = cx * GROUND_CHUNK, y0 = cy * GROUND_CHUNK;
    const x1 = Math.min(map.width, x0 + GROUND_CHUNK), y1 = Math.min(map.height, y0 + GROUND_CHUNK);
    const corners = [iso(x0, y1, -9), iso(x1, y0, 3), iso(x0, y0, 3), iso(x1, y1, -9)];
    const left = Math.floor(Math.min(...corners.map(c => c[0]))) - 2, right = Math.ceil(Math.max(...corners.map(c => c[0]))) + 2;
    const top = Math.floor(Math.min(...corners.map(c => c[1]))) - 2, bottom = Math.ceil(Math.max(...corners.map(c => c[1]))) + 2;
    const width = right - left, height = bottom - top;
    const floorTexture = bakeTexture(left, top, width, height, scale, () => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) paintGroundTile(tiles[y * map.width + x]);
    });
    const floorSprite = new PIXI.Sprite(floorTexture);
    floorSprite.position.set(left, top);
    floorSprite.width = width;
    floorSprite.height = height;
    let propSprite = null;
    if (!far) {
      const list = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const tile = tiles[y * map.width + x];
        if (tile.cliff || tile.prop) list.push(tile);
      }
      if (list.length) {
        const propTexture = bakeTexture(left, top - PROP_MARGIN, width, height + PROP_MARGIN, scale, () => {
          for (const tile of list) tile.cliff ? drawCliff(tile) : drawGroundProp(tile.x, tile.y, tile.prop);
        });
        propSprite = new PIXI.Sprite(propTexture);
        propSprite.position.set(left, top - PROP_MARGIN);
        propSprite.width = width;
        propSprite.height = height + PROP_MARGIN;
      }
    }
    const pixels = floorTexture.source.pixelWidth * floorTexture.source.pixelHeight
      + (propSprite ? propSprite.texture.source.pixelWidth * propSprite.texture.source.pixelHeight : 0);
    state.ground.bakes++;
    state.ground.pixels += pixels;
    return { floor: floorSprite, props: propSprite, pixels, scale, far, sheets: sheetVersion() };
  }

  // Bake budget. Baking paints a whole chunk or structure with the Canvas art and uploads it, a few
  // milliseconds each, so a frame may only start new bakes while it is under BAKE_BUDGET_MS (the
  // first one is always allowed, so something is baked every frame). What is not ready waits for a
  // later frame: a stale texture keeps showing in its place, a missing one is not drawn yet.
  const BAKE_BUDGET_MS = 6;
  let bakeStart = 0;
  let bakesThisPhase = 0;
  function beginPhase() { bakeStart = performance.now(); bakesThisPhase = 0; }
  function canBake() { return bakesThisPhase === 0 || performance.now() - bakeStart < BAKE_BUDGET_MS; }

  function drawGround() {
    const { ground, world, floors, props } = state;
    const scale = Math.min(4, groundChunkScale()), far = farView(), map = colony.map, sheets = sheetVersion();
    if (ground.map !== map) clearGround({ map, scale, far });
    const s = view.scale * camera.zoom;
    world.scale.set(s);
    world.position.set(canvas.viewW / 2 * view.scale - camera.x * s, canvas.viewH / 2 * view.scale - camera.y * s);
    state.upper.scale.set(s);
    state.upper.position.copyFrom(world.position);
    floors.removeChildren();
    props.removeChildren();
    const [left, top] = mapPoint([0, 0]);
    const [right, bottom] = mapPoint([canvasW(), canvasH()]);
    const chunkW = GROUND_CHUNK * (iso(1, 0)[0] - iso(0, 1)[0]), chunkH = GROUND_CHUNK * (iso(1, 1)[1] - iso(0, 0)[1]);
    const across = Math.ceil(map.width / GROUND_CHUNK), down = Math.ceil(map.height / GROUND_CHUNK);
    const visible = [], ring = [];
    for (let cy = 0; cy < down; cy++) for (let cx = 0; cx < across; cx++) {
      const x0 = cx * GROUND_CHUNK, y0 = cy * GROUND_CHUNK, x1 = x0 + GROUND_CHUNK, y1 = y0 + GROUND_CHUNK;
      const sx0 = iso(x0, y1)[0], sx1 = iso(x1, y0)[0], sy0 = iso(x0, y0)[1] - 12 - PROP_MARGIN, sy1 = iso(x1, y1)[1] + 12;
      const key = cy * 1000 + cx;
      if (!(sx1 < left - 32 || sx0 > right + 32 || sy1 < top - 40 || sy0 > bottom + 10)) visible.push([key, cx, cy]);
      else if (!(sx1 < left - chunkW || sx0 > right + chunkW || sy1 < top - chunkH || sy0 > bottom + chunkH)) ring.push([key, cx, cy]);
    }
    const used = new Set();
    const bakeInto = ([key, cx, cy]) => {
      const fresh = bakeCell(cx, cy, scale, far);
      bakesThisPhase++;
      const old = ground.cells.get(key);
      if (old) dropCell(old);
      ground.cells.set(key, fresh);
    };
    beginPhase();
    // Missing visible chunks first, then stale ones (scale or far view changed; the old texture
    // keeps showing), then one chunk of the ring just off screen so a pan finds it baked.
    for (const entry of visible) {
      if (!ground.cells.has(entry[0]) && canBake()) bakeInto(entry);
    }
    for (const entry of visible) {
      const cell = ground.cells.get(entry[0]);
      if (cell && (cell.scale !== scale || cell.far !== far || cell.sheets !== sheets) && canBake()) bakeInto(entry);
    }
    if (bakesThisPhase === 0) {
      const next = ring.find(entry => !ground.cells.has(entry[0]));
      if (next) bakeInto(next);
    }
    for (const [key] of visible) {
      const cell = ground.cells.get(key);
      if (!cell) continue;
      ground.cells.delete(key);
      ground.cells.set(key, cell); // most recently shown goes last
      used.add(cell);
      floors.addChild(cell.floor);
      if (cell.props) props.addChild(cell.props);
    }
    for (const [key] of ring) {
      const cell = ground.cells.get(key);
      if (cell) used.add(cell);
    }
    const behind = ([key]) => { const cell = ground.cells.get(key); return !cell || cell.scale !== scale || cell.far !== far || cell.sheets !== sheets; };
    Object.assign(ground, { scale, far, shown: used.size, pending: visible.filter(behind).length });
    for (const [key, cell] of ground.cells) {
      if (ground.pixels <= GROUND_TEXTURE_PIXELS) break;
      if (used.has(cell)) continue;
      ground.cells.delete(key);
      dropCell(cell);
    }
  }

  // ---- R3: objects -------------------------------------------------------------------------
  // Structures: one record per entry key of frontierObjectList(): a sprite whose texture is the
  // entry's own paint(), rebaked when its signature changes. "still" entries (trees, stockpiles)
  // change only when what they read changes (checked when a sim tick passes, and every few
  // seconds as a safety net); "state" entries repaint when a tick passes; "anim" ones also at
  // ANIM_FPS, because their smoke and flicker follow colony.time.
  const ANIM_FPS = 8;
  // Look 2 B3: an entry with a `look()` (machines, machine-art.js) is signed by what it shows, not
  // by time, and keeps up to FRAME_CACHE_MAX baked looks, so a looping animation bakes each frame
  // once and then only swaps textures.
  const FRAME_CACHE_MAX = 16;
  const STATE_FPS = 4;
  const STILL_RECHECK_MS = 15000;
  const THING_KEEP_FRAMES = 600;
  const WORKER_CACHE_MAX = 500;
  const BELT_SEGMENT = 8;
  const things = state.things;

  function thingsView() {
    const [left, top] = mapPoint([0, 0]);
    const [right, bottom] = mapPoint([canvasW(), canvasH()]);
    return { left: left - 40, top: top - 60, right: right + 40, bottom: bottom + 40 };
  }
  const overlaps = (box, v) => box.left + box.width >= v.left && box.left <= v.right && box.top + box.height >= v.top && box.top <= v.bottom;

  function entryBox({ bounds: b, height = 40 }) {
    const pts = [iso(b.x, b.y), iso(b.x + b.w, b.y), iso(b.x, b.y + b.d), iso(b.x + b.w, b.y + b.d)];
    const left = Math.floor(Math.min(...pts.map(p => p[0]))) - 24, right = Math.ceil(Math.max(...pts.map(p => p[0]))) + 24;
    const top = Math.floor(Math.min(...pts.map(p => p[1]))) - height - 50, bottom = Math.ceil(Math.max(...pts.map(p => p[1]))) + 14;
    return { left, top, width: right - left, height: bottom - top };
  }

  // A signature is `base§rest`: base is what a camera or map change invalidates (scale, far view,
  // bounds), rest is the entry's own state.
  function entrySig(entry, rec, now) {
    const b = entry.bounds;
    const base = `${things.scale}|${things.sheets}|${farView() ? 1 : 0}|${b.x},${b.y},${b.w},${b.d},${entry.height ?? ""}§`;
    if (entry.look) return `${base}${entry.look()}`;
    if (entry.live !== "still") {
      // Sim time in steps, shifted per entry so the rebakes land on different frames.
      const anim = entry.live === "anim" && !reduced;
      return `${base}${Math.floor(colony.time * (anim ? ANIM_FPS : STATE_FPS) + rec.phase * 4)}`;
    }
    // Trees are fully described by their node; anything else is also reread every STILL_RECHECK_MS.
    const recheck = rec.box && !entry.key.startsWith("node:") && now - rec.checked >= STILL_RECHECK_MS;
    if (rec.box && !recheck && rec.tick === colony.tick && rec.sig.startsWith(base)) return rec.sig;
    return `${base}${JSON.stringify(entry.watch)}${recheck ? `|${Math.floor(now)}` : ""}`;
  }

  function bakeEntry(entry, rec, box, sig, now) {
    const texture = bakeTexture(box.left, box.top, box.width, box.height, things.scale, entry.paint);
    if (rec.frames) cacheFrame(rec, sig, texture, box);
    else if (rec.sprite.texture !== PIXI.Texture.EMPTY) rec.sprite.texture.destroy(true);
    showTexture(rec, texture, box, sig, now);
    things.bakes++;
    bakesThisPhase++;
  }

  function showTexture(rec, texture, box, sig, now) {
    rec.sprite.texture = texture;
    rec.sprite.position.set(box.left, box.top);
    rec.sprite.width = box.width;
    rec.sprite.height = box.height;
    Object.assign(rec, { sig, tick: colony.tick, checked: now, box });
  }

  // Look 2 B5: a tree that sways (life-art.js treeSway) keeps its texture and is sheared about its
  // trunk base with the sprite's skew, the same shear the Canvas path applies around paint().
  function swaySprite(rec, entry) {
    const shear = entry.sway ? entry.sway() : 0;
    if (!shear && !rec.swayed) return;
    const { sprite, box } = rec;
    if (!shear) {
      sprite.anchor.set(0, 0);
      sprite.skew.x = 0;
      sprite.position.set(box.left, box.top);
      rec.swayed = false;
      return;
    }
    const [bx, by] = iso(...entry.swayAt);
    sprite.anchor.set((bx - box.left) / box.width, (by - box.top) / box.height);
    sprite.position.set(bx, by);
    // Pixi's skew.x adds sin(skew) * y to x; a lean east above the base needs the opposite sign.
    sprite.skew.x = -Math.asin(Math.max(-0.5, Math.min(0.5, shear)));
    rec.swayed = true;
  }

  // Keep a baked look for reuse. A new base (zoom step, far view, moved) makes every older look
  // stale, so they go; past the cap the least recently shown goes.
  function cacheFrame(rec, sig, texture, box) {
    const base = sig.slice(0, sig.indexOf("§") + 1);
    for (const [key, frame] of rec.frames) {
      if (!key.startsWith(base)) { frame.texture.destroy(true); rec.frames.delete(key); }
    }
    rec.frames.set(sig, { texture, box });
    while (rec.frames.size > FRAME_CACHE_MAX) {
      const [oldest, frame] = rec.frames.entries().next().value;
      frame.texture.destroy(true);
      rec.frames.delete(oldest);
    }
  }

  // Show a look baked before, if there is one. Returns true when the record is now current.
  function reuseFrame(rec, sig, now) {
    const frame = rec.frames?.get(sig);
    if (!frame) return false;
    rec.frames.delete(sig);
    rec.frames.set(sig, frame);
    showTexture(rec, frame.texture, frame.box, sig, now);
    things.reuses++;
    return true;
  }

  // The signature a record must be baked for, or "" when its texture is current.
  function dueSig(entry, rec, now) {
    const sig = entrySig(entry, rec, now);
    if (rec.box && sig === rec.sig) {
      rec.tick = colony.tick;
      return "";
    }
    return sig;
  }

  // A fixed 0..1 per key (FNV-1a), so the same entry always lands on the same frames.
  function keyPhase(key) {
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
    return (hash >>> 0) / 4294967296;
  }

  function touch(map, key, now) {
    let rec = map.get(key);
    if (!rec) {
      rec = { sprite: new PIXI.Sprite(PIXI.Texture.EMPTY), sig: "", tick: -1, checked: now, box: null, seen: 0, phase: keyPhase(String(key)) };
      map.set(key, rec);
    }
    rec.seen = things.frame;
    return rec;
  }

  function dropRec(map, key) {
    const rec = map.get(key);
    if (rec.frames) {
      for (const frame of rec.frames.values()) frame.texture.destroy(true);
      rec.frames.clear();
    } else if (rec.sprite.texture !== PIXI.Texture.EMPTY) rec.sprite.texture.destroy(true);
    rec.sprite.destroy();
    map.delete(key);
  }

  // A worker stands at the origin of its own small texture, in one of a handful of stride steps,
  // or one frame of a work pose (worker-art.js `workerAction`).
  function workerLook(worker, active) {
    const { facing } = workerPose(worker);
    const pose = workerAction(worker);
    const step = Math.round(pose.stride / 0.08 * 4);
    const cargo = pose.cargo ?? "";
    const key = `${worker.child ? "child|" : ""}${worker.color}|${facing}|${pose.action}|${pose.frame}|${step}|${cargo}|${pose.scout ? "scout" : ""}|${pose.cart ? "cart" : ""}|${active ? 1 : 0}|${things.scale}`;
    let found = things.workerTex.get(key);
    if (!found) {
      const [ox, oy] = iso(0, 0);
      // Campfire views are Object.create(worker): a spread would drop the inherited colour and pose.
      const ghost = Object.assign(Object.create(worker), { x: 0, y: 0 });
      // Look 2 D1: a sheet frame may reach past the drawn body's box, so the box grows to hold it.
      const sprite = typeof workerSpriteBounds === "function" ? workerSpriteBounds(pose.action, facing) : null;
      const left = Math.min(-24, Math.floor(sprite?.left ?? 0) - 2), top = Math.min(-56, Math.floor(sprite?.top ?? 0) - 2);
      const right = Math.max(24, Math.ceil(sprite?.right ?? 0) + 2), bottom = Math.max(12, Math.ceil(sprite?.bottom ?? 0) + 2);
      const texture = bakeTexture(ox + left, oy + top, right - left, bottom - top, things.scale, () => drawWorker(ghost, active, { ...pose, stride: step / 4 * 0.08 }));
      found = { texture, dx: left, dy: top, width: right - left, height: bottom - top, used: 0 };
      things.workerTex.set(key, found);
      things.workerBakes++;
    }
    found.used = things.frame;
    return found;
  }

  function shadowLook(w, d) {
    const key = `${w.toFixed(3)}|${d.toFixed(3)}|${things.scale}`;
    let found = things.shadowTex.get(key);
    if (!found) {
      const pts = floorPoints(0, 0, w, d, 0);
      const left = Math.floor(Math.min(...pts.map(p => p[0]))) - 1, top = Math.floor(Math.min(...pts.map(p => p[1]))) - 1;
      const right = Math.ceil(Math.max(...pts.map(p => p[0]))) + 1, bottom = Math.ceil(Math.max(...pts.map(p => p[1]))) + 1;
      const texture = bakeTexture(left, top, right - left, bottom - top, things.scale, () => {
        pen.beginPath();
        pts.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y));
        pen.closePath();
        pen.fillStyle = "#1e1812";
        pen.fill();
      });
      found = { texture, left, top, width: right - left, height: bottom - top };
      things.shadowTex.set(key, found);
    }
    return found;
  }

  function freeLooks(cache) {
    for (const entry of cache.values()) entry.texture.destroy(true);
    cache.clear();
  }

  // The fuel belt, baked in BELT_SEGMENT-tile pieces without its cargo: only pieces on screen are
  // baked, and a piece repaints when the belt's power or colour changes. R4: the items are pooled
  // sprites of one baked texture, placed every frame where beltItemPoints() says, so they slide.
  function beltSegments(leg) {
    const cache = things.beltBoxes;
    if (cache?.tiles === leg.tiles && cache.length === leg.tiles.length) return cache.boxes;
    const boxes = [];
    for (let from = 0; from < leg.tiles.length; from += BELT_SEGMENT) {
      const to = Math.min(leg.tiles.length, from + BELT_SEGMENT);
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (let i = from; i < to; i++) {
        const [x, y] = leg.tiles[i];
        for (const [px, py] of [iso(x, y), iso(x + 1, y), iso(x, y + 1), iso(x + 1, y + 1)]) {
          left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py);
        }
      }
      left = Math.floor(left) - 4; top = Math.floor(top) - 16; right = Math.ceil(right) + 4; bottom = Math.ceil(bottom) + 6;
      boxes.push({ from, to, box: { left, top, width: right - left, height: bottom - top } });
    }
    things.beltBoxes = { tiles: leg.tiles, length: leg.tiles.length, boxes };
    return boxes;
  }

  function updateBelt(leg, v, now, fresh) {
    const flags = fuelLegState(leg);
    const head = `${flags.powered ? 1 : 0}${flags.blocked ? 1 : 0}${flags.held ? 1 : 0}|${things.scale}|${farView() ? 1 : 0}`;
    const sprites = [];
    const segments = beltSegments(leg);
    for (let index = 0; index < segments.length; index++) {
      const { from, to, box } = segments[index];
      if (!overlaps(box, v)) continue;
      const rec = touch(things.segments, index, now);
      const sig = `${head}|${leg.tiles.length}`;
      if (sig !== rec.sig || !rec.box) fresh.push({ rec, sig, box, paint: () => drawFuelLegBelt(leg, from, to, false, false) });
      sprites.push(rec);
    }
    return sprites;
  }

  function beltItemLook() {
    if (things.itemLook) return things.itemLook;
    const pts = beltItemFaces(0, 0).flat();
    const left = Math.floor(Math.min(...pts.map(p => p[0]))) - 1, top = Math.floor(Math.min(...pts.map(p => p[1]))) - 1;
    const right = Math.ceil(Math.max(...pts.map(p => p[0]))) + 1, bottom = Math.ceil(Math.max(...pts.map(p => p[1]))) + 1;
    const texture = bakeTexture(left, top, right - left, bottom - top, things.scale, () => {
      const faces = beltItemFaces(0, 0);
      drawBeltItemFaces([[faces[0]], [faces[1]], [faces[2]]]);
    });
    return (things.itemLook = { texture, left, top, width: right - left, height: bottom - top });
  }

  function updateBeltItems(leg, v) {
    let shown = 0;
    if (leg) {
      const look = beltItemLook();
      const [ox, oy] = iso(0, 0);
      for (const point of beltItemPoints(leg, fuelLegDrains())) {
        const [sx, sy] = iso(point.x, point.y);
        if (sx < v.left || sx > v.right || sy < v.top || sy > v.bottom) continue;
        let sprite = things.itemSprites[shown];
        if (!sprite) {
          sprite = things.itemSprites[shown] = new PIXI.Sprite(look.texture);
          state.items.addChild(sprite);
        }
        sprite.visible = true;
        sprite.texture = look.texture;
        sprite.position.set(sx - ox + look.left, sy - oy + look.top);
        sprite.width = look.width;
        sprite.height = look.height;
        shown++;
      }
    }
    for (let i = shown; i < things.itemSprites.length; i++) things.itemSprites[i].visible = false;
    things.items = shown;
  }

  // The underlay is drawn by world.js's own canvasMapUnderlay into a screen-sized 2D layer that
  // sits between the ground and the sprites. It is uploaded only on frames where it shows something.
  const underlayLayer = document.createElement("canvas");
  function drawUnderlay(worker) {
    const sprite = state.underlay;
    sprite.visible = mapUnderlayShows();
    if (!sprite.visible) return;
    if (underlayLayer.width !== canvas.width || underlayLayer.height !== canvas.height || sprite.texture === PIXI.Texture.EMPTY) {
      if (sprite.texture !== PIXI.Texture.EMPTY) sprite.texture.destroy(true);
      underlayLayer.width = canvas.width;
      underlayLayer.height = canvas.height;
      sprite.texture = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: underlayLayer, resizeCanvas: false, autoGarbageCollect: false }) });
      things.underlaySig = "";
    }
    // Redraw and upload only when what it shows can have changed (a still far view stays free).
    const poles = colony.power?.poles ?? [];
    const sig = [camera.x, camera.y, camera.zoom, canvas.width, canvas.height, view.scale, JSON.stringify(mapView), mapHover?.key ?? "",
      colony.closedTiles.size, colony.fluids?.pipes.length ?? 0, colony.roads?.tiles.length ?? 0, (colony.bridges?.list ?? []).map(bridge => bridge.status).join(), fogArtKey(), poles.map(pole => pole.status + (poleFault(pole) ? "!" : "")).join(), mapView.routes ? `${colony.tick}/${worker?.name ?? ""}` : 0,
      colony === things.underlayColony].join("|");
    if (sig === things.underlaySig) return;
    things.underlaySig = sig;
    things.underlayColony = colony;
    const g = underlayLayer.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, underlayLayer.width, underlayLayer.height);
    g.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    applyCamera(g);
    const outer = pen;
    pen = g;
    try { canvasMapUnderlay(worker); } finally { pen = outer; }
    sprite.texture.source.update();
    things.underlayUploads = (things.underlayUploads ?? 0) + 1;
  }

  function updateObjects(selectedWorker) {
    const now = performance.now();
    const scale = Math.min(4, groundChunkScale());
    if (things.colony !== colony) {
      for (const map of [things.recs, things.segments]) for (const key of [...map.keys()]) dropRec(map, key);
      things.colony = colony;
      things.beltBoxes = null;
    }
    const sheets = sheetVersion();
    if (things.scale !== scale || things.sheets !== sheets) {
      freeLooks(things.workerTex);
      freeLooks(things.shadowTex);
      things.itemLook?.texture.destroy(true);
      things.itemLook = null;
      things.scale = scale;
      things.sheets = sheets;
    }
    things.frame++;
    const v = thingsView();
    const list = frontierObjectList();
    const workers = frontierDrawWorkers();
    state.campers = workers;
    // Shadows: shared parallelogram textures, one sprite per tall object, under one group alpha.
    const alpha = shadowAlpha();
    state.shadows.visible = alpha > 0.02;
    const shadowAlphaValue = Number((/([\d.]+)\)\s*$/.exec(LOOK.shadow) ?? [0, 0.28])[1]);
    state.shadowFilter.alpha = shadowAlphaValue * alpha;
    let shadowsShown = 0;
    if (state.shadows.visible) {
      const [ox, oy] = iso(0, 0);
      for (const rect of frontierShadowRects(list)) {
        const [sx, sy] = iso(rect.x, rect.y);
        if (sx < v.left || sx > v.right || sy < v.top || sy > v.bottom + 40) continue;
        const look = shadowLook(rect.w, rect.d);
        let sprite = things.shadowSprites[shadowsShown];
        if (!sprite) {
          sprite = things.shadowSprites[shadowsShown] = new PIXI.Sprite(look.texture);
          state.shadows.addChild(sprite);
        }
        sprite.visible = true;
        sprite.texture = look.texture;
        sprite.position.set(sx - ox + look.left, sy - oy + look.top);
        sprite.width = look.width;
        sprite.height = look.height;
        shadowsShown++;
      }
    }
    for (let i = shadowsShown; i < things.shadowSprites.length; i++) things.shadowSprites[i].visible = false;

    // Structures. First work out which records need a bake, then bake missing ones before stale ones.
    const fresh = [];
    const recs = new Map();
    // The belt is culled per segment, so it must not depend on its head being on screen.
    const leg = list.find(entry => entry.leg)?.leg ?? null;
    for (const entry of list) {
      const box = entryBox(entry);
      if (!overlaps(box, v)) continue;
      const rec = touch(things.recs, entry.key, now);
      recs.set(entry, rec);
      if (entry.look && !rec.frames) rec.frames = new Map();
      const paint = entry.leg ? () => drawFuelLegHead(entry.leg) : entry.paint;
      const sig = dueSig(entry, rec, now);
      if (sig && !reuseFrame(rec, sig, now)) fresh.push({ rec, sig, box, paint });
    }
    const belt = leg ? updateBelt(leg, v, now, fresh) : [];
    updateBeltItems(leg, v);
    beginPhase();
    for (const missing of [true, false]) {
      for (const item of fresh) {
        if (item.done || !!item.rec.box === missing || !canBake()) continue;
        bakeEntry({ paint: item.paint }, item.rec, item.box, item.sig, now);
        item.done = true;
      }
    }
    things.pending = fresh.filter(item => !item.done).length;

    // Order: groundDrawOrder merges workers into the structure order, like the Canvas path.
    const ordered = [];
    for (const rec of belt) if (rec.box) ordered.push(rec.sprite);
    const beltCount = ordered.length;
    let workerCount = 0;
    for (const entry of groundDrawOrder(list, workers)) {
      if (entry.worker) {
        const w = entry.worker;
        const look = workerLook(w, (w.source ?? w) === selectedWorker);
        let sprite = things.workerSprites[workerCount];
        if (!sprite) sprite = things.workerSprites[workerCount] = new PIXI.Sprite(look.texture);
        workerCount++;
        const [sx, sy] = iso(w.x, w.y);
        sprite.texture = look.texture;
        sprite.position.set(sx + look.dx, sy + look.dy);
        sprite.width = look.width;
        sprite.height = look.height;
        ordered.push(sprite);
      } else {
        const rec = recs.get(entry.structure);
        if (rec?.box) {
          swaySprite(rec, entry.structure);
          ordered.push(rec.sprite);
        }
      }
    }
    state.belts.removeChildren();
    if (beltCount) state.belts.addChild(...ordered.slice(0, beltCount));
    const objectsOrder = ordered.slice(beltCount);
    const last = things.order;
    if (objectsOrder.length !== last.length || objectsOrder.some((sprite, i) => sprite !== last[i])) {
      state.objects.removeChildren();
      if (objectsOrder.length) state.objects.addChild(...objectsOrder);
      things.order = objectsOrder;
    }
    things.shown = objectsOrder.length + beltCount;

    // Housekeeping: forget what has been off screen a while; trim the worker frame cache.
    for (const map of [things.recs, things.segments]) {
      for (const [key, rec] of map) if (things.frame - rec.seen > THING_KEEP_FRAMES) dropRec(map, key);
    }
    if (things.workerTex.size > WORKER_CACHE_MAX) {
      for (const [key, look] of things.workerTex) if (look.used !== things.frame) { look.texture.destroy(true); things.workerTex.delete(key); }
    }
  }

  // The night is drawn in WebGL under #map, so #map darkens only what it drew itself (badges,
  // bubbles, glints, route, ghost, power overlay) with the Canvas mask; source-atop keeps its
  // clear pixels clear.
  function drawOverlayNight() {
    if (!paintNightMask()) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.drawImage(nightLayer, 0, 0, canvas.viewW, canvas.viewH);
    ctx.restore();
  }

  // The campfire bubbles are text on the 2D overlay, above the sprites.
  function drawBubbles() {
    for (const worker of state.campers) drawCampfireBubble(worker);
  }

  function pixiMapBase() {
    const { app } = state;
    if (app.renderer.width !== canvas.width || app.renderer.height !== canvas.height) app.renderer.resize(canvas.width, canvas.height);
    drawGround();
    const worker = crewSelected ? colony.workers[selected] : undefined;
    drawUnderlay(worker);
    updateObjects(worker);
    drawNightLight();
    app.renderer.render(app.stage);
    // Uploaded: the 2D copies are no longer needed (they would double the texture memory).
    for (const el of freshCanvases.splice(0)) el.width = el.height = 0;
    // Bakes still waiting for budget: draw again next frame, also when the game is paused.
    if ((state.ground.pending || things.pending) && !retrying && typeof requestAnimationFrame === "function") {
      retrying = true;
      requestAnimationFrame(() => {
        retrying = false;
        if (state.kind === "pixi") render();
      });
    }
  }
  let retrying = false;

  // Keep the WebGL canvas exactly under #map (same box, same object-fit), above the page background.
  function place() {
    pixiCanvas.style.left = `${canvas.offsetLeft}px`;
    pixiCanvas.style.top = `${canvas.offsetTop}px`;
    pixiCanvas.style.width = `${canvas.offsetWidth}px`;
    pixiCanvas.style.height = `${canvas.offsetHeight}px`;
  }
  if (typeof ResizeObserver === "function") new ResizeObserver(place).observe(canvas);
  globalThis.addEventListener?.("resize", place);

  function show(kind) {
    state.kind = kind;
    mapBase = kind === "pixi" ? pixiMapBase : canvasMapBase;
    mapObjects = kind === "pixi" ? drawBubbles : drawFrontierObjects;
    mapUnderlay = kind === "pixi" ? () => {} : canvasMapUnderlay;
    mapNight = kind === "pixi" ? drawOverlayNight : drawNight;
    host.classList.toggle("renderer-pixi", kind === "pixi");
    pixiCanvas.hidden = kind !== "pixi";
    if (toggle) toggle.checked = kind === "pixi";
    if (kind === "pixi") place();
    render();
  }

  function fallBack(reason) {
    state.unavailable = reason;
    if (toggle) {
      toggle.checked = false;
      toggle.disabled = true;
    }
    if (toggleNote) {
      toggleNote.textContent = `${reason}; the map stays on Canvas.`;
      toggleNote.hidden = false;
    }
    show("canvas");
  }

  // The latest request wins: turning the switch off while Pixi is still starting keeps Canvas.
  let request = 0;
  async function use(kind) {
    const mine = ++request;
    if (kind === "pixi" && state.unavailable) kind = "canvas";
    if (kind === "canvas") return show("canvas");
    try {
      state.starting ??= start();
      await state.starting;
      if (mine === request) show("pixi");
    } catch (error) {
      fallBack(error.message || "The WebGL map could not start");
    }
  }

  toggle?.addEventListener("change", () => {
    const kind = toggle.checked ? "pixi" : "canvas";
    remember(kind);
    use(kind);
  });

  globalThis.aftervoltRenderer = { state, use, get kind() { return state.kind; } };
  const query = new URLSearchParams(location.search).get("renderer");
  state.ready = use(chooseRenderer(query, stored()));
})();
