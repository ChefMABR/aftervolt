"use strict";

// M5.8 Households ticket 1 `food-ledger` (read only): food made and eaten per day by item, the
// pantry counted with what the crew carries, and the days of food left. Nothing here changes
// ticks, state or saves. The colony side reads counters a save already keeps (crops grown,
// berries picked, meals eaten by item); `FoodLedger` is the observer-side day window (like
// FuelLineLedger it lives outside the colony, is never saved, and restarts on load).
// Stew (M5.8 Households ticket 3) is cooked at the kitchen from crops or fish; only a households run makes any.
const FOOD_LEDGER_ITEMS = Object.freeze(["Crops", "Berries", "Rations", "Stew"]);
// A working worker loses 0.88 energy a sim second and a meal gives back 56 (crew.js), so this is
// one worker's meals per sim second while busy. Used until the window has seen a whole day.
const FOOD_MEAL_RATE = 0.88 / 56;

frontierMixin(FrontierColony, class {
  // Running totals since the colony began, by item. Crops made are net of blight; rations are
  // only the ones packed at the start, so none are ever made.
  foodCounts() {
    return {
      made: { Crops: this.cropsGrown(), Berries: this.harvested.Berries, Rations: 0, Stew: (this.industry.kitchen?.batches ?? 0) * industryBatchOut("kitchen") + this.wateredStew() },
      eaten: { Crops: this.cropMeals, Berries: this.berryMeals, Rations: this.rationMeals, Stew: this.stewMeals },
    };
  }

  // Food the crew can eat now: stored, in workers' hands and pockets, and crops waiting at the farm.
  foodPantry() {
    const pantry = {};
    for (const item of FOOD_LEDGER_ITEMS) {
      const stored = this.stored(item);
      const carried = this.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
      const farm = item === "Crops" && this.farm?.status === "commissioned" ? this.farm.food
        : item === "Stew" ? this.industry.kitchen?.output ?? 0 : 0;
      pantry[item] = { stored, carried, farm, total: stored + carried + farm };
    }
    return pantry;
  }

  // Meals the crew eats in a day if everyone works: a forecast, not a measurement.
  foodMealsPerDay() {
    return this.workers.length * FOOD_MEAL_RATE * this.dayTicks();
  }

  // The pantry and how long it lasts. `eatenPerDay` is a measured rate (the observer's last whole
  // day); without one the crew's forecast is used.
  foodLedger(eatenPerDay = null) {
    const pantry = this.foodPantry();
    const total = FOOD_LEDGER_ITEMS.reduce((sum, item) => sum + pantry[item].total, 0);
    const carried = FOOD_LEDGER_ITEMS.reduce((sum, item) => sum + pantry[item].carried, 0);
    const measured = eatenPerDay !== null && eatenPerDay > 0;
    const perDay = measured ? eatenPerDay : this.foodMealsPerDay();
    return { pantry, total, carried, perDay, measured, daysLeft: perDay > 0 ? total / perDay : Infinity, counts: this.foodCounts() };
  }
});

// Observer-side day buckets: what was made and eaten each sim day, item by item, kept for three
// days. Call observe() after every tick. A skipped tick (a load or a jump) starts a fresh baseline
// without counting, so a day is "whole" only if the ledger watched it from its first tick.
class FoodLedger {
  constructor() {
    this.reset();
  }

  reset() {
    this.colony = null;
    this.last = null;
    this.sinceTick = null;
    this.days = new Map();
  }

  static day(colony, tick = colony.tick) {
    return Math.floor(tick / 60 / colony.dayTicks()) + 1;
  }

  static dayStart(colony, day) {
    return (day - 1) * colony.dayTicks() * 60;
  }

  static empty(day) {
    const zero = () => Object.fromEntries(FOOD_LEDGER_ITEMS.map(item => [item, 0]));
    return { day, made: zero(), eaten: zero() };
  }

  observe(colony) {
    const now = { tick: colony.tick, dayTicks: colony.dayTicks(), counts: colony.foodCounts() };
    const last = this.last;
    if (this.colony !== colony || !last || now.tick !== last.tick + 1 || now.dayTicks !== last.dayTicks) {
      // A new colony, a step back or a changed day length renumbers days: drop the old buckets.
      if (this.colony !== colony || !last || now.tick < last.tick || now.dayTicks !== last.dayTicks) this.days.clear();
      this.colony = colony;
      this.last = now;
      this.sinceTick = now.tick;
      return;
    }
    const day = FoodLedger.day(colony);
    let bucket = this.days.get(day);
    for (const side of ["made", "eaten"]) {
      for (const item of FOOD_LEDGER_ITEMS) {
        const delta = now.counts[side][item] - last.counts[side][item];
        if (!delta) continue;
        if (!bucket) this.days.set(day, bucket = FoodLedger.empty(day));
        bucket[side][item] += delta;
      }
    }
    this.last = now;
    for (const key of this.days.keys()) if (key < day - 2) this.days.delete(key);
  }

  // Today so far, and yesterday when the ledger watched all of it (otherwise null).
  report(colony = this.colony) {
    const day = colony ? FoodLedger.day(colony) : 1;
    if (!colony || colony !== this.colony) return { day, today: FoodLedger.empty(day), yesterday: null, sinceTick: null };
    const copy = bucket => ({ day: bucket.day, made: { ...bucket.made }, eaten: { ...bucket.eaten } });
    // The step into a day's first tick counts for that day, so a whole day needs a baseline before it.
    // A new colony is first seen after its first step (tick 1), when nothing has been made or eaten.
    const whole = day > 1 && this.sinceTick !== null && this.sinceTick <= Math.max(1, FoodLedger.dayStart(colony, day - 1) - 1);
    return {
      day,
      today: copy(this.days.get(day) ?? FoodLedger.empty(day)),
      yesterday: whole ? copy(this.days.get(day - 1) ?? FoodLedger.empty(day - 1)) : null,
      sinceTick: this.sinceTick,
    };
  }

  // Meals eaten over the last whole day, or null before one has been watched.
  eatenPerDay(colony = this.colony) {
    const { yesterday } = this.report(colony);
    return yesterday ? FOOD_LEDGER_ITEMS.reduce((sum, item) => sum + yesterday.eaten[item], 0) : null;
  }
}
