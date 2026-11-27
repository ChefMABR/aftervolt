"use strict";

// M5.8 Households ticket 2 `food-growth` (opt-in with `households: true`). The camp grows on food
// made per day, not on a snapshot of stored crops. Workers keep food in their pockets, so the
// store reads near 0 even when the crew eats well; the old rule (8 stored crops for a shelter)
// waited for a lucky moment instead of a surplus.
// - A field is dug when the crops the farm and fields make in a day fall short of what the crew,
//   plus the next settler, eats in a day (berries and rations fill the gap meanwhile).
// - A shelter (one more settler) waits until the daily crop surplus covers that person and the
//   pantry (stored, carried and at the farm, all food, plus a harvest due within half a day) holds
//   a day of meals for the bigger crew.
// Both read only saved state (fields, the farm, the crew, `foodLedger()`), so a load decides the
// same; nothing here is saved.

// Plant, water, harvest and the walk between crops: measured on v7 197 as about 1,600 ticks on top
// of the growing time (a harvest every 1.37 days).
const HOUSEHOLD_FARM_TURNAROUND = 1600;
// With households on, camp growth adds a stockpile when fewer than this share of slots are free
// (CAMP_STORAGE_SHARE, a quarter, otherwise), before it digs fields: early fields and goods
// otherwise fill storage while the wood for another pile is still in the ground, and a full store
// with no wood in it parks the whole crew (measured on v8 Islands and v7 197).
const HOUSEHOLD_STORAGE_SHARE = 0.5;

frontierMixin(FrontierColony, class {
  householdsOn() { return this.configuration.households === true; }

  // Crops the farm and its commissioned fields make in a sim day, at the usual harvest rhythm.
  cropsPerDay(extraFields = 0) {
    if (this.farm?.status !== "commissioned") return 0;
    const perHarvest = FARM_YIELD + this.fieldYield() + extraFields * FIELD_YIELD;
    return perHarvest * this.dayTicks() * 60 / (this.workTicks(FARM_GROW_TICKS) + HOUSEHOLD_FARM_TURNAROUND);
  }

  // Meals one person eats in a sim day while working (food-ledger.js forecast).
  mealsPerPerson() {
    return FOOD_MEAL_RATE * this.dayTicks();
  }

  // The food picture for one more settler: crops made against meals eaten, and the pantry.
  householdFood() {
    // Ticket 5: children and births on the way count as people (frontier/families.js).
    const people = this.peopleCount() + 1;
    // Households ticket 3: with the kitchen cooking, crops and fish go half as far again (frontier/kitchen.js).
    const made = this.mealsPerDay();
    const need = people * this.mealsPerPerson();
    const pantry = this.foodLedger().total + this.householdCropDue();
    return { people, made, need, short: Math.max(0, Math.ceil(need - made)), pantry, pantryNeed: Math.ceil(need) };
  }

  // The harvest that is ripe or ripens within half a day: the pantry counts it, so the dip in the
  // store just before every harvest does not hold a settler back.
  householdCropDue() {
    const farm = this.farm;
    if (farm?.status !== "commissioned") return 0;
    const soon = farm.crop === "ready" || farm.crop === "growing" && farm.readyTick - this.tick <= this.dayTicks() * 30;
    return soon ? FARM_YIELD + this.fieldYield() : 0;
  }

  // Why a shelter (the next settler) must wait for food, or null when food allows one more person.
  householdShelterWait() {
    // Households ticket 7: a leaking roof pauses growth (no settler, no birth, no new home) until it is mended.
    const leak = this.rehousingWait();
    if (leak) return leak;
    const food = this.householdFood();
    if (food.short > 0) {
      if (this.industry.kitchen?.status === "commissioned") {
        return `Waiting for food: the crew needs ${food.short} more meal${food.short === 1 ? "" : "s"} a day. The kitchen and fields make about `
          + `${Math.floor(food.made)} a day and ${food.people} people would eat about ${Math.ceil(food.need)}.`;
      }
      return `Waiting for food: the crew needs ${food.short} more crop${food.short === 1 ? "" : "s"} a day. The farm makes about `
        + `${Math.floor(food.made)} a day and ${food.people} people would eat about ${Math.ceil(food.need)}.`;
    }
    if (food.pantry < food.pantryNeed) {
      return `Waiting for food: the pantry and the coming harvest hold ${food.pantry} meals, and a day for ${food.people} people is ${food.pantryNeed}.`;
    }
    return null;
  }

  // Households ticket 12: tool kits hold growth back only when the camp cannot make the kit a worker waits for. Worn sets
  // give out one at a time (crafting.js), so one worker waiting is ordinary upkeep, and the spare floor is a buffer: waiting
  // on either kept v8 197 Standard at 4 or 5 people for 30 days. A newcomer brings their own set of tools.
  growthKitWait() {
    if (!this.householdsOn()) return this.kitDemand();
    const short = this.kitShortfall();
    return short > 0 && !this.kitsMakeable(short) ? short : 0;
  }

  // With growthKitWait clear, kits wait while the camp's next building is open or may open (the stations keep making them),
  // or the pressure goal held the goal slot for days and housing never went up.
  spareKitsWait(campPlan, state) {
    return this.householdsOn() && !this.growthKitWait()
      && (state.active?.kind === "camp" || Boolean(campPlan) && (this.tick >= (state.campCooldown ?? 0) || this.campRush(campPlan)));
  }

  // Households ticket 12: raw items the camp's stalled builds lack, for idle hands to clear land for (space.js): a stockpile,
  // home or trade post short of its bill, and the next shelter once every bed is taken and food allows one more person.
  // v7 197 has no stone or free wood left in reach by day 10, and a build that never finishes holds its goal open for good.
  housingShort() {
    if (!this.householdsOn()) return [];
    const short = {};
    const owe = (bill, staged = {}, claimed = () => 0) => {
      for (const [item, cost] of Object.entries(bill)) short[item] = (short[item] ?? 0) + cost - (staged[item] ?? 0) - claimed(item);
    };
    const pile = this.extraPiles.find(site => site.status === "supplying");
    if (pile) owe(EXTRA_COST, pile.staged, item => this.stagingClaims(pile, item));
    for (const site of this.homeSites().filter(entry => entry.status === "supplying")) owe(this.campCost(site.kind), site.staged, item => this.campClaims(site, item));
    const post = this.market.post;
    if (post?.status === "supplying") owe(TRADE_POST_COST, post.staged, item => this.postClaims(item));
    if (this.shelters.length < SHELTER_CAP && this.freeBed() < 0 && this.peopleCount() < HOUSEHOLD_CREW_CAP
      && this.homeSites().every(site => site.status === "commissioned") && !this.householdShelterWait()) owe(SHELTER_COST);
    return Object.entries(short).map(([item, owed]) => ({ item, missing: owed - this.campStock(item), why: "the camp's next building" }))
      .filter(entry => entry.missing > 0);
  }

  // The next shelter could go up now: every bed is taken, food allows one more person, and stock covers it.
  shelterReady() {
    return this.shelters.length < SHELTER_CAP && this.freeBed() < 0 && this.peopleCount() < HOUSEHOLD_CREW_CAP && !this.householdShelterWait()
      && !this.growthKitWait() && this.campAffordable(SHELTER_COST);
  }

  // A camp plan the operator asked for opens through the camp goal's rest: a blueprint, or (households ticket 12) a field
  // toward a shelter they ordered, which otherwise waited its turn behind every other goal (v8 197: day 6.6 to 6.9).
  campRush(plan) {
    return Boolean(plan?.blueprint || plan?.forOrder);
  }

  // A bill plus the next stockpile's, while a stockpile site is left: fields dug early
  // must not spend the stone and wood the next stockpile needs, or storage fills and every station
  // waits to haul its output (measured on v7 197 and v8 Sparse).
  householdAffordable(cost) {
    if (this.extraPiles.length >= (this.map.sites.expansion?.length ?? 0)) return this.campAffordable(cost);
    const bill = { ...EXTRA_COST };
    for (const [item, count] of Object.entries(cost)) bill[item] = (bill[item] ?? 0) + count;
    return this.campAffordable(bill);
  }

  // Crops the crew may haul from the farm into storage: the slots left above a quarter kept free for
  // station output. A big harvest otherwise fills every slot and the stations stop; the rest waits
  // at the farm, still in the pantry, and the crew eats it from there.
  householdCropRoom() {
    const piles = this.piles().filter(pile => pile.inventory);
    const free = piles.reduce((sum, pile) => sum + this.stockpileFree(pile.id), 0);
    return Math.max(0, free - Math.ceil(piles.length * STOCKPILE_CAPACITY * CAMP_STORAGE_SHARE));
  }

  // A field when the daily crops fall short of a day's meals for the crew and one more person.
  householdFieldPlan(food) {
    if (this.farm?.status !== "commissioned" || this.fields.length >= FIELD_CAP || this.buildVetoed("field") || !food.ready
      || !this.householdAffordable(FIELD_COST)) return null;
    const plan = this.householdFood();
    // Households ticket 12: no field without ground for it, or the plan kept the camp goal from building anything else.
    if (plan.short <= 0 || !this.campFieldSite()) return null;
    const ordered = this.blueprints.some(entry => entry.kind === "shelter");
    const shelter = ordered ? "the shelter you ordered" : "the next settler";
    const after = Math.floor(this.cropsPerDay(1));
    return { kind: "field", ...ordered ? { forOrder: true } : {}, why: `The farm makes about ${Math.floor(plan.made)} crops a day and ${plan.people} people would eat about `
      + `${Math.ceil(plan.need)}, so ${shelter} needs ${plan.short} more a day. A field beside the farm brings it to about ${after} `
      + `(field ${this.fields.length + 1} of ${FIELD_CAP}).` };
  }
});
