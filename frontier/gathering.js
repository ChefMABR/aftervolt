"use strict";

// Gathering: resource node claims and choosing what to gather.
frontierMixin(FrontierColony, class {
  nodeClaims(node) {
    return this.workers.reduce((sum, worker) => sum + (worker.job?.node === node.id && worker.job.stage === "gather"
      ? worker.job.count : 0), 0);
  }

  closestPatchNode(worker, item, destination) {
    const [x, y] = worker.tile;
    const options = this.nodes.filter(node => node.item === item && node.remaining > this.nodeClaims(node) && !(node.district && this.stormOn()) && this.nodeOpen(node))
      .map(node => ({ node, minimum: Math.abs(x - node.tile[0]) + Math.abs(y - node.tile[1]) }))
      .sort((a, b) => a.minimum - b.minimum);
    let best;
    let nearest = Infinity;
    for (const { node, minimum } of options) {
      if (minimum >= nearest) break;
      const path = this.route(worker.tile, node.tile);
      if (!path || destination && this.route(node.tile, destination.entrance) === null) continue;
      best = node;
      nearest = path.length;
    }
    return best;
  }

  chooseGather(worker, item, max, purpose, pile, target) {
    if (max <= 0) return false;
    const free = FRONTIER_CAPACITY - countSlots(worker.cargo);
    if (free === 0 || (["Wood", "Ore"].includes(item) && !worker.cargo.Tools)) return false;
    const node = this.configuration.generatorVersion >= 5
      ? this.closestPatchNode(worker, item, target || pile) : this.nodes.flatMap(node => {
      if (node.item !== item || node.remaining <= this.nodeClaims(node) || node.district && this.stormOn() || !this.nodeOpen(node)
        || (target || pile) && this.route(node.tile, (target || pile).entrance) === null) return [];
      const path = this.route(worker.tile, node.tile);
      return path === null ? [] : [{ node, distance: path.length
        + (this.extraPiles.length && pile ? this.route(node.tile, pile.entrance).length : 0) }];
    }).sort((a, b) => a.distance - b.distance)[0]?.node;
    if (!node || this.homebodySkips(worker, node, purpose)) return false;
    // I2 Freight ticket 3: a far trip with a free handcart carries more (frontier/handcarts.js).
    const count = Math.min(max, free, node.remaining - this.nodeClaims(node), purpose === "forage" ? 2 : this.tripLoad(worker, node, purpose));
    if (count <= 0) return false;
    worker.job = { stage: "gather", purpose, item, count, node: node.id, work: 0, ...this.pileRef(pile), ...(target?.pileTarget ? { targetPile: target.id } : target?.campSite ? { targetSite: target.id } : target?.stationKey ? { station: target.stationKey } : target ? { machine: target.kind } : {}) };
    if (count > 3) this.takeCart(worker);
    return true;
  }

  projectClaims(item) {
    return this.workers.reduce((sum, worker) => sum + (worker.job?.purpose === "project" && worker.job.item === item
      ? worker.job.count : 0), 0);
  }

  foodReserve() {
    const portions = this.workers.reduce((sum, worker) => sum + frontierFood(worker), 0);
    const reachable = tile => tile && (this.configuration.generatorVersion >= 5 && !this.closedTiles.size
      || this.workers.some(worker => this.route(worker.nextTile || worker.tile, tile) !== null));
    const berries = this.nodes.reduce((sum, node) => sum + (node.item === "Berries" && reachable(node.tile) ? node.remaining : 0), 0);
    const stock = this.piles().reduce((sum, pile) => sum + (reachable(pile.entrance) ? (pile.inventory?.Crops ?? 0) + (pile.inventory?.Stew ?? 0) : 0), 0);
    const access = reachable(this.farm?.entrance);
    const farmFood = access ? this.farm.food : 0;
    const harvestSeconds = access && this.farm.readyTick !== null
      ? Math.max(0, Math.ceil((this.farm.readyTick - this.tick) / 60)) : null;
    const expected = harvestSeconds !== null && harvestSeconds <= 150
      && (!this.farm.food || this.farmFoodFree() === 0) ? FARM_YIELD : 0;
    const demand = this.workers.reduce((sum, worker) => {
      const first = Math.max(0, (worker.energy - 48) / 0.88);
      return sum + (first > 150 ? 0 : 1 + Math.floor((150 - first) / (56 / 0.88)));
    }, 0);
    const hungry = this.workers.some(worker => worker.energy < 48 && !frontierFood(worker));
    const margin = portions + berries + stock + farmFood + expected - demand;
    return { portions, berries, stock, farmFood, expected, harvestSeconds, demand,
      margin, ready: portions + stock + farmFood >= this.workers.length && !hungry && margin >= 5 };
  }

  claimed(purpose, item, stage) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === purpose
      && (!item || job.item === item) && (!stage || job.stage === stage) ? job.count : 0), 0);
  }
});
