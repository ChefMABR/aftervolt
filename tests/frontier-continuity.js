"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const fillPrimary = require("./fixtures/frontier-capacity");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", tradeGoods: false, generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS };

function until(colony, predicate, budget = 60000) {
  const end = colony.tick + budget;
  while (!predicate(colony) && colony.tick < end) colony.step();
  assert(predicate(colony), `Follow-on goal failed at tick ${colony.tick}`);
}

function replayTo(snapshot, colony) {
  const replay = Colony.fromSave(snapshot);
  while (replay.tick < colony.tick) replay.step();
  assert.equal(replay.exportSave(), colony.exportSave());
}

function drawDownFood(colony) {
  // Preserve the meal ledger while patching in a controlled food-and-energy constraint.
  for (const worker of colony.workers) {
    for (const [item, ledger] of [["Rations", "rationMeals"], ["Berries", "berryMeals"], ["Crops", "cropMeals"]]) {
      const committed = worker.job?.stage === "deliver" && worker.job.item === item ? worker.job.count : 0;
      const portions = worker.cargo[item] - committed;
      colony[ledger] += portions;
      worker.meals += portions;
      worker.cargo[item] = committed;
    }
    worker.energy = 42;
  }
}

const first = new Colony(configuration);
until(first, colony => colony.continuity.startedTick !== null);
// These scenarios test food, storage and routing goals, so start them on fresh tools. Tool wear
// after the drive has its own suite (frontier-tool-wear.js).
for (const worker of first.workers) worker.toolWear = 0;
const seed = first.exportSave();
const food = Colony.fromSave(seed);
drawDownFood(food);
food.step();
const activeFood = food.continuity.active;
assert.equal(activeFood.kind, "food");
assert(food.workers.some(worker => ["forage", "farm-meal", "stock-meal"].includes(worker.job?.purpose)));
const foodSave = food.exportSave();
until(food, colony => colony.continuity.history.some(goal => goal.id === activeFood.id));
const foodResult = food.continuity.history.at(-1);
assert(food.foodReserve().portions >= 4);
replayTo(foodSave, food);
assert.equal(food.extraPiles.length, 0);

const capacity = Colony.fromSave(seed);
fillPrimary(capacity);
// This scenario tests the jam path. Camp growth would add a stockpile before the jam forms
// (frontier-camp-growth.js covers that), so it rests here.
capacity.continuity.campCooldown = Number.MAX_SAFE_INTEGER;
assert.equal(Colony.fromSave(capacity.exportSave()).exportSave(), capacity.exportSave());
until(capacity, colony => colony.continuity.active?.kind === "logistics");
const jamTick = capacity.tick;
assert.equal(capacity.continuity.decision.chosen, "clear");
assert.equal(capacity.continuity.decision.evidence.free, 0);
until(capacity, colony => Boolean(colony.continuity.active?.targetPile), 4000);
const expansion = capacity.continuity.active;
const proposal = capacity.pile(expansion.targetPile).proposedTick;
assert(proposal - jamTick >= 600);
const activeSave = capacity.exportSave();
until(capacity, colony => colony.continuity.history.some(goal => goal.id === expansion.id), 6000);
const capacityResult = capacity.continuity.history.at(-1);
assert(capacityResult.delivered > 0);
assert(capacity.pile(expansion.targetPile).inventory.Crops > 0);
assert(capacity.route(capacity.pile(expansion.targetPile).entrance, capacity.farm.entrance));
replayTo(activeSave, capacity);

drawDownFood(capacity);
capacity.step();
const second = capacity.continuity.active;
assert.equal(second.kind, "food");
assert(second.id > expansion.id);
until(capacity, colony => colony.continuity.history.some(goal => goal.id === second.id));
assert.equal(capacity.extraPiles.length, 1);
assert.equal(Colony.fromSave(capacity.exportSave()).exportSave(), capacity.exportSave());

const stable = Colony.fromSave(seed);
const originalPiles = stable.piles().length;
const raw = Object.fromEntries(["Wood", "Stone", "Ore", "Clay"].map(item => [item, stable.harvested[item]]));
until(stable, colony => colony.farm.harvests >= 4);
assert.equal(stable.piles().length, originalPiles);
// The growth goal now closes once the line has nothing left to make, so it can appear
// after the workshop. What matters is that the workshop goal stayed in the history and
// that the crew is on a growth choice rather than stalled.
assert(stable.continuity.history.some(goal => goal.kind === "workshop"));
// Since the pressure goal (pressure ticket 3), restocking tool kits is a growth-side goal too.
assert.deepEqual(stable.continuity.history.filter(goal => !["workshop", "ambition", "pressure"].includes(goal.kind)), []);
// After four harvests the line may be satisfied, in which case the honest answer is upkeep.
assert(["ambition", "pressure", "wait"].includes(stable.continuity.decision.chosen));
assert(stable.cropMeals > 0);
assert.equal(stable.farm.seed + Number(stable.farm.plantedTick !== null), 1);
// No raw material is gathered without a known need. Wood and ore may only grow for tool kits:
// worn sets or the spare floor that a met growth target raises.
for (const [item, count] of Object.entries(raw)) {
  if (["Wood", "Ore"].includes(item) && (stable.fabrication.toolsWorn || stable.continuity.growthLevel)) {
    assert(stable.harvested[item] >= count);
  } else assert.equal(stable.harvested[item], count, item);
}
assert.equal(Colony.fromSave(stable.exportSave()).exportSave(), stable.exportSave());

const previous = JSON.parse(seed);
previous.schemaVersion = 6;
delete previous.continuity;
const migrated = Colony.fromSave(JSON.stringify(previous));
assert.deepEqual(migrated.storage, first.storage);
migrated.step();
assert.equal(migrated.continuity.history[0].kind, "workshop");

const routeCase = Colony.fromSave(capacity.exportSave());
function canRedirect(colony) {
  return colony.workers.find(worker => {
    const { job } = worker;
    if (job?.purpose !== "farm-stock" || job.stage !== "deliver" || worker.nextTile) return false;
    const original = colony.pile(job.pileId);
    const clear = colony.workers.every(member => [member.tile, member.nextTile].every(tile =>
      !tile || String(tile) !== String(original.entrance)));
    return clear && colony.piles().some(pile => pile.inventory && pile.id !== original.id
      && colony.stockpileFree(pile.id) >= job.count && colony.route(worker.tile, pile.entrance));
  });
}
until(routeCase, colony => Boolean(canRedirect(colony)));
const carrier = canRedirect(routeCase);
const origin = routeCase.pile(carrier.job.pileId);
const count = carrier.job.count;
const cargoBefore = carrier.cargo.Crops;
routeCase.setTileClosed(...origin.entrance, true);
routeCase.step();
assert.notEqual(routeCase.pile(carrier.job.pileId).id, origin.id);
assert.equal(carrier.cargo.Crops, cargoBefore);
assert(routeCase.events.some(event => event.type === "stock-haul-rerouted" && event.worker === carrier.name));
const rerouteTick = routeCase.tick;
const reroutedSave = routeCase.exportSave();
const destination = routeCase.pile(carrier.job.pileId);
until(routeCase, () => routeCase.events.some(event => event.tick >= rerouteTick && event.type === "crops-stored"
  && event.worker === carrier.name && event.count === count && (event.pileId ?? "stockpile-1") === destination.id), 3000);
replayTo(reroutedSave, routeCase);

console.log(`Food goal ${activeFood.startedTick}–${foodResult.finishedTick}. Capacity jam at ${jamTick}, proposed at ${proposal}, delivered ${capacityResult.delivered} crops and completed at ${capacityResult.finishedTick}.`);
console.log(`Second constraint cleared at ${capacity.continuity.history.at(-1).finishedTick}. Stable through ${stable.tick} with four harvests. Rerouted ${count} crops at ${rerouteTick} and delivered at ${routeCase.tick}. Save replay and accounting passed.`);
