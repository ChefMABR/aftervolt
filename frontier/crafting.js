"use strict";

// Crafting: carpentry bench, workshop and fabrication.
frontierMixin(FrontierColony, class {
  benchOperator() {
    return this.workers.find(({ job }) => job?.stage === "craft" || job?.stage === "fabricate" && job.station === "bench");
  }

  benchFeedDemand() {
    const batchesNeeded = this.boardBatchTarget() - this.bench.batches;
    const operator = this.benchOperator()?.job;
    const workInProgress = operator?.stage === "craft" && operator.started ? WOOD_PER_BATCH : 0;
    return Math.max(0, Math.min(BENCH_INPUT, batchesNeeded * WOOD_PER_BATCH - workInProgress)
      - this.bench.input - this.claimed("bench-input", "Wood"));
  }

  proposeBench(worker, food) {
    if (this.bench || !food.ready || !Object.entries(BENCH_COST).every(([item, count]) => this.freeStock(item) >= count)) return;
    const site = this.chooseFootprint("bench");
    if (!site) return;
    this.bench = {
      tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, status: "supplying", proposedTick: this.tick,
      reason: `The future workshop needs ${BOARD_GOAL} boards. The crew has ${food.portions} meals in reserve and the stockpile can fund a bench.`,
      staged: { Wood: 0, Stone: 0 }, work: 0, trips: 0, input: 0, output: 0, batches: 0,
    };
    this.cache.clear();
    this.navigationRevision++;
    this.note("bench-proposed", worker, { tile: [...site.tile], occupied: countSlots(this.storage) });
    this.say(worker.name, "We have food and materials for a workbench. We need six boards for the future workshop.");
  }

  chooseBenchWork(worker, food) {
    const bench = this.bench;
    if (!bench) return false;
    if (bench.status === "supplying" && food.ready) {
      for (const [item, required] of Object.entries(BENCH_COST)) {
        const count = Math.min(this.freeStock(item), required - bench.staged[item] - this.claimed("bench-supply", item));
        if (this.assignHaul(worker, "bench-supply", item, count)) return true;
      }
      if (Object.entries(BENCH_COST).every(([item, count]) => bench.staged[item] === count)) {
        bench.status = "building";
        worker.job = { stage: "build", purpose: "bench" };
        return true;
      }
    }
    if (bench.status !== "commissioned") return false;
    const boards = bench.output - this.claimed("board-store", "Boards", "pickup");
    if (this.assignHaul(worker, "board-store", "Boards", boards)) return true;
    if (!food.ready || bench.batches >= this.boardBatchTarget()) return false;
    const operator = this.benchOperator();
    if (!operator && bench.input >= WOOD_PER_BATCH && BENCH_OUTPUT - bench.output - countSlots(this.fabrication.output) >= BOARDS_PER_BATCH
      && worker.cargo.Tools && this.route(worker.tile, bench.entrance) !== null) {
      worker.job = { stage: "craft", purpose: "bench", work: 0, started: false };
      return true;
    }
    const needed = Math.min(this.benchFeedDemand(), BENCH_INPUT - bench.input - countSlots(this.fabrication.input)
      - this.claimed("bench-input") - this.fabricationClaims("bench", "fabrication-input"));
    return this.assignHaul(worker, "bench-input", "Wood", needed)
      || this.spareProductionNeeded() && this.chooseGather(worker, "Wood", needed, "bench-input", null, { ...bench, stationKey: "bench" });
  }

  boardGoalView() {
    const { bench, storage } = this;
    const food = this.foodReserve();
    const operator = this.benchOperator()?.name ?? null;
    let blocker = "";
    if (!storage) blocker = "Commission the stockpile first.";
    else if (this.stored("Boards") >= BOARD_GOAL) blocker = "Board goal met. Boards are reserved for the future workshop.";
    else if (!bench) blocker = !food.ready ? "Crew is replenishing food reserves."
      : Object.entries(BENCH_COST).some(([item, count]) => this.freeStock(item) < count)
        ? "The stockpile needs four available wood and two available stone." : "Find a reachable 2 × 1 site.";
    else if (bench.status === "supplying") blocker = !food.ready ? "Crew is replenishing food reserves." : "Deliver the missing construction materials.";
    else if (bench.status === "building") blocker = "Commissioning the workbench.";
    else if (bench.output > 0) blocker = this.piles().every(pile => this.stockpileFree(pile.id) <= 0) && !this.claimed("board-store") ? "Waiting for stockpile capacity." : "Haul finished boards into the stockpile.";
    else if (operator) blocker = `${operator} holds the operator slot.`;
    else if (!food.ready) blocker = "Crew is replenishing food reserves.";
    else if (bench.input >= WOOD_PER_BATCH) blocker = "Waiting for an available operator.";
    else if (this.claimed("bench-input")) blocker = "Waiting for a reserved wood delivery.";
    else blocker = this.freeStock("Wood") > 0 ? "Deliver wood from the stockpile to the workbench input."
      : "Gather more wood into the stockpile.";
    if (this.workshop?.staged.Boards === BOARD_GOAL) blocker = "Six boards staged at the workshop.";
    return { food, stored: this.stored("Boards"), blocker, operator };
  }

  fabricationBuffers(station) {
    return station === "bench" ? this.fabrication : this.workshop;
  }

  fabricationOperator(station) {
    return station === "bench" ? this.benchOperator()
      : this.workers.find(({ job }) => job?.stage === "fabricate" && job.station === station);
  }

  fabricationClaims(station, purpose, item, stage) {
    return this.workers.reduce((sum, { job }) => sum + (job?.station === station && job.purpose === purpose
      && (!item || job.item === item) && (!stage || job.stage === stage) ? job.count : 0), 0);
  }

  chooseFabricationStorage(worker) {
    for (const station of ["bench", "workshop"]) {
      const site = this[station];
      if (site?.status !== "commissioned") continue;
      for (const [item, count] of Object.entries(this.fabricationBuffers(station).output)) {
        const available = count - this.fabricationClaims(station, "fabrication-store", item, "pickup");
        if (this.assignHaul(worker, "fabrication-store", item, available, { ...site, stationKey: station })) return true;
      }
    }
    return false;
  }

  chooseFabrication(worker, key) {
    const recipe = FABRICATION[key];
    const { station } = recipe;
    const site = this[station];
    if (site?.status !== "commissioned" || this.fabricationOperator(station) || !this.route(worker.tile, site.entrance)) return false;
    const buffers = this.fabricationBuffers(station);
    const inputCap = station === "bench" ? BENCH_INPUT - site.input - this.claimed("bench-input") : WORKSHOP_INPUT;
    const outputCap = station === "bench" ? BENCH_OUTPUT - site.output : WORKSHOP_OUTPUT;
    if (countSlots(buffers.output) + recipe.count > outputCap) return false;
    const target = { ...site, stationKey: station };
    for (const [item, count] of Object.entries(recipe.inputs)) {
      const incoming = this.fabricationClaims(station, "fabrication-input", item);
      const room = inputCap - countSlots(buffers.input) - this.fabricationClaims(station, "fabrication-input");
      if (this.assignHaul(worker, "fabrication-input", item, Math.min(room, count - buffers.input[item] - incoming), target)) return true;
    }
    if (!worker.cargo.Tools || !Object.entries(recipe.inputs).every(([item, count]) => buffers.input[item] >= count)) return false;
    worker.job = { stage: "fabricate", purpose: "fabricate", station, recipe: key, started: false, work: 0 };
    return true;
  }

  chooseWorkshopWork(worker) {
    if (!this.workshop) {
      if (!this.map.sites.workshop || this.stored("Boards") < BOARD_GOAL || this.stored("Alloy") < ALLOY_GOAL) return false;
      const site = this.chooseFootprint("workshop");
      if (!site) return false;
      this.workshop = { tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, status: "supplying",
        reason: "A workshop can build a drive assembly for future mechanical equipment.",
        proposedTick: this.tick, staged: { Boards: 0, Stone: 0, Fittings: 0 }, work: 0, trips: 0,
        input: { Alloy: 0, Fittings: 0 }, output: { "Drive assemblies": 0 } };
      this.cache.clear();
      this.navigationRevision++;
      this.note("workshop-proposed", worker);
    }
    const workshop = this.workshop;
    if (workshop.status === "supplying" && this.route(worker.tile, workshop.entrance)) {
      const target = { ...workshop, stationKey: "workshop" };
      for (const [item, count] of Object.entries(WORKSHOP_COST)) {
        const missing = count - workshop.staged[item] - this.fabricationClaims("workshop", "workshop-supply", item);
        if (this.assignHaul(worker, "workshop-supply", item, missing, target)
          || item === "Stone" && this.chooseGather(worker, item, missing, "workshop-supply", null, target)) return true;
      }
      if (Object.entries(WORKSHOP_COST).every(([item, count]) => workshop.staged[item] === count)) {
        workshop.status = "building";
        worker.job = { stage: "build", purpose: "workshop", station: "workshop" };
        return true;
      }
    }
    if (this.fabrication.batches.fittings < FITTINGS_BATCH_TARGET && this.chooseFabrication(worker, "fittings")) return true;
    // The one drive batch is the workshop's electrical load, so it waits until the camp stakes cover the shop.
    if (this.blocksDriveForPower()) return false;
    if (!this.fabrication.batches.drive && this.chooseFabrication(worker, "drive")) return true;
    return this.spareProductionNeeded() && !this.fabrication.batches.replacement && this.chooseFabrication(worker, "replacement");
  }

  workshopView() {
    const site = this.workshop;
    const operator = this.fabricationOperator("workshop");
    const food = this.foodReserve();
    const bills = Object.entries(WORKSHOP_COST).map(([item, needed]) => {
      const staged = site?.staged[item] ?? 0;
      const committed = this.fabricationClaims("workshop", "workshop-supply", item);
      return { item, needed, staged, committed, stock: this.freeStock(item), missing: needed - staged - committed };
    });
    let waiting;
    if (!food.ready && !this.goalComplete()) waiting = "Crew is prioritizing food.";
    else if (!site) waiting = this.stored("Boards") < BOARD_GOAL || this.stored("Alloy") < ALLOY_GOAL
      ? "Stage six boards and smelt the first four alloy to start the project." : "Waiting for a reachable clear site.";
    else if (!this.workers.some(worker => this.route(worker.nextTile || worker.tile, site.entrance))) waiting = "Workshop loading route blocked.";
    else if (site.status === "building") waiting = "Commissioning the workshop.";
    else if (site.status === "supplying") waiting = bills.some(material => material.missing)
      ? "Stage the remaining materials. The workbench makes fittings from delivered alloy."
      : "Waiting for committed materials to arrive.";
    else if (operator) waiting = `${operator.name} holds the workshop operator slot.`;
    else if (this.stored("Drive assemblies")) waiting = this.fabrication.spareRequested && !this.stored("Tool kits")
      ? "Waiting for the requested spare hand-tool kit." : "First workshop project complete.";
    else if (this.fabrication.batches.drive) waiting = "Haul the drive assembly to a stockpile with free space.";
    else waiting = "Haul two alloy and two fittings into the workshop input buffer.";
    return { site, bills, operator, waiting };
  }
});
