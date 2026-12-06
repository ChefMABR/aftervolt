"use strict";

// Industry: charcoal pit and stone furnace jobs, batch targets and fuel hauls.
// Days a crew proposal with no site waits before it looks again (early research runs only, proposeIndustry).
const SITE_RETRY_DAYS = 0.25;
frontierMixin(FrontierColony, class {
  industryClaims(kind, purpose, item, stage) {
    return this.workers.reduce((sum, { job }) => sum + (job?.machine === kind && job.purpose === purpose
      && (!item || item === job.item) && (!stage || stage === job.stage) ? job.count : 0), 0);
  }

  industryOperator(kind) {
    return this.workers.find(({ job }) => job?.machine === kind && job.stage === "process");
  }

  // `plan` is an operator order for this station ({ site, reason }, frontier/blueprints.js); without one, a station the operator vetoed is not proposed. A station research has not unlocked never is.
  proposeIndustry(worker, kind, plan = null) {
    if (!this.available(kind) || !plan && this.buildVetoed(kind)) return;
    const site = plan?.site ?? (kind === "kiln" ? this.kilnSite() : kind === "glassworks" ? this.glassworksSite() : kind === "salvage" ? this.salvageSite() : COMFORT_KINDS.includes(kind) ? this.comfortSite(kind) : KITCHEN_KINDS.includes(kind) ? this.kitchenSite(kind) : kind === "lab" ? this.labSite() : kind === "mast" ? this.mastSite() : kind === "scout" ? this.scoutSite() : kind === "pump" ? this.pumpSite() : kind === "tank" ? this.tankSite() : kind === "retort" ? this.retortSite() : kind === "tar" ? this.tarTankSite() : kind === "ash" ? this.ashPanSite() : kind === "leach" ? this.leachSite() : kind === "wash" ? this.washHouseSite() : kind === "cell" || kind === "bank" ? this.cellSite(kind) : kind === "relay" ? this.relayFootingSite() : kind === "rack" ? this.rackSite() : kind === "transmitter" ? this.transmitterSite() : this.chooseFootprint(kind));
    // 2026-11-29: with early research a station can unlock after the camp has filled its ground (v8 9001's salvage on
    // day 4), and a search that finds nothing cost 5 s a tick when every worker asked. Such runs hold the kind off for
    // SITE_RETRY_DAYS, as a saved veto, so a loaded save asks again on the same tick. I1 gate: so are process stations
    // (v8 4242's pump search found no shore every tick once Water works was learned: 300 ms a tick).
    if (!site) {
      if (!plan && (this.earlyResearchOn() && VETO_KINDS.includes(kind) || PROCESS_KINDS.includes(kind) || kind === "rack" || kind === "transmitter")) this.buildVetoes[kind] = this.tick + Math.round(SITE_RETRY_DAYS * this.dayTicks() * 60);
      return;
    }
    const recipe = INDUSTRY[kind];
    this.industry[kind] = { kind, tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name,
      reason: plan ? plan.reason : kind === "charcoal" ? "The future workshop needs alloy. Charcoal will fuel the furnace."
        : kind === "kiln" ? "A shelter stands. Fired clay bricks can turn it into a cabin."
        : kind === "glassworks" ? "The kiln fires. Panes of glass can glaze a cabin's windows."
        : kind === "salvage" ? "The ruins hold scrap. Stripped down, it gives radio parts."
        : COMFORT_KINDS.includes(kind) ? COMFORT_REASON[kind]
        : KITCHEN_KINDS.includes(kind) ? KITCHEN_REASON[kind]
        : kind === "lab" ? this.labReason()
        : kind === "mast" ? this.mastReason()
        : kind === "scout" ? this.scoutReason()
        : kind === "pump" ? this.pumpReason()
        : kind === "tank" ? this.tankReason()
        : kind === "retort" ? this.retortReason()
        : kind === "tar" ? this.tarTankReason()
        : kind === "ash" ? this.ashPanReason()
        : kind === "leach" ? this.leachReason()
        : kind === "wash" ? this.washHouseReason()
        : kind === "cell" ? this.cellBenchReason()
        : kind === "bank" ? this.bankReason()
        : kind === "relay" ? this.relayReason()
        : kind === "rack" ? this.rackReason()
        : kind === "transmitter" ? this.transmitterReason()
        : "The future workshop needs alloy for its metal fittings.",
      status: "supplying", proposedTick: this.tick, staged: Object.fromEntries(Object.keys(recipe.cost).map(item => [item, 0])),
      work: 0, trips: 0, input: 0, fuel: 0, output: 0, batches: 0, ...(kind === "charcoal" ? { autoWork: 0, autoFed: false } : {}),
      ...(kind === "kitchen" ? { pot: "Crops", cooked: { Crops: 0, Fish: 0 } } : {}), ...(kind === "loom" ? this.loomRecord() : {}),
      ...(kind === "mast" ? { heard: null } : {}), ...(kind === "tar" ? this.tarRecord() : {}) };
    this.cache.clear();
    this.navigationRevision++;
    this.note("industry-proposed", worker, { machine: kind });
  }

  industryFoodReady(food) {
    const forageReserve = this.configuration.generatorVersion >= 5 ? this.workers.length * 2 : 10;
    // v8: with a crop already in the ground and a food reserve, the pit need not wait for the first harvest
    // (Sparse seeds with few berries idled about 150 s for it, with a full stockpile and nothing owed).
    const growing = this.configuration.generatorVersion >= 8 && ["planting", "growing"].includes(this.farm?.crop) && food.ready;
    return Boolean(this.farm?.harvests || growing || !this.farm && food.ready && food.berries >= forageReserve);
  }

  spareProductionNeeded() {
    return this.fabrication.spareRequested && this.stored("Drive assemblies") > 0;
  }

  requestSpareTool() {
    if (!this.map.sites.workshop || this.fabrication.spareRequested || this.stored("Tool kits")) return false;
    this.fabrication.spareRequested = true;
    return true;
  }

  powerBoardsNeeded() {
    if (!this.power.generator || this.power.skipped) return 0;
    // Staged boards stay in the bench target after the grid is live, or the spare kit's board is counted as already made.
    const missing = this.power.poles.reduce((sum, pole) => pole.status === "commissioned" ? sum
      : sum + Math.max(0, (this.powerCost(pole.id).Boards ?? 0) - (pole.staged.Boards ?? 0) - this.powerClaims(pole.id, "Boards")), 0);
    if (this.power.generator.status === "commissioned" && this.workshopElectrified()) return this.powerStaged("Boards") + missing;
    return GENERATOR_COST.Boards + POLE_COST.Boards * Math.max(this.power.poles.length, 1);
  }

  // goods: false leaves out the trade goods batches (M5 ticket 5).
  boardBatchTarget(goods = true) {
    const base = BOARD_GOAL / BOARDS_PER_BATCH + Number(this.spareProductionNeeded())
      + Math.ceil(this.powerBoardsNeeded() / BOARDS_PER_BATCH) + Math.ceil(this.upkeepBoardsNeeded() / BOARDS_PER_BATCH)
      + Math.ceil(this.freightBoardsNeeded() / BOARDS_PER_BATCH);
    // Households ticket 4: plus what the next bunkhouse still lacks (frontier/housing.js).
    const extra = this.extraBatches("bench", goods) + this.housingBatches("bench") + this.labBillBatches("bench");
    if (!extra) return base;
    const craft = this.benchOperator()?.job;
    return Math.max(base, this.bench.batches + Number(craft?.stage === "craft" && craft.started === true) + extra);
  }

  // Pressure tickets 2 and 3: the extra batches that owed kits add, one kit (1 alloy, 1 board)
  // per worker without Tools and per kit under the spare floor. Zero until a set wears out or a
  // growth target is met, so the targets are unchanged until then.
  kitBatches(kind) {
    if (ROAMING_INDUSTRY.includes(kind)) return 0;
    const short = this.kitDemand();
    if (!short) return 0;
    const kit = FABRICATION.replacement.inputs;
    if (kind === "bench") return Math.ceil(Math.max(0, short * kit.Boards - this.boardsMade()) / BOARDS_PER_BATCH);
    const alloyBatches = Math.ceil(Math.max(0, short * kit.Alloy - this.alloyMade()) / 2);
    if (kind === "furnace") return alloyBatches;
    return Math.ceil(Math.max(0, alloyBatches * INDUSTRY.furnace.fuel - this.fuelMade()) / 2);
  }

  // Kit batches, or trade goods batches when those are more (their target includes the kits).
  extraBatches(kind, goods = true) {
    const kit = this.kitBatches(kind);
    return goods ? Math.max(kit, this.goodsBatches(kind)) : kit;
  }

  carriedItem(item) {
    return this.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
  }

  // Boards made or on the way: free stock, cargo, bench output, kit inputs and a running craft.
  boardsMade() {
    const craft = this.benchOperator()?.job;
    const running = craft?.stage === "craft" && craft.started === true ? BOARDS_PER_BATCH : 0;
    return this.freeStock("Boards") + this.carriedItem("Boards") + (this.bench?.output ?? 0) + this.fabrication.input.Boards
      + this.kitShopInput("Boards") + running;
  }

  alloyMade() {
    const smelting = Number(this.industryOperator("furnace")?.job.started === true);
    return this.freeStock("Alloy") + this.carriedItem("Alloy") + this.fabrication.input.Alloy + this.kitShopInput("Alloy")
      + (this.industry.furnace?.output ?? 0) + smelting * 2;
  }

  // Charcoal for the furnace: its fuel, the pit's output, cargo and a burning batch (the pit's or the retort's).
  fuelMade() {
    const pit = this.industry.charcoal;
    const burning = Number(this.industryOperator("charcoal")?.job.started === true || Boolean(pit?.autoFed));
    return (this.industry.furnace?.fuel ?? 0) + (pit?.output ?? 0) + this.carriedItem("Charcoal") + burning * 2
      + Number(this.retortRunning()) * RETORT_CHARCOAL;
  }

  // An open growth goal buys extra alloy batches, so "Raise alloy output" is a target the
  // crew actually works toward rather than a label with no work behind it.
  // True when there is production or upkeep a growth goal could stand behind: a station still
  // short of its target, or a ready crop to bring in.
  growthWorkAvailable() {
    return Object.values(this.industry).some(site => site && site.status === "commissioned"
      && !this.stationDown(site.kind) && site.batches < this.industryBatchTarget(site.kind)) || this.farm?.crop === "ready";
  }

  industryBatchTarget(kind, goods = true) {
    const base = this.plannedBatchTarget(kind);
    const extra = this.extraBatches(kind, goods) + this.housingBatches(kind) + this.labBatches(kind) + this.labBillBatches(kind) + (kind === "charcoal" ? this.generatorRefillBatches() + this.coldNightBatches() : 0);
    if (!extra) return base;
    const site = this.industry[kind];
    const running = Number(this.industryOperator(kind)?.job.started === true || kind === "charcoal" && Boolean(site?.autoFed));
    return Math.max(base, (site?.batches ?? 0) + running + extra);
  }

  plannedBatchTarget(kind) {
    if (kind === "kiln") return this.kilnBatchTarget();
    if (kind === "glassworks") return this.glassBatchTarget();
    if (kind === "salvage") return this.salvageBatchTarget();
    if (kind === "loom") return this.loomBatchTarget();
    if (COMFORT_KINDS.includes(kind)) return this.comfortBatchTarget(kind);
    if (kind === "kitchen") return this.kitchenBatchTarget();
    if (kind === "jetty" || kind === "lab" || kind === "scout" || kind === "pump" || kind === "tank" || kind === "ash" || kind === "bank" || kind === "rack") return 0;
    // M6.5 Relay ticket 6: the transmitter's batches are the keepers' shifts (frontier/relay-signal.js).
    if (kind === "transmitter") return this.keeperBatchTarget();
    if (kind === "tar") return this.tarBatchTarget();
    if (kind === "mast") return this.mastBatchTarget();
    if (kind === "retort") return this.retortBatchTarget();
    if (kind === "leach") return this.leachBatchTarget();
    if (kind === "wash") return this.soapBatchTarget();
    if (kind === "cell") return this.cellBatchTarget();
    if (kind === "relay") return this.relayBatchTarget();
    const spareAlloy = this.spareProductionNeeded() ? FABRICATION.replacement.inputs.Alloy : 0;
    let alloyNeed = this.workshop ? WORKSHOP_ALLOY_TARGET + spareAlloy : ALLOY_GOAL;
    // The generator's alloy stays in the furnace target after it is staged, or the drive's pair gets used and never replaced.
    if (this.power.generator && !this.power.skipped) alloyNeed += GENERATOR_COST.Alloy;
    // I1 Process ticket 9: the cell bench's plates not yet covered by alloy in hand, on top of what the furnace has made
    // (frontier/storage-cells.js), so a furnace that made spare alloy earlier still restarts for them.
    // I2 Freight ticket 7: the wagon's alloy the same way (frontier/bridges.js freightAlloyShort).
    const plateShort = this.cellAlloyShort() + this.freightAlloyShort();
    const alloyBatches = Math.max(Math.ceil(alloyNeed / 2), plateShort ? (this.industry.furnace?.batches ?? 0) + Math.ceil(plateShort / 2) : 0);
    if (kind !== "charcoal") return alloyBatches;
    let batches = Math.ceil(alloyBatches / 2);
    // One extra pit batch is the generator's charcoal. It stays in the target after the first burn, or a later alloy batch has no fuel.
    if (this.power.generator && !this.power.skipped) batches += 1;
    // A commissioned splitter keeps the belt fed, so the pit needs charcoal to divert.
    if (this.logistics.splitter?.status === "commissioned") batches += 4;
    // I1 Process ticket 9: a charcoal for each furnace batch the cell plates still need, beyond what the pit and furnace hold.
    const plateBatches = Math.ceil(plateShort / 2);
    if (plateBatches) {
      const held = (this.industry.charcoal?.output ?? 0) + (this.industry.furnace?.fuel ?? 0);
      batches = Math.max(batches, (this.industry.charcoal?.batches ?? 0) + Math.ceil(Math.max(0, plateBatches - held) / 2));
    }
    // I1 Process ticket 4: what the retort made stands in for pit batches (frontier/retort.js).
    return Math.max(0, batches - this.retortCover());
  }

  chooseAlloyStorage(worker) {
    const furnace = this.industry.furnace;
    const kiln = this.industry.kiln;
    const works = this.industry.glassworks;
    const bench = this.industry.salvage;
    return Boolean(furnace?.status === "commissioned" && this.assignHaul(worker, "industry-store", "Alloy",
      furnace.output - this.industryClaims("furnace", "industry-store", "Alloy", "pickup"), furnace))
      || Boolean(kiln?.status === "commissioned" && this.assignHaul(worker, "industry-store", "Bricks",
        kiln.output - this.industryClaims("kiln", "industry-store", "Bricks", "pickup"), kiln))
      || Boolean(works?.status === "commissioned" && this.assignHaul(worker, "industry-store", "Glass",
        works.output - this.industryClaims("glassworks", "industry-store", "Glass", "pickup"), works))
      || Boolean(bench?.status === "commissioned" && this.assignHaul(worker, "industry-store", "Radio parts",
        bench.output - this.industryClaims("salvage", "industry-store", "Radio parts", "pickup"), bench))
      || COMFORT_KINDS.some(kind => this.industry[kind]?.status === "commissioned" && this.assignHaul(worker, "industry-store", this.industryOutput(kind),
        this.industry[kind].output - this.industryClaims(kind, "industry-store", this.industryOutput(kind), "pickup"), this.industry[kind]))
      // I1 Process tickets 5 and 7: the tar tank's goods, the pan's ash and the leach's grit (frontier/leaching.js).
      || PROCESS_STORE_KINDS.some(kind => this.industry[kind]?.status === "commissioned" && this.assignHaul(worker, "industry-store", this.industryOutput(kind),
        this.processStoreCount(kind) - this.industryClaims(kind, "industry-store", this.industryOutput(kind), "pickup"), this.industry[kind]))
      || Boolean(this.industry.kitchen?.status === "commissioned" && this.assignHaul(worker, "industry-store", "Stew",
        this.industry.kitchen.output - this.industryClaims("kitchen", "industry-store", "Stew", "pickup"), this.industry.kitchen));
  }

  chooseIndustryWork(worker, food) {
    if (!this.map.sites.furnace || !this.workshop && this.stored("Boards") < BOARD_GOAL) return false;
    if (!this.industry.charcoal && !this.industryFoodReady(food)) return false;
    if (!this.industry.charcoal) this.proposeIndustry(worker, "charcoal");
    if (this.industry.charcoal?.status === "commissioned" && !this.industry.furnace) this.proposeIndustry(worker, "furnace");
    if (this.kilnWanted() && this.industry.furnace?.status === "commissioned") this.proposeIndustry(worker, "kiln");
    if (this.glassworksWanted()) this.proposeIndustry(worker, "glassworks");
    if (this.salvageWanted()) this.proposeIndustry(worker, "salvage");
    for (const kind of COMFORT_KINDS) if (this.comfortWanted(kind)) this.proposeIndustry(worker, kind);
    for (const kind of KITCHEN_KINDS) if (this.kitchenWanted(kind)) this.proposeIndustry(worker, kind);
    // M6 Research ticket 4: the field lab, once a project is picked (frontier/field-lab.js).
    if (this.labWanted()) this.proposeIndustry(worker, "lab");
    // M6 Research ticket 8: Radio repair's mast (frontier/radio-mast.js).
    if (this.mastWanted()) this.proposeIndustry(worker, "mast");
    // M6 Research ticket 9: Field survey's scout post (frontier/scouting.js).
    if (this.scoutWanted()) this.proposeIndustry(worker, "scout");
    // I1 Process ticket 3: Water works' shore pump, then its tank (frontier/water-works.js).
    if (this.pumpWanted()) this.proposeIndustry(worker, "pump");
    if (this.tankWanted()) this.proposeIndustry(worker, "tank");
    // I1 Process ticket 4: Wood distilling's retort beside the pit, then its tar tank (frontier/retort.js).
    if (this.retortWanted()) this.proposeIndustry(worker, "retort");
    if (this.tarTankWanted()) this.proposeIndustry(worker, "tar");
    // I1 Process ticket 7: Leaching's ash pan beside the generator, then the leach (frontier/leaching.js).
    if (this.ashPanWanted()) this.proposeIndustry(worker, "ash");
    if (this.leachWanted()) this.proposeIndustry(worker, "leach");
    // I1 Process ticket 8: the wash house near the tank, once the leach makes lye (frontier/wash-house.js).
    if (this.washHouseWanted()) this.proposeIndustry(worker, "wash");
    // I1 Process ticket 9: the cell bench and the battery bank beside the generator (frontier/storage-cells.js).
    if (this.cellBenchWanted()) this.proposeIndustry(worker, "cell");
    if (this.bankWanted()) this.proposeIndustry(worker, "bank");
    // M6.5 Relay ticket 3: the relay's footing, once its beacon is heard and Relay survey is known (frontier/relay.js).
    if (this.relayWanted()) this.proposeIndustry(worker, "relay");
    // M6.5 Relay ticket 4: the cell rack beside it for stage 2 (frontier/relay-grid.js).
    if (this.rackWanted()) this.proposeIndustry(worker, "rack");
    // Ticket 5: the transmitter for stage 3 (frontier/relay-parts.js).
    if (this.transmitterWanted()) this.proposeIndustry(worker, "transmitter");
    if (this.blueprints.length) this.takeStationOrder(worker);
    // Households ticket 3: the kitchen and jetty feed the crew, so they come before every other station. I1 Process
    // ticket 3: so do the process stations while their bills are open (busy stations took every hand), and ticket 4's
    // retort while it carries the pit's work (the pit leads the list).
    const stations = Object.entries(this.industry);
    const first = ([kind, site]) => KITCHEN_KINDS.includes(kind) || PROCESS_KINDS.includes(kind) && site?.status === "supplying"
      || kind === "retort" && this.retortCarries() || kind === "relay" && this.relayHolds(worker)
      || kind === "transmitter" && this.keeperWanted();
    for (const [kind, site] of [...stations.filter(first), ...stations.filter(entry => !first(entry))]) {
      if (!site || this.route(worker.tile, site.entrance) === null) continue;
      const recipe = INDUSTRY[kind];
      if (site.status === "supplying") {
        for (const [item, required] of Object.entries(recipe.cost)) {
          const missing = required - site.staged[item] - this.industryClaims(kind, "industry-supply", item);
          if (missing > 0 && (this.assignHaul(worker, "industry-supply", item, missing, site)
            || this.chooseGather(worker, item, missing, "industry-supply", null, site))) return true;
        }
        if (Object.entries(recipe.cost).every(([item, count]) => site.staged[item] === count)) {
          site.status = "building";
          worker.job = { stage: "build", purpose: "industry", machine: kind };
          return true;
        }
      }
      const batches = this.industryBatchTarget(kind);
      if (site.status !== "commissioned" || site.batches >= batches || this.stationDown(kind)) continue;
      // I1 Process ticket 4: the pit waits while the retort carries its work (frontier/retort.js).
      if (kind === "charcoal" && (this.pitOnFire() || this.pitHeld())) continue;
      if (kind === "kitchen") this.kitchenChoosePot();
      // M6 Research ticket 3: the loom weaves clothing or paper, one at a time (frontier/lab-supplies.js).
      if (kind === "loom" && !this.loomReady()) continue;
      // I1 Process ticket 5: the tar tank dips felt or wire, one at a time, while it holds the tar (frontier/tar-goods.js).
      if (kind === "tar" && !this.tarReady()) continue;
      const operator = this.industryOperator(kind);
      const pitPaused = kind === "charcoal" && (site.autoFed || this.pitUnattendedReady());
      // I1 Process ticket 7: a kiln batch with grit loaded takes less clay (frontier/leaching.js).
      const per = this.industryBatchNeed(kind);
      // M6 Research ticket 8: the mast keeps its next call's part loaded and calls only when it helps (frontier/radio-mast.js).
      if (!operator && !pitPaused && (kind !== "mast" || this.mastCallWanted()) && (kind !== "retort" || this.retortReady()) && (kind !== "leach" || this.leachReady()) && (kind !== "wash" || this.soapReady()) && (kind !== "cell" || this.cellReady()) && site.input >= per && site.fuel >= recipe.fuel && site.output + industryBatchOut(kind) <= industryOutputCap(kind)
        && worker.cargo.Tools) {
        worker.job = { stage: "process", purpose: "industry", machine: kind, started: false, work: 0 };
        return true;
      }
      // The kitchen's fire wood is cut for it (frontier/kitchen.js).
      if (kind === "kitchen" && this.chooseKitchenWood(worker, site, batches, operator)) return true;
      if (kind === "kiln" && this.chooseGritHaul(worker, site)) return true;
      const input = this.industryInput(kind);
      const incoming = this.industryClaims(kind, "industry-input", input);
      const missing = Math.min(INDUSTRY_INPUT, (batches - site.batches - Number(operator?.job.started ?? false)) * per)
        - site.input - incoming;
      if (missing > 0 && (this.assignHaul(worker, "industry-input", input, missing, site)
        || this.chooseGather(worker, input, missing, "industry-input", null, site))) return true;
      if (kind === "furnace" && this.chooseFuelHaul(worker, site, operator)) return true;
    }
    return false;
  }

  chooseFuelHaul(worker, furnace, operator) {
    const pit = this.industry.charcoal;
    if (pit?.status !== "commissioned") return false;
    const powerHeld = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "pickup" ? job.count : 0), 0);
    const count = Math.min(pit.output - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup") - powerHeld - (furnace.fuel > 0 ? this.coldReserve() : 0),
      Math.min(FURNACE_FUEL, this.industryBatchTarget("furnace") - furnace.batches - Number(operator?.job.started ?? false))
        - furnace.fuel - this.industryClaims("furnace", "industry-fuel"),
      FRONTIER_CAPACITY - countSlots(worker.cargo));
    if (count <= 0 || !this.route(worker.tile, pit.entrance) || !this.route(pit.entrance, furnace.entrance)) return false;
    worker.job = { stage: "pickup", purpose: "industry-fuel", machine: "furnace", item: "Charcoal", count, work: 0 };
    return true;
  }

  industryView(kind) {
    const site = this.industry[kind];
    const recipe = INDUSTRY[kind];
    const operator = this.industryOperator(kind);
    const food = this.foodReserve();
    const reach = target => this.workers.some(worker => this.route(worker.nextTile || worker.tile, target) !== null);
    const storageAvailable = () => this.piles().some(pile => pile.inventory && this.stockpileFree(pile.id) > 0
      && this.route(site.entrance, pile.entrance) !== null);
    let waiting;
    if (!site) waiting = kind === "kiln" ? (this.brickOn() ? "Waiting for the first shelter, then a kiln site near camp." : "Bricks are off in this run.")
      : kind === "glassworks" ? (this.glassOn() ? "Waiting for the brick kiln, then a glassworks site near camp." : "Glass is off in this run.")
      : kind === "salvage" ? (this.salvageOn() ? "Waiting for the furnace, then a salvage bench site near camp." : "Salvage is off in this run.")
      : COMFORT_KINDS.includes(kind) ? (this.comfortsOn() ? "Waiting for the glassworks, then a site near camp." : "Comforts are off in this run.")
      : kind === "kitchen" ? (this.kitchenOn() ? "Waiting until every field is dug and the crew still eats more than it grows." : "Households are off in this run.")
      : kind === "jetty" ? (this.kitchenOn() ? "Waiting for the camp kitchen, then a site by the fishing grounds." : "Households are off in this run.")
      : kind === "lab" ? this.labWaiting()
      : kind === "mast" ? this.mastWaiting()
      : kind === "scout" ? this.scoutWaiting()
      : kind === "pump" || kind === "tank" ? this.waterWaiting(kind)
      : kind === "retort" || kind === "tar" ? this.retortWaiting(kind)
      : kind === "ash" || kind === "leach" ? this.leachingWaiting(kind)
      : kind === "wash" ? this.washWaiting()
      : kind === "cell" || kind === "bank" ? this.cellsWaiting(kind)
      : kind === "relay" ? this.relayWaiting()
      : kind === "rack" ? this.rackWaiting()
      : kind === "transmitter" ? this.transmitterWaiting()
      : !this.map.sites[kind] ? "This fixed replay has no industrial build sites."
      : this.stored("Boards") < BOARD_GOAL ? "Store six boards for the future workshop first."
        : !food.ready || !this.industryFoodReady(food) ? "Build a reliable food reserve first."
          : kind === "furnace" && this.industry.charcoal?.status !== "commissioned" ? "Commission the charcoal pit first."
            : "Waiting for a reachable build site and an available worker.";
    else if (!reach(site.entrance)) waiting = "Loading route blocked.";
    else if (site.status !== "commissioned") waiting = site.status === "building" ? "Commissioning." : "Deliver the construction bill.";
    else if (this.stationWorn(kind)) waiting = `Worn out after ${WEAR_BATCHES} batches. Waiting for ${this.repairCost().Boards} boards to repair it.`;
    else if (this.stationDown(kind)) waiting = "Being repaired.";
    else if (KITCHEN_KINDS.includes(kind) && (kind === "jetty" || !operator) && this.kitchenWaiting(kind, site)) waiting = this.kitchenWaiting(kind, site);
    else if (kind === "lab") waiting = this.projectWaiting();
    else if (kind === "mast" && !operator) waiting = this.mastStatus();
    else if (kind === "scout") waiting = this.scoutStatus();
    else if (kind === "pump") waiting = this.pumpStatus();
    else if (kind === "tank") waiting = this.tankStatus();
    else if (kind === "tar") waiting = this.tarTankStatus();
    else if (kind === "retort" && !operator) waiting = this.retortStatus();
    else if (kind === "ash") waiting = this.ashPanStatus();
    else if (kind === "leach" && !operator) waiting = this.leachStatus();
    else if (kind === "wash" && !operator) waiting = this.washStatus();
    else if (kind === "cell" && !operator) waiting = this.cellBenchStatus();
    else if (kind === "bank") waiting = this.bankStatus();
    else if (kind === "relay") waiting = this.relayStatus();
    else if (kind === "rack") waiting = this.rackStatus();
    else if (kind === "transmitter") waiting = this.transmitterStatus();
    else if (kind === "charcoal" && !operator && this.pitHeld()) waiting = "The retort makes the charcoal now.";
    else if (operator) waiting = `${operator.name} holds the operator slot.`;
    else if (kind === "charcoal" && site.autoFed) waiting = (this.power.reading?.pitAllocatedW ?? 0) >= PIT_MIN_WATTS
      ? "Running with nobody on it." : "Power is under the pit floor. The batch is paused.";
    else if (kind === "kitchen" ? site.output + industryBatchOut(kind) > industryOutputCap(kind) : site.output === INDUSTRY_OUTPUT) waiting = "Output buffer full. Clear it through hauling.";
    else if (kind === "furnace" && site.output && !storageAvailable()) waiting = "No reachable stockpile has free slots for alloy.";
    else if (kind === "furnace" && site.batches >= this.industryBatchTarget(kind) && site.output) waiting = "Haul alloy to storage.";
    else if (site.batches >= this.industryBatchTarget(kind)) waiting = kind === "charcoal" && site.output
      ? "Charcoal ready for the furnace." : "Workshop supply target produced.";
    else if (kind === "kitchen" && site.fuel < recipe.fuel) waiting = "Waiting for wood for the fire.";
    else if (site.fuel < recipe.fuel) {
      const pit = this.industry.charcoal;
      waiting = !this.route(pit.entrance, site.entrance) ? "Waiting for charcoal fuel. Delivery route blocked."
        : this.industryClaims(kind, "industry-fuel") ? "Waiting for a reserved charcoal delivery." : "Waiting for charcoal fuel.";
    }
    else if (site.input < industryBatchIn(kind)) {
      const input = this.industryInput(kind);
      const incoming = this.industryClaims(kind, "industry-input", input);
      const reachable = this.nodes.some(node => node.item === input && node.remaining > 0 && this.nodeOpen(node) && this.route(site.entrance, node.tile));
      waiting = !incoming && !reachable && !this.freeStock(input)
        ? `No reachable ${input.toLowerCase()} remains for the next batch.`
        : `Waiting for ${input.toLowerCase()} input.`;
    }
    else waiting = food.ready ? "Waiting for an available operator." : "Crew is prioritizing food.";
    return { site, recipe, operator, waiting };
  }
});
