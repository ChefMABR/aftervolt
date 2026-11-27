"use strict";

// Farming: farm plots, planting, watering, harvest and food pickup.
frontierMixin(FrontierColony, class {
  proposeFarm(worker, forecast) {
    if (this.farm) return;
    const renewedGoal = Boolean(this.workshop);
    // v8 (Sparse seeds): a crew with its rations still packed waited to eat them down before planting,
    // and industry waits for a harvest whenever berries are short of its forage reserve, so the crew
    // sat idle for most of a day. On v8 the farm goes in as soon as either the margin or the berries are thin.
    const v8 = this.configuration.generatorVersion >= 8;
    const secure = v8 ? forecast.margin >= 5 && forecast.berries >= this.workers.length * 2
      : forecast.portions > 7 || forecast.margin >= 5;
    if (!renewedGoal && (secure || this.freeStock("Wood") < FARM_COST.Wood)) return;
    const site = this.chooseFootprint("farm");
    if (!site) return;
    this.farm = {
      tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, status: "supplying", proposedTick: this.tick,
      reason: renewedGoal ? "Workshop operation needs a renewable food reserve through future crop cycles."
        : `Only ${forecast.portions} carried meals and ${forecast.berries} reachable berries against about ${forecast.demand} meals in 150 s. A watered plot can build a reserve.`,
      staged: { Wood: 0 }, work: 0, trips: 0, seed: 0, food: 0, crop: "fallow",
      plantedTick: null, readyTick: null, harvestTick: null, harvests: 0,
    };
    this.cache.clear();
    this.navigationRevision++;
    this.note("farm-proposed", worker, { tile: [...site.tile], margin: forecast.margin });
    this.say(worker.name, renewedGoal ? "I picked a waterside plot to feed the workshop crew."
      : "Foraging leaves little margin. I picked a plot beside a reachable water bank.");
  }

  farmAccess(worker) {
    return this.farm && this.route(worker.nextTile || worker.tile, this.farm.entrance) !== null;
  }

  farmFoodFree() {
    return this.farm.food - this.claimed("farm-stock", "Crops", "pickup") - this.claimed("farm-meal", "Crops", "pickup");
  }

  chooseFoodPickup(worker) {
    const free = FRONTIER_CAPACITY - countSlots(worker.cargo);
    if (!free) return false;
    // Households ticket 3: cooked stew in a stockpile is taken before crops (frontier/kitchen.js).
    const stew = this.kitchenOn() && this.piles().find(pile => this.freeStock("Stew", pile.id) > 0 && this.route(worker.tile, pile.entrance) !== null);
    if (stew) {
      worker.job = { stage: "pickup", purpose: "stock-meal", item: "Stew", count: Math.min(2, free, this.freeStock("Stew", stew.id)), work: 0, ...this.pileRef(stew) };
      return true;
    }
    const farm = this.farmAccess(worker) && this.farmFoodFree() > 0;
    const stock = this.piles().find(pile => this.freeStock("Crops", pile.id) > 0
      && this.route(worker.tile, pile.entrance) !== null);
    if (!stock && !farm) return false;
    const count = Math.min(2, free, stock ? this.freeStock("Crops", stock.id) : this.farmFoodFree());
    worker.job = { stage: "pickup", purpose: stock ? "stock-meal" : "farm-meal", item: "Crops", count, work: 0, ...this.pileRef(stock) };
    return true;
  }

  chooseFarmWork(worker) {
    const farm = this.farm;
    if (!this.farmAccess(worker)) return false;
    if (!farm.seed && !farm.harvests && farm.plantedTick === null && !this.claimed("farm-seed")
      && this.chooseGather(worker, "Seed", 1, "farm-seed")) return true;
    if (farm.status === "supplying") {
      const count = FARM_COST.Wood - farm.staged.Wood - this.claimed("farm-supply");
      if (this.assignHaul(worker, "farm-supply", "Wood", count)
        || this.workshop && this.chooseGather(worker, "Wood", count, "farm-supply", null, { ...farm, stationKey: "farm" })) return true;
      if (farm.staged.Wood === FARM_COST.Wood) {
        farm.status = "building";
        worker.job = { stage: "build", purpose: "farm" };
        return true;
      }
    }
    if (farm.status !== "commissioned") return false;
    const haulCrops = () => this.assignHaul(worker, "farm-stock", "Crops", this.householdsOn() ? Math.min(this.farmFoodFree(), this.householdCropRoom()) : this.farmFoodFree());
    if (this.workers.some(member => FARM_JOBS.includes(member.job?.stage))) return haulCrops();
    let stage;
    if (farm.crop === "planting" && farm.plantedTick !== null) stage = "water";
    else if (farm.crop === "ready" && !farm.food) stage = "harvest";
    else if ((farm.crop === "fallow" || farm.crop === "harvested") && farm.seed > 0
      && (farm.harvestTick === null || this.tick - farm.harvestTick >= 180)) stage = "plant";
    if (!stage) return haulCrops();
    if (stage === "plant") farm.crop = "planting";
    worker.job = { stage, purpose: "farm", work: 0 };
    return true;
  }

  farmWait(worker) {
    return this.waitStatus(worker)?.label ?? "";
  }

  farmView() {
    const forecast = this.foodReserve();
    const farm = this.farm;
    let need = "Forage and monitor food reserves.";
    if (farm) {
      if (!this.workers.some(worker => this.farmAccess(worker))) need = "Farm route blocked.";
      else if (farm.status === "supplying") need = "Stage the remaining wood.";
      else if (farm.status === "building") need = "Commission the plot.";
      else if (farm.crop === "planting") need = farm.plantedTick === null ? "Plant the reserved seed." : "Manually water from the adjacent bank.";
      else if (farm.crop === "growing") need = `Harvest ready in ${forecast.harvestSeconds} seconds.`;
      else if (farm.crop === "ready") need = farm.food ? "Clear the previous crop from the output." : "Harvest and haul the ripe crop.";
      else need = farm.seed ? "Plant the protected seed for the next cycle." : "Gather and deliver wild seed.";
    } else if (this.storage && forecast.portions <= 7 && forecast.margin < 5) {
      need = this.freeStock("Wood") < FARM_COST.Wood ? "Gather wood for the plot." : "Find a reachable plot beside water.";
    }
    return { forecast, need };
  }
});
