"use strict";

// I2 Freight ticket 6 (frontier/spirit.js): with Motor works known the crew marks, pays and builds the motor depot by the
// stockpile; its still turns tar into spirit (a fluid); the depot saves, loads and refuses forgeries.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, SPIRIT_TAR, SPIRIT_CAPACITY } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 12 * day);
assert.equal(colony.motorOn(), false, "no motor depot before the tech");
// Teach Motor works and everything it needs (Wood distilling for the tar), in registry order as saves require.
const byId = new Map(RESEARCH_TECHS.map(row => [row.id, row]));
const teach = new Set(colony.researchState().known);
const add = id => { if (!teach.has(id)) { teach.add(id); byId.get(id).needs.forEach(add); } };
add("motor-works");
const state = colony.researchState();
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
assert.ok(colony.motorOn());
let midRun = false;
runUntil(colony, run => {
  if (!midRun && run.workers.some(worker => worker.job?.stage === "distil" && worker.job.work > 0)) {
    midRun = true;
    roundTrip(run, "a save mid-distil round-trips");
  }
  return run.fluidHeld("Spirit") >= 2 && midRun;
}, 30 * day);
const depot = colony.motorDepot;
assert.ok(depot?.status === "built", `the motor depot stands (${depot?.status})`);
// (Sites built later may lengthen the walk round; the site itself is marked beside the stockpile.)
assert.ok(colony.kingDistance(colony.project.entrance, depot.entrance) <= 8, "it is by the stockpile");
assert.ok(colony.fluidHeld("Spirit") >= 2 && colony.fluidHeld("Spirit") <= SPIRIT_CAPACITY, `the still made spirit (${colony.fluidHeld("Spirit")})`);
assert.equal(colony.fluids.used.spirit ?? 0, (depot.batches - depot.wood) * SPIRIT_TAR, "each tar batch took its tar (a wood batch, Wood 4)");
assert.throws(forge(colony, save => { save.motorDepot.wood += 1; }), /motor depot record|material accounting/, "a wood batch that took no wood");
assert.ok(colony.blockedTiles().has(`${depot.tile[0]},${depot.tile[1]}`), "its yard blocks building like any site");
roundTrip(colony, "the motor depot round-trips");
assert.throws(forge(colony, save => { save.fluids.made.Spirit += 1; save.fluids.held.Spirit += 1; }), /motor depot record/, "spirit from nowhere");
assert.throws(forge(colony, save => { save.motorDepot.batches += 1; }), /motor depot record/, "a batch with no tar");
assert.throws(forge(colony, save => { save.motorDepot.boards = 9; }), /motor depot record/, "a bill overpaid");
assert.throws(forge(colony, save => { save.motorDepot.stone -= 1; }), /motor depot record|material accounting/, "a built depot short of stone");
assert.throws(forge(colony, save => { save.configuration.freight = false; }), /record/, "a depot without freight");
console.log("freight-spirit ok: spirit", colony.fluidHeld("Spirit"), "batches", depot.batches, "by day", (colony.tick / day).toFixed(1));
