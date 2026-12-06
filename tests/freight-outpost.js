"use strict";

// I2 Freight ticket 5 (frontier/outpost.js): with Second camp known the crew marks a site among the far deposits, pays
// and builds it; a hand fills its depot and the crew carries the stock home; the camp saves, loads and refuses forgeries.
const assert = require("node:assert/strict");
const { OUTPOST_MIN, DEPOT_CAP } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 20 * day);
assert.equal(colony.outpostOn(), false, "no second camp before the tech");
// Teach Second camp and what it needs, in registry order as saves require.
const state = colony.researchState();
const teach = new Set([...state.known, "roads", "second-camp", "housing", "field-survey"]);
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
assert.ok(colony.outpostOn());
let hauled = 0;
let midHaul = false;
runUntil(colony, run => {
  for (const worker of run.workers) {
    if (worker.job?.purpose === "outpost-haul" && worker.job.stage === "deliver" && !midHaul) {
      midHaul = true;
      roundTrip(run, "a save mid-haul round-trips");
    }
  }
  hauled = run.events.filter(event => event.type === "stored" && event.purpose === "outpost-haul").length || hauled;
  return run.outpostLive() && midHaul && hauled > 0;
}, 32 * day);
const { outpost } = colony;
assert.ok(outpost && outpost.status === "built", `the second camp stands by day 32 (${outpost?.status})`);
assert.ok(colony.route(colony.project.entrance, outpost.entrance).length >= OUTPOST_MIN - 2, "it is out among the far deposits");
assert.ok(outpost.hands.length >= 1, "a hand lives out there");
assert.ok(midHaul && hauled > 0, "the crew carried depot stock home");
assert.ok(colony.depotTotal() <= DEPOT_CAP);
assert.ok(colony.blockedTiles().has(frontierKeyOf(outpost.tile)), "its yard blocks building like any site");
roundTrip(colony, "the second camp round-trips");
assert.throws(forge(colony, save => { save.outpost.depot.Ore = 99; }), /outpost record/, "a depot past its cap");
assert.throws(forge(colony, save => { save.outpost.depot.Ore += 1; }), /material accounting|outpost record/, "ore from nowhere");
assert.throws(forge(colony, save => { save.outpost.hands = ["Nobody"]; }), /outpost record/, "a stranger as hand");
assert.throws(forge(colony, save => { save.configuration.freight = false; }), /record/, "a second camp without freight");
console.log("freight-outpost ok: built", outpost.status, "hands", outpost.hands.join(", "), "depot", JSON.stringify(outpost.depot), "by day", (colony.tick / day).toFixed(1));

function frontierKeyOf([x, y]) { return `${x},${y}`; }
