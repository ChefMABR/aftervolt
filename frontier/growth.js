"use strict";

// Camp growth: once the drive is stored and the crew has spare hands, it builds the next
// building the camp is short of instead of standing idle on routine upkeep. Today that is a
// stockpile when storage is nearly full, or a field beside the farm (up to FIELD_CAP) that
// adds FIELD_YIELD crops to every harvest, or (part 2) a shelter near camp that lets one more
// worker join while food is plentiful. The "camp" goal in goals.js opens and closes it.
frontierMixin(FrontierColony, class {
  // The buildings camp growth stages itself (stockpiles go through construction.js).
  campSites() {
    return [...this.fields, ...this.shelters, ...this.cabins, ...this.bunkhouses];
  }

  // Where the camp reaches from: the campfire and every finished pile, home and station. Each building
  // pushes the build radius out with it, so a camp whose ring is full can still grow outward.
  campAnchors() {
    const built = [...this.extraPiles, ...this.homeSites(), ...Object.values(this.industry)]
      .filter(site => site?.status === "commissioned" && Array.isArray(site.tile)).map(site => site.tile);
    return [this.map.camp, ...built];
  }

  // Is the tile within `radius` of the camp, or of anything the camp has built?
  nearCamp(tile, radius) {
    return this.campAnchors().some(from => Math.max(Math.abs(tile[0] - from[0]), Math.abs(tile[1] - from[1])) <= radius);
  }

  // Every tile within `radius` of the camp or of a finished building, nearest camp first.
  campReachTiles(radius) {
    const seen = new Set();
    const tiles = [];
    for (const [ax, ay] of this.campAnchors()) {
      for (let y = ay - radius; y <= ay + radius; y++) {
        for (let x = ax - radius; x <= ax + radius; x++) {
          const key = frontierKey([x, y]);
          if (!seen.has(key)) { seen.add(key); tiles.push([x, y]); }
        }
      }
    }
    return tiles;
  }

  campSite(id) {
    return this.campSites().find(site => site.id === id) ?? this.extraPiles.find(pile => pile.id === id) ?? null;
  }

  campClaims(site, item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "camp-supply"
      && job.targetSite === site.id && job.item === item ? job.count : 0), 0);
  }

  // Crops the commissioned fields add to each harvest.
  fieldYield() {
    // I1 Process ticket 3: plus what irrigated fields add (frontier/water-works.js).
    return this.fields.filter(field => field.status === "commissioned").length * FIELD_YIELD + this.irrigatedYield();
  }

  // Enough of each item in storage and in reachable deposits to pay the bill.
  campAffordable(cost) {
    return Object.entries(cost).every(([item, count]) => this.piles().reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0)
      + this.nodes.reduce((sum, node) => sum + (node.item === item ? Math.max(0, node.remaining - this.nodeClaims(node)) : 0), 0) >= count);
  }

  // Every crop harvested so far: the farm's own yield plus each field's.
  cropsGrown() {
    return (this.farm?.harvests ?? 0) * FARM_YIELD + this.fields.reduce((sum, field) => sum + field.harvests * FIELD_YIELD, 0) + this.irrigatedCrops() - this.blightLost();
  }

  campBuilding() {
    return this.campSites().find(site => site.status !== "commissioned") ?? this.extraPiles.find(pile => !pile.inventory) ?? null;
  }

  // What the camp is short of right now, with the reason in plain words, or null. Storage
  // first (a full pile stalls every station), then food output.
  campPlan(food) {
    if (this.campBuilding()) return null;
    // An operator blueprint (frontier/blueprints.js) comes before the crew's own picks.
    const ordered = this.blueprints.length ? this.blueprintPlan(food) : null;
    if (ordered) return ordered;
    const piles = this.piles().filter(pile => pile.inventory);
    const capacity = piles.length * STOCKPILE_CAPACITY;
    const free = piles.reduce((sum, pile) => sum + this.stockpileFree(pile.id), 0);
    // Households: a growing crew wants room sooner, before the goods and a bigger harvest fill it, unless the next
    // shelter is waiting on nothing but its turn (ticket 12: stockpile after stockpile held v8 197 at 5 people for 13 days).
    const share = this.householdsOn() && !this.shelterReady() ? HOUSEHOLD_STORAGE_SHARE : CAMP_STORAGE_SHARE;
    if (piles.length && free < capacity * share && this.campAffordable(EXTRA_COST) && !this.buildVetoed("stockpile")
      && this.extraPiles.length < this.extraPileCap() && this.expansionSiteOpen()) {
      return { kind: "stockpile", why: `Storage is ${free < capacity * CAMP_STORAGE_SHARE ? "nearly full" : "filling up"}: ${free} of ${capacity} slots free. `
        + `Another stockpile adds ${STOCKPILE_CAPACITY} slots.` };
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
    // Households ticket 2 (frontier/households.js): fields follow crops made against meals eaten per day.
    const householdField = this.householdsOn() ? this.householdFieldPlan(food) : null;
    if (householdField) return householdField;
    if (!this.householdsOn() && this.farm?.status === "commissioned" && harvests >= 2 && this.fields.length < FIELD_CAP && !this.buildVetoed("field")
      && food.ready && crops < wanted && eaten >= grown * FIELD_EATEN_SHARE && this.campAffordable(FIELD_COST)) {
      const perHarvest = FARM_YIELD + this.fieldYield();
      return { kind: "field", why: `The crew ate ${eaten} of the last ${grown} crops grown, and only ${crops} are stored `
        + `for ${this.workers.length} workers (it wants ${wanted}). Each harvest gives ${perHarvest}; a field beside the farm adds ${FIELD_YIELD} more `
        + `(field ${this.fields.length + 1} of ${FIELD_CAP}).` };
    }
    // A shelter only while food is plentiful and no tool kit is owed: a newcomer is another mouth
    // and another set of tools to keep up.
    const plenty = this.workers.length * SHELTER_CROPS_PER_WORKER;
    // Stakes: a shelter that a settler left is filled again before another is built.
    // Households: food made per day and a day in the pantry instead of a stored-crop snapshot.
    const fed = this.householdsOn() ? this.householdShelterWait() === null : crops >= plenty;
    // Households ticket 4 (frontier/housing.js): housing is built only when every bed is taken; a free bed waits for its settler.
    const bedFree = this.householdsOn() ? this.freeBed() >= 0 || this.peopleCount() >= HOUSEHOLD_CREW_CAP : Boolean(this.vacantShelter());
    if (this.farm?.status === "commissioned" && this.shelters.length < SHELTER_CAP && !this.buildVetoed("shelter") && food.ready && fed
      && !bedFree && !this.growthKitWait() && this.campAffordable(SHELTER_COST)) {
      const name = FRONTIER_SETTLERS[this.shelters.length][0];
      const plentiful = this.householdsOn()
        ? this.industry.kitchen?.status === "commissioned"
          ? `the kitchen and fields make about ${Math.floor(this.mealsPerDay())} meals a day, enough for ${this.workers.length + 1} people`
          : `the farm makes about ${Math.floor(this.cropsPerDay())} crops a day, enough for ${this.workers.length + 1} people`
        : `${crops} crops stored for ${this.workers.length} workers`;
      const beds = this.householdsOn() ? `Every bed is taken (${this.workers.length} people, ${this.bedCount()} beds). ` : "";
      return { kind: "shelter", why: `${beds}Food is plentiful: ${plentiful}, and no tool kit is owed. `
        + `A shelter near camp lets ${name} join the crew (shelter ${this.shelters.length + 1} of ${SHELTER_CAP}).` };
    }
    const bunkhouse = this.householdsOn() ? this.bunkhousePlan(food, fed) : null;
    if (bunkhouse) return bunkhouse;
    // A cabin (M5.6 ticket 2): bricks in store upgrade the next shelter in place.
    return this.buildVetoed("cabin") ? null : this.cabinPlan(food);
  }

  // Shelter sites: 2 x 2 land near camp that keeps every route open, nearest camp first.
  campShelterSite() {
    const [cx, cy] = this.map.camp;
    const blocked = this.blockedTiles();
    const candidates = [];
    for (let y = cy - SHELTER_RADIUS; y <= cy + SHELTER_RADIUS; y++) {
      for (let x = cx - SHELTER_RADIUS; x <= cx + SHELTER_RADIUS; x++) {
        if (frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point => this.walkable(point, undefined, blocked))) candidates.push([x, y]);
      }
    }
    const near = candidates.length ? this.chooseFootprint("shelter", [this.map.camp], candidates) : null;
    if (near) return near;
    // The ring round camp is full: reach out from the buildings the camp already has.
    const wide = this.campReachTiles(SHELTER_RADIUS)
      .filter(tile => frontierFootprint(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point => this.walkable(point, undefined, blocked)));
    return wide.length ? this.chooseFootprint("shelter", [this.map.camp], wide) : null;
  }

  // Waterside 2 x 2 beds near the farm that keep every route open, nearest the farm first. With Drainage known
  // (frontier/first-techs.js) the water may be DRAIN_REACH tiles off: the crew ditches the ground between.
  campFieldSite() {
    const [fx, fy] = this.farm.tile;
    const drained = this.drainOn();
    const reach = drained ? DRAIN_REACH : 1;
    const nearWater = ([x, y]) => {
      for (let dy = -reach; dy < FARM_SIZE + reach; dy++) {
        for (let dx = -reach; dx < FARM_SIZE + reach; dx++) if (this.surface(x + dx, y + dy) === "water") return true;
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
    return candidates.length ? this.chooseFootprint("farm", [this.farm.entrance], candidates, { drained }) : null;
  }

  // Place the planned building. Returns its id, or null when no site fits.
  proposeCamp(worker, plan) {
    if (plan.kind === "stockpile") {
      const demand = [this.farm, this.bench, this.industry.furnace, this.industry.charcoal]
        .filter(site => site?.status === "commissioned").map(site => site.entrance);
      const site = plan.site ?? this.stockpileSite(demand);
      if (!site) return null;
      const id = this.placeStockpile(worker, site, plan.why);
      this.pile(id).camp = true;
      if (plan.blueprint) {
        this.pile(id).operator = true;
        this.takeBlueprint(plan.blueprint);
      }
      return id;
    }
    const field = plan.kind === "field";
    // A cabin stands where its shelter stands: same tiles, same door.
    const shelter = plan.kind === "cabin" ? this.shelters[this.cabins.length] : null;
    const site = plan.kind === "cabin" ? shelter && { tile: [...shelter.tile], entrance: [...shelter.entrance], orientation: shelter.orientation }
      : plan.site ?? (field ? this.campFieldSite() : this.campShelterSite());
    if (!site) return null;
    const list = field ? this.fields : plan.kind === "cabin" ? this.cabins : plan.kind === "bunkhouse" ? this.bunkhouses : this.shelters;
    const id = `${plan.kind}-${list.length + 1}`;
    list.push({ id, kind: plan.kind, tile: site.tile, entrance: site.entrance, orientation: site.orientation,
      sponsor: worker.name, reason: plan.why, proposedTick: this.tick, status: "supplying",
      staged: Object.fromEntries(Object.keys(this.campCost(plan.kind)).map(item => [item, 0])), work: 0, trips: 0,
      ...(field ? { harvests: 0 } : {}) });
    this.cache.clear();
    this.navigationRevision++;
    this.note(`${plan.kind}-proposed`, worker, { site: id, tile: [...site.tile] });
    if (plan.blueprint) this.takeBlueprint(plan.blueprint);
    // Drainage: a field whose door is not beside the bank stands on ditched ground.
    const ditch = field && !this.farmWaterAccess(site.entrance) ? ` We will ditch the ground to the bank to drain it.` : "";
    this.say(worker.name, plan.blueprint ? `On it. ${plan.why}${ditch}` : field ? `We have spare hands. I marked a field beside the farm at ${site.tile.join(",")}: ${plan.why}${ditch}`
      : plan.kind === "cabin" ? `We have bricks. I marked shelter ${list.length} for a cabin: ${plan.why}`
      : plan.kind === "bunkhouse" ? `We are out of beds. I marked a bunkhouse near camp at ${site.tile.join(",")}: ${plan.why}`
      : `We have food to spare. I marked a shelter near camp at ${site.tile.join(",")}: ${plan.why}`);
    return id;
  }

  // Stage and build a field or shelter that is under way. Stockpiles use chooseExpansionWork.
  chooseCampWork(worker) {
    const field = this.campSites().find(site => site.status === "supplying");
    if (!field || this.route(worker.tile, field.entrance) === null) return false;
    const target = { id: field.id, entrance: field.entrance, campSite: true };
    const bill = this.campCost(field.kind);
    for (const [item, cost] of Object.entries(bill)) {
      const missing = cost - field.staged[item] - this.campClaims(field, item);
      if (missing > 0 && (this.assignHaul(worker, "camp-supply", item, missing, target)
        || this.chooseGather(worker, item, missing, "camp-supply", null, target))) return true;
    }
    if (!Object.entries(bill).every(([item, cost]) => field.staged[item] === cost)) return false;
    field.status = "building";
    worker.job = { stage: "build", purpose: "camp-build", targetSite: field.id };
    return true;
  }

  finishCampBuilding(worker, site) {
    // Households ticket 4: a finished home is empty beds; settlers walk in for them (frontier/housing.js).
    if (this.householdsOn() && (site.kind === "shelter" || site.kind === "bunkhouse")) {
      this.emptyBeds(site);
      this.note(`${site.kind}-commissioned`, worker, { site: site.id, tile: [...site.tile] });
      this.say("Camp", site.kind === "bunkhouse" ? `Bunkhouse ${site.id.split("-")[1]} is up: ${BUNK_BEDS} beds are ready for settlers.`
        : `Shelter ${site.id.split("-")[1]} is up: a bed is ready for a settler.`);
      if (this.continuity.startedTick !== null) this.continuity.dirty = `${site.kind} built`;
      return;
    }
    if (site.kind === "shelter") {
      const settler = this.addSettler(site);
      this.note("shelter-commissioned", worker, { site: site.id, tile: [...site.tile] });
      this.note("settler-arrived", settler, { site: site.id });
      this.say("Camp", `${settler.name} arrived with a set of hand tools and moved into shelter ${site.id.split("-")[1]}.`);
      if (this.continuity.startedTick !== null) this.continuity.dirty = "settler arrived";
      return;
    }
    if (site.kind === "cabin") {
      this.note("cabin-commissioned", worker, { site: site.id, tile: [...site.tile] });
      this.say("Camp", `Shelter ${this.cabins.indexOf(site) + 1} is a brick cabin now. It is warmer and dry.`);
      if (this.continuity.startedTick !== null) this.continuity.dirty = "cabin built";
      return;
    }
    // Start the next field's appetite count from here (campPlan).
    Object.assign(site, { grownAt: this.cropsGrown(), eatenAt: this.cropMeals, harvestsAt: this.farm.harvests });
    this.note("field-commissioned", worker, { site: site.id, tile: [...site.tile] });
    this.say(worker.name, `Field ${site.id.split("-")[1]} is dug. It grows with the farm crop and adds ${FIELD_YIELD} crops a harvest.`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "field commissioned";
  }

  // The settler a commissioned shelter brings, in FRONTIER_SETTLERS order, standing at its door.
  // A loaded save rebuilds the same entry before it checks the saved crew.
  // Stakes ticket 3: a shelter holds at most SETTLER_OCCUPANTS settlers over time, each with their own name
  // (`settlerEntry`); the crew stays in shelter order, so a newcomer is slotted in, not pushed on the end.
  // Households ticket 4: `slot` is the bed (frontier/housing.js; bunkhouse beds follow the shelters), and an arriving
  // settler starts at the map edge with a walk to the bed's door. A load puts every settler where the save says.
  // Households ticket 6: a child who grew up in the bed keeps their own name (FRONTIER_CHILDREN), not the bed's next entry.
  addSettler(shelter, index = this.shelters.indexOf(shelter), arriving = false) {
    const grown = FRONTIER_CHILDREN.find(([entry]) => entry === this.bedRecord(index).settler);
    // Households ticket 10: the bed record names which candidate came (frontier/people.js `bedEntry`).
    const [name, color] = grown ?? this.bedEntry(index, (this.bedRecord(index).occupants ?? 1) - 1, this.bedRecord(index).settler);
    const [x, y] = arriving ? this.arrivalStart(shelter.entrance) : shelter.entrance;
    const job = arriving && !frontierSameTile([x, y], shelter.entrance) ? { stage: "arrive", purpose: "arrive", tile: [...shelter.entrance], work: 0 } : null;
    const settler = { name, color, tile: [x, y], x: x + 0.5, y: y + 0.5, energy: 78, meals: 0, job, nextTile: null,
      facing: "south", cargo: { ...frontierCounts(), Tools: 1 }, ...(this.skillsOn() ? { skills: grown ? {} : this.arrivalSkills(name) } : {}) };
    const at = FRONTIER_CREW.length + this.workers.filter(worker => this.bedOf(worker) >= 0 && this.bedOf(worker) < index).length;
    if (this.stakesOn()) this.moraleRecords().splice(at, 0, this.newMoraleRecord());
    this.workers.splice(at, 0, settler);
    return settler;
  }
});
