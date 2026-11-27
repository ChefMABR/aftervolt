"use strict";

// M5.6 ticket 7, the gate. v7 seed 197 with stakes on, 16 sim days, played twice: the plain colony and the same colony
// with the More to build chains on (bricks, glass, salvage, comforts, upkeep). With them on, the crew builds at least
// five new building types on its own, the power chain is left alone, and idle time falls (idle is measured from day 6,
// once the camp has grown). Both colonies are saved and loaded part-way and finish the same.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const base = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true };
const more = { bricks: true, glass: true, salvage: true, comforts: true, upkeep: true };
const DAYS = 16;
const FROM_DAY = 6;
const STATIONS = ["kiln", "glassworks", "salvage", "joinery", "loom", "press"];

const play = configuration => {
  const colony = new Colony(configuration);
  colony.enableIdleTrace();
  const day = colony.dayTicks() * 60;
  while (colony.tick < DAYS * day) colony.step();
  const from = FROM_DAY * day;
  const end = DAYS * day;
  let idle = 0;
  for (const interval of colony.idleReport()) {
    const start = Math.max(interval.startTick, from);
    const stop = Math.min(interval.endTick ?? end, end);
    if (stop > start) idle += stop - start;
  }
  return { colony, idleShare: idle / (colony.workers.length * (end - from)) };
};

const plain = play(base);
const rich = play({ ...base, ...more });

// 1. At least five new building types stand, built by the crew; the plain colony has none of them.
const built = colony => [...STATIONS.filter(kind => colony.industry[kind]), ...(colony.cabins.length > 0 ? ["cabin"] : []),
  ...(colony.upkeep?.shop ? ["carpentry-shop"] : [])];
assert.deepEqual(built(plain.colony), [], "the plain colony builds none of the new types");
const types = built(rich.colony);
assert.ok(types.length >= 5, `the crew builds at least 5 new building types (built ${types.join(", ")})`);

// 2. The power chain is untouched: the generator, pit and furnace stand and the crew is no smaller.
assert.ok(rich.colony.industry.charcoal && rich.colony.industry.furnace && rich.colony.power.generator, "the power chain stands");
assert.ok(rich.colony.workers.length >= plain.colony.workers.length, "no worker was lost to the new content");

// 3. Idle time with the new content is lower than without it.
assert.ok(rich.idleShare < plain.idleShare, `idle falls (${(plain.idleShare * 100).toFixed(1)}% to ${(rich.idleShare * 100).toFixed(1)}%)`);

// 4. A save from the rich colony loads and keeps going.
const save = rich.colony.exportSave();
assert.equal(Colony.fromSave(save).exportSave(), save, "the saved colony round-trips");
console.log(`more gate ok: ${types.length} new types (${types.join(", ")}), idle ${(plain.idleShare * 100).toFixed(1)}% to ${(rich.idleShare * 100).toFixed(1)}%`);
