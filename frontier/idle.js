"use strict";

// Idle trace: idle-opportunity observation and the idle report.
frontierMixin(FrontierColony, class {
  enableIdleTrace() {
    this.idleTrace = { active: new Map(), intervals: [] };
  }

  idleOpportunities(worker) {
    if (worker.job) return [{ job: worker.job.purpose, state: "blocked-route", target: this.jobTile(worker),
      ...(worker.job.stage === "deliver" ? { item: worker.job.item, cargo: worker.job.count } : {}) }];
    const entries = [];
    const freeCarry = FRONTIER_CAPACITY - countSlots(worker.cargo);
    const food = this.foodReserve();
    const farm = this.farm;
    if (frontierFood(worker) < 2) {
      const berry = this.nodes.some(node => node.item === "Berries" && node.remaining > this.nodeClaims(node)
        && this.route(worker.tile, node.tile) !== null);
      const stored = this.piles().some(pile => this.freeStock("Crops", pile.id) > 0 && this.route(worker.tile, pile.entrance) !== null);
      const farmFood = this.farmAccess(worker) && this.farmFoodFree() > 0;
      entries.push({ job: "replenish food", state: !freeCarry ? "carry-full" : berry || stored || farmFood ? "available" : "supply-needed" });
    }
    for (const [name, site, cost, purpose] of [
      ["stockpile", this.project, STOCKPILE_COST, "project"],
      ["workbench", this.bench, BENCH_COST, "bench-supply"],
      ["farm", farm, FARM_COST, "farm-supply"],
      ...Object.entries(this.industry).map(([kind, site]) => [kind, site, INDUSTRY[kind].cost, "industry-supply"]),
    ]) {
      if (!site || site.status === "commissioned") continue;
      const holder = this.workers.find(({ job }) => job?.stage === "build"
        && (job.purpose === name || job.machine === name || name === "workbench" && job.purpose === "bench"
          || name === "stockpile" && job.purpose === "project"));
      const uncommitted = Object.entries(cost).filter(([item, amount]) => amount - site.staged[item]
        > (site.kind ? this.industryClaims(site.kind, purpose, item) : this.claimed(purpose, item)));
      const state = !this.route(worker.tile, site.entrance) ? "blocked-route" : holder ? "reserved"
        : !uncommitted.length ? "awaiting-deliveries" : name !== "stockpile" && name !== "farm" && !food.ready ? "food-priority" : "materials-needed";
      entries.push({ job: `build ${name}`, state, missing: uncommitted.map(([item]) => item),
        ...(holder ? { holder: holder.name } : {}) });
    }
    if (farm?.status === "commissioned") {
      const holder = this.workers.find(({ job }) => FARM_JOBS.includes(job?.stage));
      const replantTick = farm.crop === "harvested" && farm.harvestTick !== null ? farm.harvestTick + 180 : null;
      const scheduled = farm.crop === "growing" || replantTick > this.tick;
      const state = !this.farmAccess(worker) ? "blocked-route" : holder ? "reserved"
        : scheduled ? "scheduled" : farm.food && farm.crop === "ready" ? "output-blocked"
          : !farm.seed && farm.plantedTick === null && farm.crop !== "ready" ? "seed-needed" : "available";
      entries.push({ job: "farm tending", state, ...(holder ? { holder: holder.name } : {}),
        ...(scheduled ? { readyTick: farm.crop === "growing" ? farm.readyTick : replantTick } : {}) });
    }
    for (const [job, site, purpose, item] of [
      ["haul crops", farm, "farm-stock", "Crops"],
      ["store boards", this.bench, "board-store", "Boards"],
      ["store alloy", this.industry.furnace, "industry-store", "Alloy"],
      ["store bricks", this.industry.kiln, "industry-store", "Bricks"],
      ["store glass", this.industry.glassworks, "industry-store", "Glass"],
      ["store radio parts", this.industry.salvage, "industry-store", "Radio parts"],
      ...COMFORT_KINDS.map(kind => [`store ${this.industryOutput(kind).toLowerCase()}`, this.industry[kind], "industry-store", this.industryOutput(kind)]),
      ["store stew", this.industry.kitchen, "industry-store", "Stew"],
      ["store fittings", this.bench, "fabrication-store", "Fittings"],
      ["store spare kit", this.bench, "fabrication-store", "Tool kits"],
      ["store drive assembly", this.workshop, "fabrication-store", "Drive assemblies"],
    ]) {
      const count = item === "Crops" ? site?.food : purpose === "fabrication-store"
        ? (item === "Drive assemblies" ? this.workshop?.output : this.fabrication.output)?.[item] : site?.output;
      if (!count) continue;
      const unclaimed = count - this.claimed(purpose, item, "pickup");
      const piles = this.piles().filter(pile => pile.inventory && this.route(site.entrance, pile.entrance) !== null);
      const state = !unclaimed ? "reserved" : !freeCarry ? "carry-full"
        : !this.route(worker.tile, site.entrance) || !piles.length ? "blocked-route"
          : !piles.some(pile => this.stockpileFree(pile.id) > 0) ? "storage-full" : "available";
      entries.push({ job, state });
    }
    for (const [kind, station] of [["bench", this.bench], ...Object.entries(this.industry)]) {
      if (!station || station.status !== "commissioned") continue;
      const holder = kind === "bench" ? this.benchOperator() : this.industryOperator(kind);
      const target = kind === "bench" ? BOARD_GOAL / BOARDS_PER_BATCH : this.industryBatchTarget(kind);
      const needed = kind === "bench" ? WOOD_PER_BATCH : 3;
      const output = kind === "bench" ? BOARDS_PER_BATCH : 2;
      const state = holder ? "reserved" : station.batches >= target ? "complete"
        : !this.route(worker.tile, station.entrance) ? "blocked-route"
          : station.output + output > (kind === "bench" ? BENCH_OUTPUT : INDUSTRY_OUTPUT) ? "output-blocked"
            : station.input < needed || kind === "furnace" && !station.fuel ? "supplies-needed"
              : !food.ready ? "food-priority" : "available";
      entries.push({ job: kind, state, ...(holder ? { holder: holder.name } : {}) });
    }
    if (this.workshop) entries.push({ job: "drive assembly", state: this.goalComplete() ? "complete"
      : this.workshop.status !== "commissioned" ? "construction-needed"
        : !this.route(worker.tile, this.workshop.entrance) ? "blocked-route"
          : this.fabricationOperator("workshop") ? "reserved" : !food.ready ? "food-priority"
            : this.fabrication.batches.drive ? "haul-output" : "awaiting-materials" });
    return entries;
  }

  observeIdle(worker, route, reconsidered) {
    const { active, intervals } = this.idleTrace;
    let interval = active.get(worker.name);
    const finish = wake => {
      intervals.push({ ...interval, endTick: this.tick, duration: this.tick - interval.startTick, wake });
      active.delete(worker.name);
    };
    if (route) {
      if (interval) {
        if (reconsidered) {
          interval.firstRecheckTick ??= this.tick;
          interval.lastRecheckTick = this.tick;
          interval.rechecks++;
        }
        const { purpose, stage, machine } = worker.job;
        const routeOpened = interval.reason === "blocked-route" && (!reconsidered
          || purpose.startsWith("farm") && this.farmAccess(worker));
        const trigger = routeOpened ? "route opened"
          : stage === "harvest" ? "crop ripe or output cleared"
            : interval.reason === "full-storage" && INTO_PILE.includes(purpose) ? "storage space became available"
              : interval.reason === "reserved-workstation" && ["craft", "process", ...FARM_JOBS].includes(stage) ? "workstation slot released"
                : purpose === "forage" ? "food reserves need replenishing" : "job assigned";
        finish({ job: purpose, stage, ...(machine ? { machine } : {}), trigger });
      }
      return;
    }
    const status = this.waitStatus(worker);
    const key = status.holder ? `${status.reason}:${status.holder}` : status.reason;
    if (interval?.key !== key) {
      if (interval) finish({ reason: status.reason, trigger: "wait reason changed" });
      interval = { worker: worker.name, key, reason: status.reason, startTick: this.tick, firstRecheckTick: null,
        lastRecheckTick: null, rechecks: 0, evidence: [] };
      active.set(worker.name, interval);
    }
    if (reconsidered || worker.job) {
      interval.firstRecheckTick ??= this.tick;
      interval.lastRecheckTick = this.tick;
      interval.rechecks++;
    }
    // Store changes in available work without emitting a record every tick.
    const jobs = this.idleOpportunities(worker);
    const last = interval.evidence.at(-1);
    if (!last || JSON.stringify(last.jobs) !== JSON.stringify(jobs)) interval.evidence.push({ tick: this.tick, jobs });
  }

  idleReport() {
    const { active, intervals } = this.idleTrace;
    return [...intervals, ...[...active.values()].map(interval => ({ ...interval, endTick: this.tick,
      duration: this.tick + 1 - interval.startTick, wake: null }))];
  }
});
