"use strict";

// M5.6 ticket 6: upgrades and upkeep. With `upkeep: true` the stations from tickets 2 to 5 (kiln, glassworks,
// salvage bench, joinery, loom, lamp press) wear: after WEAR_BATCHES batches a station stops until the crew
// repairs it. A repair takes REPAIR_COST boards from a stockpile and then REPAIR_TICKS of downtime. Once a
// station has worn, the workbench is upgraded in place to a carpentry shop (SHOP_COST boards), which cuts every
// later repair to SHOP_REPAIR_COST. Like the comforts, boards come out of a stockpile at once (no walk), so the
// save's board accounting counts them in `upkeep.boards`. The pit and furnace never wear. With upkeep off (the
// page, every older suite) none of this runs and play is unchanged.
frontierMixin(FrontierColony, class {
  upkeepOn() { return this.configuration.upkeep === true; }

  // Batches the station has made since it was built or last repaired.
  wornBatches(kind) { return (this.industry[kind]?.batches ?? 0) - (this.upkeep.repaired[kind] ?? 0); }

  stationWorn(kind) {
    // The ash pan (frontier/leaching.js) has no working parts: its batches are the ash it caught. The relay's are shifts of shoring.
    return this.upkeepOn() && ROAMING_INDUSTRY.includes(kind) && kind !== "ash" && kind !== "relay" && this.industry[kind]?.status === "commissioned"
      && this.wornBatches(kind) >= WEAR_BATCHES;
  }

  // Worn, or still being repaired: the station takes no new batch.
  stationDown(kind) {
    return this.stationWorn(kind) || this.upkeepOn() && (this.upkeep.until[kind] ?? 0) > this.tick;
  }

  repairCost() { return this.upkeep.shop ? SHOP_REPAIR_COST : REPAIR_COST; }

  shopWanted() {
    return this.upkeepOn() && this.bench?.status === "commissioned" && !this.upkeep.shop && this.available("carpentry-shop")
      && (this.upkeep.repairs > 0 || ROAMING_INDUSTRY.some(kind => this.stationWorn(kind)) || this.blueprints.some(entry => entry.kind === "carpentry-shop"));
  }

  // Cumulative boards the bench must have made for upkeep: what is spent, plus what is owed right now.
  upkeepBoardsNeeded() {
    if (!this.upkeepOn()) return 0;
    const worn = ROAMING_INDUSTRY.filter(kind => this.stationWorn(kind)).length;
    // Households ticket 7: worn home roofs owe their mend too (frontier/rehousing.js).
    return this.upkeep.boards + worn * this.repairCost().Boards + (this.shopWanted() ? SHOP_COST.Boards : 0) + this.roofBoardsOwed();
  }

  // Take `count` boards out of the stockpiles, or none at all.
  spendBoards(count) {
    if (this.freeStock("Boards") < count) return false;
    for (let index = 0; index < count; index++) this.takeStored("Boards");
    this.upkeep.boards += count;
    return true;
  }

  // Every half minute: start the repair of each worn station the boards stretch to, then the shop upgrade.
  advanceUpkeep() {
    if (!this.upkeepOn() || this.tick % 30 !== 0) return;
    const u = this.upkeep;
    for (const kind of ROAMING_INDUSTRY) {
      if (!this.stationWorn(kind) || !this.spendBoards(this.repairCost().Boards)) continue;
      u.repaired[kind] = this.industry[kind].batches;
      u.until[kind] = this.tick + REPAIR_TICKS;
      u.repairs++;
      this.say("Camp", `The ${INDUSTRY[kind].label.toLowerCase()} is worn out. The crew is mending it.`);
    }
    if (this.shopWanted() && this.spendBoards(SHOP_COST.Boards)) {
      u.shop = true;
      // An operator order for the shop (frontier/blueprints.js) is filled.
      this.blueprints = this.blueprints.filter(entry => entry.kind !== "carpentry-shop");
      this.say("Camp", "The workbench is upgraded to a carpentry shop. Repairs take fewer boards now.");
    }
  }
});
