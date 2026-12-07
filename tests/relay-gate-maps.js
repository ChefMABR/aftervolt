"use strict";

// M6.5 Relay ticket 10, the gate, part 2 (part 1: relay-gate.js). v8 4242 (Standard) and v7 197, New Colony flags with
// the relay on, 90 sim days, nobody at the controls. Neither map is held to the ending; the stage each reaches is
// recorded (v7 197 spends its stone by about day 20 and v8 4242 its ore by about day 80: the crew buys the relay's
// stone and ore from the caravan, frontier/relay-parts.js `relayTradeShort`).
// On each map: the beacon is heard and the footing shored up; nobody leaves; the day 90 save round-trips.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip } = require("./helpers");

const DAYS = 90;
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };

for (const [version, seed] of [[8, 4242], [7, 197]]) {
  const label = `v${version} ${seed}`;
  const started = Date.now();
  const colony = new Colony(frontierConfig({ version, seed, preset: version === 8 ? "standard" : null, flags }));
  const day = dayTicks(colony);
  const seen = new Set();
  const events = {};
  const stages = [];
  let heard = null;
  runTo(colony, DAYS * day, run => {
    for (const event of run.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      events[event.type] = (events[event.type] ?? 0) + 1;
    }
    if (run.tick % 60 !== 0) return;
    if (heard === null && run.relayHeard()) heard = run.tick / day;
    while (stages.length < run.relayStage()) stages.push(run.tick / day);
  });
  const summary = `beacon day ${heard?.toFixed(1)}, stages ${stages.map(at => at.toFixed(1)).join(", ") || "none"}; `
    + `${colony.peopleCount()} people, ${colony.researchState().known.length} techs (${Math.round((Date.now() - started) / 1000)} s)`;
  assert.ok(heard !== null && stages.length >= 1, `${label}: the beacon is heard and the footing shored up (${summary})`);
  assert.equal(events["settler-left"] ?? 0, 0, `${label}: nobody leaves`);
  roundTrip(colony, `${label}: day ${DAYS} round-trips`);
  console.log(`relay-gate-maps ${label}: ${summary}`);
}
console.log("relay-gate-maps passed");
