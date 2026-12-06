"use strict";

// I2 Freight ticket 2 (frontier/roads.js): with Roads known the crew pays gravel for its most walked tiles and lays it;
// walking on a road is faster; roads and their traffic save and load, and forged roads are refused.
const assert = require("node:assert/strict");
const { ROAD_SPEED, ROAD_MIN_STEPS, ROAD_PAID_MAX } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 12 * day);
assert.equal(colony.roadsOn(), false, "no roads before the tech");
assert.equal(colony.roads.tiles.length + colony.roads.paid.length, 0);
assert.ok(colony.busiestTiles(1)[0].steps >= ROAD_MIN_STEPS, "the crew has worn a path by day 12");
// Teach Roads (as a lab would) and watch the first tiles go down.
colony.researchState().known.push("roads");
assert.ok(colony.roadsOn());
let sawJob = false;
runUntil(colony, run => {
  if (!sawJob && run.workers.some(worker => worker.job?.stage === "road" && worker.job.work > 0)) {
    sawJob = true;
    roundTrip(run, "a save mid-road round-trips");
  }
  return run.roads.tiles.length >= 6;
}, 18 * day);
const { roads } = colony;
assert.ok(roads.tiles.length >= 6, `six tiles laid by day 18 (${roads.tiles.length} on day ${(colony.tick / day).toFixed(1)})`);
assert.ok(sawJob, "a worker laid gravel");
assert.ok(roads.paid.length <= ROAD_PAID_MAX);
assert.equal(roads.stone + roads.grit / 2 + roads.tracks, roads.tiles.length + roads.paid.length, "every tile was paid for");
assert.ok(colony.events.some(event => event.type === "roads-begun") || colony.sequence > 64, "the camp says roads began");
// Speed: a worker standing on a road walks ROAD_SPEED times as fast.
const tile = roads.tiles[0];
assert.ok(colony.roadAt(tile));
assert.equal(colony.roadPace({ tile, nextTile: null }), ROAD_SPEED);
assert.equal(colony.roadPace({ tile: [-5, -5], nextTile: null }), 1);
// Save, load, refuse forgeries.
const loaded = roundTrip(colony, "roads round-trip");
assert.deepEqual(loaded.roads.tiles, roads.tiles);
assert.equal(loaded.trafficAt(colony.busiestTiles(1)[0].tile), colony.busiestTiles(1)[0].steps, "traffic loads");
assert.throws(forge(colony, save => { save.roads.tiles.push([0, 0], [0, 0]); }), /roads record/, "a repeated tile");
assert.throws(forge(colony, save => { save.roads.stone += 1; }), /roads record|material accounting/, "stone spent on nothing");
assert.throws(forge(colony, save => { save.roads.traffic.counts.push(1e9, 1); }), /road traffic/, "traffic off the map");
assert.throws(forge(colony, save => { save.configuration.freight = false; }), /roads record/, "roads without freight");
// A save from before the wagon (no tracks count) still loads.
if (roads.tracks === 0) {
  const legacy = JSON.parse(colony.exportSave());
  delete legacy.roads.tracks;
  assert.ok(Colony.fromSave(JSON.stringify(legacy)).roads.tiles.length === roads.tiles.length, "an old roads record loads");
}
// Grit goes first when the store has it.
const pile = colony.piles().find(entry => entry.inventory);
pile.inventory.Grit = (pile.inventory.Grit ?? 0) + 2;
assert.equal(colony.payRoad(), "Grit");
console.log("freight-roads ok", roads.tiles.length, "tiles (tracks", roads.tracks + ") laid by day", (colony.tick / day).toFixed(1));
