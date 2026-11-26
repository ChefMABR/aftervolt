"use strict";

// Camp growth: once the drive is stored and the crew has spare hands, it builds the next
// building the camp is short of instead of standing idle on routine upkeep. Today that is a
// stockpile when storage is nearly full, or a field beside the farm (up to FIELD_CAP) that
// adds FIELD_YIELD crops to every harvest. The "camp" goal in goals.js opens and closes it.
frontierMixin(FrontierColony, class {
  campSite(id) {
    return this.fields.find(field => field.id === id) ?? this.extraPiles.find(pile => pile.id === id) ?? null;
  }

  campClaims(site, item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "camp-supply"
      && job.targetSite === site.id && job.item === item ? job.count : 0), 0);
  }

  // Crops the commissioned fields add to each harvest.
  fieldYield() {
    return this.fields.filter(field => field.status === "commissioned").length * FIELD_YIELD;
  }

  // Enough of each item in storage and in reachable deposits to pay the bill.
  campAffordable(cost) {
    return Object.entries(cost).every(([item, count]) => this.piles().reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0)
      + this.nodes.reduce((sum, node) => sum + (node.item === item ? Math.max(0, node.remaining - this.nodeClaims(node)) : 0), 0) >= count);
  }

  // Every crop harvested so far: the farm's own yield plus each field's.
  cropsGrown() {
    return (this.farm?.harvests ?? 0) * FARM_YIELD + this.fields.reduce((sum, field) => sum + field.harvests * FIELD_YIELD, 0);
  }

  campBuilding() {
    return this.fields.find(field => field.status !== "commissioned") ?? this.extraPiles.find(pile => !pile.inventory) ?? null;
  }

  // What the camp is short of right now, with the reason in plain words, or null. Storage
  // first (a full pile stalls every station), then food output.
  campPlan(food) {
    if (this.campBuilding()) return null;
    const piles = this.piles().filter(pile => pile.inventory);
    const capacity = piles.length * STOCKPILE_CAPACITY;
    const free = piles.reduce((sum, pile) => sum + this.stockpileFree(pile.id), 0);
    if (piles.length && free < capacity * CAMP_STORAGE_SHARE && this.campAffordable(EXTRA_COST)
      && this.extraPiles.length < (this.map.sites.expansion?.length ?? 0)) {
      return { kind: "stockpile", why: `Storage is nearly full: ${free} of ${capacity} slots free. Another stockpile adds ${STOCKPILE_CAPACITY} slots.` };
    }
    // A field only when the crew eats nearly every crop it grows and the store is low, so the
    // harvest grows with the crew's appetite instead of piling crops into storage.
    const crops = food.stock + food.farmFood;
    const wanted = this.workers.length * FIELD_CROPS_PER_WORKER;
    // Counted since the last field was dug, so each field has to prove the crew still eats its crop.
    const last = this.fields.at(-1);
    const grown = this.cropsGrown() - (last?.grownAt ?? 0);
    const eaten = this.cropMeals - (last?.eatenAt ?? 0);
    const harvests = this.farm?.harvests - (last?.harvestsAt ?? 0);
    if (this.farm?.status === "commissioned" && harvests >= 2 && this.fields.length < FIELD_CAP
      && food.ready && crops < wanted && eaten >= grown * FIELD_EATEN_SHARE && this.campAffordable(FIELD_COST)) {
      const perHarvest = FARM_YIELD + this.fieldYield();
      return { kind: "field", why: `The crew ate ${eaten} of the last ${grown} crops grown, and only ${crops} are stored `
        + `for ${this.workers.length} workers (it wants ${wanted}). Each harvest gives ${perHarvest}; a field beside the farm adds ${FIELD_YIELD} more `
        + `(field ${this.fields.length + 1} of ${FIELD_CAP}).` };
    }
    return null;
  }

  // Waterside 2 x 2 beds near the farm that keep every route open, nearest the farm first.
  campFieldSite() {
    const [fx, fy] = this.farm.tile;
    const nearWater = ([x, y]) => {
      for (let dy = -1; dy <= FARM_SIZE; dy++) {
        for (let dx = -1; dx <= FARM_SIZE; dx++) if (this.surface(x + dx, y + dy) === "water") return true;
      }
      return false;
    };
    const blocked = this.blockedTiles();
    const candidates = [];
    for (let y = fy - FIELD_RADIUS; y <= fy + FIELD_RADIUS; y++) {
      for (let x = fx - FIELD_RADIUS; x <= fx + FIELD_RADIUS; x++) {
        const footprint = frontierFootprint([x, y], FARM_SIZE, FARM_SIZE, 0);
        if (footprint.every(point => this.walkable(point, undefined, blocked)) && nearWater([x, y])) candidates.push([x, y]);
      }
    }
    return candidates.length ? this.chooseFootprint("farm", [this.farm.entrance], candidates) : null;
  }

  // Place the planned building. Returns its id, or null when no site fits.
  proposeCamp(worker, plan) {
    if (plan.kind === "stockpile") {
      const demand = [this.farm, this.bench, this.industry.furnace, this.industry.charcoal]
        .filter(site => site?.status === "commissioned").map(site => site.entrance);
      const site = this.chooseFootprint("expansion", demand);
      if (!site) return null;
      const id = this.placeStockpile(worker, site, plan.why);
      this.pile(id).camp = true;
      return id;
    }
    const site = this.campFieldSite();
    if (!site) return null;
    const id = `field-${this.fields.length + 1}`;
    this.fields.push({ id, kind: "field", tile: site.tile, entrance: site.entrance, orientation: site.orientation,
      sponsor: worker.name, reason: plan.why, proposedTick: this.tick, status: "supplying",
      staged: Object.fromEntries(Object.keys(FIELD_COST).map(item => [item, 0])), work: 0, trips: 0, harvests: 0 });
    this.cache.clear();
    this.navigationRevision++;
    this.note("field-proposed", worker, { site: id, tile: [...site.tile] });
    this.say(worker.name, `We have spare hands. I marked a field beside the farm at ${site.tile.join(",")}: ${plan.why}`);
    return id;
  }

  // Stage and build a field that is under way. Stockpiles use chooseExpansionWork.
  chooseCampWork(worker) {
    const field = this.fields.find(site => site.status === "supplying");
    if (!field || this.route(worker.tile, field.entrance) === null) return false;
    const target = { id: field.id, entrance: field.entrance, campSite: true };
    for (const [item, cost] of Object.entries(FIELD_COST)) {
      const missing = cost - field.staged[item] - this.campClaims(field, item);
      if (missing > 0 && (this.assignHaul(worker, "camp-supply", item, missing, target)
        || this.chooseGather(worker, item, missing, "camp-supply", null, target))) return true;
    }
    if (!Object.entries(FIELD_COST).every(([item, cost]) => field.staged[item] === cost)) return false;
    field.status = "building";
    worker.job = { stage: "build", purpose: "camp-build", targetSite: field.id };
    return true;
  }

  finishCampBuilding(worker, site) {
    // Start the next field's appetite count from here (campPlan).
    Object.assign(site, { grownAt: this.cropsGrown(), eatenAt: this.cropMeals, harvestsAt: this.farm.harvests });
    this.note("field-commissioned", worker, { site: site.id, tile: [...site.tile] });
    this.say(worker.name, `Field ${site.id.split("-")[1]} is dug. It grows with the farm crop and adds ${FIELD_YIELD} crops a harvest.`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "field commissioned";
  }
});
