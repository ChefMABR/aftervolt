"use strict";

// M5.8 Households ticket 3 `kitchen-fishery` (with `households: true`). Three fields feed about five
// people, so the crew stopped growing there. Now, once the fields are all dug and the crew still eats
// more than it grows, it builds a camp kitchen near camp: a pot of 2 crops (or 2 fish) and 1 wood
// becomes 3 stew, one meal each. Once the kitchen cooks, a fishing jetty on the shore opens fishing
// grounds near camp that refill like reed beds; the kitchen is their only customer.
// - The kitchen is an industry station (frontier/industry.js) with its own batch sizes (INDUSTRY.kitchen).
//   Its pot holds one kind of food at a time (`site.pot`); `site.cooked` counts the pots put on by kind,
//   so the save's crop, fish and wood accounting adds up. Its fire burns wood the crew cuts for it, kept in
//   the fuel slot like the furnace's charcoal (`industry-fuel` jobs from a tree, not from the pit).
// - The jetty is an industry station that never takes a batch; while it stands, fish grounds may be fished.
// - Workers eat stew before anything else (FOOD_ITEMS), and pick it up from a stockpile like crops.
// Everything here reads saved state, so a load decides the same.
frontierMixin(FrontierColony, class {
  kitchenOn() { return this.householdsOn(); }

  // Fishing grounds: shore tiles near camp, nearest first, clear of every fixed site and node, spread out and
  // reachable by the whole crew. Built in the constructor (after the reed beds), so a load rebuilds the same.
  fishGrounds() {
    if (!this.kitchenOn()) return [];
    const [cx, cy] = this.map.camp;
    const taken = new Set(this.nodes.map(node => frontierKey(node.tile)));
    for (const sites of Object.values(this.map.sites)) {
      for (const [x, y] of sites) for (const point of frontierFootprint([x, y], 3, 3, 0)) taken.add(frontierKey(point));
    }
    const spots = [];
    for (let y = Math.max(0, cy - FISH_RADIUS); y <= Math.min(this.map.height - 1, cy + FISH_RADIUS); y++) {
      for (let x = Math.max(0, cx - FISH_RADIUS); x <= Math.min(this.map.width - 1, cx + FISH_RADIUS); x++) {
        const tile = [x, y];
        if (taken.has(frontierKey(tile)) || frontierSameTile(tile, this.map.camp) || !this.walkable(tile)) continue;
        // Open water on two sides: a point or a bank, not a puddle's edge.
        const wet = frontierSteps.filter(([dx, dy]) => this.map.water(x + dx, y + dy)).length;
        if (wet < 2) continue;
        spots.push({ tile, distance: Math.abs(x - cx) + Math.abs(y - cy) });
      }
    }
    spots.sort((a, b) => a.distance - b.distance || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
    const grounds = [];
    for (const { tile } of spots) {
      if (grounds.some(ground => Math.abs(ground[0] - tile[0]) + Math.abs(ground[1] - tile[1]) < 4)) continue;
      if (this.workers.some(worker => this.route(worker.tile, tile) === null)) continue;
      grounds.push(tile);
      if (grounds.length === FISH_GROUNDS) break;
    }
    return grounds;
  }

  fishNodes() {
    return this.fishGrounds().map((tile, index) => ({ id: `fish-ground-${index + 1}`, item: "Fish", tile: [...tile],
      capacity: FISH_CAPACITY, remaining: FISH_CAPACITY, recovery: FISH_RECOVERY, recoveryTick: null, gathered: 0 }));
  }

  // Fish are caught only from a standing jetty. With fog on, only known deposits are open (frontier/scouting.js).
  nodeOpen(node) {
    return (node.item !== "Fish" || this.industry.jetty?.status === "commissioned") && (node.district || this.tileKnown(node.tile));
  }

  // The kitchen: once every field is dug and the crew (plus the next settler) still eats more than the farm grows.
  // The jetty: once the kitchen cooks and a fishing ground can be reached.
  kitchenWanted(kind) {
    if (!this.kitchenOn() || this.industry[kind] || this.buildVetoed(kind)) return false;
    if (kind === "jetty") {
      return this.industry.kitchen?.status === "commissioned"
        && this.nodes.some(node => node.item === "Fish" && this.route(this.map.camp, node.tile) !== null);
    }
    return this.farm?.status === "commissioned" && this.fields.length >= FIELD_CAP
      && this.fields.every(field => field.status === "commissioned") && this.householdFood().short > 0;
  }

  kitchenSite(kind) { return this.landSite(kind, kind === "jetty" ? "Fish" : "Crops"); }

  // The item a station is fed with: the kitchen's pot says crops or fish, the tar tank's dip reeds or fittings
  // (frontier/tar-goods.js), every other station has one input.
  industryInput(kind) {
    return kind === "kitchen" ? this.industry.kitchen?.pot ?? "Crops" : kind === "tar" ? this.dipInput() : INDUSTRY[kind].input;
  }

  // An empty pot with nothing on the way takes fish while a fishing ground has any, crops otherwise.
  kitchenChoosePot() {
    const site = this.industry.kitchen;
    if (!site || site.input || this.industryClaims("kitchen", "industry-input")) return;
    const fish = this.nodes.some(node => node.item === "Fish" && this.nodeOpen(node) && node.remaining > this.nodeClaims(node)
      && this.route(site.entrance, node.tile) !== null);
    site.pot = fish ? "Fish" : "Crops";
  }

  // Stew the crew has: stored, carried and waiting at the kitchen.
  stewHeld() {
    return this.stored("Stew") + this.carriedItem("Stew") + (this.industry.kitchen?.output ?? 0);
  }

  // Cumulative pots: one more while the stew in hand is under KITCHEN_STEW_PER_WORKER a worker.
  kitchenBatchTarget() {
    const site = this.industry.kitchen;
    if (!this.kitchenOn() || !site) return 0;
    const running = Number(this.industryOperator("kitchen")?.job.started === true);
    const held = this.stewHeld() + running * industryBatchOut("kitchen");
    return site.batches + running + Number(held < this.workers.length * KITCHEN_STEW_PER_WORKER);
  }

  // The fire's wood: cut straight from the trees into the kitchen's fuel slot (after the workshop the crew keeps no raw
  // wood in store, and the bench would take it), enough for the pots still owed, up to FURNACE_FUEL.
  chooseKitchenWood(worker, site, batches, operator) {
    const owed = batches - site.batches - Number(operator?.job.started ?? false);
    const missing = Math.min(FURNACE_FUEL, owed * KITCHEN_WOOD) - site.fuel - this.industryClaims("kitchen", "industry-fuel");
    return missing > 0 && this.chooseGather(worker, "Wood", missing, "industry-fuel", null, site);
  }

  // Put the pot on: count it by the food in it (the food and the wood are spent by the batch start in crew.js).
  startKitchenPot(site) {
    site.cooked[site.pot]++;
    // I1 Process ticket 3: a piped kitchen's pot takes water and makes one more stew (frontier/water-works.js).
    if (this.processOn()) site.wet = this.waterPot(site);
    if (site.cooked.Crops + site.cooked.Fish === 1) this.say("Camp", "The first pot of stew is on. Two crops now feed three.");
  }

  // Fish the grounds give in a sim day while the jetty stands: each refills a day after it is fished out.
  fishPerDay() {
    if (this.industry.jetty?.status !== "commissioned") return 0;
    const grounds = this.nodes.filter(node => node.item === "Fish" && this.route(this.map.camp, node.tile) !== null).length;
    return grounds * FISH_CAPACITY * this.dayTicks() * 60 / (FISH_RECOVERY + HOUSEHOLD_FARM_TURNAROUND);
  }

  // Meals made in a sim day: crops, and with the kitchen cooking, every pot of crops or fish goes half as far again.
  mealsPerDay() {
    const crops = this.cropsPerDay();
    if (this.industry.kitchen?.status !== "commissioned") return crops;
    return (crops + this.fishPerDay()) * industryBatchOut("kitchen") / industryBatchIn("kitchen");
  }

  // The panel's wait line for a standing kitchen or jetty, or null to use the usual one.
  kitchenWaiting(kind, site) {
    if (kind === "jetty") {
      const fish = this.nodes.filter(node => node.item === "Fish").reduce((sum, node) => sum + node.remaining, 0);
      return `The fishing grounds are open: ${fish} fish to catch for the kitchen.`;
    }
    if (site.batches >= this.industryBatchTarget(kind)) return `${this.stewHeld()} stew in hand, enough for now.`;
    return null;
  }
});
