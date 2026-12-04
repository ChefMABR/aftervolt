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
    if (this.bench || !food.ready || !this.available("bench") || !Object.entries(BENCH_COST).every(([item, count]) => this.freeStock(item) >= count)) return;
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
      || (this.spareProductionNeeded() || this.kitDemand() > 0 || this.market.goods.open.Boards)
        && this.chooseGather(worker, "Wood", needed, "bench-input", null, { ...bench, stationKey: "bench" });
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

  // Pressure ticket 2: tool wear. Wear builds up from the first tool job, but a set only gives out
  // after the drive is stored, so the run up to the drive plays out exactly as before.
  wearTools(worker) {
    if (!worker.cargo.Tools) return;
    worker.toolWear = Math.min(TOOL_WEAR_USES, (worker.toolWear ?? 0) + 1);
    this.breakWornTools(worker);
  }

  breakWornTools(worker) {
    if (this.continuity.startedTick === null || !worker.cargo.Tools || (worker.toolWear ?? 0) < TOOL_WEAR_USES) return;
    // A worn set holds on while someone else is already waiting for a kit, while it is the last
    // set in camp, or while the camp could not make its replacement from the wood and ore in
    // reach. So one set gives out at a time, and the crew never strands itself.
    const waiting = this.workers.some(other => other !== worker && !other.cargo.Tools);
    const backup = this.workers.some(other => other !== worker && other.cargo.Tools) || this.kitsInCamp() > 0;
    if (waiting || !backup || !this.kitsMakeable(this.kitShortfall() + 1)) return;
    worker.toolWear = 0;
    worker.cargo.Tools = 0;
    this.fabrication.toolsWorn = (this.fabrication.toolsWorn ?? 0) + 1;
    this.note("tools-worn", worker);
    this.say(worker.name, "My tools are worn through. I need a fresh kit before I can cut wood or work ore.");
    this.continuity.dirty = "tools worn";
  }

  // True when stock, station buffers and reachable deposits cover this many kits (1 board and
  // 1 alloy each, so wood for boards and charcoal, and ore for alloy).
  kitsMakeable(kits) {
    const need = this.kitRawNeed(kits);
    return need !== null && need.wood <= this.pressureOnHand("Wood") + this.pressureDeposits("Wood")
      && need.ore <= this.pressureOnHand("Ore") + this.pressureDeposits("Ore");
  }

  // Raw wood and ore still needed to make this many kits, after boards, alloy, charcoal and
  // station buffers already in camp; null until the bench, furnace and pit are commissioned.
  kitRawNeed(kits) {
    const bench = this.bench;
    const furnace = this.industry.furnace;
    const pit = this.industry.charcoal;
    if (![bench, furnace, pit].every(site => site?.status === "commissioned")) return null;
    const carried = item => this.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
    const boards = this.freeStock("Boards") + carried("Boards") + bench.output + this.fabrication.input.Boards + this.kitShopInput("Boards");
    const alloy = this.freeStock("Alloy") + carried("Alloy") + furnace.output + this.fabrication.input.Alloy + this.kitShopInput("Alloy");
    const boardBatches = Math.ceil(Math.max(0, kits * FABRICATION.replacement.inputs.Boards - boards) / BOARDS_PER_BATCH);
    const alloyBatches = Math.ceil(Math.max(0, kits * FABRICATION.replacement.inputs.Alloy - alloy) / 2);
    const pitBatches = Math.ceil(Math.max(0, alloyBatches * INDUSTRY.furnace.fuel - furnace.fuel - pit.output) / 2);
    const wood = Math.max(0, boardBatches * WOOD_PER_BATCH - bench.input) + Math.max(0, pitBatches * 3 - pit.input);
    const ore = Math.max(0, alloyBatches * 3 - furnace.input);
    return { wood, ore };
  }

  kitsInCamp() {
    return this.stored("Tool kits") + this.fabrication.output["Tool kits"] + (this.workshop?.output["Tool kits"] ?? 0)
      + this.workers.reduce((sum, worker) => sum + worker.cargo["Tool kits"], 0);
  }

  // Power follow-up: after the drive, kits are made at the electrified workshop, so each kit draws
  // WORKSHOP_WATTS while it runs. The bench makes them while the shop has no live power or fuel,
  // and finishes any kit whose inputs are already in its buffer.
  kitStation() {
    const shop = this.workshop;
    const generator = this.power.generator;
    if (this.continuity.startedTick === null || shop?.status !== "commissioned" || generator?.status !== "commissioned"
      || !this.workshopElectrified() || !(generator.fuel > 0 || this.power.burnWt >= WORKSHOP_MIN_WATTS || this.bankGiveW(WORKSHOP_MIN_WATTS) >= WORKSHOP_MIN_WATTS)) return "bench";
    return this.fabrication.input.Boards || this.fabrication.input.Alloy ? "bench" : "workshop";
  }

  // Kit inputs waiting in the workshop buffer. They only count while the shop can run them.
  kitShopInput(item) {
    return this.kitStation() === "workshop" ? this.workshop.input[item] ?? 0 : 0;
  }

  // Work a fabrication job needs: the recipe's, or SHOP_KIT_WORK times that for a kit at the workshop.
  fabricationWork(job) {
    return FABRICATION[job.recipe].work * (job.recipe === "replacement" && job.station === "workshop" ? SHOP_KIT_WORK : 1);
  }

  // A replacement kit that has taken its inputs but is not finished, at either station.
  kitRunning() {
    return Number(this.workers.some(({ job }) => job?.stage === "fabricate" && job.recipe === "replacement" && job.started === true));
  }

  // Kits still to make: workers without Tools, less kits already made or on the bench.
  kitShortfall() {
    if (!this.fabrication.toolsWorn) return 0;
    const toolless = this.workers.filter(worker => !worker.cargo.Tools).length;
    return Math.max(0, toolless - this.kitsInCamp() - this.kitRunning());
  }

  // Pressure ticket 3: growth raises a floor of spare kits the crew keeps in camp. A met
  // "Raise food output" target keeps one spare per two workers, and a met "Raise alloy output"
  // target one per worker. The floor never asks for more kits than free stockpile room allows,
  // less a few slots kept open for station output, so growth cannot fill storage.
  spareKitFloor() {
    const level = this.continuity.growthLevel ?? 0;
    if (!level || !this.stored("Drive assemblies")) return 0;
    const floor = level >= 2 ? this.workers.length : Math.ceil(this.workers.length / 2);
    const free = this.piles().reduce((sum, pile) => sum + (pile.inventory ? this.stockpileFree(pile.id) : 0), 0);
    return Math.min(floor, this.stored("Tool kits") + Math.max(0, free - KIT_FLOOR_SLACK));
  }

  // Kits the camp still owes: one per worker without Tools plus the spare floor, less kits in
  // camp and a replacement batch already running. This drives production; kitShortfall()
  // (worn sets only) still decides when a set may give out or be patched. Spares the wood and
  // ore in reach cannot cover are not owed, or the line would wait on batches it can never run.
  kitDemand(uncapped = false) {
    const worn = this.kitShortfall();
    const floor = this.spareKitFloor();
    if (!floor) return worn;
    const toolless = this.fabrication.toolsWorn ? this.workers.filter(worker => !worker.cargo.Tools).length : 0;
    const demand = Math.max(0, toolless + floor - this.kitsInCamp() - this.kitRunning());
    return !uncapped && demand > worn && !this.kitsMakeable(demand) ? worn : demand;
  }

  chooseToolKit(worker) {
    if (worker.cargo.Tools || countSlots(worker.cargo) >= FRONTIER_CAPACITY) return false;
    const options = this.piles().flatMap(pile => {
      if (!pile.inventory || this.freeStock("Tool kits", pile.id) <= 0) return [];
      const path = this.route(worker.tile, pile.entrance);
      return path ? [{ pile, distance: path.length }] : [];
    }).sort((a, b) => a.distance - b.distance);
    if (!options.length) return false;
    worker.job = { stage: "pickup", purpose: "tool-kit", item: "Tool kits", count: 1, work: 0, ...this.pileRef(options[0].pile) };
    return true;
  }

  // Recovery: with no kit in camp and nothing in reach to make one, a worker patches the worn
  // set for one more job instead of standing idle for good. The ledger still reports "runs dry".
  patchTools(worker) {
    if (worker.cargo.Tools || this.kitsInCamp() > 0 || this.kitShortfall() <= 0 || this.kitsMakeable(1)) return false;
    worker.cargo.Tools = 1;
    worker.toolWear = TOOL_WEAR_USES - 1;
    this.fabrication.toolsPatched = (this.fabrication.toolsPatched ?? 0) + 1;
    this.note("tools-patched", worker);
    this.say(worker.name, "No kit can be made from what is in reach. I patched my old tools for one more job.");
    return true;
  }

  fitToolKit(worker) {
    worker.cargo["Tool kits"]--;
    worker.cargo.Tools = 1;
    worker.toolWear = 0;
    this.fabrication.kitsUsed = (this.fabrication.kitsUsed ?? 0) + 1;
    this.note("tool-kit-fitted", worker);
    this.say(worker.name, "Fresh kit fitted. Back to work.");
    worker.job = null;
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

  chooseFabrication(worker, key, station = FABRICATION[key].station) {
    const recipe = FABRICATION[key];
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
      if (!this.map.sites.workshop || !this.available("workshop") || this.stored("Boards") < BOARD_GOAL || this.stored("Alloy") < ALLOY_GOAL) return false;
      const site = this.chooseFootprint("workshop");
      if (!site) return false;
      this.workshop = { tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, status: "supplying",
        reason: "A workshop can build a drive assembly for future mechanical equipment.",
        proposedTick: this.tick, staged: { Boards: 0, Stone: 0, Fittings: 0 }, work: 0, trips: 0,
        input: { Alloy: 0, Fittings: 0, Boards: 0, Glass: 0 }, output: { "Drive assemblies": 0, "Tool kits": 0, Instruments: 0 } };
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
    if (this.fabrication.batches.fittings < this.fittingsBatchTarget() && this.chooseFabrication(worker, "fittings")) return true;
    // The one drive batch is the workshop's electrical load, so it waits until the camp stakes cover the shop.
    if (this.blocksDriveForPower()) return false;
    if (!this.fabrication.batches.drive && this.chooseFabrication(worker, "drive")) return true;
    // One kit at a time across both stations, so a bench fallback never runs beside a workshop kit.
    if (this.workers.some(({ job }) => job?.stage === "fabricate" && job.recipe === "replacement")) return false;
    const kitStation = this.kitStation();
    if (this.spareProductionNeeded() && !this.fabrication.batches.replacement && this.chooseFabrication(worker, "replacement", kitStation)) return true;
    if (this.kitDemand() > 0 && this.chooseFabrication(worker, "replacement", kitStation)) return true;
    // M6 Research ticket 3: lab instruments, only while the field lab asks (frontier/lab-supplies.js).
    return this.chooseInstruments(worker);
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
    else if (this.stored("Drive assemblies")) waiting = this.fabrication.spareRequested && !this.stored("Tool kits") && !this.fabrication.kitsUsed
      ? "Waiting for the requested spare hand-tool kit." : "First workshop project complete.";
    else if (this.fabrication.batches.drive) waiting = "Haul the drive assembly to a stockpile with free space.";
    else waiting = "Haul two alloy and two fittings into the workshop input buffer.";
    return { site, bills, operator, waiting };
  }
});
