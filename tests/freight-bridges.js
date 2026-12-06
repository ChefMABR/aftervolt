"use strict";

// I2 Freight ticket 4 (frontier/bridges.js): with Bridges known the crew picks a river crossing near where it walks,
// pays the timber, builds it, and walks across; a closed bridge tile sends everyone round; bridges save and load.
const assert = require("node:assert/strict");
const { BRIDGE_GAIN } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 20 * day);
assert.equal(colony.bridgesOn(), false, "no bridges before the tech");
// Teach Roads, Coppicing and Bridges (as the lab would), kept in registry order as saves require.
const state = colony.researchState();
const teach = new Set([...state.known, "roads", "coppicing", "bridges"]);
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
const site = colony.bridgeSite();
assert.ok(site, "v8 197 has a crossing worth a bridge by day 20");
const round = colony.route(site.from, site.to).length;
assert.ok(round - site.tiles.length - 1 >= BRIDGE_GAIN, `the walk round is ${round} tiles`);
let mid = false;
runUntil(colony, run => {
  if (!mid && run.workers.some(worker => worker.job?.stage === "bridge" && worker.job.work > 0)) {
    mid = true;
    roundTrip(run, "a save while a bridge is built round-trips");
  }
  return run.bridges.list.some(bridge => bridge.status === "built");
}, 32 * day);
const bridge = colony.bridges.list.find(entry => entry.status === "built");
assert.ok(bridge, `a bridge stands by day 32 (day ${(colony.tick / day).toFixed(1)})`);
assert.ok(mid, "a worker built it");
assert.ok(colony.walkable(bridge.tiles[0]), "its tiles are walkable");
const across = colony.route(bridge.from, bridge.to, undefined, false);
assert.equal(across.length, bridge.tiles.length + 1, "the crew walks straight across");
assert.ok(!colony.roadCandidate() || !colony.bridgeAt(colony.roadCandidate()), "no road paves a bridge");
assert.ok(bridge.tiles.every(tile => colony.poleSpot(tile, []) === null), "no power pole stands on a bridge");
roundTrip(colony, "bridges round-trip");
// Close a bridge tile: everyone goes round again; open it: back across.
colony.setTileClosed(...bridge.tiles[0], true);
assert.ok(colony.route(bridge.from, bridge.to).length > across.length, "a closed bridge sends the crew round");
colony.setTileClosed(...bridge.tiles[0], false);
assert.equal(colony.route(bridge.from, bridge.to).length, across.length);
// Forgeries.
assert.throws(forge(colony, save => { save.bridges.boards += 1; }), /bridges record/, "boards that match no span");
assert.throws(forge(colony, save => { save.bridges.list[0].tiles[0] = [...save.bridges.list[0].from]; }), /bridges record/, "a span on land");
assert.throws(forge(colony, save => { save.configuration.freight = false; }), /record/, "bridges without freight");
console.log("freight-bridges ok", bridge.tiles.length, "tile bridge built by day", (colony.tick / day).toFixed(1), "saves a walk of", round);
