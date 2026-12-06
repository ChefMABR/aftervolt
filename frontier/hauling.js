"use strict";

// Hauling and storage: stockpiles, stock claims, haul assignment and follow-on outputs.
frontierMixin(FrontierColony, class {
  pile(id = PRIMARY_PILE) {
    return id === PRIMARY_PILE ? this.project && { ...this.project, id, inventory: this.storage }
      : this.extraPiles.find(site => site.id === id);
  }

  piles() {
    return [this.pile(), ...this.extraPiles].filter(Boolean);
  }

  pileRef(pile) {
    return pile && pile.id !== PRIMARY_PILE ? { pileId: pile.id } : {};
  }

  pileClaims(id, purposes, item, stage) {
    return this.workers.reduce((sum, { job }) => sum + (job && (job.pileId ?? PRIMARY_PILE) === id
      && purposes.includes(job.purpose) && (!item || job.item === item) && (!stage || job.stage === stage) ? job.count : 0), 0);
  }

  // A pile pickup takes what is still there: two haulers that both counted on the last few (pole supply keeps its own
  // claims) leave the second one short, never the pile below zero. False when nothing is left to take.
  takeFromPile(job) {
    const pile = this.pile(job.pileId);
    job.count = Math.min(job.count, pile.inventory[job.item]);
    if (job.count <= 0) return false;
    pile.inventory[job.item] -= job.count;
    return true;
  }

  freeStock(item, id) {
    if (id === undefined) return this.piles().reduce((sum, pile) => sum + this.freeStock(item, pile.id), 0);
    return (this.pile(id)?.inventory?.[item] ?? 0) - this.pileClaims(id, OUT_OF_PILE, item, "pickup");
  }

  stored(item) {
    return this.piles().reduce((sum, pile) => sum + (pile.inventory?.[item] ?? 0), 0);
  }

  // Room left once every load on its way in is counted. Wood-yield trips always unload at the main stockpile, so their
  // wood counts too: without it other hauls filled the pile while the trip was out and the delivery overfilled it.
  stockpileFree(id = PRIMARY_PILE) {
    const inventory = this.pile(id)?.inventory;
    return inventory ? STOCKPILE_CAPACITY - countSlots(inventory) - this.pileClaims(id, INTO_PILE)
      - (id === PRIMARY_PILE ? this.pileClaims(id, ["wood-yield"]) : 0) : 0;
  }

  rawSpace(pile) {
    // A stockpile that is still being supplied or built has no inventory yet. Reading it threw
    // a TypeError and stopped the whole tick, so it has no room for raw goods either.
    if (!pile?.inventory) return 0;
    const foodSpace = this.farm ? Math.max(0, 2 - pile.inventory.Crops - this.pileClaims(pile.id, ["farm-stock"])) : 0;
    const boardSpace = this.bench && pile.id === PRIMARY_PILE
      ? Math.max(0, BOARD_GOAL - this.stored("Boards") - this.claimed("board-store")) : 0;
    const alloySpace = this.industry.furnace && pile.id === PRIMARY_PILE
      ? Math.max(0, ALLOY_GOAL - this.stored("Alloy") - this.claimed("industry-store")) : 0;
    return this.stockpileFree(pile.id) - foodSpace - boardSpace - alloySpace;
  }

  stagingClaims(pile, item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "pile-supply"
      && job.targetPile === pile.id && job.item === item ? job.count : 0), 0);
  }

  followOnOutputs() {
    return [
      ["farm", this.farm, "Crops", this.farm?.food, "farm-stock"],
      ["bench", this.bench, "Boards", this.bench?.output, "board-store"],
      ["bench", this.bench, "Fittings", this.fabrication.output.Fittings, "fabrication-store"],
      ["bench", this.bench, "Tool kits", this.fabrication.output["Tool kits"], "fabrication-store"],
      ["furnace", this.industry.furnace, "Alloy", this.industry.furnace?.output, "industry-store"],
      ["kiln", this.industry.kiln, "Bricks", this.industry.kiln?.output, "industry-store"],
      ["glassworks", this.industry.glassworks, "Glass", this.industry.glassworks?.output, "industry-store"],
      ["salvage", this.industry.salvage, "Radio parts", this.industry.salvage?.output, "industry-store"],
      ...COMFORT_KINDS.map(kind => [kind, this.industry[kind], this.industryOutput(kind), this.industry[kind]?.output, "industry-store"]),
      // I1 Process ticket 5: the tar tank's felt or wire; ticket 7: ash and grit, up to their stock (frontier/leaching.js).
      ...PROCESS_STORE_KINDS.map(kind => [kind, this.industry[kind], this.industryOutput(kind), this.industry[kind] && this.processStoreCount(kind), "industry-store"]),
      ["kitchen", this.industry.kitchen, "Stew", this.industry.kitchen?.output, "industry-store"],
      ["workshop", this.workshop, "Drive assemblies", this.workshop?.output["Drive assemblies"], "fabrication-store"],
      ["workshop", this.workshop, "Tool kits", this.workshop?.output["Tool kits"], "fabrication-store"],
    ].flatMap(([source, site, item, count, purpose]) => {
      const waiting = (count ?? 0) - (purpose === "fabrication-store"
        ? this.fabricationClaims(source, purpose, item, "pickup") : this.claimed(purpose, item, "pickup"));
      return waiting > 0 ? [{ source, entrance: site.entrance, item, waiting }] : [];
    });
  }

  rerouteStockHaul(worker) {
    const { job } = worker;
    if (!INTO_PILE.includes(job.purpose) || worker.nextTile) return;
    const origin = this.pile(job.pileId);
    if (this.route(worker.tile, origin.entrance)) return;
    const alternatives = this.piles().flatMap(pile => {
      if (!pile.inventory || pile.id === origin.id || this.stockpileFree(pile.id) < job.count) return [];
      const path = this.route(worker.tile, pile.entrance);
      return path ? [{ id: pile.id, distance: path.length }] : [];
    }).sort((a, b) => a.distance - b.distance);
    if (!alternatives.length) return;
    const target = alternatives[0].id;
    if (target === PRIMARY_PILE) delete job.pileId;
    else job.pileId = target;
    this.note("stock-haul-rerouted", worker, { item: job.item, count: job.count, from: origin.id, to: target });
    this.continuity.dirty = "delivery rerouted";
    this.say(worker.name, `The original stockpile route closed. I reserved room at ${target} for my ${job.item.toLowerCase()} cargo.`);
  }

  finishFollowOn(outcome) {
    const state = this.continuity;
    const goal = state.active;
    state.history.push({ ...goal, finishedTick: this.tick, outcome });
    if (state.history.length > CONTINUITY_HISTORY) state.history.shift();
    state.active = null;
    if (goal.kind === "food") state.foodCooldown = this.tick + this.urgencyTicks(EXPANSION_WAIT);
    if (goal.targetPile) state.storageCooldown = this.tick + this.urgencyTicks(CONTINUITY_COOLDOWN);
  }

  assignHaul(worker, purpose, item, count, target) {
    count = Math.min(count, 3, FRONTIER_CAPACITY - countSlots(worker.cargo));
    if (count <= 0) return false;
    const incoming = INTO_PILE.includes(purpose);
    // I2 Freight ticket 11: with no stone left in reach, stored (bought) stone goes to the relay footing first (v7 197 spent
    // the caravan's on a stockpile and the pump, and the footing waited past day 90).
    if (item === "Stone" && !incoming && target !== this.industry.relay && this.relayKeepsStone()) return false;
    const station = ({ "board-store": this.bench, "bench-input": this.bench, "bench-supply": this.bench,
      "farm-supply": this.farm, "farm-stock": this.farm, "pile-supply": target, "camp-supply": target,
      "industry-supply": target, "industry-input": target, "industry-sample": target, "industry-store": target,
      "fabrication-input": target, "fabrication-store": target, "workshop-supply": target })[purpose];
    const options = this.piles().flatMap(pile => {
      if (!pile.inventory) return [];
      const quantity = Math.min(count, incoming ? this.stockpileFree(pile.id) : this.freeStock(item, pile.id));
      if (quantity <= 0) return [];
      const source = incoming ? station.entrance : pile.entrance;
      const destination = incoming ? pile.entrance : station.entrance;
      const approach = this.route(worker.tile, source);
      const delivery = this.route(source, destination);
      return approach && delivery ? [{ pile, quantity, distance: approach.length + delivery.length }] : [];
    }).sort((a, b) => a.distance - b.distance);
    if (!options.length) return false;
    const { pile, quantity } = options[0];
    worker.job = { stage: "pickup", purpose, item, count: quantity, work: 0, ...this.pileRef(pile),
      ...(target?.campSite ? { targetSite: target.id } : target?.stationKey ? { station: target.stationKey }
        : target?.kind ? { machine: target.kind } : target ? { targetPile: target.id } : {}) };
    return true;
  }
});
