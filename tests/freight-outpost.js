"use strict";

// I2 Freight ticket 5 (frontier/outpost.js): with Second camp known the crew marks a site among the far deposits, pays
// and builds it; a hand fills its depot and the crew carries the stock home; the camp saves, loads and refuses forgeries.
const assert = require("node:assert/strict");
const { OUTPOST_MIN, OUTPOST_BILL, DEPOT_CAP } = require("../frontier");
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
const older = JSON.parse(colony.exportSave());
delete older.outpost.moves;
assert.equal(Colony.fromSave(JSON.stringify(older)).outpost.moves, 0, "a save from before camps moved loads with no moves");
assert.throws(forge(colony, save => { save.configuration.freight = false; }), /record/, "a second camp without freight");
// A hand whose tools wore out fetches a kit before gathering more out there.
const worn = Colony.fromSave(colony.exportSave());
const hand = worn.workers.find(worker => worn.outpost.hands.includes(worker.name));
for (const item of Object.keys(hand.cargo)) hand.cargo[item] = 0;
hand.job = null;
const pile = worn.piles().find(entry => entry.inventory && worn.route(hand.tile, entry.entrance));
pile.inventory["Tool kits"] = (pile.inventory["Tool kits"] ?? 0) + 1;
assert.ok(worn.chooseOutpostWork(hand) && hand.job.purpose === "tool-kit", `a worn hand fetches a kit (${hand.job?.purpose})`);
// A hand who leaves is off the roll at once, so a save straight after loads.
// (The game lets someone go only between jobs with nothing but tools and food on them.)
const free = run => run.workers.find(worker => run.outpost.hands.includes(worker.name) && !worker.job && !worker.nextTile && worker.cargo.Tools === 1
  && Object.entries(worker.cargo).every(([item, count]) => ["Tools", "Berries", "Crops", "Stew"].includes(item) || count === 0));
runUntil(colony, run => Boolean(free(run)), colony.tick + 4 * day);
const leaver = free(colony);
assert.ok(leaver, "a hand between jobs");
colony.settlerLeaves(leaver, colony.workers.indexOf(leaver));
assert.ok(!colony.outpost.hands.includes(leaver.name), "the leaver is off the roll");
roundTrip(colony, "a save straight after a hand leaves round-trips");
// The camp's boards count toward the bench's target, so a paying camp is never left short.
assert.ok(colony.freightBoardsNeeded() >= OUTPOST_BILL.Boards, "the bench target includes the camp's boards");
console.log("freight-outpost ok: built", outpost.status, "hands", outpost.hands.join(", "), "depot", JSON.stringify(outpost.depot), "by day", (colony.tick / day).toFixed(1));

function frontierKeyOf([x, y]) { return `${x},${y}`; }
