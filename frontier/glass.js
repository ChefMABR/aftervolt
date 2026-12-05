"use strict";

// M5.6 ticket 3: sand and glass. With `glass: true` (and `bricks: true`, since glass has one use: the
// windows of a cabin) the map gets a few sand bars on the shore near camp, and once the brick kiln
// stands the crew builds a glassworks (Sand in, Glass out, no fuel, like the kiln) and fires panes
// for the cabins' windows. A glazed cabin costs CABIN_GLASS more glass. With glass off (the page,
// every older suite) none of this runs and play is unchanged.
frontierMixin(FrontierColony, class {
  glassOn() { return this.configuration.glass === true && this.configuration.bricks === true; }

  // Sand bars: land tiles on the shore (a water tile one step away), nearest camp first, clear of
  // every fixed site and deposit and reachable from camp. Found once, when the run starts.
  sandBars() {
    if (!this.glassOn()) return [];
    const [cx, cy] = this.map.camp;
    const taken = new Set(this.nodes.map(node => frontierKey(node.tile)));
    for (const sites of Object.values(this.map.sites)) {
      for (const [x, y] of sites) for (const point of frontierFootprint([x, y], 3, 3, 0)) taken.add(frontierKey(point));
    }
    const spots = [];
    for (let y = Math.max(0, cy - SAND_RADIUS); y <= Math.min(this.map.height - 1, cy + SAND_RADIUS); y++) {
      for (let x = Math.max(0, cx - SAND_RADIUS); x <= Math.min(this.map.width - 1, cx + SAND_RADIUS); x++) {
        const tile = [x, y];
        if (taken.has(frontierKey(tile)) || frontierSameTile(tile, this.map.camp) || !this.walkable(tile)
          || !frontierSteps.some(([dx, dy]) => this.map.water(x + dx, y + dy))) continue;
        spots.push({ tile, distance: Math.abs(x - cx) + Math.abs(y - cy) });
      }
    }
    spots.sort((a, b) => a.distance - b.distance || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
    const bars = [];
    for (const { tile } of spots) {
      // Spread the bars out: no two side by side.
      if (bars.some(bar => Math.abs(bar[0] - tile[0]) + Math.abs(bar[1] - tile[1]) < 4)) continue;
      if (this.workers.some(worker => this.route(worker.tile, tile) === null)) continue;
      bars.push(tile);
      if (bars.length === SAND_BARS) break;
    }
    return bars;
  }

  sandNodes() {
    return this.sandBars().map((tile, index) => ({ id: `sand-bar-${index + 1}`, item: "Sand", tile: [...tile],
      capacity: SAND_CAPACITY, remaining: SAND_CAPACITY, recovery: SAND_RECOVERY, recoveryTick: null, gathered: 0 }));
  }

  // The glassworks is wanted once the kiln fires and a shelter can be glazed (or a field lab calls it), and only if
  // the shore has sand.
  glassworksWanted() {
    return this.glassOn() && !this.industry.glassworks && this.industry.kiln?.status === "commissioned"
      && (this.commissionedShelters() > 0 || this.labCallsStations())
      && this.nodes.some(node => node.item === "Sand" && this.route(this.map.camp, node.tile) !== null);
  }

  glassworksSite() { return this.landSite("glassworks", "Sand"); }

  // Cumulative batches the glassworks should have fired: one cabin's panes per commissioned shelter.
  glassBatchTarget() {
    if (!this.glassOn()) return 0;
    return Math.ceil((this.commissionedShelters() * CABIN_GLASS + (this.comfortsOn() ? this.lampCap() * LAMP_GLASS : 0) + this.bankGlass() + this.relayRackGlass() + this.relayTransmitterGlass()) / 2);
  }
});
