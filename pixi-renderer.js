"use strict";

// Renderer R1 `pixi-seam` (display only; plan in docs/context/renderer.md). A WebGL map base drawn
// with PixiJS (vendor/pixi.min.js, loaded only when the player turns it on) on its own canvas
// under #map. world.js keeps drawing overlays, night and labels on #map, which stays on top and
// keeps every pointer event, so hit testing does not change.
//
// R1 draws the existing terrain layer as one texture, so both renderers show the same pixels.
// R2 (`pixi-ground`) replaces it with chunk textures and skips the 2D terrain redraw.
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
  const state = { kind: "canvas", unavailable: "", app: null, sprite: null, texture: null, uploadedView: null, starting: null };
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
    state.sprite = new PIXI.Sprite();
    app.stage.addChild(state.sprite);
  }

  // The terrain texture follows the terrain layer: rebuilt when fitCanvas() resizes it, re-uploaded
  // when refreshTerrain() redrew it (it replaces terrainView on every redraw).
  function syncTerrainTexture() {
    const { app } = state;
    if (app.renderer.width !== canvas.width || app.renderer.height !== canvas.height) app.renderer.resize(canvas.width, canvas.height);
    const texture = state.texture;
    if (!texture || texture.source.pixelWidth !== terrainLayer.width || texture.source.pixelHeight !== terrainLayer.height) {
      if (texture) texture.destroy(true);
      state.texture = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: terrainLayer, resizeCanvas: false }) });
      state.sprite.texture = state.texture;
      state.uploadedView = terrainView;
    } else if (state.uploadedView !== terrainView) {
      texture.source.update();
      state.uploadedView = terrainView;
    }
  }

  function pixiMapBase() {
    refreshTerrain();
    syncTerrainTexture();
    state.app.renderer.render(state.app.stage);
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
