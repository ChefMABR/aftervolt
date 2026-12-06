"use strict";

// I2 Freight ticket 11, the gate, part 2 (part 1: freight-gate.js). v8 seed 197 with New Colony flags, every freight
// tech but the canal taught on day 12, then nobody at the controls to day 60: the second camp is lived in and the motor
// wagon brings at least WAGON_GATE loads home on spirit along the haul road (v8 197 has three far clusters worth a camp;
// the wagon also waits while the camp store is full, which on this run is from about day 25). Nobody leaves; the day 60
// save round-trips.
// (Recovery, a drained still and a closed road, is freight-recovery.js.)
const assert = require("node:assert/strict");
const { RESEARCH_TECHS } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip } = require("./helpers");

const DAYS = 60;
const WAGON_GATE = Number(process.env.WAGON_GATE ?? 3);
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
const started = Date.now();
runTo(colony, 12 * day);
const byId = new Map(RESEARCH_TECHS.map(row => [row.id, row]));
const teach = new Set(colony.researchState().known);
const add = id => { if (!teach.has(id)) { teach.add(id); byId.get(id).needs.forEach(add); } };
["roads", "cartwright", "bridges", "second-camp", "motor-works"].forEach(add);
const state = colony.researchState();
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
const left = new Set();
let first = null;
runTo(colony, DAYS * day, run => {
  for (const event of run.events) if (event.type === "settler-left") left.add(event.id);
  if (first === null && run.wagon?.loads >= 1) first = run.tick / day;
  if (process.env.WAGON_LOG && run.tick % (5 * day) === 0) console.log(run.tick / day, JSON.stringify({ outpost: run.outpost?.status, moves: run.outpost?.moves, wagon: run.wagon?.leg, wait: run.wagon?.wait, loads: run.wagon?.loads, spirit: run.fluidHeld("Spirit"), depot: run.depotTotal(), idle: run.wagon?.idle, hands: run.workers.filter(w => run.isOutpostHand(w)).length, nodes: run.nodes.filter(n => n.remaining > 0 && run.kingDistance(n.tile, run.outpost.tile) <= 8).length }));
});
const { wagon, outpost } = colony;
assert.ok(outpost && (outpost.status === "built" || outpost.moves > 0), `the second camp is lived in (${outpost?.status})`);
assert.ok(colony.carts.list.length >= 1 && colony.roads.tiles.length >= 40, "carts and roads");
assert.ok(wagon?.loads >= WAGON_GATE, `the wagon brought ${wagon?.loads} loads home (first on day ${first?.toFixed(1)})`);
assert.ok(wagon.fuelled >= 1 && colony.fluids.used.wagon === wagon.fuelled, "on spirit");
assert.equal(left.size, 0, "nobody leaves");
roundTrip(colony, "the day 60 save round-trips");
console.log("freight-gate-taught ok: wagon loads", wagon.loads, "first day", first?.toFixed(1), "outpost moves", outpost.moves,
  "carts", colony.carts.list.length, Math.round((Date.now() - started) / 1000), "s");
