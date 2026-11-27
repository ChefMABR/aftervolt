"use strict";

// P1 ticket 3 `blueprint-orders`: the operator places a stockpile, a field and a shelter blueprint and
// the crew builds them in line when it can. Checks the fit reasons, caps, cancel and move, that the
// crew builds the ordered tiles (not its own picks), that a save loads at every 2,000 ticks, that a
// run with no orders saves exactly as before, and that the Build menu knows what stock covers.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, BLUEPRINT_COST } = require("../frontier");

const fresh = () => new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
// The fitting tile farthest from the middle (the edges of the camp are the least likely to be cut off later).
const farFit = (colony, kind) => {
  const centre = kind === "field" ? colony.farm.tile : colony.map.camp;
  for (let r = 9; r >= 0; r--) {
    for (let y = centre[1] - r; y <= centre[1] + r; y++) {
      for (let x = centre[0] - r; x <= centre[0] + r; x++) if (colony.blueprintFit(kind, [x, y], 0).ok) return [x, y];
    }
  }
  throw new Error(`no ${kind} fits`);
};


// No orders: nothing is saved, and a refused order changes nothing.
const quiet = fresh();
while (quiet.tick < 3000) quiet.step();
assert.ok(!quiet.blueprintMenu().filter(entry => entry.kind !== "stockpile").some(entry => entry.available), "fields and shelters need the farm");
const before = quiet.exportSave();
assert.ok(!("blueprints" in JSON.parse(before)), "a run with no orders has no blueprint block");
assert.equal(quiet.placeBlueprint("field", [1, 1], 0).ok, false);
assert.equal(quiet.exportSave(), before, "a refused order leaves the save alone");

const colony = fresh();
while (colony.farm?.status !== "commissioned") colony.step();
const menu = colony.blueprintMenu();
assert.deepEqual(menu.map(entry => entry.kind), ["stockpile", "field", "shelter"]);
assert.ok(menu.every(entry => entry.available && entry.affordable), JSON.stringify(menu));
assert.deepEqual(menu.find(entry => entry.kind === "field").cost, BLUEPRINT_COST.field);

// Refusals come with a reason.
const [cx, cy] = colony.map.camp;
const reasons = [
  colony.blueprintFit("field", [0, 0], 0),
  colony.blueprintFit("shelter", [cx, cy], 0),
  colony.blueprintFit("shelter", [cx + 40, cy], 0),
  colony.blueprintFit("shelter", [-5, 3], 0),
  colony.blueprintFit("shelter", [cx + 12, cy + 12], 0),
  colony.blueprintFit("castle", [cx + 2, cy + 2], 0),
];
for (const fit of reasons) assert.ok(!fit.ok && typeof fit.reason === "string" && fit.reason.length > 3, JSON.stringify(fit));
assert.match(reasons[1].reason, /campfire/);
assert.match(reasons[2].reason, /off the map|too far/i);
assert.match(reasons[4].reason, /far/i);

// Place a field, a stockpile and a shelter, in that order.
const placed = [];
for (const kind of ["field", "stockpile", "shelter"]) {
  const tile = farFit(colony, kind);
  const result = colony.placeBlueprint(kind, tile, 0);
  assert.ok(result.ok, `${kind}: ${result.reason}`);
  placed.push({ kind, tile, id: result.id });
}
assert.deepEqual(colony.blueprintList().map(entry => entry.kind), ["field", "stockpile", "shelter"]);
assert.match(colony.placeBlueprint("shelter", placed[2].tile, 0).reason, /blueprint/i, "a second blueprint cannot stand on the first");
assert.match(colony.placeBlueprint("shelter", [placed[2].tile[0] + 1, placed[2].tile[1]], 0).reason ?? "", /blueprint/i);

// Move and cancel.
assert.ok(colony.moveBlueprint(placed[1].id, -1));
assert.deepEqual(colony.blueprintList().map(entry => entry.kind), ["stockpile", "field", "shelter"]);
assert.ok(colony.moveBlueprint(placed[1].id, 1));
assert.equal(colony.moveBlueprint(placed[0].id, -1), false, "the first cannot move earlier");
const extra = colony.placeBlueprint("field", farFit(colony, "field"), 0);
assert.ok(extra.ok && colony.cancelBlueprint(extra.id) && !colony.blueprintById(extra.id));
assert.equal(colony.cancelBlueprint("bp-999"), false);

// The crew builds what was ordered, where it was ordered, and a save loads all the way through.
const built = [];
const seenSites = new Set();
let lastCheck = colony.tick;
while (colony.tick < 260000 && (colony.blueprints.length || colony.campBuilding())) {
  colony.step();
  for (const site of [...colony.fields, ...colony.shelters, ...colony.extraPiles]) {
    if (site.status === "commissioned" && !seenSites.has(site.id)) {
      seenSites.add(site.id);
      built.push(site);
    }
  }
  if (colony.tick - lastCheck >= 2000) {
    lastCheck = colony.tick;
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}
assert.equal(colony.blueprints.length, 0, `all blueprints were taken up by tick ${colony.tick}`);
assert.equal(colony.campBuilding(), null, "and built");
const ordered = built.filter(site => placed.some(entry => entry.tile.join() === site.tile.join()));
assert.equal(ordered.length, 3, "every ordered building stands on its ordered tile");
assert.ok(ordered.every(site => site.operator || site.kind), "ordered sites are built");
assert.deepEqual(ordered.map(site => site.kind ?? "stockpile"), ["field", "stockpile", "shelter"], "built in line");
assert.ok(colony.workers.length >= 5, "the shelter brought its settler");
const save = JSON.parse(colony.exportSave());
assert.deepEqual(save.blueprints, { next: colony.blueprintNext, list: [] });
assert.equal(Colony.fromSave(colony.exportSave()).exportSave(), colony.exportSave());
assert.ok(save.extraPiles.some(pile => pile.operator === true), "the ordered stockpile is marked as ordered");

// A save cannot smuggle in a bad block.
const bad = JSON.parse(colony.exportSave());
bad.blueprints = { next: 3, list: [{ id: "bp-1", kind: "field", tile: [0, 0], orientation: 0, order: 1, placedTick: 0, by: "operator" }] };
assert.throws(() => Colony.fromSave(JSON.stringify(bad)), /blueprints/);
console.log("frontier blueprints ok");
