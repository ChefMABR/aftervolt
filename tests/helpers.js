"use strict";

// Shared test helpers (CODE_HEALTH ticket 6 `test-helpers`): a colony config builder, tick runners and
// save checks. Use them in new suites; port an old suite only when a ticket already touches it.
// Config key order matches the hand-written configs the suites used, so saved `configuration` JSON is unchanged.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset, FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

// The New Colony flags (what the title screen turns on for a new game), in their usual order.
const NEW_COLONY = Object.freeze({ stakes: true, contracts: true, bricks: true, glass: true, salvage: true, comforts: true, upkeep: true });

// A frontier config. v8 with a `preset` uses that map preset's patch and map settings; otherwise the
// patch defaults. `flags` follow the map keys, e.g. frontierConfig({ version: 8, preset: "rich", flags: NEW_COLONY }).
function frontierConfig({ version = 7, seed = 197, preset = null, size = FRONTIER_MAP_DEFAULTS.size, flags = {} } = {}) {
  const base = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: version, size, seed };
  if (!preset) return { ...base, patchSettings: FRONTIER_PATCH_DEFAULTS, ...flags };
  const map = mapgenPreset(preset, seed);
  return { ...base, patchSettings: map.patchSettings, mapSettings: map, ...flags };
}

// Ticks in one sim day.
const dayTicks = colony => colony.dayTicks() * 60;

// Step until `tick` reaches `until`; `each(colony)` runs after every step.
function runTo(colony, until, each = null) {
  while (colony.tick < until) {
    colony.step();
    if (each) each(colony);
  }
  return colony;
}

// Step until `done(colony)` or `limit` ticks; returns whether `done` was reached.
function runUntil(colony, done, limit) {
  while (colony.tick < limit && !done(colony)) colony.step();
  return done(colony);
}

// The colony's save loads back to the same save; returns the loaded colony.
function roundTrip(colony, label = "save round-trips") {
  const save = colony.exportSave();
  const loaded = Colony.fromSave(save);
  assert.equal(loaded.exportSave(), save, label);
  return loaded;
}

// A loader for a forged copy of the colony's save: assert.throws(forge(colony, save => { ... }), /reason/).
function forge(colony, change) {
  const save = JSON.parse(colony.exportSave());
  change(save);
  return () => Colony.fromSave(JSON.stringify(save));
}

module.exports = { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge };
