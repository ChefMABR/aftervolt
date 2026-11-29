"use strict";

// Belts and automation: fuel leg, inserter, splitter, wood feed and pit automation.
frontierMixin(FrontierColony, class {
  logisticsClaims() {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "logistics-supply" ? job.count : 0), 0);
  }

  legCharcoal() {
    const leg = this.logistics.leg;
    if (leg?.status !== "commissioned") return 0;
    return leg.belt.reduce((sum, slot) => sum + (slot ? 1 : 0), 0) + (leg.inserter.cargo ? 1 : 0);
  }

  legInsideSupply() {
    const leg = this.logistics.leg;
    if (leg?.status !== "commissioned") return false;
    const live = this.livePoles();
    // Kept per live network and belt layout: a long belt asks every tile of every pole.
    const cache = this.legSupplyCache;
    if (cache?.live === live && cache.tiles === leg.tiles && cache.length === leg.tiles.length && cache.tile === leg.tile) return cache.inside;
    const inside = live.length > 0 && [leg.tile, ...leg.tiles].every(tile => live.some(pole => this.poleCovers(pole, tile)));
    this.legSupplyCache = { live, tiles: leg.tiles, length: leg.tiles.length, tile: leg.tile, inside };
    return inside;
  }

  legCanPull() {
    const pit = this.industry.charcoal;
    const generator = this.power.generator;
    if (pit?.status !== "commissioned" || generator?.status !== "commissioned") return false;
    // Charcoal a worker is on the way to pick up is spoken for, whether it goes to the generator
    // or to the furnace (pressure work makes furnace fuel hauls common while the leg runs).
    const pickups = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "pickup" ? job.count : 0), 0)
      + this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup");
    if (pit.output - this.furnaceCharcoalReserve() - pickups - (generator.fuel > 0 ? this.coldReserve() : 0) <= 0) return false;
    const held = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" ? job.count : 0), 0);
    if (generator.fuel + held + this.legCharcoal() < GENERATOR_FUEL) return true;
    // A commissioned splitter keeps the belt moving while the furnace needs charcoal.
    const splitter = this.logistics.splitter;
    if (splitter?.status !== "commissioned") return false;
    const furnace = this.industry.furnace;
    if (furnace?.status !== "commissioned") return false;
    const furnaceRoom = FURNACE_FUEL - furnace.fuel - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup");
    return furnaceRoom > 0 && !this.legCharcoal();
  }

  legPowerDemand() {
    const leg = this.logistics.leg;
    if (leg?.status !== "commissioned" || !this.legInsideSupply()) return 0;
    const busy = Boolean(leg.inserter.cargo) || leg.inserter.state === "picking" || leg.belt.some(Boolean);
    return busy || this.legCanPull() ? LEG_WATTS : 0;
  }

  pathInside(from, to, allowed) {
    if (!allowed(from) || !allowed(to)) return null;
    if (frontierSameTile(from, to)) return [];
    const queue = [from];
    const parents = new Map([[frontierKey(from), null]]);
    for (let index = 0; index < queue.length; index++) {
      const point = queue[index];
      for (const [dx, dy] of frontierSteps) {
        const next = [point[0] + dx, point[1] + dy];
        const id = frontierKey(next);
        if (parents.has(id) || !allowed(next)) continue;
        parents.set(id, point);
        if (frontierSameTile(next, to)) {
          const path = [];
          for (let at = next; !frontierSameTile(at, from); at = parents.get(frontierKey(at))) path.unshift(at);
          return path;
        }
        queue.push(next);
      }
    }
    return null;
  }

  chooseFuelLeg() {
    const pit = this.industry.charcoal;
    const generator = this.power.generator;
    if (pit?.status !== "commissioned" || generator?.status !== "commissioned") return null;
    const live = this.livePoles();
    if (!live.length) return null;
    const inSquare = tile => live.some(pole => this.poleCovers(pole, tile));
    const pitTiles = this.footprintTiles(pit.tile, 2, 2);
    const entrance = generator.entrance;
    let best = null;
    for (const pitTile of pitTiles) {
      for (const [dx, dy] of frontierSteps) {
        const tile = [pitTile[0] + dx, pitTile[1] + dy];
        if (!this.walkable(tile) || !inSquare(tile) || this.powerDoor(tile)) continue;
        for (const [sx, sy] of frontierSteps) {
          const drop = [tile[0] + sx, tile[1] + sy];
          if (Math.abs(sx) + Math.abs(sy) !== 1) continue;
          if (pitTiles.some(foot => frontierSameTile(foot, drop)) || frontierSameTile(drop, tile)) continue;
          if (!this.walkable(drop) || !inSquare(drop)) continue;
          const allowed = step => this.walkable(step) && (inSquare(step) || frontierSameTile(step, entrance));
          const path = this.pathInside(drop, entrance, allowed);
          if (!path || path.length > 8) continue;
          const tiles = [drop, ...path];
          if (!tiles.every(inSquare) || tiles.some(step => frontierSameTile(step, tile))) continue;
          if (!best || tiles.length < best.tiles.length) best = { tile, pickup: pitTile, tiles };
        }
      }
    }
    return best;
  }

  chooseLogisticsWork(worker) {
    if (this.logistics.skipped || !this.stored("Drive assemblies") || !this.workshopElectrified()) return false;
    // The stockpile-jam checks still need the crew. The belt waits until four harvests are in.
    if (this.farm && this.farm.harvests < 4) return false;
    const leg = this.logistics.leg;
    if (leg?.status === "commissioned") {
      return this.chooseSplitterWork(worker);
    }
    if (!leg) {
      if (this.freeStock("Fittings") - this.driveFittingsReserve() - this.logisticsClaims() < LEG_COST.Fittings) return false;
      const plan = this.chooseFuelLeg();
      if (!plan) {
        this.logistics.skipped = true;
        return false;
      }
      this.logistics.leg = {
        tile: plan.tile, entrance: plan.tile, sponsor: worker.name, status: "supplying", proposedTick: this.tick,
        reason: "Spare fittings become one inserter and one belt so charcoal can reach the generator without a haul.",
        staged: { Fittings: 0 }, work: 0, trips: 0, commissionedTick: null, pickup: plan.pickup, tiles: plan.tiles,
        belt: plan.tiles.map(() => null), beltWork: 0, inserter: { state: "idle", cargo: null, work: 0 },
      };
      this.note("logistics-proposed", worker, { site: "fuel-leg" });
      this.say(worker.name, "I marked a fuel belt from the charcoal pit to the generator. It costs the two spare fittings.");
    }
    return this.advanceLegBuild(worker);
  }

  advanceLegBuild(worker) {
    const leg = this.logistics.leg;
    if (!leg || this.route(worker.tile, leg.tile) === null) return false;
    if (leg.status === "building") {
      if (this.workers.some(({ job }) => job?.purpose === "logistics-build")) return false;
      worker.job = { stage: "build", purpose: "logistics-build", work: 0 };
      return true;
    }
    if (leg.status !== "supplying") return false;
    if (leg.staged.Fittings < LEG_COST.Fittings) {
      const missing = LEG_COST.Fittings - leg.staged.Fittings - this.logisticsClaims();
      if (missing <= 0) return false;
      const count = Math.min(missing, 3, FRONTIER_CAPACITY - countSlots(worker.cargo));
      const options = this.piles().flatMap(pile => {
        if (!pile.inventory) return [];
        const quantity = Math.min(count, this.freeStock("Fittings", pile.id) - this.logisticsClaims());
        if (quantity <= 0) return [];
        const approach = this.route(worker.tile, pile.entrance);
        const delivery = this.route(pile.entrance, leg.tile);
        return approach && delivery ? [{ pile, quantity, distance: approach.length + delivery.length }] : [];
      }).sort((a, b) => a.distance - b.distance);
      if (!options.length) return false;
      const { pile, quantity } = options[0];
      worker.job = { stage: "pickup", purpose: "logistics-supply", item: "Fittings", count: quantity, work: 0, ...this.pileRef(pile) };
      return true;
    }
    leg.status = "building";
    worker.job = { stage: "build", purpose: "logistics-build", work: 0 };
    return true;
  }

  chooseSplitterWork(worker) {
    const splitter = this.logistics.splitter;
    const leg = this.logistics.leg;
    if (!leg || leg.status !== "commissioned") return false;
    if (splitter) return this.advanceSplitterBuild(worker);
    // The pit must be covered and have run a batch before a splitter is worth placing.
    if (!this.pitCovered() || (this.industry.charcoal?.batches ?? 0) < 1) return false;
    const furnace = this.industry.furnace;
    if (!furnace || furnace.status !== "commissioned") return false;
    // The splitter is a diverter plate on the existing belt: no new fittings needed.
    const tiles = leg.tiles ?? [];
    const entrance = this.power.generator?.entrance;
    if (!entrance || tiles.length < 2) return false;
    const live = this.livePoles();
    const inSquare = tile => live.some(pole => this.poleCovers(pole, tile));
    let bestIndex = null;
    for (let i = 0; i < tiles.length; i++) {
      if (!inSquare(tiles[i])) continue;
      if (frontierSameTile(tiles[i], entrance)) continue;
      bestIndex = i;
    }
    if (bestIndex === null) return false;
    this.logistics.splitter = {
      tile: tiles[bestIndex], tileIndex: bestIndex, sponsor: worker.name, status: "supplying",
      proposedTick: this.tick, staged: Object.fromEntries(Object.keys(SPLITTER_COST).map(item => [item, 0])),
      work: 0, trips: 0, commissionedTick: null, divertWork: 0, diverted: 0,
      reason: "A splitter taps the fuel belt so charcoal also feeds the furnace without a hand haul.",
    };
    this.note("logistics-proposed", worker, { site: "splitter" });
    this.say(worker.name, "I marked a splitter on the fuel belt. Charcoal will feed both the furnace and the generator.");
    return this.advanceSplitterBuild(worker);
  }

  advanceSplitterBuild(worker) {
    const splitter = this.logistics.splitter;
    if (!splitter || this.route(worker.tile, splitter.tile) === null) return false;
    if (splitter.status === "building") {
      if (this.workers.some(({ job }) => job?.purpose === "splitter-build")) return false;
      worker.job = { stage: "build", purpose: "splitter-build", work: 0 };
      return true;
    }
    if (splitter.status !== "supplying") return false;
    // No materials to stage: the splitter is a diverter plate on the existing belt.
    splitter.status = "building";
    worker.job = { stage: "build", purpose: "splitter-build", work: 0 };
    return true;
  }

  advanceFuelLeg() {
    const leg = this.logistics.leg;
    if (leg?.status !== "commissioned") return;
    const allocated = this.power.reading?.legAllocatedW ?? 0;
    const powered = this.legInsideSupply() && allocated >= LEG_MIN_WATTS;
    if (!powered) {
      leg.inserter.state = leg.inserter.cargo || leg.belt.some(Boolean) ? "unpowered" : "idle";
      return;
    }
    const scale = allocated / LEG_WATTS;
    leg.beltWork += scale;
    if (leg.beltWork >= LEG_BELT_TICKS) {
      leg.beltWork -= LEG_BELT_TICKS;
      const last = leg.belt.length - 1;
      if (leg.belt[last] && this.power.generator.fuel < GENERATOR_FUEL) {
        this.power.generator.fuel++;
        leg.belt[last] = null;
      }
      for (let index = last; index > 0; index--) {
        if (!leg.belt[index] && leg.belt[index - 1]) {
          leg.belt[index] = leg.belt[index - 1];
          leg.belt[index - 1] = null;
        }
      }
    }
    const arm = leg.inserter;
    if (arm.cargo) {
      if (leg.belt[0]) {
        arm.state = "blocked";
        return;
      }
      arm.state = "dropping";
      arm.work += scale;
      if (arm.work >= LEG_ARM_TICKS) {
        leg.belt[0] = arm.cargo;
        arm.cargo = null;
        arm.work = 0;
        arm.state = "idle";
      }
      return;
    }
    if (arm.state === "picking") {
      arm.work += scale;
      if (arm.work < LEG_ARM_TICKS) return;
      if (this.legCanPull()) {
        this.industry.charcoal.output--;
        arm.cargo = "Charcoal";
        arm.state = "carrying";
      } else arm.state = "idle";
      arm.work = 0;
      return;
    }
    if (this.legCanPull() && !leg.belt[0]) {
      arm.state = "picking";
      arm.work = 0;
      return;
    }
    arm.state = this.power.generator.fuel >= GENERATOR_FUEL && leg.belt.some(Boolean) ? "blocked" : "idle";
  }

  recoverLegHold() {
    const leg = this.logistics.leg;
    const pit = this.industry.charcoal;
    if (leg?.status !== "commissioned" || pit?.status !== "commissioned") return 0;
    let returned = 0;
    if (leg.inserter.cargo) {
      pit.output++;
      leg.inserter.cargo = null;
      returned++;
    }
    leg.belt.forEach((slot, index) => {
      if (!slot) return;
      pit.output++;
      leg.belt[index] = null;
      returned++;
    });
    leg.inserter.state = "idle";
    leg.inserter.work = 0;
    leg.beltWork = 0;
    return returned;
  }

  advanceSplitter() {
    const splitter = this.logistics.splitter;
    const leg = this.logistics.leg;
    if (!splitter || splitter.status !== "commissioned") return;
    if (!leg || leg.status !== "commissioned") return;
    const allocated = this.power.reading?.splitterAllocatedW ?? 0;
    if (allocated < SPLITTER_MIN_WATTS) return;
    const furnace = this.industry.furnace;
    const pit = this.industry.charcoal;
    if (!furnace || !pit) return;
    const furnaceRoom = FURNACE_FUEL - furnace.fuel - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup");
    if (furnaceRoom <= 0) return;
    const scale = allocated / SPLITTER_WATTS;
    splitter.divertWork = Math.round((splitter.divertWork || 0) + scale);
    if (splitter.divertWork < SPLITTER_DIVERT_TICKS) return;
    splitter.divertWork -= SPLITTER_DIVERT_TICKS;
    const index = splitter.tileIndex;
    if (index === null || index < 0 || index >= leg.belt.length) return;
    if (!leg.belt[index]) return;
    const available = Math.min(furnaceRoom, 1);
    if (available <= 0) return;
    furnace.fuel += available;
    leg.belt[index] = null;
    splitter.diverted = (splitter.diverted || 0) + available;
    this.note("splitter-diverted", null, { item: "Charcoal", count: available });
  }

  woodFeedClaims() {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "wood-supply" ? job.count : 0), 0);
  }

  woodInTransit() {
    const feed = this.logistics.wood;
    if (feed?.status !== "commissioned") return 0;
    return feed.belt.reduce((sum, slot) => sum + (slot ? 1 : 0), 0) + (feed.inserter.cargo ? 1 : 0);
  }

  pitCovered() {
    const pit = this.industry.charcoal;
    if (pit?.status !== "commissioned") return false;
    const tiles = this.footprintTiles(pit.tile, 2, 2);
    return this.livePoles().some(pole => tiles.every(tile => this.poleCovers(pole, tile)));
  }

  pitUnattendedReady() {
    const pit = this.industry.charcoal;
    if (this.logistics.leg?.status !== "commissioned" || pit?.status !== "commissioned" || pit.autoFed || this.pitOnFire()) return false;
    if (this.industryOperator("charcoal") || !this.pitCovered() || this.pitHeld()) return false;
    return pit.input >= 3 && pit.output + 2 <= INDUSTRY_OUTPUT && (this.power.reading?.pitAllocatedW ?? 0) >= PIT_MIN_WATTS;
  }

  pitPowerDemand() {
    if (this.logistics.leg?.status !== "commissioned" || !this.pitCovered()) return 0;
    const pit = this.industry.charcoal;
    if (pit?.status !== "commissioned" || this.industryOperator("charcoal") || this.pitOnFire()) return 0;
    if (pit.output + 2 > INDUSTRY_OUTPUT || !pit.autoFed && this.pitHeld()) return 0;
    if (pit.autoFed || pit.input >= 3) return PIT_WATTS;
    const feed = this.logistics.wood;
    if (feed?.status !== "commissioned" || pit.input >= INDUSTRY_INPUT) return 0;
    const node = this.nodes.find(source => frontierSameTile(source.tile, feed.pickup));
    const source = node && node.remaining > this.nodeClaims(node);
    return feed.inserter.cargo || feed.belt.some(Boolean) || source ? PIT_WATTS : 0;
  }

  splitterPowerDemand() {
    const splitter = this.logistics.splitter;
    if (!splitter || splitter.status !== "commissioned") return 0;
    const pit = this.industry.charcoal;
    const furnace = this.industry.furnace;
    if (!pit || !furnace) return 0;
    // The splitter draws power when it can divert charcoal to the furnace buffer.
    const furnaceRoom = FURNACE_FUEL - furnace.fuel - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup");
    if (furnaceRoom <= 0) return 0;
    const leg = this.logistics.leg;
    if (!leg?.belt?.some(Boolean)) return 0;
    return SPLITTER_WATTS;
  }

  choosePitPole() {
    const pit = this.industry.charcoal;
    if (!pit || !this.livePoles().length) return null;
    const tiles = this.footprintTiles(pit.tile, 2, 2);
    const reserved = new Set([this.logistics.leg?.tile, ...(this.logistics.leg?.tiles ?? [])].filter(Boolean).map(frontierKey));
    const live = this.livePoles();
    let best = null;
    for (const pole of live) {
      for (let y = pole.tile[1] - POLE_REACH; y <= pole.tile[1] + POLE_REACH; y++) {
        for (let x = pole.tile[0] - POLE_REACH; x <= pole.tile[0] + POLE_REACH; x++) {
          const tile = [x, y];
          if (reserved.has(frontierKey(tile)) || !tiles.every(foot => this.kingDistance(tile, foot) <= POLE_SUPPLY)) continue;
          const spot = this.poleSpot(tile, live);
          if (!spot) continue;
          const coversWood = this.nodes.some(node => node.item === "Wood" && node.remaining > 0 && node.planted === undefined
            && this.kingDistance(tile, node.tile) <= POLE_SUPPLY);
          const score = (coversWood ? 0 : 100) + this.kingDistance(tile, pit.tile);
          if (!best || score < best.score) best = { ...spot, score };
        }
      }
    }
    return best;
  }

  chooseWoodPole() {
    const pit = this.industry.charcoal;
    if (!pit) return null;
    const live = this.livePoles();
    if (!live.length) return null;
    const pitTiles = this.footprintTiles(pit.tile, 2, 2);
    const reserved = new Set([...pitTiles, ...(this.logistics.leg?.tiles ?? [])].filter(Boolean).map(frontierKey));
    let best = null;
    for (const node of this.nodes) {
      // A planted stand (forestry) never anchors the wood feed: wood feed saves are not checked yet.
      if (node.item !== "Wood" || node.remaining <= 0 || node.planted !== undefined) continue;
      for (let y = node.tile[1] - POLE_SUPPLY; y <= node.tile[1] + POLE_SUPPLY; y++) {
        for (let x = node.tile[0] - POLE_SUPPLY; x <= node.tile[0] + POLE_SUPPLY; x++) {
          const tile = [x, y];
          if (reserved.has(frontierKey(tile)) || !pitTiles.every(foot => this.kingDistance(tile, foot) <= POLE_REACH)) continue;
          const spot = this.poleSpot(tile, live);
          if (!spot) continue;
          const score = this.kingDistance(tile, pit.tile);
          if (!best || score < best.score) best = { ...spot, score };
        }
      }
    }
    return best;
  }

  choosePitFeed(worker) {
    const leg = this.logistics.leg;
    if (leg?.status !== "commissioned" || this.tick <= leg.commissionedTick) return false;
    if (!this.pitCovered()) {
      if (this.power.poles.length >= MAX_POLES) return false;
      const unfinished = this.power.poles.find(pole => pole.status !== "commissioned");
      if (unfinished) return this.advancePowerBuild(worker, unfinished, unfinished.id);
      const spot = this.choosePitPole();
      if (!spot) return false;
      const pole = this.makePole(worker, spot.tile, spot.entrance);
      return this.advancePowerBuild(worker, pole, pole.id);
    }
    if (this.logistics.wood?.status !== "commissioned" && this.power.poles.length < MAX_POLES) {
      const unfinished = this.power.poles.find(pole => pole.status !== "commissioned");
      if (unfinished) return this.advancePowerBuild(worker, unfinished, unfinished.id);
      if (!this.chooseWoodPlan()) {
        const spot = this.chooseWoodPole();
        if (spot) {
          const pole = this.makePole(worker, spot.tile, spot.entrance);
          return this.advancePowerBuild(worker, pole, pole.id);
        }
      }
    }
    return this.chooseWoodFeed(worker);
  }

  chooseWoodPlan() {
    const pit = this.industry.charcoal;
    const live = this.livePoles();
    if (pit?.status !== "commissioned" || !live.length) return null;
    const inSquare = tile => live.some(pole => this.poleCovers(pole, tile));
    const pitTiles = this.footprintTiles(pit.tile, 2, 2);
    const taken = new Set([
      ...pitTiles.map(frontierKey),
      ...(this.power.poles ?? []).map(pole => frontierKey(pole.tile)),
      this.logistics.leg?.tile, ...(this.logistics.leg?.tiles ?? []),
    ].filter(Boolean).map(value => Array.isArray(value) ? frontierKey(value) : value));
    let best = null;
    for (const node of this.nodes) {
      // A planted stand (forestry) never anchors the wood feed: wood feed saves are not checked yet.
      if (node.item !== "Wood" || node.remaining <= 0 || node.planted !== undefined) continue;
      for (const [dx, dy] of frontierSteps) {
        const tile = [node.tile[0] + dx, node.tile[1] + dy];
        if (taken.has(frontierKey(tile)) || !this.walkable(tile) || !inSquare(tile) || this.powerDoor(tile)) continue;
        for (const [sx, sy] of frontierSteps) {
          const drop = [tile[0] + sx, tile[1] + sy];
          if (Math.abs(sx) + Math.abs(sy) !== 1 || taken.has(frontierKey(drop)) || frontierSameTile(drop, tile)) continue;
          if (!this.walkable(drop) || !inSquare(drop)) continue;
          const allowed = step => !taken.has(frontierKey(step)) && this.walkable(step) && (inSquare(step) || frontierSameTile(step, pit.entrance));
          const path = this.pathInside(drop, pit.entrance, allowed);
          if (!path || path.length > 8) continue;
          const tiles = [drop, ...path];
          if (!tiles.every(step => inSquare(step) || frontierSameTile(step, pit.entrance)) || tiles.some(step => frontierSameTile(step, tile))) continue;
          if (!best || tiles.length < best.tiles.length) best = { tile, pickup: [...node.tile], nodeId: node.id, tiles };
        }
      }
    }
    return best;
  }

  chooseWoodFeed(worker) {
    if (this.logistics.wood?.status === "commissioned") return false;
    if (!this.logistics.wood) {
      const plan = this.chooseWoodPlan();
      if (!plan) return false;
      this.logistics.wood = {
        tile: plan.tile, entrance: plan.tile, sponsor: worker.name, status: "supplying", proposedTick: this.tick,
        reason: "A short wood belt feeds the charcoal pit so one batch can run with nobody standing on it.",
        staged: { Wood: 0 }, work: 0, trips: 0, commissionedTick: null, pickup: plan.pickup, nodeId: plan.nodeId, tiles: plan.tiles,
        belt: plan.tiles.map(() => null), beltWork: 0, inserter: { state: "idle", cargo: null, work: 0 },
      };
      this.note("wood-proposed", worker, { site: "wood-feed" });
      this.say(worker.name, "I marked a wood belt into the charcoal pit. It costs two wood.");
    }
    return this.advanceWoodBuild(worker);
  }

  advanceWoodBuild(worker) {
    const feed = this.logistics.wood;
    if (!feed || this.route(worker.tile, feed.tile) === null) return false;
    if (feed.status === "building") {
      if (this.workers.some(({ job }) => job?.purpose === "wood-build")) return false;
      worker.job = { stage: "build", purpose: "wood-build", work: 0 };
      return true;
    }
    if (feed.status !== "supplying") return false;
    if (feed.staged.Wood < WOOD_FEED_COST.Wood) {
      const missing = WOOD_FEED_COST.Wood - feed.staged.Wood - this.woodFeedClaims();
      if (missing <= 0) return false;
      const count = Math.min(missing, 3, FRONTIER_CAPACITY - countSlots(worker.cargo));
      const options = this.piles().flatMap(pile => {
        if (!pile.inventory) return [];
        const quantity = Math.min(count, this.freeStock("Wood", pile.id));
        if (quantity <= 0) return [];
        const approach = this.route(worker.tile, pile.entrance);
        const delivery = this.route(pile.entrance, feed.tile);
        return approach && delivery ? [{ pile, quantity, distance: approach.length + delivery.length }] : [];
      }).sort((a, b) => a.distance - b.distance);
      if (options.length) {
        const { pile, quantity } = options[0];
        worker.job = { stage: "pickup", purpose: "wood-supply", item: "Wood", count: quantity, work: 0, ...this.pileRef(pile) };
        return true;
      }
      return this.chooseGather(worker, "Wood", missing, "wood-supply", null, feed);
    }
    feed.status = "building";
    worker.job = { stage: "build", purpose: "wood-build", work: 0 };
    return true;
  }

  advanceWoodFeed() {
    const feed = this.logistics.wood;
    if (feed?.status !== "commissioned") return;
    const allocated = this.power.reading?.pitAllocatedW ?? 0;
    const powered = this.pitCovered() && allocated >= PIT_MIN_WATTS;
    if (!powered) {
      feed.inserter.state = feed.inserter.cargo || feed.belt.some(Boolean) ? "unpowered" : "idle";
      return;
    }
    const scale = allocated / PIT_WATTS;
    const pit = this.industry.charcoal;
    feed.beltWork += scale;
    if (feed.beltWork >= LEG_BELT_TICKS) {
      feed.beltWork -= LEG_BELT_TICKS;
      const last = feed.belt.length - 1;
      if (feed.belt[last] && pit.input < INDUSTRY_INPUT) {
        pit.input++;
        feed.belt[last] = null;
      }
      for (let index = last; index > 0; index--) {
        if (!feed.belt[index] && feed.belt[index - 1]) {
          feed.belt[index] = feed.belt[index - 1];
          feed.belt[index - 1] = null;
        }
      }
    }
    const arm = feed.inserter;
    const node = this.nodes.find(source => source.id === feed.nodeId);
    const canPull = node && node.remaining > this.nodeClaims(node) && pit.input + this.woodInTransit() < INDUSTRY_INPUT;
    if (arm.cargo) {
      if (feed.belt[0]) {
        arm.state = "blocked";
        return;
      }
      arm.state = "dropping";
      arm.work += scale;
      if (arm.work >= LEG_ARM_TICKS) {
        feed.belt[0] = arm.cargo;
        arm.cargo = null;
        arm.work = 0;
        arm.state = "idle";
      }
      return;
    }
    if (arm.state === "picking") {
      arm.work += scale;
      if (arm.work < LEG_ARM_TICKS) return;
      if (canPull) {
        node.remaining--;
        node.gathered++;
        this.harvested.Wood++;
        arm.cargo = "Wood";
        arm.state = "carrying";
      } else arm.state = "idle";
      arm.work = 0;
      return;
    }
    if (canPull && !feed.belt[0]) {
      arm.state = "picking";
      arm.work = 0;
      return;
    }
    arm.state = pit.input >= INDUSTRY_INPUT && feed.belt.some(Boolean) ? "blocked" : "idle";
  }

  advanceCharcoalPit() {
    const pit = this.industry.charcoal;
    if (this.logistics.leg?.status !== "commissioned" || pit?.status !== "commissioned") return;
    if (this.industryOperator("charcoal") || !this.pitCovered() || this.pitOnFire()) return;
    const allocated = this.power.reading?.pitAllocatedW ?? 0;
    const powered = allocated >= PIT_MIN_WATTS;
    if (pit.autoFed) {
      if (!powered || pit.output + 2 > INDUSTRY_OUTPUT) return;
      pit.autoWork += allocated / PIT_WATTS;
      if (pit.autoWork < INDUSTRY.charcoal.work) return;
      pit.output += 2;
      pit.batches++;
      pit.autoWork = 0;
      pit.autoFed = false;
      return;
    }
    // I1 Process ticket 4: no batch starts while the retort carries or runs (frontier/retort.js).
    if (!powered || pit.input < 3 || pit.output + 2 > INDUSTRY_OUTPUT || pit.batches >= PIT_BATCH_CAP || this.pitHeld()) return;
    this.countGoodsBatch("charcoal");
    pit.input -= 3;
    pit.autoFed = true;
    pit.autoWork = 0;
  }
});
