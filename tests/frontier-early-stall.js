"use strict";

// Two v8 early-game stalls the map gate and the More to build check found (2026-11-27).
// 1. Sparse preset: the crew carried 8+ rations, so it would not plant, and with few berries industry waited
//    for a reserve that never came; it idled until about tick 42,000 to 47,000 before the workshop.
// 2. v8 seed 4242 with More to build on: a cold night burned the generator's charcoal before the first drive ran,
//    and the pit was not asked for more until the drive was stored, so the drive waited on fuel for good.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset } = require("../frontier");

const MORE = { bricks: true, glass: true, salvage: true, comforts: true, upkeep: true };
const config = (preset, seed, extra = {}) => {
  const settings = mapgenPreset(preset, seed);
  return { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size: "standard", seed, stakes: true,
    patchSettings: settings.patchSettings, mapSettings: settings, ...extra };
};

// 1. The worst Sparse seeds from the gate now commission the workshop about as fast as the others.
for (const seed of [13, 4898, 5875, 13691, 17599]) {
  const colony = new Colony(config("sparse", seed));
  while (colony.tick < 15000 && colony.workshop?.status !== "commissioned") colony.step();
  assert.equal(colony.workshop?.status, "commissioned", `sparse ${seed}: no workshop by tick 15,000`);
  assert.ok(colony.farm, `sparse ${seed}: the farm went in early`);
}

// 2. v8 4242 with More to build: the drive is stored early and the camp goes on to build the kiln.
const colony = new Colony(config("standard", 4242, MORE));
const day = colony.dayTicks() * 60;
while (colony.tick < 5 * day && colony.continuity.startedTick === null) colony.step();
assert.notEqual(colony.continuity.startedTick, null, "v8 4242: the first drive is stored by day 5");
assert.ok(colony.events.some(event => event.type === "cold-night"), "v8 4242: the cold night came before the drive");
while (colony.tick < 16 * day && colony.industry.kiln?.status !== "commissioned") colony.step();
assert.equal(colony.industry.kiln?.status, "commissioned", "v8 4242: a kiln stands by day 16");
const save = colony.exportSave();
assert.equal(Colony.fromSave(save).exportSave(), save, "v8 4242: the colony round-trips");
console.log(`frontier-early-stall: pass (drive stored at tick ${colony.continuity.startedTick}, kiln by day ${(colony.tick / day).toFixed(1)})`);
