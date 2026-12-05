"use strict";

// M6.5 Relay ticket 3 `relay-site` (frontier/relay.js).
// - With `relay: true` (and process) an old relay tower is placed once per map, 30 to 45 tiles out (or the farthest open
//   spot), on clear land outside the starting sight. Without the flag there is none and saves carry no relay block.
// - Once the radio mast stands it hears the beacon: the ground round the relay comes into sight. With Relay survey known
//   the crew marks the footing on the relay's tile, delivers its bill (bricks, boards, stone), builds it and shores it
//   up in shifts; the last shift finishes stage 1 and leaves the rubble's scrap as a cache at the loading tile.
// - Every step round-trips through saves (bricks and boards staged at the footing are accounted); forged saves are
//   refused; a schema 27 relay save loads. The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { RELAY_STAGES, RELAY_NEAR, RELAY_FAR, RELAY_FOOTING_SHIFTS, RELAY_RUBBLE, INDUSTRY } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, process: true, relay: true, crewPicks: false };
const config = extra => frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, ...extra } });
const teach = (colony, ...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};

// Without the flag (or without process, which the relay needs) there is no relay.
for (const off of [config({ relay: false }), config({ process: false })]) {
  const colony = new Colony(off);
  assert.equal(colony.relaySite(), null, "no relay without the flag");
  const save = JSON.parse(colony.exportSave());
  assert.equal(save.schemaVersion, 32);
  assert.equal(save.relay, undefined, "no relay block");
  assert.equal(save.industry.relay, null, "an empty footing slot");
  assert.throws(() => Colony.fromSave(JSON.stringify({ ...save, relay: { heard: null, done: [], charge: 0 } })), /relay/, "a relay block in a run without it is refused");
}

const colony = new Colony(config());
const day = dayTicks(colony);
const site = colony.relaySite();
const [cx, cy] = colony.map.camp;
const distance = Math.hypot(site.pad[0] + 1 - cx, site.pad[1] + 1 - cy);
assert.ok(distance >= RELAY_NEAR && distance <= RELAY_FAR, `the relay lies ${distance.toFixed(1)} tiles out`);
assert.deepEqual(new Colony(config()).relaySite(), site, "the same map places it in the same spot");
assert.deepEqual(site.tile, [site.pad[0] + 1, site.pad[1]], "the footing takes the pad's middle-north 2 x 2");
assert.equal(colony.tileKnown(site.tile), false, "it starts in the fog");
for (let x = site.pad[0]; x < site.pad[0] + 3; x++) for (let y = site.pad[1]; y < site.pad[1] + 3; y++) {
  assert.ok(colony.walkable([x, y]) && !colony.nodes.some(node => node.tile[0] === x && node.tile[1] === y), `pad tile ${x},${y} is open land`);
}
assert.match(colony.industryView("relay").waiting, /radio mast would hear/);
// The footing cuts the camp off from nothing it reaches now: not its own door (v8 Islands 19) nor a wood patch and a
// cache (v8 Islands 8), whose first open spots did.
for (const seed of [19, 8]) {
  const islands = new Colony(frontierConfig({ version: 8, seed, preset: "islands", flags }));
  const spot = islands.relaySite();
  assert.notEqual(islands.route(islands.map.camp, spot.entrance, [spot.tile, 2, 2, 0], false), null, `islands ${seed}: the footing does not cut off its own door`);
  assert.equal(islands.relayReach([spot.tile, 2, 2, 0]).size, islands.relayReach().size - 4, `islands ${seed}: the footing cuts off no ground`);
}
// A worker crossing the pad holds the footing off until they step clear (v8 Standard 6's clay route crosses it).
{
  const crossing = new Colony(frontierConfig({ version: 8, seed: 6, preset: "standard", flags }));
  const spot = crossing.relaySite();
  const [worker] = crossing.workers;
  worker.tile = [...spot.tile];
  assert.equal(crossing.relayFootingSite(), null, "not while someone stands on it");
  worker.tile = [...spot.entrance];
  assert.notEqual(crossing.relayFootingSite(), null, "free once they step off");
}

// A relay save from before this ticket (schema 27: no block, no footing slot) loads as nothing heard.
colony.step();
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 27;
  delete legacy.relay;
  delete legacy.industry.relay;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.deepEqual(loaded.relayState(), { heard: null, done: [], charge: 0, held: 0, kept: null, filled: 0, ended: null });
  assert.equal(loaded.industry.relay, null);
  roundTrip(loaded, "a schema 27 relay save loads");
}

// The mast hears the beacon; the ground round the relay comes into sight.
teach(colony, "radio-repair");
assert.ok(runUntil(colony, run => run.mastLive(), 30 * day), "the crew raises the mast");
assert.ok(runUntil(colony, run => run.relayHeard(), colony.tick + 61), "the mast hears the beacon at once");
assert.equal(colony.relayState().heard % 60, 0);
assert.ok(colony.tileKnown(site.tile) && colony.tileKnown(site.entrance), "the relay is in sight");
assert.ok(colony.events.some(event => event.type === "relay-heard"));
assert.match(colony.messages.map(entry => entry.message).join("\n"), /picked up a beacon/);
assert.equal(colony.relayWanted(), false, "no footing before Relay survey");
assert.match(colony.industryView("relay").waiting, /Needs Relay survey/);
roundTrip(colony, "the beacon heard round-trips");
assert.throws(forge(colony, save => { save.relay.heard += 1; }), /relay/, "the beacon is heard on a 60-tick check");
assert.throws(forge(colony, save => { save.relay.done = [save.tick]; }), /industry site|relay/, "no stage done without the footing");
assert.ok(runUntil(colony, run => run.milestoneState()["relay-heard"] !== undefined, colony.tick + 601), "the milestone is recorded");
assert.ok(colony.milestoneList().some(row => row.id === "relay-footing"), "relay runs list the relay's milestones");

// Relay survey: the crew marks the footing on the relay's own tile and delivers its bill.
teach(colony, "field-survey", "relay-survey");
assert.ok(runUntil(colony, run => run.industry.relay, colony.tick + 2 * day), "the crew marks the footing");
const footing = colony.industry.relay;
assert.deepEqual(footing.tile, site.tile);
assert.deepEqual(footing.entrance, site.entrance);
assert.deepEqual(INDUSTRY.relay.cost, RELAY_STAGES[0].bill);
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "relay-survey"); }), /industry site/, "no footing without Relay survey");
assert.throws(forge(colony, save => { save.relay.heard = null; }), /industry site/, "no footing before the beacon is heard");
assert.throws(forge(colony, save => { save.industry.relay.tile = [save.industry.relay.tile[0] - 1, save.industry.relay.tile[1]]; }), /industry/, "the footing stands only on the relay");
assert.ok(runUntil(colony, run => run.industry.relay.staged.Bricks > 0 || run.industry.relay.staged.Boards > 0, colony.tick + 12 * day), "bricks or boards are staged");
roundTrip(colony, "the staged bill round-trips (brick and board accounting)");
assert.ok(runUntil(colony, run => run.industry.relay.status === "commissioned", colony.tick + 14 * day), "the footing is built");
roundTrip(colony, "the built footing round-trips");

// Shifts of shoring; the last one finishes stage 1 and leaves the rubble's scrap at the loading tile.
assert.ok(runUntil(colony, run => run.industryOperator("relay"), colony.tick + 6 * day), "someone shores the footing");
assert.match(colony.industryView("relay").waiting, /shoring the footing: shift \d of 8/);
roundTrip(colony, "a shift under way round-trips");
assert.ok(runUntil(colony, run => run.relayStage() > 0, colony.tick + 14 * day), "the footing is shored up");
assert.equal(footing.batches, RELAY_FOOTING_SHIFTS);
assert.equal(colony.industryBatchTarget("relay"), RELAY_FOOTING_SHIFTS, "no shift after the last");
const rubble = colony.nodes.find(node => node.id === RELAY_RUBBLE);
assert.deepEqual(rubble.tile, footing.entrance);
assert.equal(rubble.item, "Scrap");
assert.equal(rubble.capacity, RELAY_STAGES[0].scrap);
assert.ok(colony.events.some(event => event.type === "relay-footing"));
assert.match(colony.industryView("relay").waiting, /shored up/);
roundTrip(colony, "stage 1 round-trips");
assert.throws(forge(colony, save => { save.nodes = save.nodes.filter(node => node.id !== RELAY_RUBBLE); }), /relay rubble/, "the rubble is kept");
assert.throws(forge(colony, save => { save.relay.done = []; }), /industry site/, "the last shift finished the stage");
assert.throws(forge(colony, save => { save.industry.relay.batches = RELAY_FOOTING_SHIFTS - 1; }), /industry site/, "the stage is done only after every shift");
assert.ok(runUntil(colony, run => run.milestoneState()["relay-footing"] !== undefined, colony.tick + 601), "the footing milestone is recorded");

console.log(`relay-site ok: relay at ${site.tile.join(",")} (${distance.toFixed(1)} tiles), heard day ${(colony.relayState().heard / day).toFixed(1)}, footing done day ${(colony.relayState().done[0] / day).toFixed(1)}`);
