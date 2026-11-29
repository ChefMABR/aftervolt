"use strict";

// I1 Process ticket 3 `water-works`: the fluids core and Water works (frontier/fluids.js, frontier/water-works.js).
// - With `process: true` and Water works known, the crew builds a shore pump on a lake near camp, a camp stake over it,
//   and a water tank; the tank lays a buried clay pipe from the pump with spurs to the kitchen and the fields.
// - The pump draws its watts only while the tank has room; irrigated fields give more crops and a watered pot more stew.
// - Every unit is counted through saves; a forged save (no Water works, a unit too many, pipe on water) is refused.
// - Pipes for two fluids never join; a pond runs dry and refills; process off saves no fluids.
// Water works is taught directly (`teach`), so the test does not wait on a project.
const assert = require("node:assert/strict");
const { PUMP_WATTS, TANK_CAPACITY, IRRIGATED_YIELD, IRRIGATE_WATER, STEW_WATER, PIPE_TILES, industryBatchOut } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, process: true, crewPicks: false };
const teach = (colony, ...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};

const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day), "the kitchen cooks and the workshop has power");
assert.equal(colony.industry.pump, null, "no pump before Water works");
assert.equal(colony.waterWorksOn(), false);
// A process save from before this ticket (schema 20, no pump or tank slot, no fluids block) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 20;
  delete legacy.industry.pump;
  delete legacy.industry.tank;
  delete legacy.fluids;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.pump, null);
  assert.deepEqual(loaded.fluids.pipes, []);
  roundTrip(loaded, "a schema 20 process save loads");
}

teach(colony, "drainage", "water-works");
assert.ok(runUntil(colony, run => run.industry.pump?.status === "commissioned", colony.tick + 3 * day), "the crew builds the shore pump");
const pump = colony.industry.pump;
assert.equal(colony.pumpSource().pond, false, "on a lake, which never runs dry");
assert.equal(colony.fluids.pond, null);
assert.ok(runUntil(colony, run => run.pumpPowered(), colony.tick + day), "a camp stake powers the pump");
assert.ok(runUntil(colony, run => run.pipeLaid(), colony.tick + 3 * day), "the tank stands and its pipe is laid");
const tank = colony.industry.tank;
const pipes = colony.pipeTiles();
assert.ok(pipes.has(pump.entrance.join(",")) && pipes.has(tank.entrance.join(",")), "the pipe runs door to door");
assert.equal(colony.fluidNetworks().length, 1, "one network");
assert.ok(colony.fluids.pipes.length <= PIPE_TILES);
assert.ok(colony.fluids.pipes.every(pipe => colony.surface(...pipe.tile) === "land"), "pipe only on land");
const piped = colony.waterUsers().filter(site => colony.waterReach(site));
assert.ok(piped.includes(colony.industry.kitchen), "a spur reaches the kitchen");
assert.ok(piped.some(site => site.kind === "field"), "a spur reaches a field");
assert.ok(colony.events.some(event => event.type === "pipe-laid"));
roundTrip(colony, "pump, tank and pipe round-trip");

// The pump runs on its watts while the tank has room, and fills it.
assert.ok(runUntil(colony, run => run.power.reading?.pumpAllocatedW === PUMP_WATTS, colony.tick + day), "the pump draws its watts");
assert.equal(colony.power.reading.loadsW.pump, PUMP_WATTS);
assert.ok(runUntil(colony, run => run.fluids.made.Water > 0, colony.tick + day), "water is pumped");
roundTrip(colony, "water in the tank round-trips");

// Irrigated fields give more at harvest; a watered pot makes one more stew.
assert.ok(runUntil(colony, run => (run.fluids.used.field ?? 0) > 0 && (run.fluids.used.stew ?? 0) > 0, colony.tick + 3 * day), "fields and the pot take water");
assert.ok(colony.events.some(event => event.type === "fields-irrigated"));
assert.equal(colony.irrigatedCrops(), colony.fluids.used.field / IRRIGATE_WATER * IRRIGATED_YIELD);
assert.ok(colony.irrigatedCrops() >= IRRIGATED_YIELD, "an irrigated harvest gave more (the save's crop accounting counts it)");
assert.equal(colony.wateredPots(), colony.fluids.used.stew / STEW_WATER);
assert.equal(colony.fluids.made.Water, colony.fluidHeld("Water") + colony.fluids.used.field + colony.fluids.used.stew, "every unit counted");
assert.ok(colony.fluidHeld("Water") <= TANK_CAPACITY);
roundTrip(colony, "irrigation and stew round-trip");
assert.ok(runUntil(colony, run => run.industry.kitchen.wet === true, colony.tick + 2 * day), "a watered pot is cooking");
assert.equal(colony.foodCounts().made.Stew, colony.industry.kitchen.batches * industryBatchOut("kitchen") + colony.wateredPots() - 1, "the food ledger counts watered pots off the fire, not the one cooking");
roundTrip(colony, "a watered pot on the fire round-trips");

// A full tank stops the pump: no demand, no watts.
colony.fluids.made.Water += TANK_CAPACITY - colony.fluidHeld("Water");
colony.fluids.held.Water = TANK_CAPACITY;
assert.equal(colony.pumpPowerDemand(), 0, "a full tank idles the pump");
assert.match(colony.pumpStatus(), /full/);

roundTrip(colony, "a full tank round-trips");
// Forged saves.
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "water-works"); }), /industry site/, "no pump without Water works");
assert.throws(forge(colony, save => { save.fluids.made.Water++; }), /fluids/, "a unit made must be held or used");
assert.throws(forge(colony, save => { save.fluids.pipes.push({ tile: [...colony.pumpFootprint()[0]].map((v, i) => v + (i ? 0 : -1)), fluid: "Water" }); }), /fluid/, "a stray pipe");
assert.throws(forge(colony, save => { save.fluids.pond = { level: 5 }; }), /fluid network/, "no pond level beside a lake");
assert.throws(forge(colony, save => { save.fluids.pipes[0].fluid = "Tar"; }), /fluid network/, "this ticket's pipe carries water");
console.log(`water works: pump ${pump.tile} tank ${tank.tile}, ${colony.fluids.pipes.length} pipe tiles, made ${colony.fluids.made.Water}, used ${JSON.stringify(colony.fluids.used)}`);

// The core: two fluids never join, and a separate run is its own network.
{
  const probe = Colony.fromSave(colony.exportSave());
  const end = probe.fluids.pipes.at(-1).tile;
  const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [end[0] + dx, end[1] + dy]).find(tile => probe.surface(...tile) === "land" && !probe.pipeTiles().has(tile.join(",")));
  assert.match(probe.layPipe([beside], "Tar"), /join tar to water/, "tar beside water is refused");
  assert.equal(probe.fluidNetworks().length, 1);
  const far = probe.pipePath([[...probe.map.camp]], tile => probe.kingDistance(tile, probe.map.camp) >= 30 && !probe.fluidNetworkAt(tile, 2), 60);
  assert.ok(far, "a land path away from the pipe");
  assert.equal(probe.layPipe([far.at(-1)], "Tar"), null, "a separate tar run is fine");
  assert.equal(probe.fluidNetworks().length, 2);
  assert.deepEqual(probe.fluidNetworks().map(network => network.fluid).sort(), ["Tar", "Water"]);
}

// A pond runs dry: the pump stops, says so, and starts again once the pond refills.
{
  const pond = Colony.fromSave(colony.exportSave());
  pond.fluids.held.Water = 0;
  pond.fluids.made.Water = pond.fluids.used.field + pond.fluids.used.stew;
  pond.pumpSource = () => ({ tiles: 20, pond: true });
  pond.fluids.pond = { level: 2 };
  assert.ok(runUntil(pond, run => run.events.some(event => event.type === "pond-dry"), pond.tick + day), "the pond runs dry");
  assert.equal(pond.pumpPowerDemand(), 0, "a dry pond idles the pump");
  assert.match(pond.pumpStatus(), /pond is dry/);
  assert.ok(runUntil(pond, run => run.fluids.pond.level > 0, pond.tick + day), "it refills");
  assert.ok(pond.pumpPowerDemand() > 0 || !pond.pumpPowered(), "the pump starts again");
}

// Process off: no fluids saved and nothing to build.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  runUntil(off, () => false, 600);
  const save = JSON.parse(off.exportSave());
  assert.equal(save.fluids, undefined);
  assert.equal(save.industry.pump, null);
  assert.equal(off.waterWorksOn(), false);
  assert.throws(forge(off, save => { save.fluids = JSON.parse(colony.exportSave()).fluids; }), /fluids/, "no fluids block without process");
}
console.log("process-water-works ok");
