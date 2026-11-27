"use strict";

// Renderer R1 `pixi-seam`: the renderer choice, the page wiring, and a headless Chromium smoke test.
// The smoke test opens index.html over file:// (as a player double-clicking it would) and checks:
// ?renderer=pixi starts the WebGL map under #map; it shows the same base pixels as the terrain
// layer; #map stays on top and keeps the pointer; the View switch goes back to Canvas and is
// remembered; and with no WebGL the page falls back to Canvas with the switch disabled.
// Without Playwright installed (a plain Node setup) the browser part is skipped, not failed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chooseRenderer, PIXI_SCRIPT } = require("../pixi-renderer");

const root = path.join(__dirname, "..");
assert.equal(chooseRenderer(null, null), "canvas", "Canvas is the default");
assert.equal(chooseRenderer(null, "pixi"), "pixi", "the remembered switch is used");
assert.equal(chooseRenderer("canvas", "pixi"), "canvas", "the URL wins over the remembered switch");
assert.equal(chooseRenderer("pixi", null), "pixi");
assert.equal(chooseRenderer("webgpu", "nonsense"), "canvas", "unknown values fall back to Canvas");

// The page loads the seam after world.js and loads PixiJS itself only on demand.
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
assert.equal(scripts.at(-1), "pixi-renderer.js", "the seam loads last, after world.js");
assert.ok(!scripts.includes(PIXI_SCRIPT), "PixiJS is not a page script: Canvas players never parse it");
assert.ok(fs.existsSync(path.join(root, PIXI_SCRIPT)), "PixiJS is vendored");
assert.ok(fs.existsSync(path.join(root, "vendor", "PIXI-LICENSE")), "its licence sits beside it");
assert.match(html, /id="renderer-pixi"/, "the View panel has the renderer switch");
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /let mapBase = canvasMapBase;/, "world.js exposes the base-layer seam");

let playwright;
try {
  playwright = require("playwright");
} catch {
  console.log("renderer-pixi: choice and wiring ok; browser smoke skipped (Playwright not installed)");
  process.exit(0);
}

const pageUrl = query => `file://${path.join(root, "index.html")}${query}`;

async function smoke() {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(String(error)));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });

    await page.goto(pageUrl("?renderer=pixi"));
    await page.waitForFunction(() => globalThis.aftervoltRenderer?.state.ready);
    await page.evaluate(() => globalThis.aftervoltRenderer.state.ready);
    const pixi = await page.evaluate(() => {
      const renderer = globalThis.aftervoltRenderer;
      const el = document.getElementById("pixi-map");
      const map = document.getElementById("map");
      // Draw a frame, then read the WebGL canvas back in the same task (before the buffer clears).
      render();
      const copy = document.createElement("canvas");
      copy.width = el.width;
      copy.height = el.height;
      const g = copy.getContext("2d");
      g.drawImage(el, 0, 0);
      const drawn = g.getImageData(0, 0, copy.width, copy.height).data;
      terrainView = undefined; // Pixi does not redraw the 2D ground, so draw the Canvas one to compare
      refreshTerrain();
      const base = terrainLayer.getContext("2d").getImageData(0, 0, terrainLayer.width, terrainLayer.height).data;
      let filled = 0, diff = 0;
      for (let i = 0; i < drawn.length; i += 4 * 97) {
        if (drawn[i + 3]) filled++;
        diff += Math.abs(drawn[i] - base[i]) + Math.abs(drawn[i + 1] - base[i + 1]) + Math.abs(drawn[i + 2] - base[i + 2]);
      }
      const samples = Math.floor(drawn.length / (4 * 97));
      const a = el.getBoundingClientRect(), b = map.getBoundingClientRect();
      const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { kind: renderer.kind, hidden: el.hidden, size: [el.width, el.height], mapSize: [map.width, map.height],
        sameBox: [a.left, a.top, a.width, a.height].every((v, i) => Math.abs(v - [b.left, b.top, b.width, b.height][i]) < 1),
        filled: filled / samples, meanDiff: diff / samples / 3, topId: top?.id, checked: document.getElementById("renderer-pixi").checked };
    });
    assert.equal(pixi.kind, "pixi", "?renderer=pixi starts the WebGL map");
    assert.equal(pixi.hidden, false);
    assert.equal(pixi.checked, true, "the View switch shows the WebGL map is on");
    assert.deepEqual(pixi.size, pixi.mapSize, "the WebGL buffer matches #map's buffer");
    assert.ok(pixi.sameBox, "the WebGL canvas sits exactly under #map");
    assert.ok(pixi.filled > 0.5, `the WebGL map draws the ground (${(pixi.filled * 100).toFixed(0)}% filled)`);
    assert.ok(pixi.meanDiff < 2, `the WebGL base matches the terrain layer (mean difference ${pixi.meanDiff.toFixed(2)})`);
    assert.equal(pixi.topId, "map", "#map stays on top and keeps the pointer");

    // R2: the ground is chunk textures. Panning moves the world container and bakes nothing for
    // chunks already seen; it does not redraw the 2D terrain layer; uploaded canvases are freed.
    const ground = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      render();
      const bakesBefore = state.ground.bakes;
      terrainView = { ...camera };
      const view0 = terrainView;
      const x0 = state.world.position.x;
      moveCamera(camera.x + 40, camera.y + 10);
      render();
      return { cells: state.ground.cells.size, shown: state.ground.shown, moved: state.world.position.x !== x0,
        newBakes: state.ground.bakes - bakesBefore, terrainUntouched: terrainView === view0,
        freed: [...state.ground.cells.values()].every(cell => [cell.floor, cell.props].every(sprite => !sprite || sprite.texture.source.resource.width === 0)),
        pixels: state.ground.pixels };
    });
    assert.ok(ground.cells > 0 && ground.shown > 0, "ground chunks are cached and shown");
    assert.ok(ground.moved, "a camera move changes the world transform");
    assert.ok(ground.newBakes <= 2, `a small pan bakes at most the chunks that scroll in (${ground.newBakes})`);
    assert.ok(ground.terrainUntouched, "Pixi does not redraw the 2D terrain layer");
    assert.ok(ground.freed, "uploaded chunk canvases are freed");

    // Far zoom (props drop away) and close zoom still draw the ground with no gaps inside the map.
    for (const zoom of [0.35, 1.8]) {
      const gaps = await page.evaluate(zoom => {
        const el = document.getElementById("pixi-map");
        camera.zoom = zoom;
        const [cx, cy] = iso(colony.map.width / 2, colony.map.height / 2);
        moveCamera(cx, cy);
        render();
        const copy = document.createElement("canvas");
        copy.width = el.width;
        copy.height = el.height;
        const g = copy.getContext("2d");
        g.drawImage(el, 0, 0);
        const { data } = g.getImageData(el.width * 0.4, el.height * 0.4, el.width * 0.2, el.height * 0.2);
        let clear = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] < 32) clear++;
        camera.zoom = 1;
        return clear / (data.length / 4);
      }, zoom);
      assert.ok(gaps < 0.01, `no seams at zoom ${zoom} (${(gaps * 100).toFixed(2)}% see-through; Canvas has about the same)`);
    }

    // The View switch goes back to Canvas and is remembered.
    await page.click("label:has(#renderer-pixi)");
    const back = await page.evaluate(() => ({ kind: globalThis.aftervoltRenderer.kind, hidden: document.getElementById("pixi-map").hidden,
      stored: localStorage.getItem("aftervolt-renderer"), canvasBase: mapBase === canvasMapBase }));
    assert.deepEqual(back, { kind: "canvas", hidden: true, stored: "canvas", canvasBase: true }, "the switch turns the WebGL map off");
    await page.click("label:has(#renderer-pixi)");
    await page.waitForFunction(() => globalThis.aftervoltRenderer.kind === "pixi");
    // Turning it off while Pixi is still starting keeps Canvas (the latest request wins).
    const raced = await page.evaluate(async () => {
      const renderer = globalThis.aftervoltRenderer;
      const starting = renderer.use("pixi");
      await renderer.use("canvas");
      await starting;
      return renderer.kind;
    });
    assert.equal(raced, "canvas", "a later Canvas request is not undone by an earlier WebGL start");
    await page.evaluate(() => globalThis.aftervoltRenderer.use("pixi"));
    // Reload: the switch is remembered, and resuming the autosave on load must not throw.
    await page.goto(pageUrl(""));
    await page.waitForFunction(() => globalThis.aftervoltRenderer?.kind === "pixi");
    await page.waitForTimeout(300);
    assert.deepEqual(errors, [], "no page errors in either renderer");

    // No WebGL: Canvas, with the switch disabled and a note saying why.
    const plain = await browser.newContext();
    await plain.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) ? null : getContext.call(this, kind, ...rest);
      };
    });
    const noGl = await plain.newPage();
    const noGlErrors = [];
    noGl.on("pageerror", error => noGlErrors.push(String(error)));
    await noGl.goto(pageUrl("?renderer=pixi"));
    await noGl.waitForFunction(() => globalThis.aftervoltRenderer?.state.ready);
    await noGl.evaluate(() => globalThis.aftervoltRenderer.state.ready);
    const fallback = await noGl.evaluate(() => ({ kind: globalThis.aftervoltRenderer.kind, disabled: document.getElementById("renderer-pixi").disabled,
      note: document.getElementById("renderer-note").textContent, pixiLoaded: Boolean(globalThis.PIXI) }));
    assert.equal(fallback.kind, "canvas", "no WebGL falls back to Canvas");
    assert.equal(fallback.disabled, true);
    assert.match(fallback.note, /WebGL/);
    assert.equal(fallback.pixiLoaded, false, "PixiJS is not even loaded without WebGL");
    assert.deepEqual(noGlErrors, []);
    console.log(`renderer-pixi: choice, wiring and browser smoke ok (base difference ${pixi.meanDiff.toFixed(2)})`);
  } finally {
    await browser.close();
  }
}

smoke().catch(error => {
  console.error(error);
  process.exit(1);
});
