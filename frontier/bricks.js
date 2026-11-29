"use strict";

// M5.6 ticket 2: clay bricks and the cabin. With `bricks: true` in the configuration, the crew
// builds a brick kiln once a shelter stands (Clay in, Bricks out, no fuel, like the pit) and
// fires bricks for a cabin that upgrades each shelter in place. A cabin keeps its settler
// warmer and dry: with stakes on it lifts that worker's morale (frontier/morale.js). With
// bricks off (the page, every older suite) none of this runs and play is unchanged.
frontierMixin(FrontierColony, class {
  brickOn() { return this.configuration.bricks === true; }

  commissionedShelters() {
    return this.shelters.filter(shelter => shelter.status === "commissioned").length;
  }

  // The kiln is wanted once the first shelter stands; its bricks are the cabins' (see kilnBatchTarget). A picked
  // research project's field lab also calls it (labCallsStations), so a camp that never grows still gets one.
  // Clay banks silt back in a bricks run (CLAY_RECOVERY), so clay is slow, not gone.
  kilnWanted() {
    return this.brickOn() && !this.industry.kiln && (this.commissionedShelters() > 0 || this.labCallsStations());
  }

  // Cumulative batches the kiln should have fired: one cabin's bricks per commissioned shelter.
  kilnBatchTarget() {
    if (!this.brickOn()) return 0;
    return Math.ceil(this.commissionedShelters() * CABIN_COST.Bricks / 2);
  }

  kilnSite() { return this.landSite("kiln", "Clay"); }

  // 2 x 2 land near camp that keeps every route open, nearest the item's deposits first. The kiln and
  // the glassworks have no fixed site on the map, so the candidates are found the way shelter sites are.
  landSite(kind, item) {
    const [cx, cy] = this.map.camp;
    const blocked = this.blockedTiles();
    const candidates = [];
    // 2026-11-29, early research: until the workshop stands, its map sites stay clear (v8 9001's salvage bench took the
    // only one, and the camp never got a workshop). Runs without the flag place as before.
    const kept = this.earlyResearchOn() && !this.workshop
      ? new Set((this.map.sites.workshop ?? []).flatMap(tile => [...frontierFootprint(tile, 3, STOCKPILE_SIZE, 0), frontierEntrance(tile, 3, STOCKPILE_SIZE, 0)]).map(frontierKey)) : null;
    for (let y = cy - KILN_RADIUS; y <= cy + KILN_RADIUS; y++) {
      for (let x = cx - KILN_RADIUS; x <= cx + KILN_RADIUS; x++) {
        const footprint = frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0);
        if (kept && footprint.some(point => kept.has(frontierKey(point)))) continue;
        if (footprint.every(point => this.walkable(point, undefined, blocked))) candidates.push([x, y]);
      }
    }
    // Only a deposit the camp can still reach counts: a building may have boxed another one in.
    const deposits = this.nodes.filter(node => node.item === item && this.tileKnown(node.tile) && this.route(this.map.camp, node.tile) !== null).map(node => node.tile);
    return candidates.length ? this.chooseFootprint(kind, deposits.length ? [deposits[0]] : [this.map.camp], candidates) : null;
  }

  // The next cabin, once the bricks for it are in store and the shelter it upgrades stands.
  cabinPlan(food) {
    if (!this.brickOn() || !food.ready || this.cabins.length >= this.shelters.length
      || this.shelters[this.cabins.length].status !== "commissioned" || !this.campAffordable(this.cabinCost())) return null;
    const glazed = this.glassOn() ? ` and ${CABIN_GLASS} panes of glass` : "";
    return { kind: "cabin", why: `${CABIN_COST.Bricks} bricks${glazed} are in store. Shelter ${this.cabins.length + 1} can become a cabin: `
      + `warmer, dry and built to last (cabin ${this.cabins.length + 1} of ${this.shelters.length}).` };
  }

  // The cabin's bill: bricks, plus its windows when glass is on (frontier/glass.js).
  cabinCost() { return this.glassOn() ? CABIN_GLAZED_COST : CABIN_COST; }

  campCost(kind) { return kind === "cabin" ? this.cabinCost() : CAMP_COST[kind]; }
});
