"use strict";

// Renderer R1 `pixi-seam` and R2 `pixi-ground` (display only; plan in docs/context/renderer.md).
// A WebGL map base drawn with PixiJS (vendor/pixi.min.js, loaded only when the player turns it on)
// on its own canvas under #map. world.js keeps drawing overlays, night and labels on #map, which
// stays on top and keeps every pointer event, so hit testing does not change.
//
// R2: the ground is chunk textures. Each 12 by 12 block of tiles is painted once by the same art
// functions the Canvas path uses (floors in one texture, props and cliffs in a second one drawn
// above every floor), uploaded, and its 2D canvas freed. A camera move only changes the world
// container's transform, and the 2D terrain layer is no longer redrawn while Pixi is on.
//
// Choice: ?renderer=pixi or ?renderer=canvas wins, then the View panel switch (remembered in this
// browser). Canvas is the fallback whenever WebGL is missing, Pixi fails to start or the GPU
// drops the context.

const PIXI_SCRIPT = "vendor/pixi.min.js";
const RENDERER_STORAGE_KEY = "aftervolt-renderer";

function chooseRenderer(query, stored) {
  if (query === "pixi" || query === "canvas") return query;
  return stored === "pixi" ? "pixi" : "canvas";
}

if (typeof module === "object" && module.exports) module.exports = { chooseRenderer, PIXI_SCRIPT, RENDERER_STORAGE_KEY };

if (typeof document !== "undefined" && typeof mapBase === "function") (() => {
  const state = { kind: "canvas", unavailable: "", app: null, world: null, floors: null, props: null, starting: null,
    ground: { map: null, scale: 0, far: false, cells: new Map(), pixels: 0, bakes: 0, shown: 0 } };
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
    state.world.addChild(state.floors, state.props);
    app.stage.addChild(state.world);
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
    return new PIXI.Texture({ source });
  }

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
    return { floor: floorSprite, props: propSprite, pixels };
  }

  function drawGround() {
    const { ground, world, floors, props } = state;
    const scale = Math.min(4, groundChunkScale()), far = farView(), map = colony.map;
    if (ground.map !== map || ground.scale !== scale || ground.far !== far) clearGround({ map, scale, far });
    const s = view.scale * camera.zoom;
    world.scale.set(s);
    world.position.set(canvas.viewW / 2 * view.scale - camera.x * s, canvas.viewH / 2 * view.scale - camera.y * s);
    floors.removeChildren();
    props.removeChildren();
    const [left, top] = mapPoint([0, 0]);
    const [right, bottom] = mapPoint([canvasW(), canvasH()]);
    const across = Math.ceil(map.width / GROUND_CHUNK), down = Math.ceil(map.height / GROUND_CHUNK);
    const used = new Set();
    for (let cy = 0; cy < down; cy++) for (let cx = 0; cx < across; cx++) {
      const x0 = cx * GROUND_CHUNK, y0 = cy * GROUND_CHUNK, x1 = x0 + GROUND_CHUNK, y1 = y0 + GROUND_CHUNK;
      const sx0 = iso(x0, y1)[0], sx1 = iso(x1, y0)[0], sy0 = iso(x0, y0)[1] - 12 - PROP_MARGIN, sy1 = iso(x1, y1)[1] + 12;
      if (sx1 < left - 32 || sx0 > right + 32 || sy1 < top - 40 || sy0 > bottom + 10) continue;
      const key = cy * 1000 + cx;
      let cell = ground.cells.get(key);
      if (cell) ground.cells.delete(key);
      else cell = bakeCell(cx, cy, scale, far);
      ground.cells.set(key, cell); // most recently shown goes last
      used.add(cell);
      floors.addChild(cell.floor);
      if (cell.props) props.addChild(cell.props);
    }
    ground.shown = used.size;
    for (const [key, cell] of ground.cells) {
      if (ground.pixels <= GROUND_TEXTURE_PIXELS) break;
      if (used.has(cell)) continue;
      ground.cells.delete(key);
      dropCell(cell);
    }
  }

  function pixiMapBase() {
    const { app } = state;
    if (app.renderer.width !== canvas.width || app.renderer.height !== canvas.height) app.renderer.resize(canvas.width, canvas.height);
    drawGround();
    app.renderer.render(app.stage);
    // Uploaded: the 2D copies are no longer needed (they would double the texture memory).
    for (const el of freshCanvases.splice(0)) el.width = el.height = 0;
  }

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
