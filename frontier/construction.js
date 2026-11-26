"use strict";

// Construction: extra stockpile expansion.
frontierMixin(FrontierColony, class {
  chooseExpansionWork(worker) {
    const pile = this.extraPiles.find(site => site.status === "supplying");
    if (!pile || this.route(worker.tile, pile.entrance) === null) return false;
    for (const [item, cost] of Object.entries(EXTRA_COST)) {
      const missing = cost - pile.staged[item] - this.stagingClaims(pile, item);
      if (this.assignHaul(worker, "pile-supply", item, missing, pile)) return true;
      // A stockpile the camp-growth goal asked for (frontier/growth.js) gathers what storage lacks.
      if (pile.camp && this.chooseGather(worker, item, missing, "pile-supply", null,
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
    const site = this.chooseFootprint("expansion", demand);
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
