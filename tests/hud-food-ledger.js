"use strict";

// M5.8 Households ticket 1 `food-ledger` (read only). v7 seed 197 with New Colony flags for two
// and a bit sim days: the day window adds up to the colony's own counters, the pantry counts food
// in pockets, days left follow the measured rate, a gap or load restarts the window, the Food
// chips and runway card show made vs eaten, and watching never changes the run or its save.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Colony, NEW_COLONY, frontierConfig, dayTicks } = require("./helpers");
const { FoodLedger, FOOD_LEDGER_ITEMS, RESOURCE_GROUPS, ResourceRateLedger } = require("../frontier");

const configuration = frontierConfig({ flags: NEW_COLONY });
const colony = new Colony(configuration);
const quiet = new Colony(configuration);
const ledger = new FoodLedger();
const day = dayTicks(colony);
const sum = (bucket, side) => FOOD_LEDGER_ITEMS.reduce((total, item) => total + bucket[side][item], 0);

let baseline = null;
let pantryChecks = 0;
let sawYesterday = false;
while (colony.tick < day * 2 + day / 4) {
  colony.step();
  quiet.step();
  ledger.observe(colony);
  baseline ??= colony.foodCounts();
  if (colony.tick % 1000 === 0) {
    // The pantry is every meal held: stored, carried and waiting at the farm, and matches the bar's totals.
    const view = colony.foodLedger();
    const totals = colony.resourceTotals();
    for (const item of FOOD_LEDGER_ITEMS) {
      const row = view.pantry[item];
      assert.equal(row.total, totals[item], `${item} pantry matches the resource totals`);
      assert.equal(row.carried, colony.workers.reduce((total, worker) => total + worker.cargo[item], 0));
    }
    assert.equal(view.total, FOOD_LEDGER_ITEMS.reduce((total, item) => total + view.pantry[item].total, 0));
    assert(!view.measured && view.perDay === colony.foodMealsPerDay());
    pantryChecks++;
  }
  if (colony.tick === day + 10) {
    // Day 2: the ledger watched day 1 from the colony's first step, so yesterday is whole.
    const report = ledger.report(colony);
    assert.equal(report.day, 2);
    assert(report.yesterday, "day 1 was watched whole");
    sawYesterday = true;
  }
}
assert(sawYesterday && pantryChecks > 15);

// The day buckets add up to the colony's running totals since the window began.
const now = colony.foodCounts();
const report = ledger.report(colony);
assert.equal(report.day, 3);
assert.equal(ledger.days.size <= 3, true);
for (const side of ["made", "eaten"]) {
  for (const item of FOOD_LEDGER_ITEMS) {
    const counted = [...ledger.days.values()].reduce((total, bucket) => total + bucket[side][item], 0);
    assert.equal(counted, now[side][item] - baseline[side][item], `${side} ${item} adds up`);
  }
}
// Eaten matches the meals the crew has had (nobody left), rations are never made, and food was made.
assert.equal(now.eaten.Crops + now.eaten.Berries + now.eaten.Rations, colony.workers.reduce((total, worker) => total + worker.meals, 0));
assert.equal(now.made.Rations, 0);
assert.equal(now.made.Crops, colony.cropsGrown());
assert(report.yesterday && sum(report.yesterday, "eaten") > 0, "the crew ate on day 2");
assert(sum(report.yesterday, "made") > 0, "food was made on day 2");

// Days left use the last whole day's rate when the window has one.
const perDay = ledger.eatenPerDay(colony);
assert.equal(perDay, sum(report.yesterday, "eaten"));
const measured = colony.foodLedger(perDay);
assert(measured.measured && measured.perDay === perDay);
assert(Math.abs(measured.daysLeft - measured.total / perDay) < 1e-9);
assert.equal(colony.foodLedger(0).measured, false, "no measured rate falls back to the forecast");

// Watching changes nothing: the run saves exactly as one nobody watched, and nothing of the window is saved.
const save = colony.exportSave();
assert.equal(save, quiet.exportSave(), "reading the food ledger leaves the save unchanged");
assert(!save.includes("FoodLedger") && !save.includes("sinceTick"));

// A skipped tick starts a fresh baseline: today keeps counting, yesterday waits for a whole day.
const gap = new FoodLedger();
gap.observe(colony);
colony.step();
colony.step();
gap.observe(colony);
assert.equal(gap.sinceTick, colony.tick);
assert.equal(gap.report(colony).yesterday, null);
assert.equal(gap.eatenPerDay(colony), null);
// A load is a new colony: the window restarts and reports nothing yet.
const loaded = Colony.fromSave(colony.exportSave());
assert.equal(ledger.report(loaded).yesterday, null, "a window for another colony reports nothing");
ledger.observe(loaded);
assert.equal(ledger.days.size, 0);
assert.equal(ledger.sinceTick, loaded.tick);

// The resource bar on a small fake page: Food chips say made vs eaten, the runway card counts pockets.
function node(tag) {
  const self = {
    tag, children: [], className: "", dataset: {}, attributes: {}, hidden: false, textContent: "", innerHTML: "", style: {}, type: "",
    append(...kids) { self.children.push(...kids); },
    replaceChildren(...kids) { self.children = [...kids]; },
    setAttribute(name, value) { self.attributes[name] = String(value); },
    addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 20, width: 40, height: 20 }),
  };
  return self;
}
const ids = {};
const doc = { createElement: node, getElementById: id => (ids[id] ??= node("div")) };
const page = vm.createContext({ document: doc, RESOURCE_GROUPS, ResourceRateLedger, FoodLedger, FOOD_LEDGER_ITEMS, itemIconHtml: () => "" });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "resource-bar.js"), "utf8"), page);
const bar = vm.runInContext("resourceBar", page);
const open = { inventory() {}, food() {}, market() {}, crew() {}, power() {} };
const watched = new FoodLedger();
const rates = new ResourceRateLedger();
const fresh = new Colony(configuration);
while (fresh.tick < day * 2 + 200) { fresh.step(); watched.observe(fresh); rates.observe(fresh); }
page.refreshResourceBar(fresh, rates, open, id => id, watched);
// Steward clean-screen: with Stats off only these chips show (plus any item running short).
assert.deepEqual([...bar.chips.values()].filter(entry => entry.chip.dataset.core === "true").map(entry => entry.key), ["runway", "Wood", "Stone"], "the clean screen keeps food days, wood and stone");
const card = key => bar.chips.get(key).lines;
const yesterday = watched.report(fresh).yesterday;
let foodChips = 0;
for (const item of FOOD_LEDGER_ITEMS) {
  if (bar.chips.get(item).chip.hidden) continue;
  const lines = card(item);
  const today = watched.report(fresh).today;
  const said = item === "Rations" ? `eaten ${today.eaten.Rations} (rations are never made)` : `made ${today.made[item]}, eaten ${today.eaten[item]}`;
  const before = item === "Rations" ? `eaten ${yesterday.eaten.Rations} (rations are never made)` : `made ${yesterday.made[item]}, eaten ${yesterday.eaten[item]}`;
  assert(lines.includes(`Today so far: ${said}`), lines.join(" | "));
  assert(lines.includes(`Yesterday: ${before}`), lines.join(" | "));
  foodChips++;
}
assert(foodChips >= 2, "at least two food chips show made vs eaten");
const runway = card("runway");
const pantry = fresh.foodLedger(watched.eatenPerDay(fresh));
assert(runway.some(line => line.startsWith(`Pantry ${pantry.total} meals, ${pantry.carried} of them carried by the crew.`) && line.includes("eaten yesterday")), runway.join(" | "));
assert(runway.some(line => line.startsWith(`Yesterday: made ${sum(yesterday, "made")}, eaten ${sum(yesterday, "eaten")}`)), runway.join(" | "));
assert.equal(runway.at(-1), "Click to open the farm.");

console.log(`Food ledger passed: day 2 made ${sum(report.yesterday, "made")} and ate ${sum(report.yesterday, "eaten")} meals `
  + `(crops ${report.yesterday.made.Crops}/${report.yesterday.eaten.Crops}, berries ${report.yesterday.made.Berries}/${report.yesterday.eaten.Berries}, `
  + `rations ${report.yesterday.eaten.Rations}); pantry ${measured.total} (${measured.carried} carried), ${measured.daysLeft.toFixed(1)} days left; save unchanged.`);
