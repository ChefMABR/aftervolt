"use strict";

// Renderer R1 `pixi-seam`, R3 `pixi-objects`, R4 `pixi-belts`, R5 `pixi-night` and R6 `pixi-default`: the renderer choice, the page wiring, and a headless Chromium smoke test.
// The smoke test opens index.html over file:// (as a player double-clicking it would) and checks:
// ?renderer=pixi starts the WebGL map under #map; it shows the same base pixels as the terrain
// layer; #map stays on top and keeps the pointer; the View switch goes back to Canvas and is
// remembered; a page with no query and nothing remembered opens on WebGL; and with no WebGL the
// page falls back to Canvas with the switch disabled.
// Without Playwright installed (a plain Node setup) the browser part is skipped, not failed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chooseRenderer, PIXI_SCRIPT } = require("../pixi-renderer");

const root = path.join(__dirname, "..");
assert.equal(chooseRenderer(null, null), "pixi", "WebGL is the default (R6)");
assert.equal(chooseRenderer(null, "canvas"), "canvas", "a remembered Canvas switch is kept");
assert.equal(chooseRenderer(null, "pixi"), "pixi", "the remembered switch is used");
assert.equal(chooseRenderer("canvas", "pixi"), "canvas", "the URL wins over the remembered switch");
assert.equal(chooseRenderer("pixi", "canvas"), "pixi", "the URL wins over a remembered Canvas");
assert.equal(chooseRenderer("webgpu", "nonsense"), "pixi", "unknown values get the default");

// The page loads the seam after world.js and loads PixiJS itself only on demand.
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
assert.equal(scripts.at(-1), "pixi-renderer.js", "the seam loads last, after world.js");
assert.ok(!scripts.includes(PIXI_SCRIPT), "PixiJS is not a page script: Canvas players never parse it");
assert.ok(fs.existsSync(path.join(root, PIXI_SCRIPT)), "PixiJS is vendored");
assert.ok(fs.existsSync(path.join(root, "vendor", "PIXI-LICENSE")), "its licence sits beside it");
assert.match(html, /id="renderer-pixi"/, "the View panel has the renderer switch");
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /let mapBase = canvasMapBase;/, "world.js exposes the base-layer seam");
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /let mapObjects = drawFrontierObjects;/, "world.js exposes the objects-layer seam");

let playwright;
try {
  playwright = require("playwright");
} catch {
  console.log("renderer-pixi: choice and wiring ok; browser smoke skipped (Playwright not installed)");
  process.exit(0);
}

const beltSave = require("../scenarios/frontier-perf").baseSave(); // a colony with a running fuel belt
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
      // Only the ground is compared here (the objects have their own check below).
      const { state } = renderer;
      state.objects.visible = state.belts.visible = false;
      // The start is at dawn; the underlay holds the fog haze (New Colony plays with fog since M6 ticket 11).
      state.shadows.renderable = state.night.sprite.renderable = state.night.glowLayer.renderable = state.underlay.renderable = false;
      for (let i = 0; i < 300; i++) { render(); if (!state.ground.pending) break; }
      state.objects.visible = state.belts.visible = true;
      state.shadows.renderable = state.night.sprite.renderable = state.night.glowLayer.renderable = state.underlay.renderable = true;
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
    assert.ok(ground.newBakes <= 3, `a small pan bakes at most the chunks that scroll in, spread over frames (${ground.newBakes})`);
    assert.ok(ground.terrainUntouched, "Pixi does not redraw the 2D terrain layer");
    assert.ok(ground.freed, "uploaded chunk canvases are freed");

    // Far zoom (props drop away) and close zoom still draw the ground with no gaps inside the map.
    for (const zoom of [0.35, 1.8]) {
      const gaps = await page.evaluate(zoom => {
        const el = document.getElementById("pixi-map");
        camera.zoom = zoom;
        const [cx, cy] = iso(colony.map.width / 2, colony.map.height / 2);
        moveCamera(cx, cy);
        // Bakes are spread over frames by a time budget: draw until the chunks on screen are ready.
        for (let i = 0; i < 300; i++) { render(); if (!globalThis.aftervoltRenderer.state.ground.pending) break; }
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

    // R3: objects are sprites. A developed colony (a fuel belt, workers, shelters) drawn by Pixi
    // matches the Canvas frame, bakes are spread over frames, and the belt is baked in segments.
    const objects = await page.evaluate(async save => {
      const renderer = globalThis.aftervoltRenderer;
      const { state } = renderer;
      replaceColony(Colony.fromSave(save));
      paused = true; // a still sim, so both renderers see the same state
      const leg = colony.logistics.leg;
      leg.belt = leg.belt.map((slot, i) => i % 2 ? "Charcoal" : slot);
      camera.zoom = 1;
      const [cx, cy] = iso(...colony.map.camp);
      moveCamera(cx, cy);
      const grab = () => { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; return c; };
      await renderer.use("canvas");
      render();
      const a = grab();
      a.getContext("2d").drawImage(canvas, 0, 0);
      const objectsCanvas = mapObjects === drawFrontierObjects;
      await renderer.use("pixi");
      const objectsPixi = mapObjects !== drawFrontierObjects;
      let frames = 0;
      let firstFrameBakes = 0;
      for (; frames < 300; frames++) {
        const before = state.things.bakes;
        render();
        if (!frames) firstFrameBakes = state.things.bakes - before;
        if (!state.ground.pending && !state.things.pending && frames > 2) break;
      }
      render();
      const b = grab();
      const g = b.getContext("2d");
      g.drawImage(document.getElementById("pixi-map"), 0, 0);
      g.drawImage(canvas, 0, 0);
      const da = a.getContext("2d").getImageData(0, 0, a.width, a.height).data, db = g.getImageData(0, 0, b.width, b.height).data;
      let diff = 0, big = 0, n = 0;
      for (let i = 0; i < da.length; i += 4 * 7) {
        const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        diff += d;
        if (d > 90) big++;
        n++;
      }
      const things = state.things;
      return { objectsCanvas, objectsPixi, frames, firstFrameBakes, meanDiff: diff / n / 3, bigFraction: big / n, shown: things.shown,
        sprites: state.objects.children.length, belts: state.belts.children.length, segments: things.segments.size,
        legTiles: leg.tiles.length, workerBakes: things.workerBakes, workers: things.workerSprites.length,
        shadows: things.shadowSprites.filter(sprite => sprite.visible).length, shadowsOn: state.shadows.visible, pending: things.pending };
    }, beltSave);
    assert.ok(objects.objectsCanvas && objects.objectsPixi, "the objects seam is Canvas on Canvas and bubbles-only on Pixi");
    assert.ok(objects.sprites >= 10 && objects.belts >= 1, `structures, workers and belt pieces are sprites (${objects.sprites} and ${objects.belts})`);
    assert.ok(objects.workers >= 1 && objects.workerBakes >= 1, "workers come from the frame cache");
    assert.ok(objects.segments * 8 < objects.legTiles + 8 && objects.segments >= 1, `only the belt pieces on screen are baked (${objects.segments} of ${Math.ceil(objects.legTiles / 8)})`);
    assert.ok(objects.shadowsOn && objects.shadows >= 1, "tall objects have shadow sprites by day");
    assert.equal(objects.pending, 0, `the bakes finish (${objects.frames} frames)`);
    assert.ok(objects.firstFrameBakes < objects.shown, "the first frame does not bake everything at once");
    assert.ok(objects.meanDiff < 1.5, `Pixi's whole frame matches Canvas (mean difference ${objects.meanDiff.toFixed(2)})`);
    assert.ok(objects.bigFraction < 0.02, `few pixels differ strongly (${(objects.bigFraction * 100).toFixed(2)}%)`);
    // Every baked ground texture is uploaded when baked (prefetched chunks are not drawn that frame),
    // and the belt shows while its inserter head is off screen.
    const upload = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      const managed = state.app.renderer.texture.managedTextures;
      const cells = [...state.ground.cells.values()];
      const notUploaded = cells.filter(cell => [cell.floor, cell.props].some(sprite => sprite && !managed.includes(sprite.texture.source))).length;
      const leg = colony.logistics.leg;
      const [hx, hy] = iso(...leg.tile);
      const mid = leg.tiles[Math.floor(leg.tiles.length / 2)] ?? leg.tile;
      const [mx, my] = iso(...mid);
      camera.zoom = 1;
      const far = Math.hypot(mx - hx, my - hy) > 700;
      moveCamera(mx, my);
      for (let i = 0; i < 300; i++) { render(); if (!state.ground.pending && !state.things.pending) break; }
      return { cells: cells.length, notUploaded, far, belts: state.belts.children.length, mid: leg.tiles.length };
    });
    assert.ok(upload.cells > 0 && upload.notUploaded === 0, `baked ground textures are uploaded (${upload.notUploaded} of ${upload.cells} not)`);
    if (upload.far) assert.ok(upload.belts > 0, "belt pieces show with the inserter head off screen");

    // A sim step changes a state-driven structure; it is rebaked within a few frames, and a still scene bakes nothing.
    const rebake = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      const still = state.things.bakes;
      for (let i = 0; i < 5; i++) render();
      const idle = state.things.bakes - still;
      for (let i = 0; i < 40; i++) { colony.step(); colony.step(); render(); }
      return { idle, after: state.things.bakes - still };
    });
    assert.equal(rebake.idle, 0, "a still frame bakes nothing");
    assert.ok(rebake.after > 0, "structures that change are rebaked");

    // R4: belt items are pooled sprites that slide a little every tick, and the belt pieces under
    // them are not rebaked for it.
    const slide = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      const { things } = state;
      const leg = colony.logistics.leg;
      leg.belt = leg.belt.map((slot, i) => (i % 3 ? null : "Charcoal"));
      for (let i = 0; i < 300; i++) { render(); if (!state.ground.pending && !things.pending) break; }
      const sigs = () => [...things.segments.values()].map(rec => rec.sig).join();
      const before = things.itemSprites.filter(sprite => sprite.visible).map(sprite => sprite.x), sig0 = sigs();
      for (let i = 0; i < 6; i++) colony.step();
      render();
      const after = things.itemSprites.filter(sprite => sprite.visible).map(sprite => sprite.x);
      return { items: things.items, onBelt: state.items.children.length, moved: after.some((x, i) => x !== before[i]),
        sameSigs: sigs() === sig0, powered: fuelLegPowered(leg) };
    });
    assert.ok(slide.items > 0 && slide.onBelt >= slide.items, `belt items are sprites (${slide.items} on screen)`);
    if (slide.powered) assert.ok(slide.moved, "a running belt slides its items between ticks");
    if (slide.powered) assert.ok(slide.sameSigs, "sliding items do not rebake the belt pieces");

    // R4: the underlay (here the tile grid) is a screen layer between the ground and the sprites,
    // not drawn on #map above them, and it is uploaded only while it shows something.
    const under = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      const { things } = state;
      const children = state.app.stage.children;
      Object.assign(mapView, { grid: false, routes: false, power: false });
      colony.closedTiles.clear();
      crewSelected = false;
      mapHover = null;
      render();
      const quiet = !mapUnderlayShows();
      const uploads = things.underlayUploads ?? 0;
      render();
      const idleUploads = (things.underlayUploads ?? 0) - uploads;
      mapView.grid = true;
      render();
      const on = state.underlay.visible;
      const between = children.indexOf(state.world) < children.indexOf(state.underlay) && children.indexOf(state.underlay) < children.indexOf(state.upper);
      const noop = mapUnderlay !== canvasMapUnderlay;
      mapView.grid = false;
      render();
      return { quiet, idleUploads, hidden: !state.underlay.visible, on, between, noop };
    });
    assert.ok(under.on && under.between, "the grid draws in the underlay layer, between the ground and the sprites");
    assert.ok(under.noop, "#map does not draw the underlay while Pixi is on");
    if (under.quiet) assert.ok(under.hidden && under.idleUploads === 0, "an empty underlay is hidden and not uploaded");

    // R5: at night the light map (wash with the pools erased, warm glows added) is drawn in WebGL
    // above the sprites, #map draws no night of its own, and the whole frame matches Canvas.
    const night = await page.evaluate(async save => {
      const renderer = globalThis.aftervoltRenderer;
      const { state } = renderer;
      replaceColony(Colony.fromSave(save));
      paused = true;
      const day = 60 * colony.dayTicks();
      const keep = colony.tick;
      colony.tick = Math.ceil(colony.tick / day) * day + Math.round(day * 16 / 24); // 22:00
      camera.zoom = 1;
      moveCamera(...iso(...colony.map.camp));
      const grab = () => { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; return c; };
      await renderer.use("canvas");
      render();
      const a = grab();
      a.getContext("2d").drawImage(canvas, 0, 0);
      await renderer.use("pixi");
      for (let i = 0; i < 300; i++) { render(); if (!state.ground.pending && !state.things.pending && i > 2) break; }
      const rendersBefore = state.night.renders;
      render();
      const b = grab();
      const g = b.getContext("2d");
      g.drawImage(document.getElementById("pixi-map"), 0, 0);
      g.drawImage(canvas, 0, 0);
      const da = a.getContext("2d").getImageData(0, 0, a.width, a.height).data, db = g.getImageData(0, 0, b.width, b.height).data;
      let diff = 0, big = 0, n = 0;
      for (let i = 0; i < da.length; i += 4 * 7) {
        const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        diff += d;
        if (d > 90) big++;
        n++;
      }
      const children = state.app.stage.children;
      const result = { depth: nightDepth(), lights: state.night.lights, onTop: children.indexOf(state.night.sprite) > children.indexOf(state.upper),
        shown: state.night.sprite.visible, rendered: state.night.renders > rendersBefore, overlayNight: mapNight.name === "drawOverlayNight",
        meanDiff: diff / n / 3, bigFraction: big / n };
      // #map's own drawings (badges, bubbles) darken with the night; its clear pixels stay clear.
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      ctx.clearRect(0, 0, canvas.viewW, canvas.viewH);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 4, 4);
      mapNight();
      const px = (x, y) => ctx.getImageData(x, y, 1, 1).data;
      const [lit, clear] = [px(1, 1), px(Math.round(canvas.width / 2) + 40, canvas.height - 3)];
      result.overlayDark = lit[3] === 255 && lit[0] < 160;
      result.clearStays = clear[3] === 0;
      colony.tick = keep;
      render();
      result.dayHidden = nightDepth() > 0 || (!state.night.sprite.visible && !state.night.glowLayer.visible);
      return result;
    }, beltSave);
    assert.equal(night.depth, 1, "the check runs in full night");
    assert.ok(night.shown && night.onTop && night.rendered, "the light map is drawn above the sprites");
    assert.ok(night.lights >= 3, `lights cut pools out of the dark (${night.lights} on screen)`);
    assert.ok(night.overlayNight, "#map draws only the overlay night under Pixi");
    assert.ok(night.overlayDark, "what #map draws itself (badges, bubbles) darkens at night");
    assert.ok(night.clearStays, "#map stays see-through at night, so the WebGL light map shows");
    assert.ok(night.meanDiff < 1.5, `Pixi's night frame matches Canvas (mean difference ${night.meanDiff.toFixed(2)})`);
    assert.ok(night.bigFraction < 0.02, `few night pixels differ strongly (${(night.bigFraction * 100).toFixed(2)}%)`);
    assert.ok(night.dayHidden, "by day the light map is hidden");

    // Look 2 B3: a running machine animates by its look; each frame of its loop is baked once and
    // then reused, so two seconds of motion bake at most one loop and swap textures after that.
    const machines = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      const site = Object.values(colony.industry).find(s => s?.status === "commissioned");
      if (!site) return null;
      const [mx, my] = iso(site.tile[0] + 1, site.tile[1] + 1);
      moveCamera(mx, my);
      for (let i = 0; i < 300; i++) { render(); if (!state.ground.pending && !state.things.pending) break; }
      const realTick = animClock.tick;
      const realOperator = colony.industryOperator;
      let at = 0;
      animClock.tick = () => realTick.call(animClock, at);
      colony.industryOperator = kind => kind === site.kind ? { job: { started: true } } : realOperator.call(colony, kind);
      try {
        const rec = () => state.things.recs.get(`machine:${site.kind}`);
        const bakes = state.things.bakes, reuses = state.things.reuses;
        const textures = new Set();
        let firstLoop = 0;
        for (let i = 0; i < 32; i++) {
          at = i * 62.5 + 1;
          render();
          textures.add(rec().sprite.texture);
          if (i === 15) firstLoop = state.things.bakes - bakes;
        }
        return { kind: site.kind, firstLoop, secondLoop: state.things.bakes - bakes - firstLoop, reuses: state.things.reuses - reuses, textures: textures.size, cached: rec().frames.size };
      } finally {
        animClock.tick = realTick;
        colony.industryOperator = realOperator;
      }
    });
    assert.ok(machines, "the test colony has a commissioned machine to animate");
    {
      assert.ok(machines.textures >= 3, `a running ${machines.kind} shows several frames (${machines.textures})`);
      assert.ok(machines.firstLoop >= 3 && machines.secondLoop === 0, `the loop is baked once: ${machines.firstLoop} bakes in the first second, ${machines.secondLoop} in the next`);
      assert.ok(machines.textures <= 8, `one texture per frame of the loop (${machines.textures})`);
      assert.ok(machines.reuses >= 7, `then its frames are reused (${machines.reuses} swaps)`);
      assert.ok(machines.cached <= 16, "its frame cache stays capped");
    }

    // Look 2 B5: a standing tree sways as a skewed sprite about its trunk base, with no rebake, and
    // stands straight again once reduced motion is switched on mid-game.
    const trees = await page.evaluate(() => {
      const { state } = globalThis.aftervoltRenderer;
      const node = colony.nodes.find(n => n.item === "Wood" && n.remaining && !n.district && n.planted === undefined);
      if (!node) return null;
      const [tx, ty] = iso(node.tile[0] + 0.5, node.tile[1] + 0.5);
      moveCamera(tx, ty);
      const realTick = animClock.tick;
      let at = 1;
      animClock.tick = () => realTick.call(animClock, at);
      try {
        for (let i = 0; i < 300; i++) { render(); if (!state.ground.pending && !state.things.pending) break; }
        const rec = () => state.things.recs.get(`node:${node.tile[0]},${node.tile[1]}`);
        const bakes = state.things.bakes;
        const skews = new Set();
        let footMoves = 0;
        for (let i = 0; i < 20; i++) {
          at = 1 + i * 180;
          render();
          const sprite = rec().sprite;
          skews.add(sprite.skew.x.toFixed(4));
          // The trunk's foot stays where the art put it: anchor point maps back onto the box.
          const [bx, by] = iso(...treeBase(node));
          if (Math.abs(sprite.position.x - bx) > 0.01 || Math.abs(sprite.position.y - by) > 0.01) footMoves++;
        }
        const swayBakes = state.things.bakes - bakes;
        animClock.reduced = true;
        render();
        const still = { skew: rec().sprite.skew.x, x: rec().sprite.position.x, left: rec().box.left, anchor: rec().sprite.anchor.x };
        animClock.reduced = false;
        return { skews: skews.size, footMoves, swayBakes, still };
      } finally {
        animClock.tick = realTick;
        animClock.reduced = false;
      }
    });
    assert.ok(trees, "the test colony has a standing tree");
    assert.ok(trees.skews >= 10, `the tree sprite sways (${trees.skews} different skews in 20 frames)`);
    assert.equal(trees.footMoves, 0, "the trunk's foot stays put while the top sways");
    assert.equal(trees.swayBakes, 0, "swaying bakes nothing");
    assert.deepEqual(trees.still, { skew: 0, x: trees.still.left, left: trees.still.left, anchor: 0 }, "reduced motion stands the tree straight, also mid-game");

    // The View switch goes back to Canvas and is remembered. The View panel starts closed in the Ledger HUD.
    await page.click("#map-view summary");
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

    // R6: a first visit (no query, nothing remembered) opens on the WebGL map with the switch on.
    const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const first = await fresh.newPage();
    const firstErrors = [];
    first.on("pageerror", error => firstErrors.push(String(error)));
    await first.goto(pageUrl(""));
    await first.waitForFunction(() => globalThis.aftervoltRenderer?.state.ready);
    await first.evaluate(() => globalThis.aftervoltRenderer.state.ready);
    const opened = await first.evaluate(() => ({ kind: globalThis.aftervoltRenderer.kind, checked: document.getElementById("renderer-pixi").checked,
      base: mapBase !== canvasMapBase }));
    assert.deepEqual(opened, { kind: "pixi", checked: true, base: true }, "the WebGL map is the default");
    assert.deepEqual(firstErrors, []);
    await fresh.close();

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
    await noGl.goto(pageUrl(""));
    await noGl.waitForFunction(() => globalThis.aftervoltRenderer?.state.ready);
    await noGl.evaluate(() => globalThis.aftervoltRenderer.state.ready);
    const fallback = await noGl.evaluate(() => ({ kind: globalThis.aftervoltRenderer.kind, disabled: document.getElementById("renderer-pixi").disabled,
      note: document.getElementById("renderer-note").textContent, pixiLoaded: Boolean(globalThis.PIXI) }));
    assert.equal(fallback.kind, "canvas", "no WebGL falls back to Canvas, also on a first visit");
    assert.equal(fallback.disabled, true);
    assert.match(fallback.note, /WebGL/);
    assert.equal(fallback.pixiLoaded, false, "PixiJS is not even loaded without WebGL");
    assert.deepEqual(noGlErrors, []);
    console.log(`renderer-pixi: choice, wiring and browser smoke ok (base difference ${pixi.meanDiff.toFixed(2)}, objects ${objects.meanDiff.toFixed(2)}, night ${night.meanDiff.toFixed(2)}, ${slide.items} belt items${slide.powered ? (slide.moved ? " sliding" : " NOT sliding") : " (belt unpowered)"})`);
  } finally {
    await browser.close();
  }
}

smoke().catch(error => {
  console.error(error);
  process.exit(1);
});
