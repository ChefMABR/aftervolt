"use strict";

// P1 ticket 4 `blueprint-queue`: the build queue. The Build menu gains the cabin, the carpentry shop and the
// M5.6 stations (only with their flags on); the operator orders a station and the crew builds it where it was
// placed, before any shelter would have called for it; one list (`buildQueue`) shows the operator's waiting
// blueprints and every marked site under way (the crew's own proposals too); cancelling one puts every staged
// or carried item back in storage and drops the workers' jobs; a crew proposal that was cancelled is not made
// again for a day, an operator order is not held back; the hold is saved only while it lasts; a run that never
// cancels saves as before.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, STATION_KINDS, BLUEPRINT_COST } = require("../frontier");

const base = { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true };
const more = { bricks: true, glass: true, salvage: true, comforts: true, upkeep: true };
const fresh = (extra = more) => new Colony({ ...base, ...extra });
const roundTrip = (colony, label) => {
  const save = colony.exportSave();
  assert.equal(Colony.fromSave(save).exportSave(), save, `${label}: the save round-trips`);
  return save;
};
const until = (colony, test, limit, label) => {
  const stop = colony.tick + limit;
  while (!test() && colony.tick < stop) colony.step();
  assert.ok(test(), `${label} (tick ${colony.tick})`);
};
// The tile that fits, farthest from the camp within the radius (the edge is the least likely to be cut off later).
const farFit = (colony, kind) => {
  const [cx, cy] = colony.map.camp;
  for (let r = 8; r >= 2; r--) {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) if (colony.blueprintFit(kind, [x, y], 0).ok) return [x, y];
    }
  }
  throw new Error(`no ${kind} fits`);
};
// Every item the colony holds as materials: stockpiles, what workers carry and every staged bill.
const held = colony => {
  const total = {};
  const add = (items = {}) => { for (const [item, count] of Object.entries(items)) total[item] = (total[item] ?? 0) + count; };
  for (const pile of colony.piles()) add(pile.inventory ?? {});
  for (const worker of colony.workers) add(worker.cargo);
  for (const site of [...colony.campSites(), ...colony.extraPiles, ...Object.values(colony.industry), colony.workshop, ...colony.power.poles, colony.power.generator].filter(Boolean)) add(site.staged ?? {});
  return total;
};
const sameHeld = (a, b, label) => {
  for (const item of new Set([...Object.keys(a), ...Object.keys(b)])) assert.equal(b[item] ?? 0, a[item] ?? 0, `${label}: ${item} is unchanged`);
};

// 0. A run with the new kinds present but unused, and one that never cancels, saves as before.
{
  const quiet = fresh({});
  while (quiet.tick < 3000) quiet.step();
  assert.ok(!("buildVetoes" in JSON.parse(quiet.exportSave())), "no cancel, no hold in the save");
  assert.deepEqual(quiet.blueprintMenu().map(entry => entry.kind), ["stockpile", "field", "shelter"], "with the flags off the menu has the three it had");
  assert.equal(quiet.placeBlueprint("kiln", [3, 3], 0).ok, false);
  assert.equal(quiet.placeBlueprint("cabin", [3, 3], 0).ok, false);
  assert.deepEqual(quiet.buildQueue(), [], "an empty queue");
  assert.equal(quiet.cancelBuild("field-1").ok, false, "nothing under way to cancel");
}

// 1. The menu, the operator's kiln, and the cancel that is not held back.
const colony = fresh();
const day = colony.dayTicks() * 60;
const menuKinds = colony.blueprintMenu().map(entry => entry.kind);
assert.deepEqual(menuKinds, ["stockpile", "field", "shelter", "cabin", ...STATION_KINDS, "carpentry-shop"], "flags on: every kind is in the menu");
const early = Object.fromEntries(colony.blueprintMenu().map(entry => [entry.kind, entry]));
assert.match(early.kiln.why, /furnace/i, "a station needs the furnace first");
assert.equal(early.kiln.available, false);
assert.equal(early.cabin.available, false, "no finished shelter yet");
until(colony, () => colony.industry.furnace?.status === "commissioned", 3 * colony.dayTicks() * 60, "the furnace stands");
const menu = Object.fromEntries(colony.blueprintMenu().map(entry => [entry.kind, entry]));
assert.ok(menu.kiln.available && menu.glassworks.available && menu.joinery.available && menu.press.available, "stations open with the furnace");
assert.ok(menu["carpentry-shop"].available, "the carpentry shop opens with the workbench");
assert.equal(menu.cabin.available, false, "a cabin needs a finished shelter");
assert.match(menu.cabin.why, /shelter/i);
assert.deepEqual(menu.kiln.cost, BLUEPRINT_COST.kiln);
assert.equal(menu.cabin.upgrade, true);
assert.equal(menu.kiln.upgrade, false);

// The crew's own early proposal (the salvage bench) is in the queue as "crew".
until(colony, () => colony.industry.salvage, 600, "the crew proposes the salvage bench");
let rows = colony.buildQueue();
const salvageRow = rows.find(row => row.id === "salvage");
assert.ok(salvageRow && salvageRow.source === "crew" && salvageRow.state === "staging" && salvageRow.cancellable, JSON.stringify(rows));
assert.match(salvageRow.text, /^Staging \d+ of \d+ items/);

// The operator orders a kiln and a joinery where it wants them. The kiln waits behind nothing; the queue lists both.
const kilnTile = farFit(colony, "kiln");
const placed = colony.placeBlueprint("kiln", kilnTile, 0);
assert.ok(placed.ok, JSON.stringify(placed));
assert.equal(colony.placeBlueprint("kiln", kilnTile, 0).ok, false, "one kiln at a time");
assert.match(colony.blueprintFit("joinery", [kilnTile[0] + 30, kilnTile[1]], 0).reason, /off the map|too far/i);
const joinery = colony.placeBlueprint("joinery", farFit(colony, "joinery"), 0);
assert.ok(joinery.ok, JSON.stringify(joinery));
rows = colony.buildQueue();
assert.deepEqual(rows.filter(row => row.order).map(row => [row.kind, row.order]), [["kiln", 1], ["joinery", 2]]);
assert.equal(colony.moveBlueprint(joinery.id, -1), true);
assert.deepEqual(colony.buildQueue().filter(row => row.order).map(row => row.kind), ["joinery", "kiln"], "reordered");
roundTrip(colony, "with two orders waiting");
assert.equal(colony.cancelBlueprint(joinery.id), true);

// Crew proposal cancelled at the moment a worker is carrying its first load: the cargo goes back to storage.
until(colony, () => colony.workers.some(({ job }) => job?.stage === "deliver" && job.machine === "salvage" && job.purpose === "industry-supply"), 4000, "a worker carries a load to the salvage bench");
const carrying = colony.workers.find(({ job }) => job?.machine === "salvage" && job.stage === "deliver");
const carried = carrying.job.count;
const before = held(colony);
const result = colony.cancelBuild("salvage");
assert.ok(result.ok && result.refunded >= carried, JSON.stringify(result));
sameHeld(before, held(colony), "cancelling the salvage bench");
assert.equal(colony.industry.salvage, null, "the site is gone");
assert.ok(colony.workers.every(({ job }) => job?.machine !== "salvage" || job.purpose !== "industry-supply"), "nobody keeps working for it");
assert.ok(colony.buildVetoed("salvage"), "a crew proposal is held for a day");
const held1 = colony.buildVetoes.salvage;
assert.equal(held1, colony.tick + day);
assert.ok(!colony.buildQueue().some(row => row.id === "salvage"));
const mid = roundTrip(colony, "with a hold");
assert.deepEqual(JSON.parse(mid).buildVetoes, { salvage: held1 });
const restored = Colony.fromSave(mid);
assert.ok(restored.buildVetoed("salvage"), "the hold survives a load");
assert.throws(() => Colony.fromSave(JSON.stringify({ ...JSON.parse(mid), buildVetoes: { salvage: held1 + 10 * day } })), /build vetoes/, "a hold longer than a day is refused");
assert.throws(() => Colony.fromSave(JSON.stringify({ ...JSON.parse(mid), buildVetoes: { furnace: held1 } })), /build vetoes/, "only the buildings that can be cancelled can be held");

// The kiln the operator ordered goes up where it was placed, while the salvage bench stays off the map for a day.
until(colony, () => colony.industry.kiln, 3 * day / 4, "the crew starts the ordered kiln");
assert.deepEqual(colony.industry.kiln.tile, kilnTile, "built where it was ordered");
assert.match(colony.industry.kiln.reason, /^You ordered/);
assert.equal(colony.blueprints.length, 0, "the order became a marked site");
assert.equal(colony.industry.salvage, null, "no salvage bench inside the hold");
const kilnRow = colony.buildQueue().find(row => row.id === "kiln");
assert.ok(kilnRow && kilnRow.source === "operator" && kilnRow.order === null && ["staging", "building"].includes(kilnRow.state), JSON.stringify(kilnRow));
roundTrip(colony, "kiln under way");

// An operator order that is cancelled after staging: materials back, no hold, the blueprint is gone.
until(colony, () => Object.values(colony.industry.kiln?.staged ?? {}).some(count => count > 0), 3 * day / 4, "the kiln has staged something");
assert.equal(colony.industry.kiln.status, "supplying", "still being staged");
{
  const kilnBefore = held(colony);
  const cancelled = colony.cancelBuild("kiln");
  assert.ok(cancelled.ok && cancelled.refunded > 0, JSON.stringify(cancelled));
  sameHeld(kilnBefore, held(colony), "cancelling the kiln");
  assert.equal(colony.industry.kiln, null);
  assert.ok(!colony.buildVetoed("kiln"), "an order of the operator's own is not held back");
  assert.equal(colony.blueprints.length, 0);
  roundTrip(colony, "kiln cancelled");
  // And it can be ordered again on the same ground.
  assert.ok(colony.placeBlueprint("kiln", kilnTile, 0).ok, "the ground is free again");
  until(colony, () => colony.industry.kiln?.status === "commissioned", 2 * day, "the second kiln order is built");
  assert.deepEqual(colony.industry.kiln.tile, kilnTile);
}
// Once the hold is over the crew may propose the salvage bench again.
until(colony, () => colony.industry.salvage, 2 * day, "after a day the crew proposes the salvage bench again");
assert.ok(!colony.buildVetoed("salvage"));
assert.ok(!("buildVetoes" in JSON.parse(colony.exportSave())), "an expired hold is not saved");
roundTrip(colony, "after the hold");

// 2. The carpentry shop and the cabin, ordered by the operator.
const second = fresh();
until(second, () => second.bench?.status === "commissioned", 2 * day, "the workbench stands");
const shop = second.placeBlueprint("carpentry-shop", [0, 0], 0);
assert.ok(shop.ok, JSON.stringify(shop));
assert.deepEqual(second.blueprints[0].tile, second.bench.tile, "the order stands on the bench");
assert.equal(second.placeBlueprint("carpentry-shop", [0, 0], 0).ok, false, "one at a time");
assert.match(second.blueprintMenu().find(entry => entry.kind === "carpentry-shop").why, /ordered/i);
const shopRow = second.buildQueue().find(row => row.kind === "carpentry-shop");
assert.ok(shopRow && shopRow.state === "waiting" && /boards|crew builds it/i.test(shopRow.text), JSON.stringify(shopRow));
roundTrip(second, "shop ordered");
until(second, () => second.upkeep.shop, 6 * day, "the crew upgrades the workbench");
assert.equal(second.blueprints.length, 0, "the order is filled");
assert.match(second.blueprintMenu().find(entry => entry.kind === "carpentry-shop").why, /built/i);
roundTrip(second, "shop built");

// A cabin is ordered the moment the first shelter stands, whether or not the crew would have.
until(second, () => second.shelters[0]?.status === "commissioned", 26 * day, "the first shelter stands");
const cabinGate = second.blueprintMenu().find(entry => entry.kind === "cabin");
assert.ok(cabinGate.available, JSON.stringify(cabinGate));
const cabin = second.placeBlueprint("cabin", [0, 0], 0);
assert.ok(cabin.ok, JSON.stringify(cabin));
assert.deepEqual(second.blueprints[0].tile, second.shelters[0].tile, "the order stands on the shelter it upgrades");
assert.equal(second.placeBlueprint("cabin", [0, 0], 0).ok, false, "only one shelter to upgrade");
const cabinRow = second.buildQueue().find(row => row.kind === "cabin");
assert.ok(cabinRow && /bricks|crew builds it/i.test(cabinRow.text), JSON.stringify(cabinRow));
roundTrip(second, "cabin ordered");
until(second, () => second.cabins.length === 1, 4 * day, "the cabin is built");
assert.equal(second.blueprints.length, 0, "the order is filled");
roundTrip(second, "cabin built");

// 3. A camp site (a field) cancelled part-way: its camp goal, if open, closes, materials go back, saves load.
{
  const plain = fresh({});
  until(plain, () => plain.farm?.status === "commissioned", 4 * day, "the farm stands");
  const field = plain.placeBlueprint("field", farFit(plain, "field"), 0);
  assert.ok(field.ok, JSON.stringify(field));
  until(plain, () => plain.fields.length === 1 && Object.values(plain.fields[0].staged).some(count => count > 0) && plain.fields[0].status === "supplying", 3 * day, "the crew stages the ordered field");
  const campGoal = plain.continuity.active?.kind === "camp";
  const row = plain.buildQueue().find(entry => entry.id === "field-1");
  assert.ok(row && row.source === "operator" && row.state === "staging", JSON.stringify(row));
  const before = held(plain);
  assert.ok(plain.cancelBuild("field-1").ok);
  sameHeld(before, held(plain), "cancelling the field");
  assert.equal(plain.fields.length, 0);
  if (campGoal) assert.equal(plain.continuity.active, null, "the camp goal is closed");
  assert.ok(!plain.buildVetoed("field"), "an ordered field is not held back");
  assert.ok(plain.workers.every(({ job }) => job?.targetSite !== "field-1"));
  roundTrip(plain, "field cancelled");
  for (let index = 0; index < 600; index++) plain.step();
  roundTrip(plain, "after the field was cancelled");
}

console.log("frontier blueprint queue ok");
