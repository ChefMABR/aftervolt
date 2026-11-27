"use strict";

// M5.8 Households ticket 3 `kitchen-fishery`. v8 seed 197, Rich preset, New Colony flags and `households: true`.
// Three fields feed about five people, so with ticket 2 alone the crew stopped at 5. Once every field is dug
// and the crew still eats more than it grows, it builds a camp kitchen (2 crops or 2 fish and 1 wood make
// 3 stew), then a fishing jetty that opens the fishing grounds. The crew eats the stew, the food forecast
// counts it, and a sixth person joins. A save taken on the way loads and plays on to the same state, forged
// kitchen records are refused, and a run without the flag has no fishing grounds and never asks for a kitchen.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset } = require("../frontier");

const map = mapgenPreset("rich", 197);
const flags = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size: "standard", seed: 197,
  patchSettings: map.patchSettings, mapSettings: map, stakes: true, contracts: true, bricks: true, glass: true, salvage: true,
  comforts: true, upkeep: true };
const colony = new Colony({ ...flags, households: true });
const day = colony.dayTicks() * 60;

// Fishing grounds lie on the shore near camp; only a households run has them, and nobody fishes before the jetty.
const grounds = colony.nodes.filter(node => node.item === "Fish");
assert.equal(grounds.length, 2, "two fishing grounds near camp");
assert.ok(grounds.every(node => !colony.nodeOpen(node)), "the grounds are closed until the jetty stands");
const plain = new Colony(flags);
assert.equal(plain.nodes.filter(node => node.item === "Fish").length, 0, "no fishing grounds without households");

const seen = { kitchenAt: null, kitchenFields: null, kitchenWhy: null, jettyAt: null, kitchenBeforeJetty: null, sixAt: null, dry: 0, fedAfterKitchen: false };
const run = (target, until) => {
  while (target.tick < until) {
    target.step();
    if (target !== colony) continue;
    const kitchen = target.industry.kitchen;
    if (kitchen && seen.kitchenFields === null) {
      seen.kitchenFields = target.fields.filter(field => field.status === "commissioned").length;
      seen.kitchenWhy = kitchen.reason;
    }
    if (seen.kitchenAt === null && kitchen?.status === "commissioned") seen.kitchenAt = target.tick;
    if (seen.kitchenBeforeJetty === null && target.industry.jetty) seen.kitchenBeforeJetty = kitchen?.status === "commissioned";
    if (seen.jettyAt === null && target.industry.jetty?.status === "commissioned") seen.jettyAt = target.tick;
    if (seen.sixAt === null && target.workers.length >= 6) seen.sixAt = target.tick;
    if (target.tick % 600 === 0) {
      if (target.foodRunway().state === "dry") seen.dry++;
      if (seen.kitchenAt !== null && target.householdShelterWait() === null) seen.fedAfterKitchen = true;
    }
  }
};

run(colony, 8 * day);
const saved = colony.exportSave();
run(colony, 10 * day);

// The kitchen waits for the fields, then cooks; the jetty follows it.
assert.equal(seen.kitchenFields, 3, "the kitchen is proposed only once all three fields are dug");
assert.match(seen.kitchenWhy, /fields are all dug.*two crops feed three/);
assert.ok(seen.kitchenAt !== null && seen.kitchenAt < 8 * day, `the kitchen stands by day 8 (${(seen.kitchenAt / day).toFixed(1)})`);
assert.equal(seen.kitchenBeforeJetty, true, "the jetty is proposed only once the kitchen cooks");
assert.ok(seen.jettyAt !== null, "the fishing jetty stands");
assert.ok(grounds.every(node => colony.nodeOpen(node)), "the jetty opens the fishing grounds");
const kitchen = colony.industry.kitchen;
assert.ok(kitchen.cooked.Fish > 0 && kitchen.cooked.Crops > 0, `pots of fish and of crops (${JSON.stringify(kitchen.cooked)})`);
assert.ok(colony.harvested.Fish >= kitchen.cooked.Fish * 2, "every fish pot was caught at the grounds");
assert.ok(colony.stewMeals > 10, `the crew eats the stew (${colony.stewMeals} meals)`);
assert.ok(colony.mealsPerDay() > colony.cropsPerDay() * 1.4, "the forecast counts the kitchen and the fish");
assert.ok(seen.fedAfterKitchen, "with the kitchen cooking, food allows the next settler");
assert.ok(seen.sixAt !== null, "a sixth person joins (ticket 2 alone stopped at 5)");
assert.equal(seen.dry, 0, "the food runway never runs dry");
const view = colony.industryView("jetty").waiting;
assert.match(view, /^The fishing grounds are open: \d+ fish to catch for the kitchen\.$/, view);

// A day-8 save loads and plays on to the same day-10 state.
const loaded = Colony.fromSave(saved);
assert.equal(loaded.exportSave(), saved, "day-8 save round-trips");
run(loaded, 10 * day);
assert.equal(loaded.exportSave(), colony.exportSave(), "the loaded run reaches the same day-10 state");

// Forged kitchen records are refused.
const forge = change => {
  const save = JSON.parse(colony.exportSave());
  change(save);
  return () => Colony.fromSave(JSON.stringify(save));
};
assert.throws(forge(save => { save.industry.kitchen.pot = "Berries"; }), /kitchen pot/);
assert.throws(forge(save => { save.industry.kitchen.cooked.Fish += 2; }), /kitchen pot|accounting/);
assert.throws(forge(save => { save.stewMeals += 1; }), /meal accounting/);
assert.throws(forge(save => { save.storage.Stew += 1; }), /stew accounting|storage/);
assert.throws(forge(save => { save.industry.kitchen.output = 7; }), /industry buffers/);

// Without households nothing asks for a kitchen, and an older (schema 12) save loads and gains the new slots.
while (plain.tick < 2 * day) plain.step();
assert.equal(plain.kitchenWanted("kitchen"), false);
assert.equal(plain.industry.kitchen, null);
const current = plain.exportSave();
const legacy = JSON.parse(current);
legacy.schemaVersion = 12;
delete legacy.industry.kitchen;
delete legacy.industry.jetty;
for (const inventory of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo),
  ...legacy.extraPiles.map(pile => pile.inventory)].filter(Boolean)) { delete inventory.Fish; delete inventory.Stew; }
assert.equal(Colony.fromSave(JSON.stringify(legacy)).exportSave(), current, "a schema 12 save migrates");
// A households run saved before this ticket (no fishing grounds, no stew tally) also loads and gains both.
const early = new Colony({ ...flags, households: true });
while (early.tick < 2 * day) early.step();
const earlyCurrent = early.exportSave();
const earlyLegacy = JSON.parse(earlyCurrent);
earlyLegacy.schemaVersion = 12;
delete earlyLegacy.industry.kitchen;
delete earlyLegacy.industry.jetty;
delete earlyLegacy.stewMeals;
earlyLegacy.nodes = earlyLegacy.nodes.filter(node => node.item !== "Fish");
for (const inventory of [earlyLegacy.harvested, earlyLegacy.storage, ...earlyLegacy.workers.map(worker => worker.cargo),
  ...earlyLegacy.extraPiles.map(pile => pile.inventory)].filter(Boolean)) { delete inventory.Fish; delete inventory.Stew; }
const earlyLoaded = Colony.fromSave(JSON.stringify(earlyLegacy));
assert.equal(earlyLoaded.exportSave(), earlyCurrent, "a schema 12 households save migrates");
while (earlyLoaded.tick < 3 * day) { earlyLoaded.step(); early.step(); }
assert.equal(earlyLoaded.exportSave(), early.exportSave(), "the migrated households run plays on the same");

console.log(`households-kitchen ok: kitchen day ${(seen.kitchenAt / day).toFixed(1)}, jetty day ${(seen.jettyAt / day).toFixed(1)}, `
  + `${kitchen.batches} pots (${kitchen.cooked.Crops} crops, ${kitchen.cooked.Fish} fish), ${colony.stewMeals} stew eaten, `
  + `sixth person day ${(seen.sixAt / day).toFixed(1)}; meals ${colony.mealsPerDay().toFixed(1)} a day from ${colony.cropsPerDay().toFixed(1)} crops`);
