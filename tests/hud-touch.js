"use strict";

// Phone touch (Playwright smoke, skipped without Playwright): on an iPhone-sized page two fingers pinch the
// map to zoom without selecting anything, one finger still pans, and the phone layout keeps the crew strip
// and zoom buttons off screen while Build is the raised thumb button.
const assert = require("node:assert/strict");
const path = require("node:path");

let chromium, devices;
try { ({ chromium, devices } = require("playwright")); } catch { console.log("hud-touch: skipped (no Playwright)"); process.exit(0); }

(async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 15 Pro Max"], deviceScaleFactor: 1 });
    await context.addInitScript(() => { try { localStorage.setItem("aftervolt:first-play", "done"); } catch { /* none */ } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`file://${path.join(__dirname, "..", "index.html")}`);
    await page.waitForFunction(() => typeof camera !== "undefined" && document.querySelector("#map"));
    const cdp = await context.newCDPSession(page);
    const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const view = () => page.evaluate(() => ({ zoom: camera.zoom, x: camera.x, y: camera.y, dock: document.body.classList.contains("dock-open") }));

    const before = await view();
    await touch("touchStart", [[180, 400], [250, 400]]);
    for (let step = 1; step <= 8; step++) await touch("touchMove", [[180 - step * 8, 400], [250 + step * 8, 400]]);
    await touch("touchEnd", []);
    const pinched = await view();
    assert(pinched.zoom > before.zoom * 1.5, `spreading two fingers zooms in (${before.zoom} to ${pinched.zoom})`);
    assert.equal(pinched.dock, false, "a pinch is not a tap: nothing opens");

    await touch("touchStart", [[200, 400]]);
    for (let step = 1; step <= 6; step++) await touch("touchMove", [[200 + step * 10, 400]]);
    await touch("touchEnd", []);
    const panned = await view();
    assert(panned.x < pinched.x, "one finger still pans");
    assert.equal(panned.zoom, pinched.zoom);

    const layout = await page.evaluate(() => {
      const shown = selector => { const element = document.querySelector(selector); return Boolean(element) && getComputedStyle(element).display !== "none"; };
      const build = document.getElementById("dock-build").getBoundingClientRect();
      const tabs = [...document.querySelectorAll(".menu-bar button")].map(button => button.getBoundingClientRect());
      return { crew: shown("#crew-bar"), zoomIn: shown("#zoom-in"), build: [build.width, build.height, build.right], smallest: Math.min(...tabs.map(box => box.height)), width: innerWidth };
    });
    assert.equal(layout.crew, false, "no crew strip on a phone (the Crew tab has them)");
    assert.equal(layout.zoomIn, false, "pinch replaces the zoom buttons");
    assert(layout.build[0] >= 60 && layout.build[1] >= 60, "Build is a big thumb button");
    assert(layout.build[2] > layout.width - 80, "at the right end, under the thumb");
    assert(layout.smallest >= 44, "every menu tab is at least 44 px tall");
    assert.deepEqual(errors, []);
    console.log("hud-touch: pinch zoom, one-finger pan, phone layout pass");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
