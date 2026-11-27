"use strict";

// M5.8 Households ticket 2 `food-growth`. v7 seed 197 with New Colony flags and `households: true`.
// The player orders a shelter on day 2. It waits on food made per day (not stored crops), its wait
// reason names the shortfall in crops a day, the crew digs fields toward it, and it stands on its
// tile by day 8 (day 12.2 under the old stored-crop rule; the last day or so is the existing
// tool-kit rule and the camp goal's turn) with the food runway never dry. A save taken on the way
// loads and plays on to the same day-8 state. Without the flag the old stored-crop rule is unchanged.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const flags = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true, contracts: true, bricks: true, glass: true, salvage: true, comforts: true, upkeep: true };
const colony = new Colony({ ...flags, households: true });
const day = colony.dayTicks() * 60;
const crew = colony.workers.length;
assert.equal(colony.householdsOn(), true);
assert.equal(new Colony(flags).householdsOn(), false, "households is off unless asked for");

// Crops per day follow the farm and its fields; one person eats a forecast day of meals.
assert.equal(colony.cropsPerDay(), 0, "no farm, no crops");
const food = { dry: 0, worst: Infinity, fieldWhy: null, shelterAt: null };
const run = (target, until) => {
  while (target.tick < until) {
    target.step();
    if (target === colony && target.tick % 600 === 0) {
      const runway = target.foodRunway();
      food.worst = Math.min(food.worst, runway.days);
      if (runway.state === "dry") food.dry++;
    }
    if (target === colony && food.shelterAt === null && target.shelters[0]?.status === "commissioned") food.shelterAt = target.tick;
    if (target === colony && target.tick % 60 === 0 && !food.fieldWhy) food.fieldWhy = target.messages.find(entry => /the shelter you ordered needs \d+ more a day/.test(entry.message))?.message ?? null;
  }
};
run(colony, 2 * day);
assert.equal(colony.farm?.status, "commissioned", "the farm stands by day 2");
const oneField = colony.cropsPerDay(1) - colony.cropsPerDay();
assert.ok(colony.cropsPerDay() > 3 && colony.cropsPerDay() < 6, `the farm alone makes about 4 crops a day (${colony.cropsPerDay().toFixed(1)})`);
assert.ok(Math.abs(oneField / colony.cropsPerDay() - 4 / 6) < 1e-9, "a field adds 4 crops a harvest to the farm's 6");
assert.ok(colony.mealsPerPerson() > 2 && colony.mealsPerPerson() < 3, "a person eats 2 to 3 meals a day");

// Order a shelter at the fitting tile farthest from camp, as the player-tools gate picks tiles.
const farFit = () => {
  const [cx, cy] = colony.map.camp;
  for (let r = 9; r >= 0; r--) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (colony.blueprintFit("shelter", [x, y], 0).ok) return [x, y];
  }
  throw new Error("no shelter fits on day 2");
};
const tile = farFit();
assert.ok(colony.placeBlueprint("shelter", tile, 0).ok);
const why = colony.blueprintWhy(colony.blueprints[0], colony.foodReserve());
assert.match(why, /^Waiting for food: the crew needs \d+ more crops? a day\. The farm makes about \d+ a day and 5 people would eat about \d+\.$/, why);
assert.ok(!/stored/.test(why), "the wait is about crops a day, not stored crops");
// The old rule still holds without the flag: the same day-2 colony would wait on stored crops.
const oldSave = JSON.parse(colony.exportSave());
delete oldSave.configuration.households;
// Ticket 3: a households run also carries its fishing grounds and the stew it ate; a run without the flag has neither.
oldSave.nodes = oldSave.nodes.filter(node => node.item !== "Fish");
delete oldSave.stewMeals;
const old = Colony.fromSave(JSON.stringify(oldSave));
assert.equal(old.householdsOn(), false);
assert.match(old.blueprintWhy(old.blueprints[0], old.foodReserve()), /crops a new settler needs are stored/);

// The crew digs fields toward the order; each says why in crops a day.
run(colony, 4 * day);
const saved = colony.exportSave();
run(colony, 8 * day);
const shelter = colony.shelters.find(site => site.tile.join() === tile.join());
assert.ok(shelter, `the shelter stands on its ordered tile ${tile.join(",")}`);
assert.equal(shelter.status, "commissioned", "the ordered shelter is finished by day 8");
assert.equal(colony.workers.length, crew + 1, "its settler joined");
const fields = colony.fields.filter(site => site.status === "commissioned").length;
assert.ok(fields >= 2, `the crew dug fields toward it (${fields})`);
assert.ok(food.fieldWhy, "a field proposal names the ordered shelter and the shortfall");
assert.equal(food.dry, 0, `the food runway never ran dry (worst ${food.worst.toFixed(1)} days)`);

// A save from day 4 loads and plays on to the same day-8 state; the flag survives the round trip.
const loaded = Colony.fromSave(saved);
assert.equal(loaded.householdsOn(), true, "the flag is saved");
assert.equal(loaded.exportSave(), saved, "day-4 save round-trips");
run(loaded, 8 * day);
assert.equal(loaded.exportSave(), colony.exportSave(), "the loaded run reaches the same day-8 state");
console.log(`households-food-growth ok: shelter ordered day 2 stood on day ${(food.shelterAt / day).toFixed(1)} after ${fields} fields; `
  + `crops ${colony.cropsPerDay().toFixed(1)} a day for ${colony.workers.length}; runway at least ${food.worst.toFixed(1)} days`);
