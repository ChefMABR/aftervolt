"use strict";

// Construction: extra stockpile expansion.
frontierMixin(FrontierColony, class {
  chooseExpansionWork(worker) {
    const pile = this.extraPiles.find(site => site.status === "supplying");
    if (!pile || this.route(worker.tile, pile.entrance) === null) return false;
    for (const [item, cost] of Object.entries(EXTRA_COST)) {
      const missing = cost - pile.staged[item] - this.stagingClaims(pile, item);
      if (this.assignHaul(worker, "pile-supply", item, missing, pile)) return true;
      // A stockpile gathers what storage lacks: a store full of goods may hold no wood or stone at all.
      if (this.chooseGather(worker, item, missing, "pile-supply", null,
        { pileTarget: true, id: pile.id, entrance: pile.entrance })) return true;
    }
    if (!Object.entries(EXTRA_COST).every(([item, cost]) => pile.staged[item] === cost)) return false;
    pile.status = "building";
    worker.job = { stage: "build", purpose: "pile", targetPile: pile.id };
    return true;
  }

  considerExpansion(worker, piles, food) {
    if (this.tick - this.lastExpansionCheck < 60 || this.extraPiles.some(pile => !pile.inventory)) return;
    this.lastExpansionCheck = this.tick;
    const demand = this.configuration.generatorVersion >= 5
      ? WORKSHOP_SURVEYS.map(item => this.closestPatchNode(worker, item)?.tile).filter(Boolean)
      : this.nodes.filter(node => WORKSHOP_SURVEYS.includes(node.item) && node.remaining > 0
      && this.route(worker.tile, node.tile) !== null).map(node => node.tile);
    if (this.industry.furnace?.output && this.route(worker.tile, this.industry.furnace.entrance) !== null) demand.push(this.industry.furnace.entrance);
    if (this.bench?.output && this.route(worker.tile, this.bench.entrance) !== null) demand.push(this.bench.entrance);
    if (this.farm?.food && this.farmAccess(worker)) demand.push(this.farm.entrance);
    const freeing = this.workers.some(({ job }) => job?.stage === "pickup" && OUT_OF_PILE.includes(job.purpose))
      || this.bench?.status === "supplying" || this.farm?.status === "supplying";
    const full = piles.length && demand.length && piles.every(pile => this.rawSpace(pile) <= 0);
    if (!full || freeing) this.pressureSince = null;
    else if (this.pressureSince === null) this.pressureSince = this.tick;
    if (!this.farm?.harvests || !food.ready || freeing || !demand.length || !piles.length
      || !Object.entries(EXTRA_COST).every(([item, count]) =>
        piles.reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0) >= count)) return;
    const persistent = full && this.tick - this.pressureSince >= EXPANSION_WAIT;
    if (full && !persistent) return;
    const site = this.stockpileSite(demand);
    if (!site) return;
    const previous = demand.reduce((sum, stop) =>
      sum + Math.min(...piles.map(pile => this.route(pile.entrance, stop)?.length ?? Infinity)), 0);
    const saved = previous - site.haul;
    if (!persistent && (demand.length < 2 || saved < 16)) return;
    const reason = persistent
      ? "Supplies have waited 10 simulated seconds for storage. Project deliveries and reachable stockpiles could not free enough room."
      : `A closer stockpile saves about ${saved} walking tiles across ${demand.length} supply routes.`;
    this.placeStockpile(worker, site, reason);
  }

  // How many extra stockpiles the camp may have: the map's expansion slots plus CAMP_PILE_EXTRA on open land.
  extraPileCap() {
    return (this.map.sites.expansion?.length ?? 0) + CAMP_PILE_EXTRA;
  }

  // Top-left tiles of 2 x 2 land clear for a stockpile: walkable, off the campfire, deposits and every doorway.
  // Route checks are left to chooseFootprint.
  openPileTiles(tiles) {
    const doors = [this.project, this.bench, this.farm, this.workshop, this.power?.generator, ...(this.power?.poles ?? []), ...this.extraPiles,
      ...Object.values(this.industry), this.district?.site, this.market.post, ...this.fields, ...this.homeSites()].filter(Boolean).map(site => site.entrance);
    const blocked = this.blockedTiles();
    return tiles.filter(tile => frontierFootprint(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point =>
      this.walkable(point, undefined, blocked) && !frontierSameTile(point, this.map.camp) && !doors.some(door => frontierSameTile(door, point))
        && !this.nodes.some(node => frontierSameTile(node.tile, point))));
  }

  // Open land within SHELTER_RADIUS of camp for a stockpile once the expansion slots are covered, nearest camp first
  // (at most 12, since each candidate is route-checked). Land under a waiting blueprint is left out before the cut, or
  // orders near camp could use up all 12 and hide open land farther out.
  // `wide` reaches out from every finished building, not just the campfire.
  stockpileRing(wide = false) {
    if (this.extraPiles.length >= this.extraPileCap()) return [];
    const reserved = this.blueprints.length ? this.blueprintTiles() : null;
    const [cx, cy] = this.map.camp;
    const tiles = [];
    if (wide) tiles.push(...this.campReachTiles(SHELTER_RADIUS));
    else {
      for (let y = cy - SHELTER_RADIUS; y <= cy + SHELTER_RADIUS; y++) {
        for (let x = cx - SHELTER_RADIUS; x <= cx + SHELTER_RADIUS; x++) tiles.push([x, y]);
      }
    }
    const near = ([x, y]) => Math.abs(x - cx) + Math.abs(y - cy);
    const free = reserved ? tiles.filter(tile => frontierFootprint(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point => !reserved.has(frontierKey(point)))) : tiles;
    return this.openPileTiles(free).sort((a, b) => near(a) - near(b)).slice(0, 12);
  }

  // Where the next extra stockpile goes: an expansion slot, or open land near camp once homes and stations cover them all.
  // Without the ring fallback a full store with every slot covered could never grow, and the logistics goal waited for
  // storage to free up for good.
  stockpileSite(demand) {
    if (this.extraPiles.length >= this.extraPileCap()) return null;
    const slot = this.chooseFootprint("expansion", demand);
    if (slot) return slot;
    const ring = this.stockpileRing();
    const near = ring.length ? this.chooseFootprint("expansion", demand, ring) : null;
    if (near) return near;
    const wide = this.stockpileRing(true);
    return wide.length ? this.chooseFootprint("expansion", demand, wide) : null;
  }

  placeStockpile(worker, site, reason) {
    const id = `stockpile-${this.extraPiles.length + 2}`;
    this.extraPiles.push({ id, tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, reason,
      proposedTick: this.tick, status: "supplying", staged: { Wood: 0, Stone: 0 }, work: 0, trips: 0, inventory: null });
    this.pressureSince = null;
    this.cache.clear();
    this.navigationRevision++;
    this.note("pile-proposed", worker, { pileId: id, reason });
    this.say(worker.name, reason);
    return id;
  }
});
