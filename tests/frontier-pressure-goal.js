"use strict";

// Pressure ticket 3: the "Relieve resource pressure" goal and the spare-kit floors. A met growth
// target raises the number of spare kits the crew keeps, the pressure goal opens while kits are
// owed and the wood and ore in reach can make them, and when the deposits in reach run dry the
// crew waits with "needs new land" instead of plain routine upkeep.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };
const dry = "No reachable wood or ore for kits. The crew needs new land.";
// Planted stands (forestry) keep the kits supplied longer, so the deposits run dry later than
// before (the crew waits on new land from about tick 93,800).
const end = 97000;

const colony = new Colony(configuration);
colony.enableIdleTrace();
const day = colony.dayTicks() * 60;
let driveTick = null;
let firstLevel = null;
let openSave = null;
let oreAtDrive = null;
let drySeen = false;
let lowestEnergy = Infinity;
let floorPressure = false;
const oreLeft = () => colony.nodes.reduce((sum, node) => sum + (node.item === "Ore" ? node.remaining : 0), 0);
while (colony.tick < end) {
  colony.step();
  if (driveTick === null && colony.continuity.startedTick !== null) {
    driveTick = colony.tick;
    oreAtDrive = oreLeft();
  }
  // No floor before growth, and none before the drive.
  if (!colony.continuity.growthLevel) assert.equal(colony.spareKitFloor(), 0);
  if (firstLevel === null && colony.continuity.growthLevel) firstLevel = colony.tick;
  if (colony.tick % 10) continue;
  for (const pile of colony.piles()) assert.ok(colony.stockpileFree(pile.id) >= 0, `pile ${pile.id} over capacity at ${colony.tick}`);
  for (const worker of colony.workers) lowestEnergy = Math.min(lowestEnergy, worker.energy);
  const decision = colony.continuity.decision;
  if (colony.continuity.active?.kind === "pressure" && colony.spareKitFloor() > 0) floorPressure = true;
  if (!openSave && colony.continuity.active?.kind === "pressure" && colony.tick > (firstLevel ?? Infinity)) openSave = colony.exportSave();
  // Since districts (space ticket 3), a dry crew stages a waystation kit and then waits on the operator.
  if (decision?.chosen === "wait" && (decision.why === dry || colony.spaceNeeded())
    && colony.workers.some(worker => !worker.job && colony.waitStatus(worker).reason === "resource-pressure")) drySeen = true;
}
assert.ok(driveTick !== null, "drive never stored");
assert.ok(firstLevel !== null && firstLevel > driveTick, `growth level first raised at ${firstLevel}`);
assert.ok(lowestEnergy > 0, `a worker ran out of energy (${lowestEnergy})`);

// The goal history: pressure goals open after the drive, and a closed one rests a sim day.
const history = colony.continuity.history;
const pressure = history.filter(goal => goal.kind === "pressure");
assert.ok(pressure.length >= 1, `only ${pressure.length} pressure goals: ${history.map(goal => goal.kind).join(", ")}`);
for (const [index, goal] of pressure.entries()) {
  assert.ok(goal.startedTick >= driveTick);
  const previous = pressure[index - 1];
  if (previous) assert.ok(goal.startedTick >= previous.finishedTick + day, `pressure reopened at ${goal.startedTick}, ${goal.startedTick - previous.finishedTick} ticks after closing`);
}
// Since kits are made at the slower powered workshop, the first pressure goal can stay open into
// the growth floor, so this checks for a pressure goal open while the floor is owed.
assert.ok(floorPressure, "no pressure goal was open while the spare floor was owed");
assert.ok(oreLeft() < oreAtDrive - 6, `ore barely drawn after the drive: ${oreAtDrive} -> ${oreLeft()}`);
assert.ok(drySeen, "the crew never reported that the deposits in reach ran dry");

// Post-drive time on plain routine upkeep stays under the pass mark (main: about 81%).
const after = colony.continuity.startedTick;
const shares = {};
for (const interval of colony.idleReport()) {
  if (interval.startTick < after || interval.reason !== "routine-upkeep") continue;
  shares[interval.worker] = (shares[interval.worker] ?? 0) + interval.duration;
}
for (const worker of colony.workers) {
  const share = (shares[worker.name] ?? 0) / (end - after);
  assert.ok(share < 0.4, `${worker.name} on routine upkeep ${Math.round(share * 100)}% after the drive`);
}
console.log(`Pressure goal: drive at ${driveTick}, growth at ${firstLevel}, ${pressure.length} pressure goals, `
  + `ore ${oreAtDrive} -> ${oreLeft()}, routine upkeep ${colony.workers.map(worker =>
    `${worker.name} ${Math.round(100 * (shares[worker.name] ?? 0) / (end - after))}%`).join(", ")}.`);

// A save taken while a pressure goal is open reloads and replays to the same state.
assert.ok(openSave, "never saved with a pressure goal open");
const replayA = Colony.fromSave(openSave);
assert.equal(replayA.exportSave(), openSave);
const replayB = Colony.fromSave(openSave);
for (let tick = 0; tick < 10000; tick++) {
  replayA.step();
  replayB.step();
}
assert.equal(replayA.exportSave(), replayB.exportSave());
assert.equal(Colony.fromSave(replayA.exportSave()).exportSave(), replayA.exportSave());

// Forged growth: an unknown level, or a level before the drive, is rejected.
const forged = JSON.parse(openSave);
forged.continuity.growthLevel = 3;
assert.throws(() => Colony.fromSave(JSON.stringify(forged)), /continuous colony/);
const early = new Colony(configuration);
for (let tick = 0; tick < 2000; tick++) early.step();
const earlySave = JSON.parse(early.exportSave());
earlySave.continuity.growthLevel = 1;
assert.throws(() => Colony.fromSave(JSON.stringify(earlySave)), /continuous colony/);

// The floor never asks for more kits than free stockpile room allows.
const full = Colony.fromSave(openSave);
full.continuity.growthLevel = 2;
const free = full.piles().reduce((sum, pile) => sum + (pile.inventory ? full.stockpileFree(pile.id) : 0), 0);
assert.ok(full.spareKitFloor() <= full.stored("Tool kits") + Math.max(0, free - 4));
assert.ok(full.spareKitFloor() <= full.workers.length);

// Dry: with every wood and ore deposit emptied, spares are not owed and the decision says so.
const empty = Colony.fromSave(openSave);
for (const node of empty.nodes) if (["Wood", "Ore"].includes(node.item)) node.remaining = 0;
empty.continuity.growthLevel = 2;
assert.equal(empty.kitDemand(), empty.kitShortfall());
assert.ok(empty.kitDemand(true) >= empty.kitDemand());
// A worker eating mid-job never eats food their delivery is carrying for someone else.
const hungry = Colony.fromSave(openSave);
const courier = hungry.workers[0];
for (const food of ["Crops", "Berries", "Rations"]) courier.cargo[food] = 0;
courier.cargo.Crops = 2;
courier.job = { stage: "deliver", purpose: "farm-stock", item: "Crops", count: 2, work: 0 };
assert.equal(hungry.eatCarried(courier), false);
courier.cargo.Berries = 1;
assert.equal(hungry.eatCarried(courier), true);
assert.equal(courier.cargo.Crops, 2);
assert.equal(courier.cargo.Berries, 0);

// Saves from before this ticket counted wear up to 6. They still load, capped at today's limit.
const legacy = JSON.parse(openSave);
legacy.workers[0].toolWear = 6;
const loaded = Colony.fromSave(JSON.stringify(legacy));
assert.equal(loaded.workers[0].toolWear, 3);
legacy.workers[0].toolWear = 7;
assert.throws(() => Colony.fromSave(JSON.stringify(legacy)), /worker or carry capacity/);

console.log("Pressure goal passed: growth floors, one pressure goal per day, ore drawn, dry hand-off, upkeep under 40%, "
  + "save replay, forged growth rejected, delivery food kept, and legacy wear capped.");
