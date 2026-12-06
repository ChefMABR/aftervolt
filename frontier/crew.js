"use strict";

// Crew tick loop: decide, route, advance, step and work.
frontierMixin(FrontierColony, class {
  decide(worker) {
    // Stakes: a worker on a break, or one the Lift spirits goal sends to rest (frontier/morale.js).
    if (this.liftSpirits(worker)) return;
    if (worker.energy < 48) {
      if (this.eatCarried(worker)) return;
      if (this.chooseFoodPickup(worker)) return;
      if (this.chooseGather(worker, "Berries", 2, "forage")) return;
    }
    // Stakes ticket 5: a pit fire is put out first, by one worker.
    if (this.chooseFireWork(worker)) return;
    // Households ticket 6: a parent feeds and minds a hungry child at home (frontier/families.js).
    if (this.chooseCare(worker)) return;
    // Households ticket 7: a worn roof whose boards are paid is mended (frontier/rehousing.js).
    if (this.chooseRoofWork(worker)) return;
    // I1 Process ticket 5: a cabin or bunkhouse whose felt is paid is re-roofed with it (frontier/tar-goods.js).
    if (this.chooseFeltWork(worker)) return;
    // I2 Freight ticket 5: a hand at the second camp fills its depot first (frontier/outpost.js).
    if (this.chooseOutpostWork(worker)) return;
    this.propose(worker);
    const project = this.project;
    if (!project) return;
    if (project.status === "supplying") {
      for (const [item, required] of Object.entries(STOCKPILE_COST)) {
        const missing = required - project.staged[item] - this.projectClaims(item);
        if (missing > 0 && this.chooseGather(worker, item, missing, "project")) return;
      }
      if (Object.entries(STOCKPILE_COST).every(([item, count]) => project.staged[item] === count)) {
        project.status = "building";
        worker.job = { stage: "build", purpose: "project" };
      }
    } else if (project.status === "commissioned") {
      const food = this.foodReserve();
      if (!worker.cargo.Tools && (this.chooseToolKit(worker) || this.patchTools(worker))) return;
      if (food.ready && this.chooseWaystationWork(worker)) return;
      if (this.continuity.decision?.chosen === "food" && frontierFood(worker) < 2
        && (this.chooseFoodPickup(worker) || this.chooseGather(worker, "Berries", 2, "forage"))) return;
      this.proposeFarm(worker, food);
      // Households ticket 9: station, farm and build work go to a more skilled free worker (frontier/people.js).
      if (this.skilledChoice(worker, "farm", () => this.chooseFarmWork(worker))) return;
      if (frontierFood(worker) < 2 && this.chooseFoodPickup(worker)) return;
      this.proposeBench(worker, food);
      if (this.skilledChoice(worker, "craft", () => this.chooseBenchWork(worker, food))) return;
      if (worker.energy >= 48 && (this.chooseAlloyStorage(worker) || this.chooseFabricationStorage(worker))) return;
      if (!food.ready) {
        if (frontierFood(worker) < 2) this.chooseGather(worker, "Berries", 2, "forage");
        return;
      }
      if ((this.power.generator || this.powerReady()) && this.choosePowerWork(worker)) return;
      if (this.skilledChoice(worker, "craft", () => this.chooseWorkshopWork(worker))) return;
      // Households ticket 3: a shelter under way is supplied before station batches; the kitchen keeps every station
      // busy, and the next settler's home would otherwise wait for a quiet moment that never comes.
      if (this.householdsOn() && this.homeSites().some(site => site.status === "supplying") && this.skilledChoice(worker, "build", () => this.chooseCampWork(worker))) return;
      // I2 Freight ticket 2: one hand at a time lays paid gravel or fetches stone for it (frontier/roads.js).
      if (this.chooseRoadWork(worker)) return;
      // Ticket 3: one hand builds a paid handcart (frontier/handcarts.js).
      if (this.chooseCartWork(worker)) return;
      // Ticket 4: one hand builds a paid bridge (frontier/bridges.js).
      if (this.chooseBridgeWork(worker)) return;
      // Ticket 5: build the second camp, then carry its depot home (frontier/outpost.js).
      // Ticket 6: build the motor depot, then run its still (frontier/spirit.js).
      if (this.chooseOutpostBuild(worker) || this.chooseOutpostHaul(worker) || this.chooseFreightStone(worker) || this.chooseMotorWork(worker) || this.chooseWagonWork(worker) || this.chooseSpiritCan(worker) || this.chooseCanalWork(worker)) return;
      // M6 Research ticket 5, I1 ticket 1: samples, bench test and write-up at the field lab rank with station work.
      if (this.chooseLabWork(worker)) return;
      if (this.skilledChoice(worker, "craft", () => this.chooseIndustryWork(worker, food))) return;
      if (this.continuity.decision?.chosen !== "food" && this.skilledChoice(worker, "build", () => this.chooseExpansionWork(worker) || this.chooseCampWork(worker))) return;
      // Households ticket 8: a Tinkerer leaves clearing and planting to the others (frontier/people.js).
      if (!this.tinkererSkipsField(worker) && (this.chooseClearing(worker) || this.choosePlanting(worker))) return;
      if (this.chooseDistrictWork(worker)) return;
      if (this.chooseTradeWork(worker)) return;
      // M6 Research ticket 9: with nothing else to do, walk out and reveal unknown ground (frontier/scouting.js).
      if (this.chooseScouting(worker)) return;
      // A built workshop used to end the search here, so a crew with the drive stored had no
      // work path at all. Let them keep the line fed and gather for known demand instead.
      if (this.workshop) {
        if (frontierFood(worker) < 2) this.chooseGather(worker, "Berries", 2, "forage");
        return;
      }
      const piles = this.piles().filter(pile => pile.inventory && this.route(worker.tile, pile.entrance) !== null);
      const stocked = item => this.stored(item) + this.claimed("storage", item);
      const materials = ["Wood", "Stone"].filter(item => stocked(item) < BENCH_COST[item]);
      if (this.bench?.status === "commissioned" && this.bench.batches * BOARDS_PER_BATCH < BOARD_GOAL
        && stocked("Wood") < WOOD_PER_BATCH) materials.unshift("Wood");
      const items = [...new Set([...materials, ...["Clay", "Ore", "Wood", "Stone"].sort((a, b) => stocked(a) - stocked(b))])];
      const needed = this.bench?.status === "commissioned"
        ? this.benchFeedDemand() - this.freeStock("Wood") - this.claimed("storage", "Wood") : 0;
      if (piles.length && piles.every(pile => this.rawSpace(pile) <= 0) && needed > 0) {
        for (const pile of piles) if (this.chooseGather(worker, "Wood", Math.min(needed, this.stockpileFree(pile.id)), "storage", pile)) return;
      }
      for (const item of items) {
        const destinations = piles.filter(pile => this.rawSpace(pile) > 0)
          .sort((a, b) => this.haulDistance(worker, item, a) - this.haulDistance(worker, item, b));
        for (const pile of destinations) {
          if (this.chooseGather(worker, item, this.rawSpace(pile), "storage", pile)) {
            this.pressureSince = null;
            return;
          }
        }
      }
      this.considerExpansion(worker, piles, food);
      if (this.chooseExpansionWork(worker)) return;
    }
    if (frontierFood(worker) < 2 && this.chooseGather(worker, "Berries", 2, "forage")) return;
    if (this.foodReserve().ready) this.surveyForWorkshop(worker);
  }

  haulDistance(worker, item, pile) {
    return Math.min(...this.nodes.filter(node => node.item === item && node.remaining > this.nodeClaims(node))
      .map(node => (this.route(worker.tile, node.tile)?.length ?? Infinity)
        + (this.route(node.tile, pile.entrance)?.length ?? Infinity)));
  }

  jobTile(worker) {
    const { job } = worker;
    if (!job) return null;
    if (job.stage === "clear" || job.stage === "replant" || job.stage === "extinguish" || job.stage === "arrive" || job.stage === "care" || job.stage === "roof" || job.stage === "lab" || job.stage === "scout" || job.stage === "road" || job.stage === "cart" || job.stage === "bridge" || job.stage === "outpost" || job.stage === "depot" || job.stage === "distil" || job.stage === "wagon" || job.stage === "can" || job.purpose === "canal") return job.tile;
    // I2 Freight ticket 5: the second camp's depot (frontier/outpost.js).
    if (job.purpose === "outpost" && job.stage === "deliver" || job.purpose === "outpost-haul" && job.stage === "pickup") return this.outpost.entrance;
    if (job.purpose === "district-supply" && job.stage === "pickup") return this.pile(job.pileId).entrance;
    if (job.purpose === "district-supply" && job.stage === "deliver") return this.district.site.entrance;
    if (job.purpose === "waystation-build") return this.district.site.entrance;
    if (job.purpose === "post-supply" && job.stage !== "gather") return job.stage === "pickup" ? this.pile(job.pileId).entrance : this.market.post.entrance;
    if (job.purpose === "post-build") return this.market.post.entrance;
    if (job.purpose === "trade-out") return job.stage === "pickup" ? this.project.entrance : this.market.post.entrance;
    if (job.purpose === "trade-in") return job.stage === "pickup" ? this.market.post.entrance : this.pile(job.pileId).entrance;
    if (job.stage === "gather" || job.stage === "survey") return this.nodes.find(node => node.id === job.node).tile;
    if (job.purpose === "power-fuel" && job.stage === "pickup") return this.industry.charcoal.entrance;
    if (job.purpose === "logistics-supply" && job.stage === "pickup") return this.pile(job.pileId).entrance;
    if (job.purpose === "logistics-supply" || job.purpose === "logistics-build") return this.logistics.leg.tile;
    if (job.purpose === "manifold-build") return this.logistics.leg.tiles[this.manifold.tileIndex];
    if (job.purpose === "wood-supply" && job.stage === "pickup") return this.pile(job.pileId).entrance;
    if (job.purpose === "wood-supply" || job.purpose === "wood-build") return this.logistics.wood.tile;
    if (job.purpose === "power-supply" && job.stage === "pickup") return this.pile(job.pileId).entrance;
    if (job.purpose === "power-fuel" || job.purpose === "power-build" || job.purpose === "power-supply") return this.powerEntrance(job.powerSite);
    if (job.purpose === "farm" || job.purpose === "farm-seed" || job.purpose === "farm-meal"
      || job.purpose === "farm-supply" && job.stage === "deliver" || job.purpose === "farm-stock" && job.stage === "pickup") return this.farm.entrance;
    if (job.station && (job.purpose === "fabricate" || job.purpose === "workshop" || job.stage === "deliver" && job.purpose !== "fabrication-store"
      || job.stage === "pickup" && job.purpose === "fabrication-store")) return this[job.station].entrance;
    if (job.purpose === "industry-fuel" && job.stage === "pickup") return this.industry.charcoal.entrance;
    if (job.machine && (job.purpose === "industry" || job.purpose === "industry-store" && job.stage === "pickup"
      || job.purpose !== "industry-store" && job.stage === "deliver")) return this.industry[job.machine].entrance;
    const bench = job.purpose === "bench"
      || (job.purpose === "bench-supply" || job.purpose === "bench-input") && job.stage === "deliver"
      || job.purpose === "board-store" && job.stage === "pickup";
    if (bench) return this.bench.entrance;
    if (job.purpose === "pile" || job.purpose === "pile-supply" && job.stage === "deliver")
      return this.pile(job.targetPile).entrance;
    if (job.purpose === "camp-build" || job.purpose === "camp-supply" && job.stage === "deliver")
      return this.campSite(job.targetSite).entrance;
    return this.pile(job.pileId).entrance;
  }

  workerRoute(worker) {
    const target = this.jobTile(worker);
    if (!target) return worker.nextTile ? [worker.nextTile] : [];
    const from = worker.nextTile || worker.tile;
    const route = this.route(from, target) || [];
    return worker.nextTile ? [worker.nextTile, ...route] : route;
  }

  advance(worker, distance) {
    const [x, y] = worker.nextTile.map(axis => axis + 0.5);
    const dx = x - worker.x;
    const dy = y - worker.y;
    if (dx || dy) worker.facing = dx > 0 ? "east" : dx < 0 ? "west" : dy < 0 ? "north" : "south";
    const length = Math.abs(dx) + Math.abs(dy);
    if (length <= distance) {
      this.countTraffic(worker.nextTile);
      Object.assign(worker, { x, y, tile: worker.nextTile, nextTile: null });
    } else {
      worker.x += dx * distance / length;
      worker.y += dy * distance / length;
    }
  }

  step() {
    this.tick++;
    this.settlePower();
    this.advanceFuelLeg();
    this.advanceSplitter();
    this.advanceManifold();
    this.advanceWoodFeed();
    this.advanceCharcoalPit();
    // I1 Process ticket 3: the shore pump and the pond (frontier/water-works.js).
    this.advanceFluids();
    this.advanceMarket();
    this.advanceQuestions();
    if (this.farm?.crop === "growing" && this.tick >= this.farm.readyTick) {
      this.farm.crop = "ready";
      if (this.continuity.startedTick !== null) this.continuity.dirty = "crop ripened";
      this.say("Camp", "The Frontier crop is ready to harvest.");
    }
    for (const node of this.nodes) {
      if (node.recoveryTick === this.tick) {
        node.recoveryTick = null;
        node.remaining = node.capacity;
        this.say("Camp", node.item === "Clay" ? "A clay bank has silted up again." : node.item === "Sand" ? "A sand bar has washed back." : node.item === "Reeds" ? "A reed bed has grown back." : node.item === "Fish" ? "The fish are back at a fishing ground." : "A berry patch is ripe again.");
      }
    }
    this.advanceForestry();
    this.advanceComforts();
    this.advanceUpkeep();
    // Felt before boards: a leaking roof takes felt when the store has it (frontier/tar-goods.js).
    this.advanceTarGoods();
    this.advanceRehousing();
    this.advanceRoads();
    this.advanceCarts();
    this.advanceBridges();
    this.advanceOutpost();
    this.advanceMotorDepot();
    this.advanceWagon();
    this.advanceCanal();
    this.advanceProjects();
    this.advanceResearchPicks();
    this.advanceMorale();
    // Households ticket 5: births and households before a settler may take a free bed.
    this.advanceHouseholds();
    this.advanceHousing();
    this.advanceStakes();
    // M6.5 Relay ticket 3: the mast hears the relay's beacon (frontier/relay.js).
    this.advanceRelay();
    // M6.5 Relay ticket 1: firsts and the tick each was reached; reads only (frontier/milestones.js).
    this.advanceMilestones();
    // M6.5 Relay ticket 9: the scenario's target or day limit; reads the milestones (frontier/scenarios.js).
    this.advanceScenario();
    // M6.5 Relay ticket 7: one row a day for the colony charts; reads only (frontier/chronicle.js).
    this.advanceChronicle();
    this.reassessColony();
    for (const worker of this.workers) {
      // A set worn out before the drive was stored gives out at the worker's next idle moment.
      if (!worker.job && worker.toolWear === TOOL_WEAR_USES) this.breakWornTools(worker);
      if (worker.job?.stage === "deliver" && this.continuity.startedTick !== null) this.rerouteStockHaul(worker);
      const blocked = worker.job && !worker.nextTile && this.route(worker.tile, this.jobTile(worker)) === null;
      worker.energy = Math.max(0, worker.energy - (worker.job && !blocked ? 0.88 : 0.25) / 60);
      // Pressure work sends workers to far deposits, and a meal used to wait for the end of the
      // job. After the drive, a worker running low eats carried food on the way instead. Before
      // the drive the same holds once a worker is nearly spent (HUNGER_FLOOR), which only long
      // first-day trips reach (v7 seed 197 hit 0 energy on a far wood delivery).
      if (worker.job && worker.energy < (this.continuity.startedTick !== null ? 24 : HUNGER_FLOOR)) this.eatCarried(worker);
      const effort = (0.32 + 0.68 * Math.min(worker.energy / 50, 1)) * this.moraleEffort(worker);
      if (worker.nextTile) {
        this.advance(worker, 1.9 * this.haulEffort(worker, effort) * this.walkPace(worker) / 60);
        continue;
      }
      if (worker.job && this.closedTiles.size) {
        this.releaseBlockedPickup(worker);
        // A blocked approach must not hold an operator slot before any ingredients are paid, nor the field lab's bench
        // (its progress is in the project, so nothing is lost).
        if (worker.job && ["craft", "process", "fabricate", "lab"].includes(worker.job.stage) && !worker.job.started
          && this.route(worker.tile, this.jobTile(worker)) === null) {
          this.note("operator-released", worker, { machine: worker.job.stage === "lab" ? "lab" : worker.job.machine ?? worker.job.station ?? "bench" });
          worker.job = null;
        }
      }
      const reconsidered = !worker.job;
      if (reconsidered) this.decide(worker);
      const route = worker.job ? this.route(worker.tile, this.jobTile(worker)) : null;
      if (this.idleTrace) this.observeIdle(worker, route, reconsidered);
      if (!route) continue;
      if (route.length) {
        worker.nextTile = route[0];
        this.advance(worker, 1.9 * this.haulEffort(worker, effort) * this.walkPace(worker) / 60);
        continue;
      }
      // Households ticket 9: practice in the job's family speeds the work (frontier/people.js).
      this.work(worker, this.skilledEffort(worker, effort));
      if (this.continuity.dirty || this.continuity.startedTick === null && this.stored("Drive assemblies")) this.reassessColony();
      if (this.idleTrace && !worker.job) this.observeIdle(worker, null, false);
    }
    // A clearing, scout trip or ruin search whose tile was built on this step is given up (a save may not hold one).
    for (const worker of this.workers) {
      const job = worker.job;
      if (job?.stage === "scout" || job?.stage === "road" ? !this.walkable(job.tile) : job?.stage === "clear" && this.blockedTiles().has(frontierKey(job.tile))) worker.job = null;
    }
    // M6 Research ticket 9: everyone sees the ground round where they stand (frontier/scouting.js).
    this.advanceFog();
  }

  // Food a delivery or haul job is carrying for someone else is not the worker's to eat.
  eatCarried(worker) {
    const job = worker.job;
    const reserved = food => job && job.stage === "deliver" && job.item === food ? job.count : 0;
    const item = FOOD_ITEMS.find(food => worker.cargo[food] - reserved(food) > 0);
    if (!item) return false;
    worker.cargo[item]--;
    if (item === "Crops") this.cropMeals++;
    else if (item === "Stew") this.stewMeals++;
    else if (item === "Berries") this.berryMeals++;
    else this.rationMeals++;
    worker.meals++;
    worker.energy = Math.min(100, worker.energy + 56);
    this.moraleMeal(worker);
    this.note("meal", worker, { item });
    return true;
  }

  releaseBlockedPickup(worker) {
    const { job, tile } = worker;
    if (!["gather", "pickup"].includes(job.stage)
      || !INTO_PILE.includes(job.purpose) && !OUT_OF_PILE.includes(job.purpose)
      && job.purpose !== "industry-fuel" && job.purpose !== "power-supply" && job.purpose !== "power-fuel"
      && job.purpose !== "logistics-supply" && job.purpose !== "wood-supply" && job.purpose !== "district-supply") return;
    const source = this.jobTile(worker);
    const meal = job.purpose === "stock-meal";
    const destination = meal ? source : this.jobTile({ job: { ...job, stage: "deliver" } });
    if (this.route(tile, source) && this.route(source, destination)) return;
    worker.job = null;
    this.note("pile-haul-released", worker, { item: job.item, count: job.count, pileId: job.pileId ?? PRIMARY_PILE });
    this.say(worker.name, `Route closed before pickup. Released the ${job.item} haul and its reservations.`);
  }

  work(worker, effort) {
    const job = worker.job;
    // Households ticket 4: a settler walking in from the map edge has reached their bed.
    if (job.stage === "arrive") return this.finishArrival(worker);
    if (job.stage === "care") {
      job.work += effort;
      if (job.work >= this.workTicks(CHILD_CARE_WORK)) this.finishCare(worker);
      return;
    }
    // Households ticket 7: mending a worn roof (frontier/rehousing.js).
    if (job.stage === "roof") { job.work += effort; if (job.work >= this.workTicks(ROOF_MEND_WORK)) this.finishRoof(worker); return; }
    // M6 Research ticket 5: a bench test or write-up shift at the field lab (frontier/projects.js).
    if (job.stage === "lab") return this.labShift(worker, effort);
    // M6 Research ticket 9: a scout looks round at the edge of the known ground (frontier/scouting.js).
    if (job.stage === "scout") { job.work += effort; if (job.work >= this.workTicks(SCOUT_WORK)) this.finishScouting(worker); return; }
    if (job.stage === "road") { job.work += effort; if (job.work >= this.workTicks(ROAD_WORK)) this.finishRoad(worker); return; }
    if (job.stage === "cart") { job.work += effort; if (job.work >= this.workTicks(CART_WORK)) this.finishCart(worker); return; }
    if (job.stage === "depot" || job.stage === "distil" || job.stage === "wagon" || job.stage === "can") { this.motorWork(worker, effort); return; }
    if (job.purpose === "canal") { this.canalWork(worker, effort); return; }
    if (job.stage === "outpost") { job.work += effort; if (job.work >= this.workTicks(OUTPOST_WORK)) this.finishOutpost(worker); return; }
    if (job.stage === "bridge") { job.work += effort; if (job.work >= this.bridgeWork(this.bridges.list.find(entry => entry.status === "paid"))) this.finishBridge(worker); return; }
    if (job.stage === "clear") {
      job.work += effort;
      if (job.work >= this.workTicks(SPACE_CLEAR_WORK)) this.finishClearing(worker);
      return;
    }
    if (job.stage === "replant") {
      job.work += effort;
      if (job.work >= this.workTicks(TREE_PLANT_WORK)) this.finishPlanting(worker);
      return;
    }
    if (job.stage === "extinguish") {
      job.work += effort;
      if (job.work >= this.workTicks(FIRE_OUT_WORK)) this.finishFire(worker);
      return;
    }
    if (job.stage === "survey") {
      job.work += effort;
      if (job.work < this.workTicks(60)) return;
      this.surveys[job.node] = this.tick;
      this.note("surveyed", worker, { node: job.node, purpose: "workshop" });
      worker.job = null;
      return;
    }
    if (FARM_JOBS.includes(job.stage)) {
      job.work += effort;
      if (job.work < this.workTicks(120)) return;
      const farm = this.farm;
      if (job.stage === "plant") {
        farm.seed--;
        farm.plantedTick = this.tick;
        this.note("farm-planted", worker);
      } else if (job.stage === "water") {
        farm.readyTick = this.tick + this.workTicks(FARM_GROW_TICKS);
        farm.crop = "growing";
        this.note("farm-watered", worker, { readyTick: farm.readyTick });
      } else {
        // Camp growth: each commissioned field ripens with the farm crop and adds to the harvest.
        const fields = this.fields.filter(field => field.status === "commissioned");
        for (const field of fields) field.harvests++;
        // Stakes ticket 5: a forecast blight takes half of this harvest.
        // I1 Process ticket 3: fields in reach of the water pipe take water and give more (frontier/water-works.js).
        const total = FARM_YIELD + fields.length * FIELD_YIELD + this.irrigateHarvest(fields);
        const blighted = this.blightHit(total);
        farm.food += total - blighted;
        farm.seed++;
        farm.crop = "harvested";
        farm.plantedTick = null;
        farm.readyTick = null;
        farm.harvestTick = this.tick;
        farm.harvests++;
        if (this.continuity.startedTick !== null) this.continuity.dirty = "harvest arrived";
        this.note("farm-harvested", worker, { count: total - blighted });
      }
      worker.job = null;
      return;
    }
    if (job.stage === "gather") {
      const node = this.nodes.find(source => source.id === job.node);
      job.work += effort;
      if (job.work < this.gatherWork(node)) return;
      node.remaining -= job.count;
      node.gathered += job.count;
      if (!node.remaining && node.recovery) node.recoveryTick = this.tick + node.recovery;
      worker.cargo[job.item] += job.count;
      this.harvested[job.item] += job.count;
      this.note("gathered", worker, { item: job.item, count: job.count, node: node.id });
      if (!node.remaining) {
        this.note("depleted", worker, { node: node.id, item: node.item });
        this.say(worker.name, node.cache ? "The cache is empty." : node.item + " source depleted. " + (node.recovery ? "The patch can recover." : "Looking for another source."));
        this.keepTreeSeeds(worker, node);
      }
      if (["Wood", "Ore"].includes(job.item)) this.wearTools(worker);
      if (job.purpose === "forage") worker.job = null;
      else { job.stage = "deliver"; job.work = 0; }
      return;
    }
    if (job.stage === "pickup") {
      if (job.purpose === "trade-out" || job.purpose === "trade-in") {
        this.pickupShipment(worker);
        return;
      }
      if (job.purpose === "fabrication-store") this.fabricationBuffers(job.station).output[job.item] -= job.count;
      else if (job.purpose === "industry-fuel" || job.purpose === "power-fuel") this.industry.charcoal.output -= job.count;
      else if (job.purpose === "industry-store") this.industry[job.machine].output -= job.count;
      else if (job.purpose === "board-store") this.bench.output -= job.count;
      else if (job.purpose === "outpost-haul") this.outpost.depot[job.item] -= job.count;
      else if (["farm-stock", "farm-meal"].includes(job.purpose)) this.farm.food -= job.count;
      else if (!this.takeFromPile(job)) { worker.job = null; return; }
      worker.cargo[job.item] += job.count;
      if (job.purpose === "tool-kit") {
        this.fitToolKit(worker);
        return;
      }
      if (["farm-meal", "stock-meal"].includes(job.purpose)) worker.job = null;
      else job.stage = "deliver";
      const pickupType = job.purpose === "logistics-supply" ? "logistics-delivered"
        : job.purpose === "power-fuel" || job.purpose === "power-supply" ? "power-delivered"
        : job.station ? "fabrication-pickup" : job.machine ? "industry-pickup"
          : job.purpose.startsWith("farm") || job.purpose === "stock-meal" ? "farm-pickup" : "bench-pickup";
      this.note(pickupType, worker, { item: job.item, count: job.count, purpose: job.purpose, machine: job.machine });
      return;
    }
    if (job.stage === "craft") {
      const bench = this.bench;
      if (!job.started) {
        this.countGoodsBatch("bench");
        bench.input -= WOOD_PER_BATCH;
        job.started = true;
      }
      job.work += effort;
      if (job.work < this.workTicks(CRAFT_WORK)) return;
      bench.output += BOARDS_PER_BATCH;
      bench.batches++;
      this.note("boards-crafted", worker, { count: BOARDS_PER_BATCH });
      this.wearTools(worker);
      worker.job = null;
      return;
    }
    if (job.stage === "fabricate") {
      const recipe = FABRICATION[job.recipe];
      const buffers = this.fabricationBuffers(job.station);
      if (!job.started) {
        for (const [item, count] of Object.entries(recipe.inputs)) buffers.input[item] -= count;
        job.started = true;
      }
      const scale = job.station === "workshop" ? this.workshopEffortScale() : 1;
      job.work += effort * scale;
      if (job.work < this.workTicks(this.fabricationWork(job))) return;
      buffers.output[recipe.output] += recipe.count;
      this.fabrication.batches[job.recipe]++;
      this.note("fabricated", worker, { recipe: job.recipe, item: recipe.output, count: recipe.count });
      this.wearTools(worker);
      worker.job = null;
      return;
    }
    if (job.stage === "process") {
      const site = this.industry[job.machine];
      const recipe = INDUSTRY[job.machine];
      if (!job.started) {
        // The kitchen's wood goes on the fire as the pot goes on (frontier/kitchen.js).
        if (job.machine === "kitchen") this.startKitchenPot(site);
        // I1 Process ticket 4: the retort takes its water first, or the batch does not go on (frontier/retort.js). Ticket
        // 5: so does a dip at the tar tank with its tar (frontier/tar-goods.js).
        // Ticket 7: so does the leach with its water (frontier/leaching.js).
        if (job.machine === "retort" && !this.startRetort() || job.machine === "tar" && !this.startDip() || job.machine === "leach" && !this.startLeach()
          || job.machine === "wash" && !this.startSoap() || job.machine === "cell" && !this.startCell()) {
          worker.job = null;
          return;
        }
        this.countGoodsBatch(job.machine);
        // Ticket 7: a kiln batch with grit loaded takes less clay (frontier/leaching.js).
        site.input -= this.takeBatchInput(job.machine);
        site.fuel -= recipe.fuel;
        job.started = true;
      }
      job.work += effort;
      if (job.work < this.workTicks(job.machine === "retort" ? this.retortWork() : recipe.work)) return;
      // I1 Process ticket 3: a pot that took water gives one more stew (frontier/water-works.js). Ticket 4: the retort
      // pours into the pit's bin and the tar tank (frontier/retort.js).
      if (job.machine === "retort") this.pourRetort(worker);
      else site.output += industryBatchOut(job.machine) + this.potWater(site);
      // Ticket 7: the leach's lye goes into its vat (frontier/leaching.js).
      if (job.machine === "leach") this.pourLeach(worker);
      site.batches++;
      // M6 Research ticket 8: the mast's batch is a call to the caravan (frontier/radio-mast.js).
      if (job.machine === "mast") this.mastCalled(worker);
      // M6.5 Relay ticket 3: the footing's last shift finishes stage 1 (frontier/relay.js).
      if (job.machine === "relay") this.relayShift(worker);
      // Ticket 6: a keeper's shift at the transmitter keeps the relay (frontier/relay-signal.js).
      if (job.machine === "transmitter") this.keeperShift(worker);
      // M6 Research ticket 3: the loom counts its batches by weave (frontier/lab-supplies.js), the tar tank by dip.
      if (site.woven) site.woven[site.weave]++;
      this.note("industry-processed", worker, { machine: job.machine, item: this.industryOutput(job.machine), count: industryBatchOut(job.machine) });
      this.wearTools(worker);
      worker.job = null;
      return;
    }
    if (job.stage === "build") {
      if (job.purpose === "post-build") {
        const post = this.market.post;
        const buildTicks = this.workTicks(TRADE_POST_WORK);
        post.work = Math.min(buildTicks, post.work + effort);
        if (post.work < buildTicks) return;
        this.commissionTradePost(worker);
        worker.job = null;
        return;
      }
      if (job.purpose === "waystation-build") {
        const site = this.district.site;
        const buildTicks = this.workTicks(180);
        site.work = Math.min(buildTicks, site.work + effort);
        if (site.work < buildTicks) return;
        this.openDistrict(worker);
        worker.job = null;
        return;
      }
      if (job.purpose === "logistics-build") {
        const leg = this.logistics.leg;
        const buildTicks = this.workTicks(180);
        leg.work = Math.min(buildTicks, leg.work + effort);
        if (leg.work < buildTicks) return;
        leg.status = "commissioned";
        leg.commissionedTick = this.tick;
        this.note("logistics-commissioned", worker, { site: "fuel-leg" });
        this.say(worker.name, "The fuel belt is in. It moves charcoal only while its tiles sit in a live stake square.");
        worker.job = null;
        return;
      }
      if (job.purpose === "manifold-build") {
        this.workManifold(worker, effort);
        return;
      }
      if (job.purpose === "splitter-build") {
        const splitter = this.logistics.splitter;
        const buildTicks = this.workTicks(180);
        splitter.work = Math.min(buildTicks, splitter.work + effort);
        if (splitter.work < buildTicks) return;
        splitter.status = "commissioned";
        splitter.commissionedTick = this.tick;
        this.note("splitter-commissioned", worker, { site: "splitter" });
        this.say(worker.name, "The splitter is in. Charcoal now feeds both the furnace and the generator.");
        worker.job = null;
        return;
      }
      if (job.purpose === "wood-build") {
        const feed = this.logistics.wood;
        const buildTicks = this.workTicks(180);
        feed.work = Math.min(buildTicks, feed.work + effort);
        if (feed.work < buildTicks) return;
        feed.status = "commissioned";
        feed.commissionedTick = this.tick;
        this.note("wood-commissioned", worker, { site: "wood-feed" });
        this.say(worker.name, "The wood belt is in. The charcoal pit can run a batch with nobody standing on it.");
        worker.job = null;
        return;
      }
      if (job.purpose === "power-build") {
        const site = this.powerSite(job.powerSite);
        const buildTicks = this.workTicks(180);
        site.work = Math.min(buildTicks, site.work + effort);
        if (site.work < buildTicks) return;
        site.status = "commissioned";
        site.commissionedTick = this.tick;
        this.note("power-commissioned", worker, { site: job.powerSite });
        this.say(worker.name, job.powerSite === "generator"
          ? "The generator is commissioned. It burns charcoal only while the workshop draws power."
          : "A camp stake is up. It powers only the square around it.");
        worker.job = null;
        return;
      }
      const bench = job.purpose === "bench";
      const farm = job.purpose === "farm";
      const camp = job.purpose === "camp-build";
      const site = job.station === "workshop" ? this.workshop : job.machine ? this.industry[job.machine] : farm ? this.farm : bench ? this.bench : job.purpose === "pile" ? this.pile(job.targetPile) : camp ? this.campSite(job.targetSite) : this.project;
      const buildTicks = this.workTicks(180);
      site.work = Math.min(buildTicks, site.work + effort);
      if (site.work < buildTicks) return;
      site.status = "commissioned";
      site.commissionedTick = this.tick;
      if (camp) {
        this.finishCampBuilding(worker, site);
        worker.job = null;
        return;
      }
      // I1 Process ticket 3: a pond's level starts full; the tank's pipe is laid (frontier/water-works.js).
      if (job.machine === "pump") this.pumpCommissioned();
      if (job.purpose === "project") this.storage = frontierCounts();
      if (job.purpose === "pile") {
        site.inventory = frontierCounts();
        if (this.continuity.startedTick !== null) this.continuity.dirty = "stockpile commissioned";
      }
      this.note(job.station === "workshop" ? "workshop-commissioned" : job.machine ? "industry-commissioned" : farm ? "farm-commissioned" : bench ? "bench-commissioned" : "commissioned", worker, { tile: [...site.tile], pileId: site.id, machine: job.machine });
      this.say(worker.name, job.station === "workshop" ? "The workshop is ready to make a drive assembly." : job.machine ? INDUSTRY[job.machine].label + " is ready for deliveries." : farm ? "The waterside farm plot is ready for planting."
        : bench ? "The workbench is ready. Haul wood to its intake." : "The 2 x 2 stockpile is ready for deliveries.");
      if (job.machine === "tank") this.layTankPipe(worker);
    } else {
      worker.cargo[job.item] -= job.count;
      if (job.purpose === "fabrication-input") this.fabricationBuffers(job.station).input[job.item] += job.count;
      else if (job.purpose === "workshop-supply") {
        this.workshop.staged[job.item] += job.count;
        this.workshop.trips++;
      } else if (job.purpose === "project") {
        this.project.staged[job.item] += job.count;
        this.project.trips++;
      } else if (job.purpose === "bench-supply") {
        this.bench.staged[job.item] += job.count;
        this.bench.trips++;
      } else if (job.purpose === "bench-input") {
        this.bench.input += job.count;
      } else if (job.purpose === "farm-supply") {
        this.farm.staged.Wood += job.count;
        this.farm.trips++;
      } else if (job.purpose === "farm-seed") {
        this.farm.seed += job.count;
      } else if (job.purpose === "industry-supply") {
        const site = this.industry[job.machine];
        site.staged[job.item] += job.count;
        site.trips++;
      } else if (job.purpose === "industry-input") {
        // I1 Process ticket 7: grit carried to the kiln is loaded beside its clay (frontier/leaching.js).
        if (job.item === "Grit") this.leaching.kilnGrit += job.count;
        else this.industry[job.machine].input += job.count;
      } else if (job.purpose === "industry-sample") {
        this.deliverLabSample(job);
      } else if (job.purpose === "industry-fuel") {
        this.industry[job.machine ?? "furnace"].fuel += job.count;
      } else if (job.purpose === "power-supply") {
        const site = this.powerSite(job.powerSite);
        site.staged[job.item] += job.count;
        site.trips++;
        this.note("power-delivered", worker, { item: job.item, count: job.count, site: job.powerSite });
      } else if (job.purpose === "power-fuel") {
        this.power.generator.fuel += job.count;
        this.note("power-refueled", worker, { count: job.count });
        this.say(worker.name, `Delivered ${job.count} charcoal to the generator.`);
      } else if (job.purpose === "logistics-supply") {
        this.logistics.leg.staged.Fittings += job.count;
        this.logistics.leg.trips++;
        this.note("logistics-delivered", worker, { item: job.item, count: job.count });
      } else if (job.purpose === "wood-supply") {
        this.logistics.wood.staged.Wood += job.count;
        this.logistics.wood.trips++;
        this.note("wood-delivered", worker, { item: job.item, count: job.count });
      } else if (job.purpose === "district-supply") {
        this.deliverDistrict(worker);
      } else if (job.purpose === "outpost") {
        this.deliverOutpost(worker);
      } else if (job.purpose === "post-supply") {
        this.market.post.staged[job.item] += job.count;
        this.market.post.trips++;
        this.note("post-delivered", worker, { item: job.item, count: job.count });
      } else if (job.purpose === "trade-out") {
        this.deliverShipment(worker);
      } else if (job.purpose === "trade-in") {
        this.pile(job.pileId).inventory[job.item] += job.count;
        this.finishShipment(this.shipment(job.shipment), worker);
      } else if (job.purpose === "pile-supply") {
        const pile = this.pile(job.targetPile);
        pile.staged[job.item] += job.count;
        pile.trips++;
      } else if (job.purpose === "camp-supply") {
        const site = this.campSite(job.targetSite);
        site.staged[job.item] += job.count;
        site.trips++;
      } else {
        this.pile(job.pileId).inventory[job.item] += job.count;
        const goal = this.continuity.active;
        if (goal?.targetPile && goal.targetPile === this.pile(job.pileId).id && INTO_PILE.includes(job.purpose)) {
          goal.delivered += job.count;
          this.continuity.dirty = "output delivered to new stockpile";
        }
      }
      if (!["power-supply", "power-fuel", "logistics-supply", "wood-supply", "district-supply", "post-supply", "trade-out", "trade-in"].includes(job.purpose)) {
        const event = { project: "staged", "bench-supply": "bench-staged", "bench-input": "bench-fed", "board-store": "boards-stored",
          "farm-supply": "farm-staged", "farm-seed": "seed-staged", "farm-stock": "crops-stored" }[job.purpose];
        this.note(job.station ? "fabrication-delivered" : job.machine ? "industry-delivered" : event || (["pile-supply", "camp-supply"].includes(job.purpose) ? "pile-staged" : "stored"), worker,
          { item: job.item, count: job.count, pileId: job.targetPile ?? job.pileId, machine: job.machine, station: job.station, purpose: job.purpose });
      }
    }
    worker.job = null;
  }
});
