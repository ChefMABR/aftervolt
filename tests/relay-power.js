"use strict";

// M6.5 Relay ticket 4 `relay-power` (frontier/relay-grid.js).
// - Stage 2 waits for the footing (stage 1) and for Line work and Storage cells.
// - Then the crew marks a cell rack beside the relay (stage 2's bill: 4 cells, 2 glass), the cell bench makes 4 more cells
//   and the crew sets relay pylons out from the grid, outside the line poles' cap, until one stands by the footing's door.
// - With the line live and the rack built, the rack charges from the generator's spare watts; full, stage 2 is done.
// - Every step round-trips through saves (cells, glass and the charge are accounted); forged saves are refused; a schema 28
//   relay save loads with no charge. The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { RELAY_STAGES, RELAY_HOOKUP, RELAY_PYLONS, RACK_CELLS, RACK_WT, BANK_CELLS, BANK_WT, MAX_LINE_POLES, POLE_TIERS } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

// Fog off: with it, v8 197's water tank search takes minutes here (STATUS), and relay-site covers the fog.
const flags = { ...NEW_COLONY, households: true, research: true, process: true, relay: true, crewPicks: false };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
const teach = (...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};
const started = Date.now();
const stamp = label => console.log(`  ${label}: day ${(colony.tick / day).toFixed(1)} (${Math.round((Date.now() - started) / 1000)} s)`);

assert.equal(POLE_TIERS.relay.reach, POLE_TIERS.pylon.reach, "a relay pylon carries wire like a pylon");
assert.equal(POLE_TIERS.relay.supply, -1, "and powers nothing below it");

// Stage 1 as in relay-site, with the water, tar and lye chains under way meanwhile (as in process-storage-cells).
teach("radio-repair");
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day), "the kitchen cooks and the workshop has power");
teach("drainage", "water-works", "leaching", "coppicing", "wood-distilling", "tar-works");
assert.ok(runUntil(colony, run => run.relayHeard(), 30 * day), "the mast hears the beacon");
teach("field-survey", "relay-survey");
assert.ok(runUntil(colony, run => run.relayStage() >= 1, colony.tick + 30 * day), "the footing is shored up");
stamp("footing");
assert.equal(colony.relayPowerOn(), false, "stage 2 waits for its techs");
assert.equal(colony.rackWanted(), false);
assert.match(colony.industryView("relay").waiting, /Power needs Line work and Storage cells/);
assert.match(colony.industryView("rack").waiting, /Needs Line work and Storage cells/);
assert.throws(forge(colony, save => { save.industry.rack = { ...save.industry.relay, kind: "rack" }; }), /industry site/, "no rack before its techs");

// A relay save from before this ticket (schema 28: no charge, no rack slot) loads with none.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 28;
  delete legacy.relay.charge;
  delete legacy.relay.held;
  delete legacy.relay.kept;
  delete legacy.relay.filled;
  delete legacy.relay.ended;
  delete legacy.industry.rack;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.relayState().charge, 0);
  assert.equal(loaded.industry.rack, null);
  roundTrip(loaded, "a schema 28 relay save loads");
}

// Stage 2's techs.
teach("storage-cells", "line-work");
assert.ok(colony.relayPowerOn(), "stage 2 is under way");
assert.ok(runUntil(colony, run => run.industry.rack, colony.tick + 2 * day), "the crew marks the cell rack");
stamp("rack marked");
const rack = colony.industry.rack;
const door = colony.industry.relay.entrance;
assert.deepEqual(rack.staged, { Cells: 0, Glass: 0 });
assert.ok(colony.kingDistance(rack.tile, door) <= 5, "the rack stands beside the relay");
assert.equal(colony.cellsTotal(), BANK_CELLS + RACK_CELLS, "the cell bench owes the rack's cells too");
assert.ok(colony.relayBillOwed("Cells") > 0 && colony.relayBillOwed("Glass") > 0, "the market and the lab keep its bill");
roundTrip(colony, "the marked rack round-trips");

// The relay line: pylons from the grid, each nearer the relay, outside the line poles' cap.
assert.ok(runUntil(colony, run => run.relayPylons().length > 0, colony.tick + 30 * day), "the crew marks a relay pylon");
stamp("first pylon");
roundTrip(colony, "a relay pylon under way round-trips (wire accounting)");
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "line-work"); }), /industry site|power record/, "no rack or relay pylon without Line work");
assert.ok(runUntil(colony, run => run.relayPowered(), colony.tick + 40 * day), "the relay line goes live");
stamp("line live");
const pylons = colony.relayPylons();
assert.ok(pylons.length <= RELAY_PYLONS && pylons.every(pole => pole.status === "commissioned"));
assert.ok(colony.kingDistance(colony.relayHookup().tile, door) <= RELAY_HOOKUP, "the last pylon stands by the footing's door");
assert.ok(colony.polesOf("line").length + colony.polesOf("pylon").length <= MAX_LINE_POLES, "the line poles keep their own cap");
assert.equal(colony.linePolesLeft(), MAX_LINE_POLES - colony.polesOf("line").length - colony.polesOf("pylon").length, "relay pylons do not count against it");
assert.match(colony.industryView("relay").waiting, /the line is live/);
roundTrip(colony, "the live line round-trips");
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "storage-cells"); }), /industry site|power record/, "no rack or relay pylon without Storage cells");

// The rack is built from cells and glass, then charges from spare watts.
assert.ok(runUntil(colony, run => run.rackLive(), colony.tick + 40 * day), "the cell rack is built");
stamp("rack built");
assert.equal(colony.industry.rack.staged.Cells, RACK_CELLS, "the bench made the rack's cells");
roundTrip(colony, "the built rack round-trips (cell and glass accounting)");
assert.ok(runUntil(colony, run => run.relayState().charge > 0, colony.tick + 10 * day), "the rack charges");
assert.ok(colony.power.reading.rackW >= 0);
roundTrip(colony, "a charging rack round-trips");
assert.throws(forge(colony, save => { save.relay.charge = RACK_WT + 1; }), /relay/, "the charge fits the rack");
assert.throws(forge(colony, save => { save.relay.done.push(save.tick); }), /relay power/, "stage 2 is done only when the rack is full");
// A nearly full rack asks only for its room, so it never feeds a charcoal the burn remainder already covers
// (the save refuses a remainder over one charcoal). The probe's fuel and burn are set by hand, so it is not saved.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.relayState().charge = RACK_WT - 5;
  if (probe.bankLive()) probe.cellBank.charge = BANK_WT;
  probe.power.burnWt = 20;
  probe.power.generator.fuel = 2;
  probe.describePower(true);
  assert.ok(probe.power.burnWt <= RACK_WT / 2, `burn remainder ${probe.power.burnWt} fits one charcoal`);
  assert.equal(probe.relayState().charge, RACK_WT, "the last 5 watt-ticks went in");
}
assert.ok(runUntil(colony, run => run.relayStage() >= 2, colony.tick + 20 * day), "the charged rack finishes stage 2");
stamp("stage 2");
assert.equal(colony.relayState().charge, RACK_WT);
assert.equal(colony.rackChargeW(4), 0, "a full rack asks for nothing");
assert.ok(colony.events.some(event => event.type === "relay-power"));
assert.match(colony.industryView("relay").waiting, /Powered/);
assert.match(colony.industryView("rack").waiting, /charged/);
roundTrip(colony, "stage 2 round-trips");
assert.throws(forge(colony, save => { save.relay.done.pop(); }), /relay power/, "a full rack finished the stage");
assert.ok(runUntil(colony, run => run.milestoneState()["relay-power"] !== undefined, colony.tick + 601), "the milestone is recorded");
assert.deepEqual(RELAY_STAGES[1].bill, { Cells: RACK_CELLS, Glass: 2 });

console.log(`relay-power ok: ${pylons.length} relay pylons, stage 2 day ${(colony.relayState().done[1] / day).toFixed(1)}`);
