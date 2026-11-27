"use strict";

// Look 2 A3 `art-deposits`: every deposit kind has its own drawn shape (not a recolour), it
// shrinks as it is worked, and an empty one shows a bare or scarred form. Runs the real art code
// against a recording pen that keeps geometry only, so two kinds of the same shape would match.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];

function makePen() {
  const shapes = [];
  let current = [];
  return {
    shapes,
    globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1,
    beginPath() { current = []; },
    moveTo(x, y) { current.push([x, y]); },
    lineTo(x, y) { current.push([x, y]); },
    closePath() {},
    fill() { shapes.push({ kind: "f", color: this.fillStyle, points: current.slice() }); },
    stroke() { shapes.push({ kind: "s", color: this.strokeStyle, points: current.slice() }); },
    save() {}, restore() {}, ellipse() {}, arc() {},
  };
}

const pen = makePen();
const sandbox = { pen, iso, colony: { configuration: { seed: 197 } }, Math, Number, Object, Array, JSON, Set, Map, Boolean, String };
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
// The palette and ground hash live in frontier-art.js; only its top-level constants are needed here.
const art = fs.readFileSync(path.join(root, "frontier-art.js"), "utf8");
vm.runInContext(art.slice(0, art.indexOf("const GROUND_INK")), context, { filename: "frontier-art.js" });
for (const file of ["canvas-art.js", "deposit-art.js"]) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
const run = code => vm.runInContext(code, context);

const KINDS = ["Ore", "Stone", "Clay", "Sand", "Scrap", "Berries", "Seed", "Reeds"];
const node = (item, remaining, capacity = 12, recovery = 0) => ({ item, tile: [10, 10], remaining, capacity, recovery });

function paint(n) {
  const mark = pen.shapes.length;
  sandbox.subject = n;
  const drawn = run("drawDeposit(subject)");
  assert.equal(drawn, true, `${n.item} has deposit art`);
  return pen.shapes.slice(mark);
}
const geometry = shapes => shapes.map(s => s.kind + s.points.map(p => p.map(v => v.toFixed(1)).join(",")).join(" ")).join("|");
const top = shapes => Math.min(...shapes.flatMap(s => s.points.map(p => p[1])));
const area = shapes => {
  const xs = shapes.flatMap(s => s.points.map(p => p[0])), ys = shapes.flatMap(s => s.points.map(p => p[1]));
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
};

// 1. Each kind is its own shape.
const full = Object.fromEntries(KINDS.map(item => [item, paint(node(item, 12))]));
const signatures = new Set(KINDS.map(item => geometry(full[item])));
assert.equal(signatures.size, KINDS.length, "no two deposit kinds share a shape");
for (const item of KINDS) assert.ok(full[item].length >= 4, `${item} is more than a block`);

// 2. Every deposit item the maps make has art (trees are drawn by frontier-art.js).
const constants = fs.readFileSync(path.join(root, "frontier/constants.js"), "utf8") + fs.readFileSync(path.join(root, "frontier/map.js"), "utf8");
for (const [, item] of constants.matchAll(/deposit\([^,]+, "([A-Z][a-z]+)"/g)) {
  if (item !== "Wood") assert.ok(run(`Boolean(DEPOSIT_ART[${JSON.stringify(item)}])`), `${item} deposits have art`);
}
for (const item of ["Sand", "Scrap", "Reeds"]) assert.ok(run(`Boolean(DEPOSIT_ART.${item})`), `${item} (flag deposits) has art`);

// 3. Worked deposits shrink: smaller or fewer pieces, never larger.
for (const item of ["Ore", "Stone", "Sand", "Scrap", "Clay"]) {
  const low = paint(node(item, 2));
  assert.ok(area(low) <= area(full[item]) + 0.01, `${item} covers less when nearly worked out`);
  assert.ok(top(low) >= top(full[item]) - 0.01, `${item} stands no taller when nearly worked out`);
  assert.notEqual(geometry(low), geometry(full[item]), `${item} looks different when nearly worked out`);
}
const berries = n => paint(node("Berries", n, 5, 900)).filter(s => s.kind === "f" && s.color === run("frontierItemColor.Berries[0]")).length;
assert.ok(berries(5) > berries(2) && berries(2) > 0, "a bush carries fewer berries as it is picked");
assert.equal(berries(0), 0, "a picked bush has no berries");
assert.ok(run("depositHeight(" + JSON.stringify(node("Reeds", 12)) + ")") > run("depositHeight(" + JSON.stringify(node("Sand", 12)) + ")"), "reeds cast a longer shadow than sand");
assert.ok(run("depositHeight(" + JSON.stringify(node("Ore", 2)) + ")") < run("depositHeight(" + JSON.stringify(node("Ore", 12)) + ")"), "a worked rock casts a shorter shadow");

// 4. Empty: worked-out rock leaves a scar; renewable kinds show a bare form, all different.
const empty = Object.fromEntries(KINDS.map(item => [item, paint(node(item, 0, 12, ["Ore", "Stone", "Scrap"].includes(item) ? 0 : 900))]));
assert.equal(geometry(empty.Ore).length > 0, true);
for (const item of KINDS) assert.notEqual(geometry(empty[item]), geometry(full[item]), `${item} looks different when empty`);
assert.ok(top(empty.Ore) > top(full.Ore), "a worked-out ore face is flat");
assert.ok(top(empty.Reeds) > top(full.Reeds), "cut reeds are stubs");
const coming = paint(node("Scrap", 0, 12, 900));
assert.ok(coming.length > empty.Scrap.length, "worked-out scrap that comes back shows a first piece on its scar");
assert.equal(run("depositShare({ remaining: 3 })"), 1, "a deposit with no capacity reads as full");

// 5. The same node paints the same way every time (Pixi bakes it once).
assert.equal(geometry(paint(node("Scrap", 7))), geometry(paint(node("Scrap", 7))), "drawing is stable");
assert.equal(run("drawDeposit({ item: 'Wood', tile: [1, 1], remaining: 3, capacity: 3 })"), false, "trees are left to frontier-art.js");

console.log("frontier-deposit-art: ok");
