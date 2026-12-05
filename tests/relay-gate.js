"use strict";

// M6.5 Relay ticket 10, the gate, part 1 (part 2, two more maps: relay-gate-maps.js; part 3, taught early:
// relay-gate-taught.js). v8 seed 197 (Standard, the New Colony default), New Colony flags with the relay on, nobody at
// the controls. Progression stays grindy (chef, 2026-12-05: the hands-off ending lands by day 120, not the plan's 90).
// - The crew hears the beacon and finishes all four stages through research, trade and growth by day 120.
// - The finish screen is due; Keep playing closes it and play goes on 3 more days: the answered relay stays lit and
//   kept, and the caravan comes sooner.
// - Nobody leaves; the save round-trips at the ending and 3 days after it. New Colony (world.js) plays with the relay on.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RELAY_ENDING } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip } = require("./helpers");

const DAYS = 120;
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true };

const world = fs.readFileSync(path.join(__dirname, "..", "world.js"), "utf8");
assert.match(world, /const MORE_TO_BUILD = \{[^}]*relay: true[^}]*\}/, "New Colony plays with the relay on");

const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
const started = Date.now();
const seen = new Set();
const events = {};
const stages = [];
let heard = null;
const watch = run => {
  for (const event of run.events) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    events[event.type] = (events[event.type] ?? 0) + 1;
  }
  while (stages.length < run.relayStage()) stages.push(run.tick / day);
  if (heard === null && run.tick % 60 === 0 && run.relayHeard()) heard = run.tick / day;
};
const reached = runUntil(colony, run => { watch(run); return run.relayStage() >= 4; }, DAYS * day);
const summary = () => `beacon day ${heard?.toFixed(1)}, stages ${stages.map(at => at.toFixed(1)).join(", ")}; `
  + `${colony.peopleCount()} people, ${colony.researchState().known.length} techs (${Math.round((Date.now() - started) / 1000)} s)`;
assert.ok(reached, `v8 197: the relay answers by day ${DAYS} (${summary()})`);
assert.equal(events["settler-left"] ?? 0, 0, "nobody leaves");
assert.ok(colony.relayFinishDue(), "the finish screen is due");
assert.equal(colony.relayFinish().tick, colony.relayState().done[3]);
roundTrip(colony, "the ending round-trips");

// Keep playing: 3 more days with the relay answered.
assert.ok(colony.keepPlaying());
assert.equal(colony.relayFinishDue(), false, "the finish screen shows once");
const ended = colony.tick;
let answering = 0;
let samples = 0;
runUntil(colony, run => {
  watch(run);
  if (run.tick % 60 === 0) {
    samples++;
    if (run.relayAnswering()) {
      answering++;
      assert.equal(run.caravanEvery(), 3 - RELAY_ENDING.sooner, "the answered relay calls the caravan sooner");
    }
  }
  return false;
}, ended + 3 * day);
assert.equal(colony.relayStage(), 4);
assert.ok(answering / samples >= 0.5, `the relay stays answered after the ending (${(answering / samples * 100).toFixed(0)}% of the time)`);
assert.equal(events["settler-left"] ?? 0, 0, "nobody leaves after the ending");
roundTrip(colony, "3 days after the ending round-trips");
console.log(`relay-gate v8 197: ${summary()}; answered ${(answering / samples * 100).toFixed(0)}% of the 3 days after`);
console.log("relay-gate passed");
