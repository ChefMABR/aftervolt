"use strict";

// P1 ticket 1 `hud-resource-bar`: what the colony holds, item by item. Read-only: nothing here
// changes ticks, state or saves. `resourceLedger()` totals every item across stockpiles, crew
// cargo and machine buffers and reads each chip's state from the pressure ledger and the food
// forecast. `ResourceRateLedger` is the observer-side window behind the trend arrows (like
// FuelLineLedger it lives outside the colony and is never saved).
//   ok     nothing to worry about
//   short  amber: what is owed will need gathering, or food covers under two days
//   dry    red: what is owed cannot be covered, or food covers under a day
const RESOURCE_GROUPS = Object.freeze([
  { id: "food", label: "Food", items: Object.freeze(["Crops", "Berries", "Rations", "Stew"]) },
  { id: "raw", label: "Raw", items: Object.freeze(["Wood", "Stone", "Clay", "Ore", "Sand", "Scrap", "Reeds", "Fish"]) },
  { id: "made", label: "Made", items: Object.freeze(["Boards", "Charcoal", "Alloy", "Bricks", "Glass", "Tool kits", "Radio parts",
    "Fittings", "Drive assemblies", "Furniture", "Clothing", "Lamp oil", "Paper", "Instruments", "Roofing felt", "Insulated wire", "Ash", "Grit", "Soap", "Cells", "Signal valves"]) },
]);
const RESOURCE_ITEMS = Object.freeze(RESOURCE_GROUPS.flatMap(group => group.items));
const RESOURCE_STATES = Object.freeze({ ok: "fine", short: "running short", dry: "running out" });
// Pressure rows are keyed by lower-case item (wood, ore); the food state comes from the forecast.
const RESOURCE_PRESSURE_STATE = Object.freeze({ gathering: "short", dry: "dry" });
const FOOD_DAYS_DRY = 1;
const FOOD_DAYS_SHORT = 2;

frontierMixin(FrontierColony, class {
  // Items sitting in machine buffers, which no stockpile or worker holds: the workbench, farm,
  // every industry site and the generator.
  resourceBuffers() {
    const out = {};
    const add = (item, count) => { if (count > 0) out[item] = (out[item] ?? 0) + count; };
    if (this.bench?.status === "commissioned") {
      add("Wood", this.bench.input);
      add("Boards", this.bench.output);
    }
    if (this.farm?.status === "commissioned") add("Crops", this.farm.food);
    for (const [kind, site] of Object.entries(this.industry)) {
      const recipe = INDUSTRY[kind];
      if (!recipe || site?.status !== "commissioned") continue;
      add(this.industryInput(kind), site.input);
      add(this.industryOutput(kind), site.output);
      if (recipe.fuel > 0) add(industryFuelItem(kind), site.fuel);
    }
    if (this.power.generator?.status === "commissioned") add("Charcoal", this.power.generator.fuel);
    add("Charcoal", this.legCharcoal());
    add("Charcoal", this.manifold.fire);
    // Workshop and fabrication buffers hold real stock: kits and fittings wait there to be hauled.
    for (const store of [this.fabrication, this.workshop]) {
      for (const buffer of [store?.input, store?.output]) for (const [item, count] of Object.entries(buffer ?? {})) add(item, count);
    }
    // Materials already delivered to a site that is still being built.
    const sites = [this.pile(), ...this.extraPiles, this.bench, this.farm, this.workshop, ...this.fields, ...this.homeSites(), ...Object.values(this.industry)];
    for (const site of sites) {
      if (!site?.staged || site.status === "commissioned") continue;
      for (const [item, count] of Object.entries(site.staged)) add(item, count);
    }
    return out;
  }

  // One number per item, cheap enough to sample every sim hour.
  resourceTotals() {
    const buffers = this.resourceBuffers();
    return Object.fromEntries(RESOURCE_ITEMS.map(item => [item,
      this.stored(item) + this.workers.reduce((sum, worker) => sum + worker.cargo[item], 0) + (buffers[item] ?? 0)]));
  }

  foodRunway() {
    const forecast = this.foodReserve();
    const supply = forecast.portions + forecast.stock + forecast.farmFood + forecast.berries;
    const daySeconds = this.dayTicks(); // dayTicks() is sim seconds per day (60 ticks a second)
    // The forecast asks for `demand` meals in the next 150 sim s, so supply lasts 150 * supply / demand.
    const days = forecast.demand ? 150 * supply / forecast.demand / daySeconds : Infinity;
    const state = forecast.margin < 0 || days < FOOD_DAYS_DRY ? "dry" : days < FOOD_DAYS_SHORT ? "short" : "ok";
    return { supply, demand: forecast.demand, days, state, margin: forecast.margin };
  }

  resourceLedger() {
    const pressure = Object.fromEntries(this.pressureLedger().map(row => [row.id, row]));
    const food = this.foodRunway();
    const buffers = this.resourceBuffers();
    const piles = this.piles();
    const rows = [];
    for (const group of RESOURCE_GROUPS) {
      for (const item of group.items) {
        const where = piles.filter(pile => pile.inventory?.[item] > 0).map(pile => ({ id: pile.id, count: pile.inventory[item] }));
        const stored = where.reduce((sum, entry) => sum + entry.count, 0);
        const carried = this.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
        const buffered = buffers[item] ?? 0;
        const reserved = piles.reduce((sum, pile) => sum + this.pileClaims(pile.id, OUT_OF_PILE, item, "pickup"), 0);
        const incoming = piles.reduce((sum, pile) => sum + this.pileClaims(pile.id, INTO_PILE, item), 0);
        const owed = pressure[item.toLowerCase()];
        const state = group.id === "food" ? food.state : RESOURCE_PRESSURE_STATE[owed?.state] ?? "ok";
        rows.push({ item, group: group.id, total: stored + carried + buffered, stored, carried, buffered, reserved, incoming,
          where, state, stateLabel: RESOURCE_STATES[state], detail: owed?.detail ?? null });
      }
    }
    return { rows, food, pressure };
  }
});

// Observer-side sampling: one snapshot of every total per sim hour, kept for one sim day, so a
// chip can show whether its stock is rising or falling. It also remembers which items the
// colony has ever held, so the bar lists only items it has seen.
class ResourceRateLedger {
  static SAMPLES = 25;

  constructor() {
    this.reset();
  }

  reset() {
    this.colony = null;
    this.samples = [];
    this.seen = new Set();
  }

  static interval(colony) {
    return Math.max(1, Math.floor(colony.dayTicks() * 60 / 24)); // a sim hour, in ticks
  }

  observe(colony) {
    const last = this.samples.at(-1);
    if (this.colony !== colony || last && colony.tick < last.tick) this.reset();
    this.colony = colony;
    const interval = ResourceRateLedger.interval(colony);
    // A gap (a load or a long skip) would stretch one sample over many hours: start a fresh window.
    if (last && colony.tick - last.tick > interval * 3) this.samples = [];
    const fresh = this.samples.at(-1);
    if (fresh && colony.tick - fresh.tick < interval) return;
    const totals = colony.resourceTotals();
    for (const item of RESOURCE_ITEMS) if (totals[item] > 0) this.seen.add(item);
    this.samples.push({ tick: colony.tick, totals });
    if (this.samples.length > ResourceRateLedger.SAMPLES) this.samples.shift();
  }

  // Change in `item` over the window (up to one sim day), scaled to a per-day figure.
  trend(colony, item, total) {
    const first = this.colony === colony ? this.samples[0] : null;
    if (!first || colony.tick <= first.tick) return { delta: 0, perDay: 0, direction: "flat", ticks: 0 };
    const delta = total - first.totals[item];
    const ticks = colony.tick - first.tick;
    return { delta, perDay: Math.round(delta * colony.dayTicks() * 60 / ticks), direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat", ticks };
  }

  has(item) {
    return this.seen.has(item);
  }
}
