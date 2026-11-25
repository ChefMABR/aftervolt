"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const F = require("../frontier");

// Facing maths. A quarter turn swaps width and depth and moves the entrance to that edge.
const tile = [10, 10];
assert.deepEqual(F.FRONTIER_ORIENTATIONS, ["south", "west", "north", "east"]);

const south = F.frontierFootprint(tile, 2, 2, 0);
const west = F.frontierFootprint(tile, 2, 2, 1);
const north = F.frontierFootprint(tile, 2, 2, 2);
const east = F.frontierFootprint(tile, 2, 2, 3);
// A square footprint covers the same tiles whichever way it faces.
assert.deepEqual(west, south);
assert.deepEqual(north, south);
assert.deepEqual(east, south);
assert.deepEqual(F.frontierEntrance(tile, 2, 2, 0), [11, 12]);
assert.deepEqual(F.frontierEntrance(tile, 2, 2, 1), [9, 11]);
assert.deepEqual(F.frontierEntrance(tile, 2, 2, 2), [11, 9]);
assert.deepEqual(F.frontierEntrance(tile, 2, 2, 3), [12, 11]);

// A rectangle turns its footprint with it.
assert.deepEqual(F.frontierFootprint(tile, 2, 1, 0), [[10, 10], [11, 10]]);
assert.deepEqual(F.frontierFootprint(tile, 2, 1, 1), [[10, 10], [10, 11]]);
assert.deepEqual(F.frontierEntrance(tile, 2, 1, 0), [11, 11]);
assert.deepEqual(F.frontierEntrance(tile, 2, 1, 1), [9, 10]);
assert.deepEqual(F.frontierFootprint(tile, 3, 2, 0).length, 6);
assert.deepEqual(F.frontierFootprint(tile, 3, 2, 3).length, 6);
// East turns a 3 by 2 into a 2 by 3, so the far corner sits two tiles down.
assert.deepEqual(F.frontierFootprint(tile, 3, 2, 3).at(-1), [11, 12]);

// A saved building keeps its facing, and a save without one faces south.
const colony = new Colony({ scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 });
let guard = 0;
while (guard < 62000 && colony.project?.status !== "commissioned") {
  colony.step();
  guard++;
}
assert.equal(colony.project.status, "commissioned");
assert.equal(colony.project.orientation, 0, "the first stockpile faces south");
assert.deepEqual(colony.project.entrance, F.frontierEntrance(colony.project.tile, 2, 2, 0));

const saved = colony.exportSave();
const reloaded = Colony.fromSave(saved);
assert.equal(reloaded.project.orientation, 0);
assert.equal(reloaded.exportSave(), saved);

// An older save without a facing loads and faces south.
const legacy = JSON.parse(saved);
delete legacy.project.orientation;
const migrated = Colony.fromSave(JSON.stringify(legacy));
assert.equal(migrated.project.orientation, 0);
assert.equal(migrated.exportSave(), saved);

// A west-facing stockpile is accepted and its footprint is solid.
const turned = JSON.parse(saved);
turned.project.orientation = 1;
turned.project.entrance = F.frontierEntrance(turned.project.tile, 2, 2, 1);
const turnedRun = Colony.fromSave(JSON.stringify(turned));
assert.equal(turnedRun.project.orientation, 1);
assert.deepEqual(turnedRun.project.entrance, F.frontierEntrance(turnedRun.project.tile, 2, 2, 1));
const [tx, ty] = turnedRun.project.tile;
assert.equal(turnedRun.walkable([tx, ty]), false);
assert.equal(turnedRun.walkable([tx + 1, ty + 1]), false);

// A wrong entrance for the facing is rejected.
const broken = JSON.parse(saved);
broken.project.orientation = 1;
broken.project.entrance = [broken.project.tile[0] + 1, broken.project.tile[1] + 2];
assert.throws(() => Colony.fromSave(JSON.stringify(broken)), /stockpile project/);

// A facing outside the four is rejected.
const nonsense = JSON.parse(saved);
nonsense.project.orientation = 7;
assert.throws(() => Colony.fromSave(JSON.stringify(nonsense)), /stockpile project/);

console.log(`Frontier rotation: four facings, entrances on each edge, a square footprint stays put and a rectangle turns. Save keeps the facing and an older save faces south.`);
