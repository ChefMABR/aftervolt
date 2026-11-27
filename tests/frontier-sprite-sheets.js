"use strict";

// Look 2 D1 `art-sprite-cache`: sprite sheets load beside the code art and fall back to it.
// Node part: the registry with a stand-in Image (frames, strips, anchors, bad frames, a broken
// image, the off switch, replacing and dropping a sheet) and the item and worker hooks. Browser
// part (Playwright, skipped without it): over file:// a data: URI sheet shows on the WebGL and the
// Canvas map, a sheet file loads by script tag, a missing file only warns, and `?sprites=off`
// keeps the code art.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

// A stand-in Image: "data:image/png;size=WxH" decodes to that size, "data:image/png;broken" fails.
class FakeImage {
  set src(value) {
    this._src = value;
    const size = /size=(\d+)x(\d+)/.exec(value);
    if (size) { this.width = Number(size[1]); this.height = Number(size[2]); this.onload?.(); } else this.onerror?.();
  }
  get src() { return this._src; }
}

function recorder() {
  const calls = [];
  const g = {};
  for (const name of ["beginPath", "moveTo", "lineTo", "closePath", "ellipse", "quadraticCurveTo", "fill", "stroke", "save", "restore", "translate", "scale", "drawImage"]) {
    g[name] = (...args) => calls.push([name, ...args]);
  }
  g.calls = calls;
  g.images = () => calls.filter(c => c[0] === "drawImage");
  return g;
}

const warnings = [];
const sandbox = { console: { ...console, warn: message => warnings.push(String(message)) }, Image: FakeImage };
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
const run = source => vm.runInContext(source, context);
run(`const frontierItemColor = {};`);
for (const file of ["anim-clock.js", "sprite-sheets.js", "item-art.js"]) run(fs.readFileSync(path.join(root, file), "utf8"));
const sheets = run("spriteSheets");

function icon(item) {
  const g = recorder();
  context.g = g;
  run(`drawItemIcon(g, ${JSON.stringify(item)}, 10, 20, 32)`);
  return g;
}

// No sheet: every hook draws the code art.
assert.equal(run("SPRITE_SHEET_FILES.length"), 0, "no sheet ships before the D2 pilot");
assert.equal(icon("Wood").images().length, 0, "no sheet: the code-drawn icon");
assert.ok(icon("Wood").calls.length > 4);
assert.equal(run("spriteSheetVersion()"), 0);

// A sheet with an icon, a 4-frame strip and a frame that runs off the image.
const sheet = run(`registerSpriteSheet({ id: "pilot", image: "data:image/png;size=128x32", frames: {
  "item:Wood": { rect: [0, 0, 32, 16] },
  "worker:walk": { rect: [32, 0, 16, 32], count: 4, anchor: [0.5, 1], scale: 0.5 },
  "item:Stone": { rect: [120, 0, 16, 16] },
  "item:Clay": { rect: [0, 0, 0, 16] },
} })`);
assert.ok(sheet?.ready, "a data: URI sheet decodes");
assert.equal(run("spriteSheetVersion()"), 1, "a decoded sheet bumps the version renderers watch");
assert.deepEqual([...sheets.report().pilot.frames], ["item:Wood", "worker:walk"], "a frame off the image and one without a size are dropped");
assert.ok(warnings.some(w => /item:Stone runs off/.test(w)) && warnings.some(w => /item:Clay has no usable rect/.test(w)), "bad frames are named in a warning");

const wood = icon("Wood").images();
assert.equal(wood.length, 1, "the sheet frame takes the icon's place");
assert.deepEqual(wood[0].slice(2), [0, 0, 32, 16, 10, 28, 32, 16], "fitted into the 32 px box, centred, aspect kept");
assert.equal(icon("Stone").images().length, 0, "a dropped frame keeps its code art");
assert.equal(icon("Planks").images().length, 0, "an item the sheet does not name keeps its code art");

// Strips: the index wraps, the anchor sits on the point, scale is map units per pixel.
let g = recorder();
assert.equal(run("drawSpriteAt")(g, "worker:walk", 100, 200, 5), true);
assert.deepEqual(g.images()[0].slice(2), [48, 0, 16, 32, 96, 184, 8, 16], "frame 5 of 4 is frame 1, anchored at the feet");
g = recorder();
run("drawSpriteAt")(g, "worker:walk", 100, 200, -1, 2);
assert.deepEqual(g.images()[0].slice(2), [80, 0, 16, 32, 92, 168, 16, 32], "negative index wraps; the caller's scale multiplies");
assert.equal(run("drawSpriteAt")(recorder(), "worker:chop", 0, 0), false, "a key no sheet has draws nothing");

// Walking follows the stride step, work poses their own frame.
// (worker-art.js needs the whole art stack; frontier-render.js draws it. Only the picker runs here.)
const pickerSource = /function workerSpriteIndex[\s\S]*?\n}\n/.exec(fs.readFileSync(path.join(root, "worker-art.js"), "utf8").replace(/\r/g, ""))[0];
const index = run(`(${pickerSource})`);
assert.equal(index({ action: "walk", stride: -0.08 }, 4), 0);
assert.equal(index({ action: "walk", stride: 0.08 }, 4), 3);
assert.equal(index({ action: "haul", stride: 0 }, 5), 2);
assert.equal(index({ action: "chop", frame: 3, stride: 0 }, 4), 3);

// The off switch shows the code art and is its own version; switching back restores the sheet.
sheets.enabled = false;
assert.equal(icon("Wood").images().length, 0, "?sprites=off: code art");
assert.equal(run("spriteSheetVersion()"), -1);
sheets.enabled = true;
assert.equal(icon("Wood").images().length, 1);

// A broken image keeps the code art; a sheet that is not a data: URI is refused.
assert.equal(run(`registerSpriteSheet({ id: "broken", image: "data:image/png;broken", frames: { "item:Planks": { rect: [0, 0, 8, 8] } } })`).failed, true);
assert.equal(icon("Planks").images().length, 0, "a broken sheet falls back");
assert.equal(run(`registerSpriteSheet({ id: "remote", image: "https://example.com/a.png", frames: {} })`), null, "only data: URIs (file:// blocks PNG files in WebGL)");

// Registering an id again replaces it; dropping it brings the code art back.
const before = run("spriteSheetVersion()");
run(`registerSpriteSheet({ id: "pilot", image: "data:image/png;size=16x16", frames: { "item:Stone": { rect: [0, 0, 16, 16] } } })`);
assert.equal(icon("Wood").images().length, 0, "the replaced sheet's frames are gone");
assert.equal(icon("Stone").images().length, 1, "the new sheet's frames show");
assert.ok(run("spriteSheetVersion()") > before);
assert.equal(sheets.drop("pilot"), true);
assert.equal(icon("Stone").images().length, 0, "a dropped sheet falls back");

console.log("frontier-sprite-sheets: registry and fallbacks ok");

let playwright;
try {
  playwright = require("playwright");
} catch {
  console.log("frontier-sprite-sheets: browser part skipped (Playwright not installed)");
  process.exit(0);
}

const pageUrl = query => `file://${path.join(root, "index.html")}${query}`;
const ACTIONS = ["stand", "walk", "haul", "chop", "mine", "dig", "pick", "hammer", "hoe", "fish", "stir", "eat", "sit", "sleep"];

// Count bright magenta pixels on the map as the player sees it (WebGL base, then #map on top).
async function magenta(page) {
  return page.evaluate(() => {
    const renderer = globalThis.aftervoltRenderer;
    for (let i = 0; i < 300; i++) {
      render();
      const s = renderer?.state;
      if (renderer?.kind !== "pixi" || (!s.ground.pending && !s.things.pending && i > 2)) break;
    }
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const g = copy.getContext("2d");
    if (renderer?.kind === "pixi") g.drawImage(document.getElementById("pixi-map"), 0, 0);
    g.drawImage(canvas, 0, 0);
    const { data } = g.getImageData(0, 0, copy.width, copy.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 170 && data[i + 1] < 70 && data[i + 2] > 170) count++;
    return count;
  });
}

async function browserCheck() {
  const browser = await playwright.chromium.launch();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aftervolt-sprites-"));
  try {
    const errors = [];
    // A fresh browser context per renderer, so the second page does not resume the first one's autosave.
    const freshPage = async () => {
      const fresh = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
      fresh.on("pageerror", error => errors.push(String(error)));
      fresh.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      return fresh;
    };
    let page;
    const counts = {};
    for (const kind of ["pixi", "canvas"]) {
      page = await freshPage();
      await page.goto(pageUrl(`?renderer=${kind}`));
      await page.waitForFunction(() => globalThis.aftervoltRenderer?.state.ready || globalThis.aftervoltRenderer?.kind === "canvas");
      await page.evaluate(() => {
        paused = true;
        const day = colony.dayTicks() * 60;
        colony.tick = Math.floor(colony.tick / day) * day + day / 4; // noon, no night tint
        camera.zoom = 1.6;
        moveCamera(...iso(colony.workers[0].x, colony.workers[0].y));
      });
      assert.equal(await page.evaluate(() => globalThis.aftervoltRenderer.kind), kind);
      const plain = await magenta(page);
      // A magenta worker body for every action, made in the page as a data: URI.
      const ready = await page.evaluate(actions => new Promise(resolve => {
        const c = document.createElement("canvas");
        c.width = 64; c.height = 96; // wider and taller than the drawn body's 48 by 68 box
        const g = c.getContext("2d");
        g.fillStyle = "#ff00ff";
        g.fillRect(0, 0, 64, 96);
        const frames = Object.fromEntries(actions.map(action => [`worker:${action}`, { rect: [0, 0, 64, 96], anchor: [0.5, 1] }]));
        for (const item of Object.keys(ITEM_ART)) frames[`item:${item}`] = { rect: [0, 0, 24, 24] };
        const icons = [...document.querySelectorAll("img.item-icon[data-item]")];
        globalThis.iconsBefore = icons.map(img => img.src);
        const version = spriteSheetVersion();
        registerSpriteSheet({ id: "test-workers", image: c.toDataURL("image/png"), frames });
        const wait = () => (spriteSheetVersion() > version ? resolve(spriteSheets.report()["test-workers"].ready) : setTimeout(wait, 10));
        wait();
      }), ACTIONS);
      assert.ok(ready, `${kind}: the data: URI sheet decodes over file://`);
      const shown = await magenta(page);
      assert.ok(plain < 20 && shown > 200, `${kind}: workers draw from the sheet (${plain} to ${shown} magenta pixels)`);
      counts[kind] = shown;
      const icons = await page.evaluate(() => {
        const imgs = [...document.querySelectorAll("img.item-icon[data-item]")];
        return { count: imgs.length, changed: imgs.filter((img, i) => img.src !== globalThis.iconsBefore[i]).length };
      });
      assert.ok(icons.count > 0 && icons.changed === icons.count, `${kind}: icons already in the page switch to the sheet (${icons.changed} of ${icons.count})`);
      const iconPixel = await page.evaluate(() => new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          c.width = c.height = 64;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          resolve([...g.getImageData(32, 32, 1, 1).data]);
        };
        img.src = itemIconUrl("Wood");
      }));
      assert.deepEqual(iconPixel.slice(0, 3), [255, 0, 255], `${kind}: the DOM item icon uses the sheet too`);
      await page.evaluate(() => { spriteSheets.enabled = false; });
      assert.ok(await magenta(page) < 20, `${kind}: switched off, the code art is back`);
      await page.evaluate(() => { spriteSheets.enabled = true; spriteSheets.drop("test-workers"); });
      assert.ok(await magenta(page) < 20, `${kind}: a dropped sheet falls back`);
    }

    const ratio = counts.pixi / counts.canvas;
    assert.ok(ratio > 0.85 && ratio < 1.15, `a frame bigger than the drawn body is not clipped on WebGL (${counts.pixi} vs ${counts.canvas} on Canvas)`);

    // A sheet file loads by script tag over file://; a missing one only warns.
    const file = path.join(tmp, "sheet-test.js");
    fs.writeFileSync(file, `registerSpriteSheet({ id: "from-file", image: "data:image/png;base64,${Buffer.from(await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = c.height = 8; c.getContext("2d").fillRect(0, 0, 8, 8);
      return c.toDataURL("image/png").split(",")[1];
    }), "base64").toString("base64")}", frames: { "item:Stone": { rect: [0, 0, 8, 8] } } });\n`);
    const loaded = await page.evaluate(async src => {
      const ok = await spriteSheets.loadFile(src);
      const gone = await spriteSheets.loadFile(src.replace("sheet-test", "no-such-sheet"));
      for (let i = 0; i < 50 && !spriteSheets.report()["from-file"]?.ready; i++) await new Promise(r => setTimeout(r, 10));
      return { ok, gone, ready: spriteSheets.report()["from-file"]?.ready, missing: spriteSheets.missing.length };
    }, `file://${file}`);
    assert.deepEqual(loaded, { ok: true, gone: false, ready: true, missing: 1 }, "a sheet file loads; a missing one is noted, not thrown");

    await page.goto(pageUrl("?sprites=off"));
    assert.equal(await page.evaluate(() => spriteSheets.enabled), false, "?sprites=off starts with the code art only");
    assert.deepEqual(errors.filter(e => !/no-such-sheet|ERR_FILE_NOT_FOUND/.test(e)), [], "no page errors");
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log("frontier-sprite-sheets: WebGL and Canvas draw the sheet, file and off switch ok");
}

browserCheck().catch(error => { console.error(error); process.exit(1); });
