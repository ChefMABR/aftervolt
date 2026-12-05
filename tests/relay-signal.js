"use strict";

// M6.5 Relay ticket 6 `relay-signal` (frontier/relay-signal.js).
// - Stage 4 waits for stage 3 (the transmitter) and a camp of 8 or more people.
// - Then the relay draws its watts from the grid (lit) and keepers walk out for shifts at the transmitter (kept); every
//   tick lit and kept holds, and 3 days held finish stage 4. A dark or unkept relay pauses and keeps what it held.
// - Every step round-trips through saves; forged holds and shifts are refused; a schema 30 relay save loads with nothing
//   held and no keeper yet. Stages 1 to 3 run as in relay-parts (techs taught, the treasury topped up once).
const assert = require("node:assert/strict");
const { RELAY_STAGES, RELAY_SIGNAL } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, process: true, relay: true, crewPicks: false };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
const teach = (...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};
const started = Date.now();
const stamp = label => console.log(`  ${label}: day ${(colony.tick / day).toFixed(1)}, ${colony.peopleCount()} people (${Math.round((Date.now() - started) / 1000)} s)`);

assert.equal(RELAY_SIGNAL, RELAY_STAGES[3]);
assert.deepEqual([RELAY_SIGNAL.people, RELAY_SIGNAL.watts, RELAY_SIGNAL.hold], [8, 30, 3]);

// Stages 1 to 3, taught early.
teach("radio-repair");
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day));
teach("drainage", "water-works", "leaching", "coppicing", "wood-distilling", "tar-works");
assert.ok(runUntil(colony, run => run.relayHeard(), 30 * day));
teach("field-survey", "relay-survey", "storage-cells", "line-work", "signal-work");
colony.market.treasury += 60;
colony.market.earned += 60;
assert.ok(runUntil(colony, run => run.relayStage() >= 3, colony.tick + 80 * day), "the transmitter is built");
stamp("stage 3");
assert.match(colony.industryView("relay").waiting, /Signal: /);

// A relay save from before this ticket (schema 30: no hold, no keeper) loads with nothing held.
{
  const legacy = JSON.parse(colony.exportSave());
  assert.equal(legacy.schemaVersion, 31);
  legacy.schemaVersion = 30;
  assert.equal(legacy.industry.transmitter.batches, 0);
  delete legacy.relay.held;
  delete legacy.relay.kept;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.relayState().held, 0);
  assert.equal(loaded.relayState().kept, null);
  roundTrip(loaded, "a schema 30 relay save loads");
}

// A small camp keeps nothing: no draw, no keeper.
if (colony.peopleCount() < RELAY_SIGNAL.people) {
  assert.equal(colony.relaySignalOn(), false, "keepers need 8 people");
  assert.equal(colony.relayDrawW(), 0);
  assert.equal(colony.keeperBatchTarget(), 0);
  assert.match(colony.relaySignalStatus(), /camp of 8 people/);
  assert.ok(runUntil(colony, run => run.peopleCount() >= RELAY_SIGNAL.people, colony.tick + 40 * day), "the camp grows to 8");
  assert.equal(colony.relayState().held, 0, "nothing held while the camp was small");
  stamp("8 people");
}

// The relay draws its watts and the first keeper walks out.
assert.ok(colony.relaySignalOn(), "stage 4 is under way");
assert.ok(runUntil(colony, run => run.relayLit(), colony.tick + day), "the relay is lit");
assert.equal(colony.power.reading.relayW, RELAY_SIGNAL.watts);
assert.equal(colony.power.reading.loadsW.relay, RELAY_SIGNAL.watts);
assert.ok(runUntil(colony, run => run.relayKeeper() !== null, colony.tick + 2 * day), "a keeper takes a shift");
stamp("first keeper");
roundTrip(colony, "a keeper on shift round-trips");
assert.ok(runUntil(colony, run => run.relayState().kept !== null, colony.tick + day), "the first shift ends");
assert.equal(colony.industry.transmitter.batches, 1);
assert.ok(colony.relayKept() && colony.relayState().held > 0, "lit and kept, the relay holds");
roundTrip(colony, "a kept relay round-trips");
assert.throws(forge(colony, save => { save.relay.kept = null; }), /relay signal/, "a finished shift kept the relay");
assert.throws(forge(colony, save => { save.relay.held = save.tick; }), /relay signal/, "the hold fits the time since stage 3");
assert.throws(forge(colony, save => { save.relay.done.push(save.tick); }), /relay signal/, "stage 4 needs the full hold");

// Dark, the relay pauses and keeps what it held.
{
  const dark = Colony.fromSave(colony.exportSave());
  dark.relayDrawW = () => 0;
  const held = dark.relayState().held;
  runTo(dark, dark.tick + 600);
  assert.equal(dark.relayLit(), false);
  assert.equal(dark.relayState().held, held, "a dark relay pauses");
}

// Keepers come back each quarter day until the relay has held 3 days.
let unkept = 0;
let checked = 0;
while (colony.relayStage() < 4 && checked++ < 20) {
  runUntil(colony, run => {
    if (run.relaySignalOn() && !run.relayKept()) unkept++;
    return run.relayStage() >= 4;
  }, colony.tick + day / 2);
  if (checked % 3 === 0) roundTrip(colony, `the hold round-trips (day ${(colony.tick / day).toFixed(1)}, ${colony.relayHeldDays().toFixed(2)} days held)`);
}
stamp("stage 4");
console.log(`  shifts ${colony.industry.transmitter.batches}, unkept ${(unkept / day).toFixed(2)} days`);
assert.equal(colony.relayStage(), 4, "the relay holds its signal for 3 days");
assert.equal(colony.relayState().held, colony.relayHoldTicks());
assert.ok(colony.industry.transmitter.batches >= 8, "keepers came back each quarter day");
assert.ok(colony.events.some(event => event.type === "relay-signal"));
assert.match(colony.industryView("relay").waiting, /held its signal/);
assert.equal(colony.relayDrawW(), 0, "the draw stops once stage 4 is done (ticket 8 keeps it lit)");
roundTrip(colony, "stage 4 round-trips");
assert.throws(forge(colony, save => { save.relay.done.pop(); }), /relay signal/, "a full hold finished the stage");
assert.ok(runUntil(colony, run => run.milestoneState()["relay-signal"] !== undefined, colony.tick + 601), "the milestone is recorded");

console.log(`relay-signal ok: stage 4 day ${(colony.relayState().done[3] / day).toFixed(1)}`);
