"use strict";

// M4 performance check (Tech direction step 5 in AGENTS.md): put a few thousand items on a belt
// and measure. This is a benchmark, not a rule: it forges a stress layout on a copy of a real
// colony and never saves it.
//
//   node scenarios/frontier-perf.js                 sim ticks only (Node)
//   node scenarios/frontier-perf.js --browser       also time real frames in headless Chromium
//   node scenarios/frontier-perf.js --items 2000,2700 --ticks 6000 --frames 240
//
// Base colony: v5 seed 197 (standard map, 64 by 44) played until its fuel belt is commissioned
// (tick 56,029). The stress layout then:
//   - lays a grid of camp stakes every 5 tiles so every tile is powered (117 poles), and
//   - stretches the fuel belt over every tile of the map in a serpentine (2,816 tiles) and
//     loads it with the requested number of charcoal, spread evenly so the belt keeps closing
//     gaps as it runs.

const path = require("node:path");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : process.argv[index + 1];
};
const itemCounts = argument("--items", "0,500,1000,2000,2700").split(",").map(Number);
const tickCount = Number(argument("--ticks", "6000"));
const frameCount = Number(argument("--frames", "240"));
const zoom = Number(argument("--zoom", "0.55"));
const speed = argument("--speed", "4");

// Runs both in Node and inside the page (passed as source), so it may only use the colony.
function frontierStressBelt(colony, items) {
  const { width, height } = colony.map;
  const leg = colony.logistics.leg;
  if (leg?.status !== "commissioned") throw new Error("The stress layout needs a commissioned fuel belt.");
  const poles = [];
  for (let y = 2; y < height; y += 5) {
    for (let x = 2; x < width; x += 5) {
      poles.push({ id: `stress-${x}-${y}`, tier: "short", tile: [x, y], entrance: [x, y], orientation: 0,
        sponsor: "stress", status: "commissioned", proposedTick: 0, reason: "stress", staged: {}, work: 0,
        trips: 0, commissionedTick: 0 });
    }
  }
  colony.power.poles = [...colony.power.poles, ...poles];
  const tiles = [];
  for (let y = 0; y < height; y++) {
    for (let step = 0; step < width; step++) tiles.push([y % 2 ? width - 1 - step : step, y]);
  }
  const count = Math.min(items, tiles.length);
  leg.tiles = tiles;
  leg.belt = tiles.map((tile, index) => Math.floor((index + 1) * count / tiles.length) > Math.floor(index * count / tiles.length) ? "Charcoal" : null);
  return { tiles: tiles.length, items: leg.belt.filter(Boolean).length, poles: colony.power.poles.length };
}

function baseSave() {
  const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5,
    size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
  while (colony.tick < 80000 && colony.logistics.leg?.status !== "commissioned") colony.step();
  if (colony.logistics.leg?.status !== "commissioned") throw new Error("No fuel belt by tick 80,000.");
  return colony.exportSave();
}

// Look 2 B1: the shared animation clock (anim-clock.js) is called from inside every machine and
// worker draw, so one call has to cost next to nothing. Budget: 100,000 calls in under 50 ms
// (0.0005 ms each; a frame with 2,000 animated things then spends at most 1 ms on the clock).
function timeAnimClock() {
  const sandbox = { matchMedia: () => ({ matches: false }) };
  sandbox.globalThis = sandbox;
  const context = require("node:vm").createContext(sandbox);
  require("node:vm").runInContext(require("node:fs").readFileSync(path.join(__dirname, "..", "anim-clock.js"), "utf8"), context);
  const { animClock, animFrame, animPhase } = require("node:vm").runInContext("({ animClock, animFrame, animPhase })", context);
  const kinds = ["furnace-fire", "pit-smoke", "generator-flywheel", "workshop-arm"];
  const calls = 100000;
  animClock.tick(1000);
  const start = process.hrtime.bigint();
  let sink = 0;
  for (let i = 0; i < calls; i++) sink += i % 2 ? animFrame(kinds[i % 4], 8, 4, (i % 50) / 50) : animPhase(kinds[i % 4], 2, (i % 50) / 50);
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  return { calls, ms: Math.round(ms * 100) / 100, budgetMs: 50, ok: ms < 50 && Number.isFinite(sink) };
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
const summary = samples => {
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const round = value => Math.round(value * 1000) / 1000;
  return { mean: round(mean), p50: round(percentile(sorted, 0.5)), p99: round(percentile(sorted, 0.99)), max: round(sorted.at(-1)) };
};

function timeTicks(save, items) {
  const colony = Colony.fromSave(save);
  const layout = items ? frontierStressBelt(colony, items) : null;
  const samples = [];
  for (let index = 0; index < tickCount; index++) {
    const start = process.hrtime.bigint();
    colony.step();
    samples.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  return { items, layout, onBeltAtEnd: colony.legCharcoal(), tickMs: summary(samples) };
}

async function timeFrames(save, counts) {
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.goto(`file://${path.join(__dirname, "..", "index.html")}?renderer=canvas`); // Canvas baseline (the page default is WebGL since R6)
    await page.waitForFunction(() => typeof gameReady !== "undefined" && gameReady);
    const rows = [];
    for (const items of counts) {
      rows.push(await page.evaluate(async ({ save, items, frames, zoom, speed, stress }) => {
        // eslint-disable-next-line no-new-func
        const stressBelt = new Function(`return (${stress})`)();
        replaceColony(Colony.fromSave(save));
        const layout = items ? stressBelt(colony, items) : null;
        const speedSelect = document.getElementById("speed");
        speedSelect.value = speed;
        speedSelect.onchange();
        // Zoomed out to 0.55 the whole belt is on screen: the worst case for drawing.
        camera.zoom = zoom;
        // Time the page's own frame loop: its render(), its sim ticks (frameClock.advance) and
        // its panel refresh (every 220 ms), by wrapping the page globals it calls.
        const timings = { render: [], ticks: [], refresh: [] };
        const wrap = (list, run) => (...args) => {
          const start = performance.now();
          const result = run(...args);
          list.push(performance.now() - start);
          return result;
        };
        const originals = { render, refresh, advance: frameClock.advance };
        render = wrap(timings.render, originals.render);
        refresh = wrap(timings.refresh, originals.refresh);
        frameClock.advance = wrap(timings.ticks, originals.advance.bind(frameClock));
        const intervals = [];
        await new Promise(resolve => {
          let last;
          const tickFrame = now => {
            if (last !== undefined) intervals.push(now - last);
            last = now;
            if (intervals.length < frames) requestAnimationFrame(tickFrame);
            else resolve();
          };
          requestAnimationFrame(tickFrame);
        });
        render = originals.render;
        refresh = originals.refresh;
        frameClock.advance = originals.advance;
        const sorted = list => [...list].sort((a, b) => a - b);
        const stats = list => {
          const s = sorted(list);
          const round = value => Math.round(value * 100) / 100;
          return { mean: round(list.reduce((a, b) => a + b, 0) / list.length), p50: round(s[Math.floor(s.length / 2)]),
            p99: round(s[Math.min(s.length - 1, Math.floor(s.length * 0.99))]), max: round(s.at(-1)) };
        };
        return { items, layout, renderMs: stats(timings.render), ticksPerFrameMs: stats(timings.ticks),
          refreshMs: stats(timings.refresh), frameIntervalMs: stats(intervals),
          animCallsPerFrame: animClock.callsLastFrame };
      }, { save, items, frames: frameCount, zoom, speed, stress: frontierStressBelt.toString() }));
    }
    return rows;
  } finally {
    await browser.close();
  }
}

async function main() {
  const started = Date.now();
  const save = baseSave();
  const base = JSON.parse(save);
  const report = { base: { configuration: base.configuration, tick: base.tick, map: `${Colony.fromSave(save).map.width} by ${Colony.fromSave(save).map.height}` },
    tickCount, sim: itemCounts.map(items => timeTicks(save, items)) };
  if (process.argv.includes("--browser")) report.browser = await timeFrames(save, itemCounts);
  report.animClock = timeAnimClock();
  report.seconds = Math.round((Date.now() - started) / 1000);
  console.log(JSON.stringify(report, null, 2));
  if (!report.animClock.ok) process.exitCode = 1;
}

if (require.main === module) main().catch(error => {
  console.error(error);
  process.exit(1);
});

module.exports = { frontierStressBelt, baseSave };
