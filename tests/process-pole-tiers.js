"use strict";

// I1 Process ticket 6 `pole-tiers` (frontier/pole-tiers.js, POLE_TIERS in constants).
// - Two poles link when either one's wire reaches the other: a camp stake 7, a line pole 12, a pylon 24. A pylon has
//   no square, so it powers nothing and never roots on the generator.
// - With Line work, when no camp stake can power the shore pump (none left here), the crew builds a line pole over it;
//   the pole's bill owes insulated wire, the tar tank dips it, and the pump runs again. Every coil is counted.
// - Too far for one line pole, the crew plans a pylon toward the pump first.
// - Saves: line poles and pylons need Line work in a process research run, and have their own cap.
// The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { POLE_TIERS, MAX_LINE_POLES } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, process: true, crewPicks: false };
const teach = (colony, ...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};
const WIRE = "Insulated wire";

const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);

// Links and squares.
{
  const at = (tier, x) => ({ tier, tile: [x, 0] });
  assert.equal(colony.polesLink(at("short", 0), at("short", 7)), true);
  assert.equal(colony.polesLink(at("short", 0), at("short", 8)), false);
  assert.equal(colony.polesLink(at("short", 0), at("line", 12)), true, "a line pole's wire reaches a stake 12 away");
  assert.equal(colony.polesLink(at("line", 0), at("line", 13)), false);
  assert.equal(colony.polesLink(at("short", 0), at("pylon", 24)), true);
  assert.equal(colony.polesLink(at("pylon", 0), at("pylon", 25)), false);
  assert.equal(colony.poleCovers(at("line", 0), [2, 2]), true);
  assert.equal(colony.poleCovers(at("pylon", 0), [0, 0]), false, "a pylon powers nothing below it");
}

assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day), "the kitchen cooks and the workshop has power");
teach(colony, "drainage", "water-works", "coppicing", "wood-distilling", "tar-works");
assert.ok(runUntil(colony, run => run.pumpPowered() && run.retortLive() && run.tarTankLive() && run.fluidHeld("Tar") >= 2, colony.tick + 8 * day),
  "the pump runs on a camp stake and the retort fills the tar tank");
assert.equal(colony.lineWorkOn(), false, "no line poles before Line work");
assert.equal(colony.wireOwed(), 0, "and no wire owed");
assert.throws(forge(colony, save => { save.power.poles[0].tier = "line"; }), /power record/, "no line pole without Line work");

// Move the pump's stake off it and leave no stake to replace it: the crew turns to a line pole.
const stake = colony.power.poles.find(pole => colony.pumpFootprint().some(tile => colony.poleCovers(pole, tile)));
const others = colony.livePoles().filter(pole => pole !== stake);
assert.ok(stake && others.length, "a stake powers the pump and another links the grid");
assert.ok(runUntil(colony, run => !run.workers.some(({ job }) => job?.powerSite === stake.id), colony.tick + day), "nobody works on the stake");
let moved = null;
for (let dy = -POLE_TIERS.short.reach; dy <= POLE_TIERS.short.reach && !moved; dy++) {
  for (let dx = -POLE_TIERS.short.reach; dx <= POLE_TIERS.short.reach && !moved; dx++) {
    const tile = [others[0].tile[0] + dx, others[0].tile[1] + dy];
    if (colony.pumpFootprint().some(foot => colony.kingDistance(foot, tile) <= POLE_TIERS.short.supply + 1)) continue;
    moved = colony.poleSpot(tile, others);
  }
}
assert.ok(moved, "the stake has somewhere else to stand");
Object.assign(stake, { tile: moved.tile, entrance: moved.entrance });
colony.cache.clear();
colony.navigationRevision++;
colony.stakesLeft = () => 0;
assert.equal(colony.pumpPowered(), false);
assert.equal(colony.pumpStatus(), "No pole covers it and the grid has no stake left.");
teach(colony, "line-work");
assert.equal(colony.lineWorkOn(), true);
assert.ok(runUntil(colony, run => run.power.poles.some(pole => pole.tier === "line"), colony.tick + day), "the crew marks a line pole");
const line = colony.power.poles.find(pole => pole.tier === "line");
assert.deepEqual(Object.keys(line.staged), Object.keys(POLE_TIERS.line.cost));
assert.ok(colony.pumpFootprint().some(tile => colony.poleCovers(line, tile)), "its square covers the pump");
assert.ok(colony.livePoles().some(pole => colony.polesLink(pole, line)), "its wire reaches the live grid");
assert.ok(colony.wireOwed() > 0, "its bill owes insulated wire");
assert.match(colony.pumpStatus(), /line pole/);
roundTrip(colony, "a line pole waiting on wire round-trips");
assert.ok(runUntil(colony, run => run.industry.tar.woven[WIRE] > 0, colony.tick + 4 * day), "the tar tank dips wire for it");
roundTrip(colony, "dipped wire round-trips (fittings and tar accounting)");
assert.ok(runUntil(colony, run => line.status === "commissioned", colony.tick + 4 * day), "the line pole goes up");
assert.ok(colony.livePoles().includes(line) && colony.pumpPowered(), "and powers the pump");
assert.equal(colony.wireOwed(), 0);
assert.equal(colony.researchStands("line-pole"), true);
assert.ok(runUntil(colony, run => (run.power.reading?.pumpAllocatedW ?? 0) > 0 || run.fluidHeld("Water") > 0, colony.tick + day), "the pump draws on it");
roundTrip(colony, "a commissioned line pole round-trips");
console.log(`pole tiers: line pole at ${line.tile} on day ${(line.commissionedTick / day).toFixed(1)}, ${colony.industry.tar.woven[WIRE]} wire dips, pump: ${colony.pumpStatus()}`);

// Too far for one line pole: a pylon toward it first, then a line pole off the pylon.
{
  const live = colony.livePoles();
  // A walkable 2 x 2 site beyond one line pole's reach of every live pole but within a pylon's.
  const gap = tile => Math.min(...live.map(pole => colony.kingDistance(pole.tile, tile)));
  let footprint = null;
  for (let y = 0; y < colony.map.height && !footprint; y++) {
    for (let x = 0; x < colony.map.width && !footprint; x++) {
      const tiles = colony.footprintTiles([x, y], 2, 2);
      const near = Math.min(...tiles.map(gap));
      if (near > POLE_TIERS.line.reach + 4 && near <= POLE_TIERS.pylon.reach && tiles.every(tile => colony.walkable(tile))) footprint = tiles;
    }
  }
  const far = footprint?.[0];
  assert.ok(footprint, "the map has a site out past the line poles' reach");
  {
    assert.equal(colony.lineSpot(footprint, live), null, "no line pole reaches that far");
    const pylon = colony.pylonSpot(footprint, live);
    assert.ok(pylon, "a pylon can stand toward it");
    assert.ok(live.some(pole => colony.polesLink(pole, { tile: pylon.tile, tier: "pylon" })), "a live pole reaches the pylon");
    assert.ok(colony.kingDistance(pylon.tile, footprint[0]) <= POLE_TIERS.pylon.reach - 2, "a line pole beside the footprint reaches it");
    console.log(`pylon plan: ${pylon.tile} for a footprint at ${far}`);
  }
}

// Forged saves: line poles and pylons have their own cap, and pylons stand only with Line work.
assert.throws(forge(colony, save => {
  const pole = save.power.poles.find(entry => entry.tier === "line");
  for (let index = 0; index < MAX_LINE_POLES; index++) save.power.poles.push({ ...pole, id: `pole-${save.power.poles.length + 1}` });
}), /power record/, "at most MAX_LINE_POLES line poles and pylons");
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "line-work"); }), /power record/, "no line pole without Line work");
assert.throws(forge(colony, save => { save.power.poles.find(entry => entry.tier === "line").staged[WIRE] = 3; }), /camp stake/, "a bill holds no more wire than it needs");

// Process off: the tiers stay out of the game.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  assert.equal(off.lineWorkOn(), false);
  assert.equal(off.wireOwed(), 0);
}
console.log("process-pole-tiers ok");
