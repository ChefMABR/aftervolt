"use strict";

// M6.5 Relay ticket 10, the gate, part 3 (part 1: relay-gate.js). v8 197 with New Colony flags and the relay on plays
// its first 20 days, is taught every tech, and plays on with nobody at the controls:
// - every stage finishes, in order (footing, power, transmitter, signal), well well before the hands-off ending;
// - a save taken mid-stage (the cell rack marked, the relay not yet powered) loads to the same state a day later;
// - nobody leaves.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip } = require("./helpers");

const TAUGHT_DAY = 20;
const LIMIT = 90;
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };

const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
const started = Date.now();
runTo(colony, TAUGHT_DAY * day);
const state = colony.researchState();
state.known = colony.researchTechs().map(row => row.id);

const seen = new Set();
const events = {};
const stages = [];
let mid = null;
let after = null;
runUntil(colony, run => {
  for (const event of run.events) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    events[event.type] = (events[event.type] ?? 0) + 1;
  }
  if (!mid && run.relayStage() === 1 && run.industry.rack) mid = { save: run.exportSave(), tick: run.tick };
  if (mid && !after && run.tick === mid.tick + day) after = run.exportSave();
  while (stages.length < run.relayStage()) stages.push(run.tick / day);
  return run.relayStage() >= 4 && after !== null;
}, LIMIT * day);
const summary = `stages ${stages.map(at => at.toFixed(1)).join(", ")}; ${colony.peopleCount()} people (${Math.round((Date.now() - started) / 1000)} s)`;
assert.equal(stages.length, 4, `every stage finishes by day ${LIMIT} (${summary})`);
assert.ok(stages.every((at, index) => index === 0 || at >= stages[index - 1]), "stages finish in order");
assert.deepEqual(colony.relayState().done.slice().sort((a, b) => a - b), colony.relayState().done, "stage ticks in order");
assert.equal(events["settler-left"] ?? 0, 0, "nobody leaves");

// The mid-stage save plays on to the same state.
assert.ok(mid && after, "a mid-stage save and the run a day past it");
const loaded = Colony.fromSave(mid.save);
assert.equal(loaded.exportSave(), mid.save, "the mid-stage save round-trips");
runTo(loaded, mid.tick + day);
assert.equal(loaded.exportSave(), after, "the loaded save plays on to the same state");
roundTrip(colony, "the ending round-trips");
console.log(`relay-gate-taught v8 197: ${summary}; mid-stage save day ${(mid.tick / day).toFixed(1)}`);
console.log("relay-gate-taught passed");
