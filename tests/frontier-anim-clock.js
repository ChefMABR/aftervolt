"use strict";

// Look 2 B1 `art-anim-clock`: the shared animation clock is steady, repeatable, still under
// prefers-reduced-motion, and loads before the art that will use it.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const make = (reduced = false) => {
  const sandbox = { matchMedia: () => ({ matches: reduced }) };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "anim-clock.js"), "utf8"), context, { filename: "anim-clock.js" });
  return vm.runInContext("({ animClock, animFrame, animPhase })", context);
};

const { animClock, animFrame, animPhase } = make();
animClock.tick(0);
const first = animFrame("furnace-fire", 8, 4);
// 8 fps over 4 frames: a quarter-second step per frame, 4 steps to come round again.
const seen = [];
for (let step = 0; step < 8; step++) {
  animClock.tick(step * 125);
  seen.push(animFrame("furnace-fire", 8, 4));
}
assert.equal(first, seen[0]);
assert.deepEqual(seen.slice(0, 4), seen.slice(4), "the cycle repeats");
assert.equal(new Set(seen).size, 4, "every frame is shown");
for (let step = 1; step < seen.length; step++) assert.equal(seen[step], (seen[step - 1] + 1) % 4, "frames advance in order");

// Same instant, same pose: a frame never tears between two draws.
animClock.tick(1234);
assert.equal(animFrame("pit-smoke", 6, 6), animFrame("pit-smoke", 6, 6));
// A new tick at the same time gives the same answer on a fresh page (no hidden randomness).
const other = make();
other.animClock.tick(1234);
assert.equal(other.animFrame("pit-smoke", 6, 6), animFrame("pit-smoke", 6, 6));

// Different kinds do not flick in step; an explicit offset separates machines of one kind.
const kinds = ["furnace-fire", "kiln-fire", "pit-smoke", "generator-flywheel", "workshop-arm", "belt-roller"];
animClock.tick(0);
assert.ok(new Set(kinds.map(kind => animFrame(kind, 8, 8))).size > 1, "kinds start at different frames");
assert.notEqual(animFrame("furnace-fire", 8, 8, 0), animFrame("furnace-fire", 8, 8, 0.5));
for (let t = 0; t < 5000; t += 37) {
  animClock.tick(t);
  const frame = animFrame("x", 12, 5, 0.3);
  assert.ok(Number.isInteger(frame) && frame >= 0 && frame < 5, `frame ${frame} in range`);
  const phase = animPhase("x", 2, 0.9);
  assert.ok(phase >= 0 && phase < 1, `phase ${phase} in range`);
}
assert.equal(animFrame("one", 8, 1), 0, "a one-frame sprite is always frame 0");

// Phase is smooth and repeats every period.
animClock.tick(500);
const phaseAt = animPhase("belt-roller", 2);
animClock.tick(2500);
assert.ok(Math.abs(animPhase("belt-roller", 2) - phaseAt) < 1e-9, "phase repeats after one period");

// Call counter for the perf scenario.
animClock.tick(0);
animFrame("a", 8, 4); animFrame("b", 8, 4); animPhase("c", 1);
animClock.tick(16);
assert.equal(animClock.callsLastFrame, 3);

// Reduced motion: still pose, whatever the time.
for (const motion of [make(true), (() => { const m = make(); m.animClock.reduced = true; return m; })()]) {
  for (const t of [0, 400, 90000]) {
    motion.animClock.tick(t);
    assert.equal(motion.animFrame("furnace-fire", 8, 4, 0.7), 0);
    assert.equal(motion.animPhase("furnace-fire", 2, 0.7), 0.5);
  }
}

// The page loads the clock before the art that will use it, and world.js ticks it once per render.
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
assert.ok(scripts.indexOf("anim-clock.js") >= 0 && scripts.indexOf("anim-clock.js") < scripts.indexOf("item-art.js"), "anim-clock.js loads before item-art.js");
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /function render\(\) \{\s*animClock\.tick\(\);/);

console.log("frontier-anim-clock: steady, repeatable, still under reduced motion ok");
