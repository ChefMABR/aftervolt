"use strict";

// Power: generator, poles, coverage and power settlement.
const POLE_WORDS = Object.freeze({
  short: { reason: "A camp stake powers a 5 by 5 square and links seven king steps.", say: "I marked a camp stake. Its square is five by five, and the wire reaches seven tiles." },
  line: { reason: "A line pole on insulated wire powers a 5 by 5 square and links twelve king steps.", say: "I marked a line pole. Insulated wire carries twelve tiles, and its square is five by five." },
  pylon: { reason: "A pylon carries insulated wire twenty-four king steps between poles; it powers nothing below it.", say: "I marked a pylon. It powers nothing itself, but its wire reaches twenty-four tiles." },
  relay: { reason: "The relay needs power: pylons carry the line out from the grid to its footing.", say: "I marked a pylon on the line out to the relay." },
});
frontierMixin(FrontierColony, class {
  kingDistance(a, b) {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  }

  footprintTiles(tile, width, depth, orientation = 0) {
    return frontierFootprint(tile, width, depth, orientation);
  }

  powerSite(id) {
    return id === "generator" ? this.power.generator : this.power.poles.find(pole => pole.id === id) ?? null;
  }

  powerEntrance(id) {
    return this.powerSite(id)?.entrance ?? null;
  }

  // A pole's square (POLE_TIERS: a pylon has none) and its link: two poles link when either one's wire reaches the other.
  poleCovers(pole, tile) {
    return this.kingDistance(pole.tile, tile) <= POLE_TIERS[pole.tier].supply;
  }

  polesLink(a, b) {
    return this.kingDistance(a.tile, b.tile) <= Math.max(POLE_TIERS[a.tier].reach, POLE_TIERS[b.tier].reach);
  }

  // The bill of the generator or a pole.
  powerCost(id) {
    if (id === "generator") return GENERATOR_COST;
    const pole = this.powerSite(id);
    return pole ? POLE_TIERS[pole.tier].cost : {};
  }

  // Camp stakes left under MAX_POLES (line poles and pylons have their own cap, frontier/pole-tiers.js).
  stakesLeft() {
    return MAX_POLES - this.polesOf("short").length;
  }

  polesOf(tier) {
    return this.power.poles.filter(pole => pole.tier === tier);
  }

  // The camp stake still being built, if any (line poles and pylons wait on wire apart from it).
  unfinishedStake() {
    return this.power.poles.find(pole => pole.status !== "commissioned" && pole.tier === "short");
  }

  generatorTiles() {
    const site = this.power.generator;
    return site?.status === "commissioned" ? this.footprintTiles(site.tile, 2, 2) : [];
  }

  workshopTiles() {
    const site = this.workshop;
    return site?.status === "commissioned" ? this.footprintTiles(site.tile, 3, 2) : [];
  }

  // The live network is asked for many times a tick (power, belts, pit, drawing). It only
  // changes when the generator or a pole is placed, moved or commissioned, so the answer is
  // kept until that signature changes. Callers must not change the returned array.
  livePoles() {
    const generator = this.power.generator;
    const poles = this.power.poles;
    const cached = this.livePoleCache;
    if (cached && cached.poles === poles && cached.state.length === poles.length && cached.generator === generator
      && cached.status === generator?.status && cached.tile === generator?.tile && cached.orientation === generator?.orientation
      && poles.every((pole, index) => {
        const seen = cached.state[index];
        return seen.pole === pole && seen.status === pole.status && seen.tier === pole.tier && seen.tile === pole.tile;
      })) return cached.live;
    const live = this.findLivePoles();
    this.livePoleCache = { poles, generator, status: generator?.status, tile: generator?.tile, orientation: generator?.orientation,
      state: poles.map(pole => ({ pole, status: pole.status, tier: pole.tier, tile: pole.tile })), live };
    return live;
  }

  findLivePoles() {
    const covered = this.generatorTiles();
    if (!covered.length) return [];
    const poles = this.power.poles.filter(pole => pole.status === "commissioned");
    const live = poles.filter(pole => covered.some(tile => this.poleCovers(pole, tile)));
    const seen = new Set(live.map(pole => pole.id));
    for (let index = 0; index < live.length; index++) {
      for (const other of poles) {
        if (seen.has(other.id) || !this.polesLink(live[index], other)) continue;
        seen.add(other.id);
        live.push(other);
      }
    }
    return live;
  }

  workshopElectrified() {
    const tiles = this.workshopTiles();
    return tiles.length > 0 && this.livePoles().some(pole => tiles.some(tile => this.poleCovers(pole, tile)));
  }

  workshopBatchRunning() {
    const entrance = this.workshop?.entrance;
    if (!entrance || this.workshop.status !== "commissioned") return false;
    return this.workers.some(worker => worker.job?.stage === "fabricate" && worker.job.station === "workshop"
      && !worker.nextTile && frontierSameTile(worker.tile, entrance));
  }

  workshopEffortScale() {
    if (!this.workshopElectrified()) return 1;
    const allocated = this.power.reading?.allocatedW ?? 0;
    return allocated < WORKSHOP_MIN_WATTS ? 0 : allocated / WORKSHOP_WATTS;
  }

  describePower(apply) {
    const generator = this.power.generator;
    const commissioned = generator?.status === "commissioned";
    const electrified = commissioned && this.workshopElectrified();
    const workshopDemand = electrified && this.workshopBatchRunning() ? WORKSHOP_WATTS : 0;
    const legDemand = this.legPowerDemand();
    const pitDemand = this.pitPowerDemand();
    const splitterDemand = this.splitterPowerDemand();
    // I1 Process ticket 3: the shore pump (frontier/water-works.js) runs only on its full draw, after the belt and splitter.
    const pumpDemand = this.pumpPowerDemand();
    // M6.5 Relay ticket 6: the lit relay's draw, whole or none, after the pump (frontier/relay-signal.js).
    const relayDemand = this.relayDrawW();
    const demand = workshopDemand + legDemand + pitDemand + splitterDemand + pumpDemand + relayDemand;
    let burnWt = this.power.burnWt;
    let fuel = generator?.fuel ?? 0;
    let burned = this.power.burned;
    // M4 brownout: a new charcoal goes in once the burn remainder cannot cover this tick's load
    // (capped at the rating), so a generator that still holds fuel never browns out for a tick.
    // I1 Process ticket 9: a battery bank with room asks for spare watts while the generator holds fuel to spare.
    // M6.5 Relay ticket 4: so does the relay's cell rack, after it (frontier/relay-grid.js).
    const chargeAskW = this.bankChargeW(fuel);
    const rackAskW = this.rackChargeW(fuel);
    if (apply && demand + chargeAskW + rackAskW > 0 && burnWt < Math.min(demand + chargeAskW + rackAskW, GENERATOR_WATTS) && fuel > 0) {
      fuel--;
      burned++;
      burnWt += CHARCOAL_WT;
    }
    const generatorW = Math.min(GENERATOR_WATTS, burnWt);
    // The bank gives what the generator cannot (a brownout, or an empty hopper).
    const bankGiveW = this.bankGiveW(demand - generatorW);
    const supplyW = generatorW + bankGiveW;
    const pumpAllocatedW = pumpDemand && pumpDemand <= supplyW - Math.min(supplyW, legDemand + splitterDemand) ? pumpDemand : 0;
    const relayAllocatedW = relayDemand && relayDemand <= supplyW - Math.min(supplyW, legDemand + splitterDemand) - pumpAllocatedW ? relayDemand : 0;
    const { legAllocatedW, splitterAllocatedW, allocatedW, pitAllocatedW } = this.allocatePower(supplyW - pumpAllocatedW - relayAllocatedW,
      { leg: legDemand, splitter: splitterDemand, workshop: workshopDemand, pit: pitDemand });
    const drawnW = allocatedW + legAllocatedW + pitAllocatedW + splitterAllocatedW + pumpAllocatedW + relayAllocatedW;
    // The generator's watts go first; the rest of the load came out of the bank. Spare generator watts charge the bank.
    const bankDrawnW = Math.max(0, drawnW - generatorW);
    const bankChargedW = bankGiveW ? 0 : Math.max(0, Math.min(chargeAskW, generatorW - drawnW, BANK_WT - this.cellBank.charge));
    const rackChargedW = bankGiveW ? 0 : Math.max(0, Math.min(rackAskW, generatorW - drawnW - bankChargedW, this.rackRoom()));
    const generatorDrawnW = drawnW - bankDrawnW + bankChargedW + rackChargedW;
    if (apply && generatorDrawnW > 0) burnWt -= generatorDrawnW;
    if (apply) {
      this.settleBank(bankDrawnW, bankChargedW);
      this.settleRack(rackChargedW);
      // I1 Process ticket 7: what burned leaves ash in the pan (frontier/leaching.js).
      this.catchAsh(burned - this.power.burned);
      this.power.burnWt = burnWt;
      this.power.burned = burned;
      if (generator) generator.fuel = fuel;
    }
    const energyWt = burnWt + fuel * CHARCOAL_WT + this.cellBank.charge;
    const linked = electrified || Boolean(legDemand) || Boolean(pitDemand) || Boolean(splitterDemand) || Boolean(pumpDemand) || Boolean(relayDemand);
    const delivered = drawnW;
    const connection = !linked ? "disconnected"
      : demand === 0 ? "idle"
        : delivered === 0 ? "fuel-starved"
          : delivered < demand ? "underpowered" : "burning";
    // How fast production runs, in whole percent: the workshop and pit's share of what they asked
    // for (the fuel belt and splitter are served first, so they would overstate it). With no
    // production load, the share of the whole demand. 100 unless a brownout.
    const productionW = workshopDemand + pitDemand;
    const throttle = productionW > 0 ? Math.floor((allocatedW + pitAllocatedW) * 100 / productionW)
      : demand > 0 ? Math.floor(delivered * 100 / demand) : 100;
    return {
      connection, demandW: demand, supplyW, allocatedW, legAllocatedW, pitAllocatedW, splitterAllocatedW, pumpAllocatedW, throttle, bankW: bankDrawnW, chargeW: bankChargedW, bankCharge: this.cellBank.charge, rackW: rackChargedW, relayW: relayAllocatedW,
      loadsW: { workshop: workshopDemand, leg: legDemand, pit: pitDemand, splitter: splitterDemand, pump: pumpDemand, relay: relayDemand },
      spareW: GENERATOR_WATTS - WORKSHOP_WATTS,
      fuel, fuelBuffer: GENERATOR_FUEL, burnWt, burned, joules: energyWt / 60,
      runwaySeconds: energyWt / WORKSHOP_WATTS / 60,
      warn: Boolean(commissioned && energyWt < POWER_WARN_JOULES * 60), electrified,
    };
  }

  // M4 brownout allocation, in whole watts. The fuel belt and the splitter are served first:
  // they carry the charcoal that ends a brownout, so starving them could keep one going. The
  // workshop and the charcoal pit then share what is left in proportion to their demand, so a
  // shortfall slows both by the same fraction instead of stopping one. A machine whose share
  // falls under its minimum is dropped and its share goes to the other.
  allocatePower(supplyW, demand) {
    const leg = Math.min(demand.leg, supplyW);
    const splitter = Math.min(demand.splitter, supplyW - leg);
    const left = supplyW - leg - splitter;
    const loads = [["workshop", demand.workshop, WORKSHOP_MIN_WATTS], ["pit", demand.pit, PIT_MIN_WATTS]]
      .filter(([, watts]) => watts > 0);
    const share = { workshop: 0, pit: 0 };
    const total = loads.reduce((sum, [, watts]) => sum + watts, 0);
    if (total <= left) for (const [id, watts] of loads) share[id] = watts;
    else if (loads.length) {
      // Whole-watt shares, the remainder to the workshop (listed first).
      for (const [id, watts] of loads) share[id] = Math.floor(left * watts / total);
      share[loads[0][0]] += left - loads.reduce((sum, [id]) => sum + share[id], 0);
      if (loads.length === 2) {
        // Drop the pit first, then the workshop, when a share is under its minimum.
        const under = [...loads].reverse().find(([id, , floor]) => share[id] < floor);
        if (under) {
          const [kept] = loads.filter(([id]) => id !== under[0]);
          share[under[0]] = 0;
          share[kept[0]] = Math.min(kept[1], left);
        }
      }
    }
    return { legAllocatedW: leg, splitterAllocatedW: splitter, allocatedW: share.workshop, pitAllocatedW: share.pit };
  }

  // M4 brownout recovery: after the drive, once less than GENERATOR_REFILL charcoal (none) is in
  // the generator or on its way (on the fuel belt, carried, burning in the pit, or spare in the
  // pit's output), the pit owes one more batch for it. Without this an empty generator stayed
  // empty: kits fell back to the bench, nothing drew power, and nothing ran the pit for it.
  // Owed only while the wood in camp and in reach covers the batch.
  generatorRefillBatches() {
    const generator = this.power.generator;
    const pit = this.industry.charcoal;
    // Before the drive is stored only a starved batch asks for a refill: a cold night that burned the
    // generator's charcoal left the first drive waiting on fuel for good (v8 seed 4242, More to build).
    const starved = this.continuity.startedTick === null && (this.power.reading?.demandW ?? 0) > 0;
    if (this.continuity.startedTick === null && !starved || generator?.status !== "commissioned" || pit?.status !== "commissioned"
      || this.power.skipped) return 0;
    const held = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" ? job.count : 0), 0);
    const burning = Number(this.industryOperator("charcoal")?.job.started === true || Boolean(pit.autoFed));
    const spare = Math.max(0, pit.output - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup")
      - this.furnaceCharcoalReserve());
    const coming = generator.fuel + this.legCharcoal() + held + burning * 2 + spare;
    // M6.5 Relay ticket 10: a cell rack still charging keeps BANK_CHARGE_FUEL in the hopper, the least it charges on.
    const rack = this.relayOn() && this.rackWantsCharge();
    if (coming >= (rack ? BANK_CHARGE_FUEL : GENERATOR_REFILL)) return 0;
    // Only while something wants power: a load on the grid, owed kits the workshop would make, or the rack.
    if (!((this.power.reading?.demandW ?? 0) > 0 || this.kitDemand() > 0 || rack)) return 0;
    const wood = this.freeStock("Wood") + pit.input + this.pressureDeposits("Wood");
    return wood >= PIT_BATCH_WOOD ? 1 : 0;
  }

  settlePower() {
    this.power.reading = this.describePower(true);
  }

  previewPower() {
    return this.describePower(false);
  }

  furnaceCharcoalReserve() {
    const furnace = this.industry.furnace;
    if (furnace?.status !== "commissioned") return 0;
    if (!(furnace.input > 0 || this.industryOperator("furnace"))) return 0;
    return Math.max(0, FURNACE_CHARCOAL_RESERVE - furnace.fuel - this.industryClaims("furnace", "industry-fuel", "Charcoal"));
  }

  powerClaims(id, item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-supply" && job.powerSite === id && job.item === item ? job.count : 0), 0);
  }

  powerPickupClaims(pileId, item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-supply" && job.stage === "pickup"
      && job.item === item && (job.pileId ?? PRIMARY_PILE) === pileId ? job.count : 0), 0);
  }

  powerStaged(item) {
    return (this.power.generator?.staged?.[item] ?? 0)
      + this.power.poles.reduce((sum, pole) => sum + (pole.staged?.[item] ?? 0), 0);
  }

  assignPowerHaul(worker, id, item, count) {
    count = Math.min(count, 3, FRONTIER_CAPACITY - countSlots(worker.cargo));
    const site = this.powerSite(id);
    if (count <= 0 || !site) return false;
    const options = this.piles().flatMap(pile => {
      if (!pile.inventory) return [];
      const quantity = Math.min(count, this.freeStock(item, pile.id) - this.powerPickupClaims(pile.id, item));
      if (quantity <= 0) return [];
      const approach = this.route(worker.tile, pile.entrance);
      const delivery = this.route(pile.entrance, site.entrance);
      return approach && delivery ? [{ pile, quantity, distance: approach.length + delivery.length }] : [];
    }).sort((a, b) => a.distance - b.distance);
    if (!options.length) return false;
    const { pile, quantity } = options[0];
    worker.job = { stage: "pickup", purpose: "power-supply", item, count: quantity, work: 0, powerSite: id, ...this.pileRef(pile) };
    return true;
  }

  advancePowerBuild(worker, site, id) {
    if (!site || this.route(worker.tile, site.entrance) === null) return false;
    const cost = this.powerCost(id);
    if (site.status === "building") {
      if (this.workers.some(({ job }) => job?.purpose === "power-build" && job.powerSite === id)) return false;
      worker.job = { stage: "build", purpose: "power-build", powerSite: id, work: 0 };
      return true;
    }
    if (site.status !== "supplying") return false;
    for (const [item, count] of Object.entries(cost)) {
      const missing = count - site.staged[item] - this.powerClaims(id, item);
      if (missing <= 0) continue;
      if (this.assignPowerHaul(worker, id, item, missing)) return true;
      if ((item === "Wood" || item === "Stone") && this.chooseGather(worker, item, missing, "power-supply")) {
        worker.job.powerSite = id;
        return true;
      }
      // Boards are crafted, not gathered. The post-workshop loop no longer stocks the bench, so power feeds it.
      if (item === "Boards" && this.bench?.status === "commissioned" && this.bench.batches < this.boardBatchTarget()) {
        const needed = Math.min(3, this.benchFeedDemand());
        if (needed > 0 && (this.assignHaul(worker, "bench-input", "Wood", needed)
          || this.chooseGather(worker, "Wood", needed, "bench-input", null, { ...this.bench, stationKey: "bench" }))) return true;
      }
    }
    if (!Object.entries(cost).every(([item, count]) => site.staged[item] === count)) return false;
    site.status = "building";
    worker.job = { stage: "build", purpose: "power-build", powerSite: id, work: 0 };
    return true;
  }

  choosePowerFuel(worker) {
    const generator = this.power.generator;
    const pit = this.industry.charcoal;
    if (generator?.status !== "commissioned" || pit?.status !== "commissioned") return false;
    const held = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" ? job.count : 0), 0);
    const pickupHeld = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "pickup" ? job.count : 0), 0);
    const room = GENERATOR_FUEL - generator.fuel - held - this.legCharcoal();
    const available = pit.output - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup") - pickupHeld - this.furnaceCharcoalReserve() - (generator.fuel > 0 ? this.coldReserve() : 0);
    const count = Math.min(3, room, available, FRONTIER_CAPACITY - countSlots(worker.cargo));
    if (count <= 0 || !this.route(worker.tile, pit.entrance) || !this.route(pit.entrance, generator.entrance)) return false;
    worker.job = { stage: "pickup", purpose: "power-fuel", item: "Charcoal", count, work: 0, powerSite: "generator" };
    return true;
  }

  powerDoor(tile) {
    const sites = [this.project, this.bench, this.farm, this.workshop, this.power.generator, ...this.power.poles,
      this.logistics.leg, this.logistics.wood, ...this.extraPiles, ...Object.values(this.industry)].filter(Boolean);
    return sites.some(site => frontierSameTile(site.entrance, tile));
  }

  poleSpot(tile, live, tier = "short") {
    const [x, y] = tile;
    if (!this.walkable(tile) || this.bridgeAt(tile) || frontierSameTile(tile, this.map.camp) || this.powerDoor(tile)) return null;
    if (this.nodes.some(node => frontierSameTile(node.tile, tile))) return null;
    if (this.power.poles.some(pole => frontierSameTile(pole.tile, tile))) return null;
    if (live.length && !live.some(pole => this.polesLink(pole, { tile, tier }))) return null;
    const entrance = frontierSteps.map(([dx, dy]) => [x + dx, y + dy]).find(step => this.walkable(step)
      && !this.powerDoor(step) && !this.nodes.some(node => frontierSameTile(node.tile, step)));
    if (!entrance) return null;
    const draft = { id: "draft", tier, status: "commissioned", tile, entrance };
    this.power.poles.push(draft);
    this.cache.clear();
    const open = this.workers.every(worker => this.walkable(worker.tile) && (!worker.nextTile || this.walkable(worker.nextTile)))
      && this.route(entrance, this.workshop.entrance) && this.route(entrance, this.power.generator.entrance)
      && this.route(this.project.entrance, entrance);
    this.power.poles.pop();
    this.cache.clear();
    return open ? { tile, entrance } : null;
  }

  choosePoleSite() {
    const generatorTiles = this.generatorTiles();
    const workshopTiles = this.workshopTiles();
    if (!generatorTiles.length || !workshopTiles.length || !this.project) return null;
    const live = this.livePoles();
    const anchors = live.length ? workshopTiles : generatorTiles;
    const seen = new Set();
    let best = null;
    for (const [ax, ay] of anchors) {
      for (let y = ay - POLE_SUPPLY; y <= ay + POLE_SUPPLY; y++) {
        for (let x = ax - POLE_SUPPLY; x <= ax + POLE_SUPPLY; x++) {
          const key = frontierKey([x, y]);
          if (seen.has(key)) continue;
          seen.add(key);
          const spot = this.poleSpot([x, y], live);
          if (!spot) continue;
          const coversBoth = generatorTiles.some(target => this.kingDistance(spot.tile, target) <= POLE_SUPPLY)
            && workshopTiles.some(target => this.kingDistance(spot.tile, target) <= POLE_SUPPLY);
          const score = (coversBoth ? 0 : 100) + this.kingDistance(spot.tile, workshopTiles[0]) + this.kingDistance(spot.tile, generatorTiles[0]);
          if (!best || score < best.score) best = { ...spot, score };
        }
      }
    }
    if (best || !live.length) return best;
    for (const pole of live) {
      for (let y = pole.tile[1] - POLE_REACH; y <= pole.tile[1] + POLE_REACH; y++) {
        for (let x = pole.tile[0] - POLE_REACH; x <= pole.tile[0] + POLE_REACH; x++) {
          const tile = [x, y];
          if (this.kingDistance(tile, pole.tile) > POLE_REACH) continue;
          if (this.kingDistance(tile, workshopTiles[0]) >= this.kingDistance(pole.tile, workshopTiles[0])) continue;
          const spot = this.poleSpot(tile, live);
          if (!spot) continue;
          const score = 200 + this.kingDistance(tile, workshopTiles[0]);
          if (!best || score < best.score) best = { ...spot, score };
        }
      }
    }
    return best;
  }

  choosePowerFootprint() {
    const workshop = this.workshop;
    if (!workshop) return null;
    const [wx, wy] = workshop.tile;
    const spots = [];
    for (let y = wy - 10; y <= wy + 10; y++) {
      for (let x = wx - 10; x <= wx + 10; x++) {
        if (this.walkable([x, y]) && this.walkable([x + 1, y]) && this.walkable([x, y + 1]) && this.walkable([x + 1, y + 1])) spots.push([x, y]);
      }
    }
    return this.chooseFootprint("generator", [workshop.entrance], spots);
  }

  openPowerProject(worker) {
    const site = this.choosePowerFootprint();
    if (!site) {
      this.power.skipped = true;
      return false;
    }
    this.power.generator = {
      tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, status: "supplying", proposedTick: this.tick,
      reason: "A charcoal generator can power the workshop while a batch is running.",
      staged: { Alloy: 0, Boards: 0, Stone: 0 }, work: 0, trips: 0, fuel: 0, commissionedTick: null,
    };
    this.cache.clear();
    this.navigationRevision++;
    this.note("power-proposed", worker, { site: "generator" });
    this.say(worker.name, "I marked a generator beside the workshop. It burns charcoal only while a batch draws power.");
    return true;
  }

  makePole(worker, tile, entrance, tier = "short") {
    const { reason, say } = POLE_WORDS[tier];
    const pole = {
      id: `pole-${this.power.poles.length + 1}`, tier, tile, entrance, orientation: 0, sponsor: worker.name, status: "supplying",
      proposedTick: this.tick, reason, staged: Object.fromEntries(Object.keys(POLE_TIERS[tier].cost).map(item => [item, 0])),
      work: 0, trips: 0, commissionedTick: null,
    };
    this.power.poles.push(pole);
    this.cache.clear();
    this.navigationRevision++;
    this.note("power-proposed", worker, { site: pole.id });
    this.say(worker.name, say);
    return pole;
  }

  powerReady() {
    return Boolean(this.workshop?.status === "commissioned" && !this.fabrication.batches.drive && !this.stored("Drive assemblies")
      && !this.workers.some(({ job }) => job?.recipe === "drive") && this.industry.charcoal?.status === "commissioned" && !this.power.skipped
      && this.available("generator"));
  }

  blocksDriveForPower() {
    if (this.power.skipped || this.stored("Drive assemblies") || this.fabrication.batches.drive) return false;
    if (this.workshop?.status !== "commissioned" || this.workshopElectrified()) return false;
    return Boolean(this.power.generator || this.powerReady());
  }

  choosePowerWork(worker) {
    if (this.power.skipped) return false;
    if (!this.power.generator) return this.powerReady() ? this.openPowerProject(worker) : false;
    if (this.power.generator.status !== "commissioned") return this.advancePowerBuild(worker, this.power.generator, "generator");
    if (!this.workshopElectrified()) {
      if (this.stakesLeft() <= 0) {
        this.power.skipped = true;
        return false;
      }
      const unfinished = this.unfinishedStake();
      if (unfinished) return this.advancePowerBuild(worker, unfinished, unfinished.id);
      const spot = this.choosePoleSite();
      if (!spot) {
        this.power.skipped = true;
        return false;
      }
      const pole = this.makePole(worker, spot.tile, spot.entrance);
      return this.advancePowerBuild(worker, pole, pole.id);
    }
    if (this.choosePitFeed(worker)) return true;
    if (this.chooseLogisticsWork(worker)) return true;
    // I1 Process ticket 3: a camp stake over the shore pump (frontier/water-works.js).
    if (this.choosePumpPole(worker)) return true;
    // M6.5 Relay ticket 4: the relay line's pylons (frontier/relay-grid.js).
    if (this.chooseRelayPylon(worker)) return true;
    const legLive = this.logistics.leg?.status === "commissioned" && this.legInsideSupply()
      && (this.power.generator.fuel > 0 || this.power.burnWt >= LEG_MIN_WATTS);
    if (legLive) return false;
    return this.choosePowerFuel(worker);
  }

  driveFittingsReserve() {
    if (this.stored("Drive assemblies") || this.fabrication.batches.drive) return 0;
    if (this.workshop?.status !== "commissioned") return FABRICATION.drive.inputs.Fittings;
    const incoming = this.fabricationClaims("workshop", "fabrication-input", "Fittings");
    return Math.max(0, FABRICATION.drive.inputs.Fittings - (this.workshop.input.Fittings || 0) - incoming);
  }
});
