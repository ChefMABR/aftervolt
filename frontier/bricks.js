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

  // The kiln is wanted once the first shelter stands; its bricks are the cabins' (see kilnBatchTarget).
  // Clay banks silt back in a bricks run (CLAY_RECOVERY), so clay is slow, not gone.
  kilnWanted() {
    return this.brickOn() && !this.industry.kiln && this.commissionedShelters() > 0;
  }

  // Cumulative batches the kiln should have fired: one cabin's bricks per commissioned shelter.
  kilnBatchTarget() {
    if (!this.brickOn()) return 0;
    return Math.ceil(this.commissionedShelters() * CABIN_COST.Bricks / 2);
  }

  // 2 x 2 land near camp that keeps every route open, nearest camp first. The kiln has no
  // fixed site on the map, so the candidates are found the way shelter sites are.
  kilnSite() {
    const [cx, cy] = this.map.camp;
    const blocked = this.blockedTiles();
    const candidates = [];
    for (let y = cy - KILN_RADIUS; y <= cy + KILN_RADIUS; y++) {
      for (let x = cx - KILN_RADIUS; x <= cx + KILN_RADIUS; x++) {
        if (frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point => this.walkable(point, undefined, blocked))) candidates.push([x, y]);
      }
    }
    const clay = this.nodes.filter(node => node.item === "Clay").map(node => node.tile);
    return candidates.length ? this.chooseFootprint("kiln", clay.length ? [clay[0]] : [this.map.camp], candidates) : null;
  }

  // The next cabin, once the bricks for it are in store and the shelter it upgrades stands.
  cabinPlan(food) {
    if (!this.brickOn() || !food.ready || this.cabins.length >= this.shelters.length
      || this.shelters[this.cabins.length].status !== "commissioned" || !this.campAffordable(CABIN_COST)) return null;
    const [name] = FRONTIER_SETTLERS[this.cabins.length];
    return { kind: "cabin", why: `${CABIN_COST.Bricks} bricks are in store. ${name}'s shelter can become a cabin: `
      + `warmer, dry and built to last (cabin ${this.cabins.length + 1} of ${this.shelters.length}).` };
  }

  cabinFor(shelter) {
    const index = this.shelters.indexOf(shelter);
    return index < 0 ? null : this.cabins[index] ?? null;
  }
});
