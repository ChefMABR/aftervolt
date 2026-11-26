"use strict";

// Camp growth (part 1): once the drive is stored and the crew has spare hands, it builds the
// next building the camp is short of, instead of standing on routine upkeep with one of each.
// Default map (v7 seed 197): a field beside the farm when the crew eats nearly every crop, and
// a stockpile when storage is nearly full. Both are explained in the goal history, and saves
// with fields round-trip.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
const camps = new Map();
let harvestedWithField = null;
while (colony.tick < 200000) {
  colony.step();
  const goal = colony.continuity.active;
  if (goal?.kind === "camp" && !camps.has(goal.id)) {
    // Growth waits for the drive and names the site it is building.
    assert.ok(colony.continuity.startedTick !== null && colony.continuity.startedTick <= colony.tick);
    assert.ok(colony.campSite(goal.site), goal.site);
    assert.equal(goal.why, colony.campSite(goal.site).reason);
    camps.set(goal.id, goal.site);
  }
  const event = colony.events.at(-1);
  if (event?.tick === colony.tick && event.type === "farm-harvested" && colony.fieldYield() && harvestedWithField === null) {
    harvestedWithField = event.count;
  }
  if (colony.tick % 20000 === 0) {
    const save = colony.exportSave();
    assert.equal(Colony.fromSave(save).exportSave(), save, `round trip at ${colony.tick}`);
  }
}

const sites = [...camps.values()];
assert.ok(sites.some(id => id.startsWith("field-")), sites.join(" "));
assert.ok(sites.some(id => id.startsWith("stockpile-")), sites.join(" "));
assert.ok(colony.fields.length >= 1 && colony.fields[0].status === "commissioned" && colony.fields[0].harvests > 0);
assert.ok(colony.extraPiles.some(pile => pile.camp && pile.inventory), "a camp stockpile is in use");
// A field adds its crop to the farm's harvest.
assert.equal(harvestedWithField, 6 + 4);
// Growth is capped and paced: never more fields than the cap, never a crop glut in storage.
assert.ok(colony.fields.length <= 3);
assert.ok(colony.stored("Crops") < 40, `crops stored ${colony.stored("Crops")}`);

// Each camp goal says why it opened and what it built.
const history = colony.continuity.history.filter(goal => goal.kind === "camp");
for (const goal of history) {
  assert.match(goal.why, /^(The crew ate \d+ of the last \d+ crops grown|Storage is nearly full|Food is plentiful)/);
  assert.match(goal.outcome, /^(Dug field-\d|Commissioned stockpile-\d|Built shelter-\d|Paused for)/);
  assert.equal(typeof goal.basis, "string");
}

// Closing the field's door for now still leaves a save that loads.
const closed = Colony.fromSave(colony.exportSave());
closed.setTileClosed(...closed.fields[0].entrance, true);
Colony.fromSave(closed.exportSave());

// Older saves without fields still load; forged fields do not.
const save = colony.exportSave();
const plain = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
for (let index = 0; index < 3000; index++) plain.step();
const old = JSON.parse(plain.exportSave());
delete old.fields;
Colony.fromSave(JSON.stringify(old));
const forged = (change, label) => {
  const copy = JSON.parse(save);
  change(copy);
  assert.throws(() => Colony.fromSave(JSON.stringify(copy)), /Invalid Frontier save/, label);
};
forged(copy => { copy.fields[0].id = "field-7"; }, "field id");
forged(copy => { copy.fields[0].harvests += 1; }, "crop accounting");
forged(copy => { copy.fields[0].tile = [...copy.farm.tile]; }, "field on the farm");
forged(copy => { copy.fields.push({ ...copy.fields[0], id: `field-${copy.fields.length + 1}` }); }, "field on another field");

console.log(`camp growth: ${sites.join(", ")}; harvest with a field ${harvestedWithField} crops`);
