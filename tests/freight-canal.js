"use strict";

// I2 Freight ticket 10 (frontier/canal.js): with Canal freight known, v8 4242 on the Rich preset plans landings by the
// motor depot and the second camp joined by a 1-tile cut, pays the bill, digs the cut, builds the barge, and the barge
// poles the depot home; it saves mid-trip, loads and refuses forgeries.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, BARGE_LOAD, CUT_MAX } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 4242, preset: "rich", flags }));
const day = dayTicks(colony);
runTo(colony, 10 * day);
assert.equal(colony.canalOn(), false, "no canal before the tech");
const byId = new Map(RESEARCH_TECHS.map(row => [row.id, row]));
const teach = new Set(colony.researchState().known);
const add = id => { if (!teach.has(id)) { teach.add(id); byId.get(id).needs.forEach(add); } };
add("canal");
add("second-camp");
const state = colony.researchState();
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
let midTrip = false;
let cutWalked = false;
runUntil(colony, run => {
  if (!midTrip && run.canal?.barge?.leg === "back" && run.canal.barge.progress > 2) {
    midTrip = true;
    roundTrip(run, "a save mid-trip round-trips");
  }
  if (!cutWalked && run.canal?.dug > 0) cutWalked = run.canal.cut.slice(0, run.canal.dug).every(tile => run.walkable(tile));
  return run.canal?.barge?.loads >= 1 && midTrip;
}, 40 * day);
const { canal } = colony;
assert.ok(canal && canal.cut.length >= 1 && canal.cut.length <= CUT_MAX, `a cut to dig (${canal?.cut.length})`);
assert.equal(canal.dug, canal.cut.length, "the cut is dug");
assert.ok(cutWalked, "the crew still walks over the cut (footbridge)");
assert.ok(canal.barge?.loads >= 1, `the barge brought a load home (${canal.barge?.leg})`);
assert.ok(colony.events.some(event => event.type === "barge-unloaded"));
roundTrip(colony, "the canal round-trips");
assert.throws(forge(colony, save => { save.canal.barge.cargo.Ore = BARGE_LOAD + 1; }), /barge record/, "an overloaded barge");
assert.throws(forge(colony, save => { save.canal.barge.cargo.Ore += 1; }), /material accounting|barge record/, "ore from nowhere");
assert.throws(forge(colony, save => { save.canal.dug = 0; }), /canal record/, "a barge on an undug cut");
assert.throws(forge(colony, save => { save.canal.felt -= 1; }), /canal record|tar goods accounting/, "felt short");
assert.throws(forge(colony, save => { save.canal.home.water = save.canal.home.landing; }), /canal record/, "a landing on dry land");
// Landings that share one water tile make no plan: a barge out or back needs a path of two tiles or more.
const oneTile = Colony.fromSave(colony.exportSave());
oneTile.waterRoute = from => ({ path: [from[0]], cut: [] });
assert.equal(oneTile.canalPlan(), null, "no canal between landings on one water tile");
// A landing is always land: a bridge deck (walkable water) is crossed, never landed on.
const decked = Colony.fromSave(colony.exportSave());
const [first] = decked.landingsNear(decked.motorDepot.entrance);
const surface = decked.surface.bind(decked);
decked.surface = (x, y) => x === first.landing[0] && y === first.landing[1] ? "water" : surface(x, y);
assert.ok(!decked.landingsNear(decked.motorDepot.entrance).some(end => end.landing[0] === first.landing[0] && end.landing[1] === first.landing[1]), "no landing on a bridge deck");
console.log("freight-canal ok: cut", canal.cut.length, "loads", canal.barge.loads, "by day", (colony.tick / day).toFixed(1));
