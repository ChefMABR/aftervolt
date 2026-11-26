"use strict";

// Camp growth part 2: while food is plentiful and no tool kit is owed, the crew builds a shelter
// near camp and a settler joins (FRONTIER_SETTLERS order, up to SHELTER_CAP). More mouths then
// make the crew dig more fields, so the camp keeps growing. Saves keep the bigger crew.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
const arrivals = [];
let midSave = null;
while (colony.tick < 200000) {
  colony.step();
  // The arrival can be followed in the same tick by the next camp proposal, so look past the last event.
  const event = colony.events.findLast(entry => entry.tick === colony.tick && entry.type === "settler-arrived");
  if (event) {
    arrivals.push({ name: event.worker, tick: colony.tick, crew: colony.workers.length });
    const shelter = colony.shelters.find(site => site.id === event.site);
    // The settler stands at their shelter's door with a set of hand tools and no rations.
    const settler = colony.workers.at(-1);
    assert.equal(settler.name, event.worker);
    assert.deepEqual(settler.tile, shelter.entrance);
    assert.equal(settler.cargo.Tools, 1);
    assert.equal(settler.cargo.Rations, 0);
    if (arrivals.length === 1) midSave = colony.exportSave();
  }
  if (colony.tick % 25000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}

// Settlers come in roster order, one per shelter, and the crew grows past the four founders.
assert.deepEqual(arrivals.map(entry => entry.name), ["Wren", "Tamsin", "Oriel", "Bram"].slice(0, arrivals.length));
assert.ok(arrivals.length >= 2, `${arrivals.length} settlers`);
assert.equal(colony.workers.length, 4 + colony.shelters.filter(site => site.status === "commissioned").length);
assert.ok(colony.shelters.length <= 4);
// More mouths need more food: a second field follows the first settler.
assert.ok(colony.fields.length >= 2, `${colony.fields.length} fields`);
assert.ok(colony.fields[1].proposedTick > arrivals[0].tick);
// Shelters open only on plentiful food, and say so.
for (const shelter of colony.shelters) assert.match(shelter.reason, /^Food is plentiful: \d+ crops stored for \d+ workers/);

// A save from just after the first arrival replays to the same state.
const replay = Colony.fromSave(midSave);
const reference = Colony.fromSave(midSave);
for (let index = 0; index < 5000; index++) {
  replay.step();
  reference.step();
}
assert.equal(replay.exportSave(), reference.exportSave());

// Forged crews are refused.
const save = colony.exportSave();
const forged = (change, label) => {
  const copy = JSON.parse(save);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.workers.push({ ...copy.workers.at(-1) }); }, "a settler with no shelter");
forged(copy => { copy.workers[4].name = "Stranger"; }, "a settler out of order");
forged(copy => { copy.shelters[0].status = "building"; copy.shelters[0].work = 10; }, "a crew bigger than its shelters");
forged(copy => { copy.shelters[0].id = "shelter-9"; }, "shelter id");

console.log(`settlers: ${arrivals.map(entry => `${entry.name} at ${entry.tick}`).join(", ")}; crew ${colony.workers.length}, `
  + `${colony.fields.length} fields, ${colony.shelters.length} shelters`);
