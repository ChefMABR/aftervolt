"use strict";

// M5.6 ticket 4: ruin salvage. With `salvage: true` the foundry ruins near camp (the map's "Foundry
// ruins" biome) hold a few scrap piles, and once the furnace runs the crew builds a salvage bench
// (Scrap in, Radio parts out, no fuel, like the kiln) and strips SALVAGE_BATCHES batches down to radio
// parts. Nothing spends the parts yet: the relay arc (M6.5) will. Ruins do not grow back, so the scrap
// is finite. With salvage off (the page, every older suite) none of this runs and play is unchanged.
frontierMixin(FrontierColony, class {
  salvageOn() { return this.configuration.salvage === true; }

  // Scrap piles: land tiles in the foundry biome, nearest camp first, clear of every fixed site and
  // deposit, spread out, and reachable from camp. Found once, when the run starts. A map with no
  // biomes (the fixed and v5 maps) or no ruin ground in reach has none.
  scrapPiles() {
    if (!this.salvageOn() || typeof this.map.biomeAt !== "function") return [];
    const [cx, cy] = this.map.camp;
    const taken = new Set(this.nodes.map(node => frontierKey(node.tile)));
    for (const sites of Object.values(this.map.sites)) {
      for (const [x, y] of sites) for (const point of frontierFootprint([x, y], 3, 3, 0)) taken.add(frontierKey(point));
    }
    const spots = [];
    for (let y = Math.max(0, cy - SCRAP_RADIUS); y <= Math.min(this.map.height - 1, cy + SCRAP_RADIUS); y++) {
      for (let x = Math.max(0, cx - SCRAP_RADIUS); x <= Math.min(this.map.width - 1, cx + SCRAP_RADIUS); x++) {
        const tile = [x, y];
        if (this.map.biomeAt(x, y) !== "foundry" || taken.has(frontierKey(tile)) || frontierSameTile(tile, this.map.camp)
          || !this.walkable(tile)) continue;
        spots.push({ tile, distance: Math.abs(x - cx) + Math.abs(y - cy) });
      }
    }
    spots.sort((a, b) => a.distance - b.distance || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
    const piles = [];
    for (const { tile } of spots) {
      if (piles.some(pile => Math.abs(pile[0] - tile[0]) + Math.abs(pile[1] - tile[1]) < 4)) continue;
      if (this.workers.some(worker => this.route(worker.tile, tile) === null)) continue;
      piles.push(tile);
      if (piles.length === SCRAP_PILES) break;
    }
    return piles;
  }

  scrapNodes() {
    return this.scrapPiles().map((tile, index) => ({ id: `scrap-pile-${index + 1}`, item: "Scrap", tile: [...tile],
      capacity: SCRAP_CAPACITY, remaining: SCRAP_CAPACITY, recovery: 0, recoveryTick: null, gathered: 0 }));
  }

  // The bench is wanted once the furnace runs (the crew's metal work is steady) and a scrap pile can be reached.
  salvageWanted() {
    return this.salvageOn() && !this.industry.salvage && this.industry.furnace?.status === "commissioned"
      && this.nodes.some(node => node.item === "Scrap" && this.route(this.map.camp, node.tile) !== null);
  }

  salvageSite() { return this.landSite("salvage", "Scrap"); }

  // Cumulative batches the bench should have made: SALVAGE_BATCHES, or fewer if the ruins hold less scrap.
  salvageBatchTarget() {
    if (!this.salvageOn()) return 0;
    const scrap = this.nodes.reduce((sum, node) => sum + (node.item === "Scrap" ? node.capacity : 0), 0);
    // M6 Research ticket 8: the radio mast's bill and calls add batches (frontier/radio-mast.js); M6.5 Relay ticket 5 the transmitter's parts.
    return Math.min(SALVAGE_BATCHES + this.mastSalvageBatches() + this.relaySalvageBatches(), Math.floor(scrap / 3));
  }
});
