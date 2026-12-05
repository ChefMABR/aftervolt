"use strict";

// M6.5 Relay ticket 5 `relay-parts` (frontier/relay-parts.js).
// - Stage 3 waits for stage 2 (the charged rack) and for Signal work.
// - Then the crew marks the transmitter beside the relay (stage 3's bill); the salvage bench, glassworks, workshop and
//   bench make its radio parts, glass, instruments and fittings, and the caravan offers Signal valves, which the trade
//   goal buys. Built, the transmitter finishes stage 3.
// - Every step round-trips through saves (each item is accounted, the valves through the market); forged saves are
//   refused; a schema 29 relay save loads with no valves and no transmitter. Techs are taught directly (`teach`), and the
//   treasury is topped up once (earned, so the market's identity holds), so the test does not wait on contracts.
const assert = require("node:assert/strict");
const { RELAY_STAGES, RELAY_VALVE_OFFER, SIGNAL_VALVE_PRICE } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

// Fog off, as in relay-power (v8 197's fogged tank search is slow, STATUS).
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
const bill = RELAY_STAGES[2].bill;

assert.deepEqual(RELAY_VALVE_OFFER, { side: "sell", item: "Signal valves", quantity: bill["Signal valves"], price: SIGNAL_VALVE_PRICE });

// Stages 1 and 2 as in relay-power, taught early.
teach("radio-repair");
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day), "the kitchen cooks and the workshop has power");
teach("drainage", "water-works", "leaching", "coppicing", "wood-distilling", "tar-works");
assert.ok(runUntil(colony, run => run.relayHeard(), 30 * day), "the mast hears the beacon");
teach("field-survey", "relay-survey", "storage-cells", "line-work");
assert.ok(runUntil(colony, run => run.relayStage() >= 2, colony.tick + 70 * day), "the relay is powered");
stamp("stage 2");
assert.equal(colony.relayPartsOn(), false, "stage 3 waits for Signal work");
assert.deepEqual(colony.relayValveOffers(), [], "the caravan sells no valves yet");
assert.match(colony.industryView("relay").waiting, /Next the transmitter needs Signal work/);
assert.match(colony.industryView("transmitter").waiting, /Needs Signal work/);
assert.throws(forge(colony, save => { save.industry.transmitter = { ...save.industry.rack, kind: "transmitter", staged: Object.fromEntries(Object.keys(bill).map(item => [item, 0])) }; }), /industry site/, "no transmitter before Signal work");

// A relay save from before this ticket (schema 29: no valves in any inventory, no transmitter slot) loads with none.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 29;
  delete legacy.industry.transmitter;
  for (const inventory of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo)]) delete inventory["Signal valves"];
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.transmitter, null);
  assert.equal(loaded.stored("Signal valves"), 0);
  roundTrip(loaded, "a schema 29 relay save loads");
}

// Signal work: the crew marks the transmitter, and its bill reaches the makers.
colony.market.treasury += 60;
colony.market.earned += 60;
teach("signal-work");
assert.ok(colony.relayPartsOn(), "stage 3 is under way");
assert.deepEqual(colony.relayValveOffers(), [RELAY_VALVE_OFFER], "the caravan sells valves from now on");
assert.ok(runUntil(colony, run => run.industry.transmitter, colony.tick + 2 * day), "the crew marks the transmitter");
stamp("transmitter marked");
const site = colony.industry.transmitter;
assert.deepEqual(site.staged, Object.fromEntries(Object.keys(bill).map(item => [item, 0])));
assert.ok(colony.kingDistance(site.tile, colony.industry.relay.entrance) <= 5, "it stands beside the relay");
assert.ok(colony.relaySalvageBatches() > 0 && colony.relayTransmitterGlass() === bill.Glass, "the salvage bench and glassworks owe its parts and glass");
assert.ok(colony.labAsks().Instruments >= bill.Instruments, "the workshop owes its instruments");
assert.ok(colony.relayBillOwed("Radio parts") > 0, "the lab and the market keep its bill");
roundTrip(colony, "the marked transmitter round-trips");

// The caravan comes, sells the valves and the crew carries them in.
assert.ok(runUntil(colony, run => run.relayTradeShort().length === 0 && run.stored("Signal valves") + run.carriedItem("Signal valves") + run.industry.transmitter.staged["Signal valves"] > 0, colony.tick + 15 * day), "the crew buys Signal valves from the caravan");
stamp("valves bought");
assert.ok(colony.market.done.some(order => order.owner === "colony" && order.item === "Signal valves" && order.filled > 0), "a colony buy order for valves filled");
roundTrip(colony, "bought valves round-trip (valve accounting)");
assert.throws(forge(colony, save => { save.market.imported["Signal valves"] += 1; }), /signal valve accounting/, "every valve bought is somewhere");

// The bill fills and the crew builds the transmitter: stage 3.
for (let checked = 0; colony.relayStage() < 3 && checked < 40; checked++) {
  runUntil(colony, run => run.relayStage() >= 3, colony.tick + day);
  if (checked % 5 === 4) roundTrip(colony, `the transmitter's bill round-trips (day ${(colony.tick / day).toFixed(1)})`);
}
if (colony.relayStage() < 3) console.log("  still lacking:", colony.industry.transmitter.status, JSON.stringify(colony.industry.transmitter.staged), colony.transmitterStatus());
assert.ok(colony.relayStage() >= 3, "the transmitter is built");
stamp("stage 3");
assert.deepEqual(colony.industry.transmitter.staged, bill);
assert.ok(colony.events.some(event => event.type === "relay-parts"));
assert.match(colony.industryView("relay").waiting, /transmitter is built/);
roundTrip(colony, "stage 3 round-trips");
assert.throws(forge(colony, save => { save.relay.done.pop(); }), /relay parts/, "a built transmitter finished the stage");
assert.ok(runUntil(colony, run => run.milestoneState()["relay-parts"] !== undefined, colony.tick + 601), "the milestone is recorded");

console.log(`relay-parts ok: stage 3 day ${(colony.relayState().done[2] / day).toFixed(1)}`);
