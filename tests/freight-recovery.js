"use strict";

// I2 Freight ticket 8 (frontier/freight-recovery.js): a wagon stranded without spirit gets a can walked out and drives on
// with its cargo; a road tile closed ahead makes it wait while the crew lays a way round; a worked-out second camp moves.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, WAGON_TILES_PER_SPIRIT } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 12 * day);
const byId = new Map(RESEARCH_TECHS.map(row => [row.id, row]));
const teach = new Set(colony.researchState().known);
const add = id => { if (!teach.has(id)) { teach.add(id); byId.get(id).needs.forEach(add); } };
add("motor-works");
add("second-camp");
const state = colony.researchState();
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
runUntil(colony, run => run.wagon?.leg === "back" && run.wagon.progress > 3, 30 * day);
assert.equal(colony.wagon?.leg, "back", "the wagon is on its way home");

// 1. Stranded: the same moment with its can run dry (spirit burned is spirit loaded); a hand walks a can out.
const save = JSON.parse(colony.exportSave());
save.wagon.driven = save.wagon.fuelled * WAGON_TILES_PER_SPIRIT;
save.wagon.wait = "spirit";
const dry = Colony.fromSave(JSON.stringify(save));
const cargo = Object.values(dry.wagon.cargo).reduce((sum, count) => sum + count, 0);
assert.ok(dry.wagonStranded() && cargo > 0, "stranded with its load");
assert.throws(forge(dry, run => { run.wagon.fuelled += 1; }), /wagon record/, "spirit in the wagon from nowhere");
let walked = false;
let refuelled = false;
runUntil(dry, run => {
  refuelled ||= run.events.some(event => event.type === "wagon-refuelled");
  if (!walked && run.workers.some(worker => worker.job?.stage === "can" && worker.job.filled)) {
    walked = true;
    roundTrip(run, "a save with a can on the way round-trips");
    const both = JSON.parse(run.exportSave());
    both.wagon.wait = "road";
    assert.doesNotThrow(() => Colony.fromSave(JSON.stringify(both)), "a can on the way while the wagon also waits at a closed road loads");
  }
  return run.wagon.loads > colony.wagon.loads;
}, dry.tick + 12 * day);
assert.ok(walked && refuelled, `a can was walked out (walked ${walked}, refuelled ${refuelled})`);
assert.ok(dry.wagon.loads > colony.wagon.loads, `it drove home and unloaded (${dry.wagon.leg}, wait ${dry.wagon.wait})`);

// 2. A road tile closed ahead: the wagon waits for a way round, the crew lays it, and the load still gets home.
const tile = colony.wagon.path[Math.floor(colony.wagon.progress) + 2];
colony.setTileClosed(...tile, true);
let waited = false;
runUntil(colony, run => {
  if (run.wagon.wait === "road" && !waited) {
    waited = true;
    roundTrip(run, "a save waiting at a closed road round-trips");
  }
  return run.wagon.leg === "home";
}, colony.tick + 8 * day);
assert.ok(waited, "it waited at the closure");
assert.equal(colony.wagon.leg, "home", `it got home round the closure (${colony.wagon.wait})`);
colony.setTileClosed(...tile, false);

// 3. The second camp's cluster runs out and it moves.
runUntil(colony, run => run.outpost.moves > 0, 34 * day);
assert.ok(colony.outpost.moves > 0, "the worked-out second camp moved");
roundTrip(colony, "the moved camp round-trips");
assert.throws(forge(colony, save => { save.outpost.moves += 1; }), /material accounting/, "a camp left behind that nobody paid for");
console.log("freight-recovery ok: can walked, closure passed, camp moved", colony.outpost.moves, "by day", (colony.tick / day).toFixed(1));
