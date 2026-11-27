"use strict";

// P1 ticket 1 `hud-resource-bar`: the read-only resource ledger behind the resource bar.
// Counts match storage, states match the pressure ledger and food forecast, the rate window
// reports trends, and watching never changes a run (a watched run saves as an unwatched one).
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { ResourceRateLedger, RESOURCE_GROUPS, RESOURCE_ITEMS, FRONTIER_ITEMS, FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7, size: FRONTIER_MAP_DEFAULTS.size,
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true, bricks: true, glass: true, salvage: true, comforts: true, upkeep: true };
const colony = new Colony(configuration);
const quiet = new Colony(configuration);
const ledger = new ResourceRateLedger();

// Every item the bar can show is a real item, listed once; the bar leaves out only tools and seed.
assert.equal(new Set(RESOURCE_ITEMS).size, RESOURCE_ITEMS.length);
for (const item of RESOURCE_ITEMS) assert(FRONTIER_ITEMS.includes(item), item);
assert.deepEqual(FRONTIER_ITEMS.filter(item => !RESOURCE_ITEMS.includes(item)).sort(), ["Seed", "Tools"]);

const checks = { rows: 0, pressure: 0 };
const check = () => {
  const view = colony.resourceLedger();
  const totals = colony.resourceTotals();
  assert.deepEqual(view.rows.map(row => row.item), RESOURCE_ITEMS);
  const pressure = Object.fromEntries(colony.pressureLedger().map(row => [row.id, row]));
  for (const row of view.rows) {
    const cargo = colony.workers.reduce((sum, worker) => sum + worker.cargo[row.item], 0);
    assert.equal(row.stored, colony.stored(row.item), `${row.item} stored`);
    assert.equal(row.carried, cargo, `${row.item} carried`);
    assert.equal(row.total, totals[row.item], `${row.item} total`);
    assert.equal(row.total, row.stored + row.carried + row.buffered);
    assert.equal(row.where.reduce((sum, entry) => sum + entry.count, 0), row.stored);
    assert(["ok", "short", "dry"].includes(row.state));
    checks.rows++;
    if (row.item === "Wood" || row.item === "Ore") {
      assert.equal(row.state, { gathering: "short", dry: "dry" }[pressure[row.item.toLowerCase()].state] ?? "ok", `${row.item} state`);
      checks.pressure++;
    }
    if (row.group === "food") assert.equal(row.state, view.food.state);
  }
  return view;
};

let sawSeen = false;
let sawTrend = false;
for (let i = 0; i < 12000; i++) {
  colony.step();
  quiet.step();
  ledger.observe(colony);
  if (i % 1500 === 0) {
    check();
    const view = colony.resourceLedger();
    for (const [item, count] of Object.entries(ledger.samples.at(-1).totals)) if (count > 0) assert(ledger.has(item), `${item} seen once sampled held`);
    sawSeen ||= ledger.seen.size > 0;
    const wood = view.rows.find(row => row.item === "Wood");
    const trend = ledger.trend(colony, "Wood", wood.total);
    assert.equal(trend.delta, wood.total - ledger.samples[0].totals.Wood);
    sawTrend ||= trend.direction !== "flat";
  }
}
check();
assert(sawSeen && sawTrend, "the window saw items and a changing stock");
assert(ledger.samples.length <= ResourceRateLedger.SAMPLES);
// A window is one sim day of hourly samples: 25 samples, an hour (day seconds x 60 / 24 ticks) apart.
const hour = Math.floor(colony.dayTicks() * 60 / 24);
assert.equal(ResourceRateLedger.interval(colony), hour);
assert(ledger.samples.at(-1).tick - ledger.samples[0].tick >= hour * 5, "the window spans hours, not seconds");
const fresh24 = ledger.trend(colony, "Wood", 0);
assert.equal(fresh24.perDay, Math.round(fresh24.delta * colony.dayTicks() * 60 / fresh24.ticks));
// Workshop and fabrication buffers count: three kits waiting in the output buffer show in the total.
const before = colony.resourceTotals()["Tool kits"];
colony.fabrication.output["Tool kits"] += 3;
assert.equal(colony.resourceTotals()["Tool kits"], before + 3);
// Food runway is in days: supply * 150 / demand sim s, over the day length in sim s.
const fr = colony.foodRunway();
if (Number.isFinite(fr.days)) assert(Math.abs(fr.days - 150 * fr.supply / fr.demand / colony.dayTicks()) < 1e-9);

// Food: the runway is in days, and an empty store with no demand is not an emergency.
const food = colony.foodRunway();
assert(food.days > 0);
assert.equal(food.state, food.margin < 0 || food.days < 1 ? "dry" : food.days < 2 ? "short" : "ok");

colony.fabrication.output["Tool kits"] -= 3;

// Watching changes nothing: the run saves exactly as one nobody watched.
assert.equal(colony.exportSave(), quiet.exportSave(), "reading the ledger leaves the save unchanged");
assert(!colony.exportSave().includes("resource"), "nothing from the ledger is saved");

// A new colony or a load starts a fresh window.
ledger.observe(new Colony(configuration));
assert.equal(ledger.samples.length, 1);
assert.equal(ledger.seen.has("Wood"), false);

console.log(`Resource ledger passed: ${checks.rows} rows match storage, ${checks.pressure} pressure states match, ${RESOURCE_GROUPS.length} groups, save unchanged.`);
