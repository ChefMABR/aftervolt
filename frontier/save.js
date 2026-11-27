"use strict";

// Save and load: exportSave and fromSave validation.
frontierMixin(FrontierColony, class {
  exportSave() {
    const { configuration, tick, project, bench, farm, storage, workers, nodes, messages, events, sequence,
      harvested, rationMeals, berryMeals, cropMeals, surveys, extraPiles, pressureSince, lastExpansionCheck, industry, workshop, fabrication, continuity, district, market, fields, shelters, cabins, forestry } = this;
    const power = { generator: this.power.generator, poles: this.power.poles, burnWt: this.power.burnWt, burned: this.power.burned, skipped: this.power.skipped };
    const logistics = { skipped: this.logistics.skipped, leg: this.logistics.leg, wood: this.logistics.wood, splitter: this.logistics.splitter };
    return JSON.stringify({ kind: "frontier", schemaVersion: 12, configuration, tick, project, bench, farm, storage, workers,
      nodes, messages, events, sequence, harvested, rationMeals, berryMeals, cropMeals, surveys, extraPiles, pressureSince, lastExpansionCheck, industry, workshop, fabrication, continuity, power, logistics, district, market, fields, shelters, cabins, forestry,
      // Stakes ticket 2: morale is saved only with stakes on, so other saves are unchanged.
      ...(this.stakesOn() ? { morale: this.moraleRecords(), stakes: this.stakesState() } : {}),
      // M5.6 ticket 5: what the camp has made use of, only with comforts on.
      ...(this.comfortsOn() ? { comforts: this.comforts } : {}),
      // M5.6 ticket 6: carpentry shop and repairs, only with upkeep on.
      ...(this.upkeepOn() ? { upkeep: this.upkeep } : {}),
      // Stakes ticket 3: meals eaten by settlers who left, so the meal accounting still adds up.
      ...(this.departedMeals ? { departedMeals: this.departedMeals } : {}),
      // P1 ticket 3: operator blueprints (frontier/blueprints.js), only once the operator has placed one.
      ...(this.blueprintNext > 1 ? { blueprints: { next: this.blueprintNext, list: this.blueprints } } : {}),
      // P1 ticket 4: crew proposals the operator cancelled, held for a day, only while one holds.
      ...(Object.keys(this.activeVetoes()).length ? { buildVetoes: this.activeVetoes() } : {}), closedTiles: [...this.closedTiles] }, null, 2);
  }

  static fromSave(save) {
    const valid = (condition, label) => {
      if (!condition) throw new Error("Invalid Frontier save: " + label + ".");
    };
    const record = value => value && typeof value === "object" && !Array.isArray(value);
    const whole = value => Number.isSafeInteger(value) && value >= 0;
    const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
    const pair = value => Array.isArray(value) && value.length === 2 && value.every(Number.isInteger);
    const inventory = (value, keys) => record(value) && Object.keys(value).length === keys.length
      && keys.every(key => Object.hasOwn(value, key) && whole(value[key]));
    valid([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(save.schemaVersion) && whole(save.tick) && save.tick < Number.MAX_SAFE_INTEGER, "version or clock");
    const run = new FrontierColony(save.configuration);
    valid(save.schemaVersion >= 4 || run.configuration.terrain === "frontier-fixed", "legacy map");
    const { tick, workers, storage, nodes, harvested, rationMeals, berryMeals, messages, events, sequence } = save;
    let project = save.project;
    // Earlier saves have no orientation. Every building defaults to facing south.
    // Rebuild the record so the new field keeps its place after the entrance.
    const faceSouth = site => {
      if (!site || typeof site !== "object" || Array.isArray(site)) return site;
      const orientation = frontierOrientation(site);
      const rebuilt = {};
      for (const [key, value] of Object.entries(site)) {
        rebuilt[key] = value;
        if (key === "entrance") rebuilt.orientation = orientation;
      }
      if (!("orientation" in rebuilt)) rebuilt.orientation = orientation;
      return rebuilt;
    };
    if (project) save.project = faceSouth(project);
    if (save.bench) save.bench = faceSouth(save.bench);
    if (save.farm) save.farm = faceSouth(save.farm);
    if (save.workshop) save.workshop = faceSouth(save.workshop);
    if (save.power?.generator) save.power.generator = faceSouth(save.power.generator);
    if (Array.isArray(save.power?.poles)) save.power.poles = save.power.poles.map(faceSouth);
    if (save.industry) for (const kind of Object.keys(save.industry)) {
      if (save.industry[kind]) save.industry[kind] = faceSouth(save.industry[kind]);
    }
    if (Array.isArray(save.extraPiles)) save.extraPiles = save.extraPiles.map(faceSouth);
    project = save.project;
    const bench = save.schemaVersion === 1 ? null : save.bench;
    const farm = save.schemaVersion < 3 ? null : save.farm;
    const cropMeals = save.schemaVersion < 3 ? 0 : save.cropMeals;
    const surveys = save.schemaVersion < 3 ? {} : save.surveys;
    if (save.schemaVersion < 3) {
      const inventories = [harvested, ...(storage === null ? [] : [storage]),
        ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : [])];
      for (const entry of inventories) {
        const added = save.schemaVersion === 1 ? ["Boards", "Seed", "Crops"] : ["Seed", "Crops"];
        valid(record(entry) && added.every(item => !Object.hasOwn(entry, item)), "legacy inventory");
        for (const item of added) entry[item] = 0;
      }
    }
    if (save.schemaVersion < 5) {
      const inventories = [harvested, ...(storage === null ? [] : [storage]),
        ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
        ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
      for (const entry of inventories) {
        valid(record(entry) && !Object.hasOwn(entry, "Charcoal") && !Object.hasOwn(entry, "Alloy"), "legacy industry inventory");
        Object.assign(entry, { Charcoal: 0, Alloy: 0 });
      }
    }
    if (save.schemaVersion < 6) {
      const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
        ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
      for (const entry of inventories.filter(value => value !== null)) {
        const added = ["Fittings", "Tool kits", "Drive assemblies"];
        valid(record(entry) && added.every(item => !Object.hasOwn(entry, item)), "legacy fabrication inventory");
        for (const item of added) entry[item] = 0;
      }
    }
    // Schema 9 (M5.6 ticket 2) adds Bricks to every inventory and a kiln slot to the industry record.
    if (save.schemaVersion < 9) {
      const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
        ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
      for (const entry of inventories.filter(value => value !== null)) {
        // A forged older save may not carry bricks: only the zero a newer save writes is allowed.
        valid(record(entry) && (!Object.hasOwn(entry, "Bricks") || entry.Bricks === 0), "legacy brick inventory");
        entry.Bricks = 0;
      }
      if (record(save.industry) && !Object.hasOwn(save.industry, "kiln")) save.industry.kiln = null;
    }
    // Schema 10 (M5.6 ticket 3) adds Sand and Glass to every inventory and a glassworks slot to the industry record.
    if (save.schemaVersion < 10) {
      const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
        ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
      for (const entry of inventories.filter(value => value !== null)) {
        valid(record(entry) && ["Sand", "Glass"].every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy glass inventory");
        entry.Sand = 0;
        entry.Glass = 0;
      }
      if (record(save.industry) && !Object.hasOwn(save.industry, "glassworks")) save.industry.glassworks = null;
    }
    // Schema 11 (M5.6 ticket 4) adds Scrap and Radio parts to every inventory and a salvage slot to the industry record.
    if (save.schemaVersion < 11) {
      const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
        ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
      for (const entry of inventories.filter(value => value !== null)) {
        valid(record(entry) && ["Scrap", "Radio parts"].every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy salvage inventory");
        entry.Scrap = 0;
        entry["Radio parts"] = 0;
      }
      if (record(save.industry) && !Object.hasOwn(save.industry, "salvage")) save.industry.salvage = null;
    }
    // Schema 12 (M5.6 ticket 5) adds Reeds, Furniture, Clothing and Lamp oil to every inventory and joinery, loom and press slots.
    if (save.schemaVersion < 12) {
      const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
        ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
      const added = ["Reeds", "Furniture", "Clothing", "Lamp oil"];
      for (const entry of inventories.filter(value => value !== null)) {
        valid(record(entry) && added.every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy comforts inventory");
        for (const item of added) entry[item] = 0;
      }
      if (record(save.industry)) for (const kind of COMFORT_KINDS) if (!Object.hasOwn(save.industry, kind)) save.industry[kind] = null;
    }
    const materials = Object.keys(STOCKPILE_COST);
    const powerEra = save.schemaVersion >= 8 || record(save.power);
    // Each worn-out set of tools can add one bench, furnace and pit batch for its replacement kit.
    const worn = Number.isInteger(save.fabrication?.toolsWorn) && save.fabrication.toolsWorn > 0 ? save.fabrication.toolsWorn : 0;
    // A met growth target adds at most one spare-floor kit per worker (pressure ticket 3).
    const kits = worn + ([1, 2].includes(save.continuity?.growthLevel) ? FRONTIER_ROSTER.length : 0);
    // Batches started to make trade goods (M5 ticket 5) are allowed on top; the market check below validates the counts.
    const goodsMade = kind => {
      const count = save.market?.goods?.batches?.[kind];
      return Number.isInteger(count) && count > 0 ? count : 0;
    };
    const boardCap = spare => kits + goodsMade("bench") + (powerEra ? 6 : BOARD_GOAL / BOARDS_PER_BATCH + Number(spare));
    // Each two charcoal the generator burned can be replaced by one refill pit batch (M4 brownout recovery).
    const burned = Number.isInteger(save.power?.burned) && save.power.burned > 0 ? save.power.burned : 0;
    // Clothes wear out and lamps burn every night, so those stations keep adding batches for as long as the run lasts.
    const comfortCap = kind => COMFORT_KINDS.includes(kind) ? Math.ceil(save.tick / 2265) * 4 : 0;
    const industryCap = (usesFuel, workshopOpen, spare, kind) => comfortCap(kind) + kits + goodsMade(kind) + (usesFuel ? 0 : Math.ceil(burned / 2)) + (powerEra ? 8
      : usesFuel ? (workshopOpen ? 3 + Number(spare) : INDUSTRY_BATCHES) : (workshopOpen ? 2 : 1));
    // Work targets scale with the batch duration (0.25 to 3, see setPace), which the operator can
    // change mid-task, so work in progress is checked against the longest target it could have and a
    // commissioned site only needs some work done. Build work is 180 at batch duration 1.
    const PACE_SLOWEST = 3;
    const PACE_FASTEST = 0.25;
    const paced = base => base * PACE_SLOWEST;
    const BUILD_WORK_CAP = paced(180);
    const validateSite = (site, candidates, cost, width, depth, label) => {
      if (site === null) return;
      const required = Object.keys(cost);
      valid(record(site) && pair(site.tile) && candidates.some(tile => frontierSameTile(tile, site.tile))
        && [0, 1, 2, 3].includes(site.orientation)
        && pair(site.entrance) && frontierSameTile(site.entrance, frontierEntrance(site.tile, width, depth, site.orientation))
        && FRONTIER_NAMES.some(([name]) => name === site.sponsor) && typeof site.reason === "string"
        && whole(site.proposedTick) && site.proposedTick <= tick
        && ["supplying", "building", "commissioned"].includes(site.status)
        && inventory(site.staged, required) && required.every(item => site.staged[item] <= cost[item])
        && whole(site.trips) && site.trips <= countSlots(site.staged) && between(site.work, 0, BUILD_WORK_CAP), label);
      if (site.status !== "supplying") valid(required.every(item => site.staged[item] === cost[item]), "incomplete bill");
      valid(site.status === "commissioned" ? site.work > 0 && whole(site.commissionedTick)
        && site.commissionedTick >= site.proposedTick && site.commissionedTick <= tick
        : site.work < BUILD_WORK_CAP && (site.status !== "supplying" || site.work === 0), "construction progress");
    };
    validateSite(project, run.map.sites.stockpile, STOCKPILE_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "stockpile project");
    valid(project?.status === "commissioned" ? inventory(storage, FRONTIER_ITEMS)
      && countSlots(storage) <= STOCKPILE_CAPACITY && !storage.Tools && !storage.Rations && !storage.Berries && !storage.Seed
      : storage === null, "stockpile storage");
    run.project = project;
    validateSite(bench, run.map.sites.bench, BENCH_COST, BENCH_WIDTH, 1, "workbench project");
    if (bench) {
      valid(project?.status === "commissioned" && bench.proposedTick >= project.commissionedTick
        && whole(bench.input) && bench.input <= BENCH_INPUT && whole(bench.output) && bench.output <= BENCH_OUTPUT
        && whole(bench.batches) && bench.batches <= boardCap(save.fabrication?.spareRequested === true)
        && (bench.status === "commissioned" || !(bench.input || bench.output || bench.batches))
        && run.walkable(bench.tile) && run.walkable(frontierEntrance(bench.tile, BENCH_WIDTH, 1, bench.orientation)), "workbench buffers or site");
    }
    run.bench = bench;
    validateSite(farm, run.map.sites.farm, FARM_COST, FARM_SIZE, FARM_SIZE, "farm project");
    if (farm) {
      const [x, y] = farm.tile;
      const phase = farm.crop;
      valid(project?.status === "commissioned" && farm.proposedTick >= project.commissionedTick
        && [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].every(tile => run.walkable(tile))
        && run.farmWaterAccess(farm.entrance)
        && ["fallow", "planting", "growing", "ready", "harvested"].includes(phase)
        && whole(farm.seed) && farm.seed <= 1 && whole(farm.food) && farm.food <= FARM_YIELD + FIELD_CAP * FIELD_YIELD
        && whole(farm.harvests) && (farm.harvests === 0 ? farm.harvestTick === null && farm.food === 0
          : whole(farm.harvestTick) && farm.harvestTick <= tick)
        && (farm.status === "commissioned" || phase === "fallow" && !farm.harvests), "farm buffers or site");
      valid(farm.plantedTick === null ? ["fallow", "planting", "harvested"].includes(phase)
        : whole(farm.plantedTick) && farm.plantedTick >= farm.commissionedTick && farm.plantedTick <= tick
          && !farm.seed && ["planting", "growing", "ready"].includes(phase), "planted seed");
      valid(["growing", "ready"].includes(phase) ? whole(farm.readyTick) && whole(farm.plantedTick)
        && farm.readyTick >= farm.plantedTick + FARM_GROW_TICKS * PACE_FASTEST && farm.readyTick <= tick + paced(FARM_GROW_TICKS)
        && (phase === "growing" ? tick < farm.readyTick : tick >= farm.readyTick)
        : farm.readyTick === null, "crop schedule");
    }
    run.farm = farm;
    run.storage = storage;
    if (save.schemaVersion >= 4) {
      const { extraPiles, pressureSince, lastExpansionCheck } = save;
      valid(Array.isArray(extraPiles) && extraPiles.length <= run.map.sites.expansion.length
        && Number.isInteger(lastExpansionCheck) && lastExpansionCheck >= -60 && lastExpansionCheck <= tick
        && (pressureSince === null || whole(pressureSince) && pressureSince <= lastExpansionCheck), "storage planner");
      Object.assign(run, { pressureSince, lastExpansionCheck });
      for (const [index, pile] of extraPiles.entries()) {
        validateSite(pile, pile?.operator === true && pair(pile.tile) ? [pile.tile] : run.map.sites.expansion, EXTRA_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "extra stockpile site");
        valid(record(pile) && pile.id === `stockpile-${index + 2}` && project?.status === "commissioned"
          && (pile.operator === undefined || pile.operator === true && pile.camp === true)
          && pile.proposedTick >= project.commissionedTick
          && (index === 0 || extraPiles[index - 1].status === "commissioned"
            && pile.proposedTick >= extraPiles[index - 1].commissionedTick)
          && (pile.camp === undefined || pile.camp === true), "extra stockpile order");
        valid(pile.status === "commissioned" ? inventory(pile.inventory, FRONTIER_ITEMS)
          && countSlots(pile.inventory) <= STOCKPILE_CAPACITY && !pile.inventory.Tools && !pile.inventory.Rations
          && !pile.inventory.Berries && !pile.inventory.Seed : pile.inventory === null, "extra stockpile inventory");
        const [x, y] = pile.tile;
        const footprint = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
        const ports = [project, bench, farm, ...run.extraPiles].filter(Boolean).map(site => site.entrance);
        valid(footprint.every(tile => run.walkable(tile) && !frontierSameTile(tile, run.map.camp)
          && !run.nodes.some(node => frontierSameTile(node.tile, tile))
          && !ports.some(port => frontierSameTile(port, tile))), "extra stockpile footprint");
        run.extraPiles.push(pile);
        run.cache.clear();
        valid(ports.every(port => run.route(port, pile.entrance) !== null), "extra stockpile entrance");
      }
    }
    if (save.schemaVersion >= 5) {
      const { industry } = save;
      valid(record(industry) && Object.keys(industry).length === Object.keys(INDUSTRY).length, "industry");
      for (const [kind, recipe] of Object.entries(INDUSTRY)) {
        const site = industry[kind];
        if (site === null) continue;
        // The kiln and glassworks have no fixed map site: they stand on open land near camp (frontier/bricks.js, glass.js).
        const roaming = ROAMING_INDUSTRY.includes(kind);
        valid(record(site) && site.kind === kind && (kind === "kiln" ? run.brickOn() : kind === "glassworks" ? run.glassOn() : kind === "salvage" ? run.salvageOn() : COMFORT_KINDS.includes(kind) ? run.comfortsOn() : run.map.sites[kind])
          && project?.status === "commissioned" && bench?.status === "commissioned", "industry site");
        validateSite(site, roaming ? [site.tile] : run.map.sites[kind], recipe.cost, 2, 2, recipe.label);
        const [x, y] = site.tile;
        const footprint = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
        const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry)].filter(Boolean).map(s => s.entrance);
        valid(footprint.every(tile => run.walkable(tile) && !frontierSameTile(tile, run.map.camp)
          && !ports.some(port => frontierSameTile(port, tile)) && !run.nodes.some(node => frontierSameTile(node.tile, tile))),
        "industry footprint");
        valid(whole(site.input) && site.input <= INDUSTRY_INPUT && whole(site.output) && site.output <= INDUSTRY_OUTPUT
          && whole(site.fuel) && site.fuel <= (recipe.fuel ? FURNACE_FUEL : 0)
          && whole(site.batches) && site.batches <= industryCap(Boolean(recipe.fuel), Boolean(save.workshop), save.fabrication?.spareRequested === true, kind)
          && (site.status === "commissioned" || !(site.input || site.output || site.fuel || site.batches))
          && (kind !== "furnace" || run.industry.charcoal?.status === "commissioned"), "industry buffers");
        run.industry[kind] = site;
        run.cache.clear();
        valid(ports.every(port => run.route(port, site.entrance) !== null), "industry entrance");
      }
    }
    if (save.schemaVersion >= 6) {
      const { workshop, fabrication } = save;
      valid(record(fabrication) && inventory(fabrication.input, ["Alloy", "Boards"])
        && inventory(fabrication.output, ["Fittings", "Tool kits"])
        && inventory(fabrication.batches, Object.keys(FABRICATION)) && typeof fabrication.spareRequested === "boolean"
        && fabrication.batches.fittings <= FITTINGS_BATCH_TARGET && fabrication.batches.drive <= 1
        && (fabrication.toolsWorn === undefined || whole(fabrication.toolsWorn) && fabrication.toolsWorn > 0)
        && (fabrication.kitsUsed === undefined || whole(fabrication.kitsUsed) && fabrication.kitsUsed <= worn)
        && (fabrication.toolsPatched === undefined || whole(fabrication.toolsPatched)
          && fabrication.toolsPatched > 0 && fabrication.toolsPatched + (fabrication.kitsUsed ?? 0) <= worn)
        && fabrication.batches.replacement <= Number(fabrication.spareRequested) + kits
        && (!fabrication.spareRequested || run.map.sites.workshop)
        && (workshop || !countSlots(fabrication.input) && !countSlots(fabrication.output) && !countSlots(fabrication.batches)),
        "fabrication data");
      run.fabrication = fabrication;
      if (workshop !== null) {
        valid(record(workshop) && run.map.sites.workshop && bench?.status === "commissioned"
          && run.industry.furnace?.status === "commissioned" && workshop.proposedTick >= run.industry.furnace.commissionedTick,
          "workshop site");
        validateSite(workshop, run.map.sites.workshop, WORKSHOP_COST, 3, 2, "workshop");
        const [x, y] = workshop.tile;
        const footprint = Array.from({ length: 6 }, (_, index) => [x + index % 3, y + Math.floor(index / 3)]);
        const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry)].filter(Boolean).map(site => site.entrance);
        valid(footprint.every(tile => run.walkable(tile) && !frontierSameTile(tile, run.map.camp)
          && !ports.some(port => frontierSameTile(port, tile)) && !run.nodes.some(node => frontierSameTile(node.tile, tile))), "workshop footprint");
        // Workshops saved before post-drive kits moved there have no Boards input or Tool kits output.
        if (record(workshop.input) && !Object.hasOwn(workshop.input, "Boards")) workshop.input.Boards = 0;
        if (record(workshop.output) && !Object.hasOwn(workshop.output, "Tool kits")) workshop.output["Tool kits"] = 0;
        valid(inventory(workshop.input, ["Alloy", "Fittings", "Boards"]) && inventory(workshop.output, ["Drive assemblies", "Tool kits"])
          && (workshop.status === "commissioned" || !countSlots(workshop.input) && !countSlots(workshop.output) && !fabrication.batches.drive),
          "workshop buffers");
        run.workshop = workshop;
        run.cache.clear();
        valid(ports.every(port => run.route(port, workshop.entrance) !== null), "workshop entrance");
      }
    }
    run.cache.clear();
    if (bench) valid(run.route(project.entrance, bench.entrance) !== null, "workbench entrance");
    if (farm) valid(run.route(project.entrance, farm.entrance) !== null, "farm entrance");
    if (save.schemaVersion >= 3) {
      valid(Array.isArray(save.closedTiles), "closed tiles");
      for (const key of save.closedTiles) {
        const tile = typeof key === "string" ? key.split(",").map(Number) : null;
        valid(pair(tile) && frontierKey(tile) === key && run.walkable(tile), "closed tile");
        run.closedTiles.add(key);
      }
      run.cache.clear();
    }
    if (powerEra) {
      const power = save.power;
      valid(record(power) && Array.isArray(power.poles) && power.poles.length <= MAX_POLES
        && whole(power.burnWt) && power.burnWt <= CHARCOAL_WT && whole(power.burned) && typeof power.skipped === "boolean", "power record");
      const generator = power.generator;
      if (generator === null) valid(!power.poles.length && !power.burnWt && !power.burned, "empty power");
      else {
        const bill = Object.entries(GENERATOR_COST);
        valid(record(generator) && pair(generator.tile) && pair(generator.entrance)
          && [0, 1, 2, 3].includes(generator.orientation)
          && frontierSameTile(generator.entrance, frontierEntrance(generator.tile, 2, 2, generator.orientation))
          && FRONTIER_NAMES.some(([name]) => name === generator.sponsor) && typeof generator.reason === "string"
          && whole(generator.proposedTick) && generator.proposedTick <= tick
          && ["supplying", "building", "commissioned"].includes(generator.status)
          && inventory(generator.staged, Object.keys(GENERATOR_COST))
          && bill.every(([item, count]) => generator.staged[item] <= count)
          && whole(generator.trips) && generator.trips <= countSlots(generator.staged)
          && between(generator.work, 0, BUILD_WORK_CAP) && whole(generator.fuel) && generator.fuel <= GENERATOR_FUEL, "generator");
        valid(generator.status === "supplying" || bill.every(([item, count]) => generator.staged[item] === count), "generator bill");
        valid(generator.status === "commissioned" ? generator.work > 0 && whole(generator.commissionedTick)
          && generator.commissionedTick >= generator.proposedTick && generator.commissionedTick <= tick
          : generator.work < BUILD_WORK_CAP && generator.fuel === 0 && generator.commissionedTick === null
            && (generator.status !== "supplying" || generator.work === 0), "generator progress");
        const [gx, gy] = generator.tile;
        const footprint = [[gx, gy], [gx + 1, gy], [gx, gy + 1], [gx + 1, gy + 1]];
        const taken = new Set();
        valid(footprint.every(tile => run.walkable(tile) && !taken.has(frontierKey(tile)) && taken.add(frontierKey(tile))), "generator footprint");
        valid(run.walkable(generator.entrance) && !taken.has(frontierKey(generator.entrance)), "generator entrance");
        taken.add(frontierKey(generator.entrance));
        power.poles.forEach((pole, index) => {
          const cost = Object.entries(POLE_COST);
          valid(record(pole) && pole.id === `pole-${index + 1}` && pole.tier === "short" && pair(pole.tile) && pair(pole.entrance)
            && frontierSteps.some(([dx, dy]) => frontierSameTile(pole.entrance, [pole.tile[0] + dx, pole.tile[1] + dy]))
            && whole(pole.proposedTick) && pole.proposedTick >= generator.proposedTick && pole.proposedTick <= tick
            && FRONTIER_NAMES.some(([name]) => name === pole.sponsor) && typeof pole.reason === "string"
            && ["supplying", "building", "commissioned"].includes(pole.status)
            && inventory(pole.staged, Object.keys(POLE_COST)) && cost.every(([item, count]) => pole.staged[item] <= count)
            && whole(pole.trips) && pole.trips <= countSlots(pole.staged) && between(pole.work, 0, BUILD_WORK_CAP), "camp stake");
          valid(pole.status === "supplying" || cost.every(([item, count]) => pole.staged[item] === count), "camp stake bill");
          valid(pole.status === "commissioned" ? pole.work > 0 && whole(pole.commissionedTick)
            && pole.commissionedTick >= pole.proposedTick && pole.commissionedTick <= tick
            : pole.work < BUILD_WORK_CAP && pole.commissionedTick === null && (pole.status !== "supplying" || pole.work === 0), "camp stake progress");
          valid(run.walkable(pole.tile) && run.walkable(pole.entrance) && !taken.has(frontierKey(pole.tile)), "camp stake footprint");
          taken.add(frontierKey(pole.tile));
          valid(!taken.has(frontierKey(pole.entrance)), "camp stake entrance");
        });
        valid(!power.burnWt || generator.status === "commissioned" && power.burned >= 1, "burn remainder");
        valid(generator.status === "commissioned" || !power.burned && !power.burnWt, "burn before commission");
      }
      run.power = { generator, poles: power.poles, burnWt: power.burnWt, burned: power.burned, skipped: power.skipped, reading: null };
      run.cache.clear();
      if (generator && !run.closedTiles.size) {
        valid(project?.status === "commissioned" && run.route(project.entrance, generator.entrance) !== null, "generator route");
        for (const pole of power.poles) valid(run.route(generator.entrance, pole.entrance) !== null, "camp stake route");
      }
      run.power.reading = run.previewPower();
    }
    if (record(save.logistics)) {
      const logistics = save.logistics;
      const leg = logistics.leg;
      valid(typeof logistics.skipped === "boolean" && (leg === null || record(leg)), "fuel leg record");
      if (leg === null) valid(!logistics.skipped || logistics.skipped === true, "fuel leg skip");
      else {
        const orthogonal = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
        const pit = run.industry.charcoal;
        valid(pair(leg.tile) && pair(leg.entrance) && frontierSameTile(leg.tile, leg.entrance)
          && FRONTIER_NAMES.some(([name]) => name === leg.sponsor) && typeof leg.reason === "string"
          && whole(leg.proposedTick) && leg.proposedTick <= tick
          && ["supplying", "building", "commissioned"].includes(leg.status)
          && inventory(leg.staged, ["Fittings"]) && leg.staged.Fittings <= LEG_COST.Fittings
          && whole(leg.trips) && leg.trips <= leg.staged.Fittings
          && between(leg.work, 0, BUILD_WORK_CAP) && pair(leg.pickup)
          && Array.isArray(leg.tiles) && leg.tiles.length >= 1 && leg.tiles.length <= 8
          && Array.isArray(leg.belt) && leg.belt.length === leg.tiles.length
          && between(leg.beltWork, 0, LEG_BELT_TICKS) && leg.beltWork < LEG_BELT_TICKS
          && record(leg.inserter) && ["idle", "picking", "carrying", "dropping", "blocked", "unpowered"].includes(leg.inserter.state)
          && (leg.inserter.cargo === null || leg.inserter.cargo === "Charcoal")
          && between(leg.inserter.work, 0, LEG_ARM_TICKS) && leg.inserter.work < LEG_ARM_TICKS, "fuel leg");
        valid(pit?.status === "commissioned" && run.footprintTiles(pit.tile, 2, 2).some(tile => frontierSameTile(tile, leg.pickup))
          && orthogonal(leg.tile, leg.pickup) && run.walkable(leg.tile), "fuel leg inserter");
        valid(leg.tiles.every((tile, index) => pair(tile) && run.walkable(tile)
          && (index === 0 || orthogonal(tile, leg.tiles[index - 1]))
          && (leg.belt[index] === null || leg.belt[index] === "Charcoal")), "fuel leg belt");
        valid(run.power.generator?.status === "commissioned"
          && frontierSameTile(leg.tiles.at(-1), run.power.generator.entrance), "fuel leg end");
        valid(leg.status === "supplying" || leg.staged.Fittings === LEG_COST.Fittings, "fuel leg bill");
        valid(leg.status === "commissioned" ? leg.work > 0 && whole(leg.commissionedTick)
          && leg.commissionedTick >= leg.proposedTick && leg.commissionedTick <= tick
          : leg.work < BUILD_WORK_CAP && leg.commissionedTick === null && !leg.belt.some(Boolean) && !leg.inserter.cargo
            && leg.inserter.state === "idle" && leg.beltWork === 0 && leg.inserter.work === 0
            && (leg.status !== "supplying" || leg.work === 0), "fuel leg progress");
        if (!run.closedTiles.size) valid(run.route(project.entrance, leg.tile) !== null, "fuel leg route");
      }
      const splitter = logistics.splitter;
      valid(splitter === null || record(splitter), "splitter record");
      if (splitter) {
        valid(pair(splitter.tile) && pair(splitter.tile) && FRONTIER_NAMES.some(([name]) => name === splitter.sponsor)
          && typeof splitter.reason === "string" && whole(splitter.proposedTick) && splitter.proposedTick <= tick
          && ["supplying", "building", "commissioned"].includes(splitter.status)
          && inventory(splitter.staged, Object.keys(SPLITTER_COST)) && Object.entries(SPLITTER_COST).every(([item, count]) => splitter.staged[item] <= count)
          && whole(splitter.work) && splitter.work <= BUILD_WORK_CAP && between(splitter.divertWork, 0, SPLITTER_DIVERT_TICKS)
          && whole(splitter.diverted) && whole(splitter.tileIndex) && splitter.tileIndex >= 0
          && splitter.tileIndex < (leg?.tiles?.length ?? 0), "splitter record");
        valid(splitter.status === "supplying" || Object.entries(SPLITTER_COST).every(([item, count]) => splitter.staged[item] === count), "splitter bill");
        valid(splitter.status === "commissioned" ? splitter.work > 0 && whole(splitter.commissionedTick)
          && splitter.commissionedTick >= splitter.proposedTick && splitter.commissionedTick <= tick
          : splitter.work < BUILD_WORK_CAP && splitter.commissionedTick === null, "splitter progress");
        if (!run.closedTiles.size) valid(run.route(project.entrance, splitter.tile) !== null, "splitter route");
      }
      run.logistics = logistics;
      run.power.reading = run.previewPower();
    }
    // District proposal (space ticket 3). Older saves have none.
    const district = save.district ?? null;
    valid(district === null || record(district) && Object.hasOwn(SPACE_DISTRICT_STATES, district.status)
      && SPACE_EDGES.includes(district.edge) && ["Wood", "Ore"].includes(district.item) && typeof district.reason === "string"
      && whole(district.proposedTick) && district.proposedTick <= tick && record(district.site)
      && district.site.proposedTick === district.proposedTick && run.spaceEdgeOf(district.site.tile ?? [0, 0]) === district.edge
      && whole(save.continuity?.startedTick) && district.proposedTick >= save.continuity.startedTick
      && (["approved", "declined", "open"].includes(district.status) ? whole(district.decidedTick)
        && district.decidedTick >= district.proposedTick && district.decidedTick <= tick : district.decidedTick === null)
      && (district.status === "declined" ? whole(district.restUntil) && district.restUntil > district.decidedTick
        : district.restUntil === null), "district proposal");
    if (district) {
      validateSite(district.site, run.spaceEdgeSites(), WAYSTATION_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "waystation site");
      valid((district.status === "open" ? district.site.status === "commissioned"
        : district.status === "approved" ? ["supplying", "building"].includes(district.site.status)
          : district.site.status === "supplying" && district.site.work === 0)
        && (district.status === "staging" || Object.entries(WAYSTATION_COST).every(([item, count]) => district.site.staged[item] === count)),
        "waystation kit");
      run.district = district;
    }
    // Camp growth fields (frontier/growth.js). Older saves have none.
    const fields = save.fields ?? [];
    valid(Array.isArray(fields) && fields.length <= FIELD_CAP && (!fields.length || farm?.status === "commissioned"
      && whole(save.continuity?.startedTick)), "camp fields");
    for (const [index, field] of fields.entries()) {
      validateSite(field, [field?.tile ?? [-1, -1]], FIELD_COST, FARM_SIZE, FARM_SIZE, "camp field site");
      const footprint = frontierFootprint(field.tile, FARM_SIZE, FARM_SIZE, field.orientation);
      const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry), run.workshop,
        run.power.generator, ...run.power.poles, run.district?.site, ...run.fields].filter(Boolean).map(site => site.entrance);
      valid(field.id === `field-${index + 1}` && field.kind === "field" && run.farmWaterAccess(field.entrance)
        && field.proposedTick >= save.continuity.startedTick
        && (index === 0 || fields[index - 1].status === "commissioned" && field.proposedTick >= fields[index - 1].commissionedTick)
        && whole(field.harvests) && (field.status === "commissioned" || field.harvests === 0)
        && ["grownAt", "eatenAt", "harvestsAt"].every(key => field.status === "commissioned" ? whole(field[key]) : field[key] === undefined)
        && footprint.every(tile => !run.blockedTiles().has(frontierKey(tile)) && run.walkable(tile)
          && !frontierSameTile(tile, run.map.camp) && !run.nodes.some(node => frontierSameTile(node.tile, tile))
          && !ports.some(port => frontierSameTile(port, tile))), "camp field");
      run.fields.push(field);
      run.cache.clear();
      // A closed tile may cut a route for now; the other sites check reachability only on open maps too.
      if (!run.closedTiles.size) valid(ports.every(port => run.route(port, field.entrance) !== null), "camp field entrance");
      run.cache.clear();
      run.navigationRevision++;
    }
    // Camp growth shelters (part 2). Each commissioned one has brought its settler, rebuilt here
    // in FRONTIER_SETTLERS order so the crew check below sees the saved crew size.
    const shelters = save.shelters ?? [];
    valid(Array.isArray(shelters) && shelters.length <= SHELTER_CAP && (!shelters.length || farm?.status === "commissioned"
      && whole(save.continuity?.startedTick)), "camp shelters");
    for (const [index, shelter] of shelters.entries()) {
      validateSite(shelter, [shelter?.tile ?? [-1, -1]], SHELTER_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "camp shelter site");
      const footprint = frontierFootprint(shelter.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, shelter.orientation);
      const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry), run.workshop,
        run.power.generator, ...run.power.poles, run.district?.site, ...run.fields, ...run.shelters].filter(Boolean).map(site => site.entrance);
      valid(shelter.id === `shelter-${index + 1}` && shelter.kind === "shelter" && shelter.proposedTick >= save.continuity.startedTick
        && (index === 0 || shelters[index - 1].status === "commissioned" && shelter.proposedTick >= shelters[index - 1].commissionedTick)
        && footprint.every(tile => !run.blockedTiles().has(frontierKey(tile)) && run.walkable(tile)
          && !frontierSameTile(tile, run.map.camp) && !run.nodes.some(node => frontierSameTile(node.tile, tile))
          && !ports.some(port => frontierSameTile(port, tile))), "camp shelter");
      // Stakes ticket 3: a shelter a settler left (or a newcomer filled) says who lives there now. Only with stakes on.
      const moved = shelter.occupants !== undefined || shelter.settler !== undefined || shelter.vacantSince !== undefined;
      if (moved) {
        valid(run.stakesOn() && shelter.status === "commissioned" && whole(shelter.occupants) && shelter.occupants >= 1
          && shelter.occupants <= SETTLER_OCCUPANTS
          && (shelter.settler === null ? whole(shelter.vacantSince) && shelter.vacantSince >= shelter.commissionedTick && shelter.vacantSince <= tick
            : shelter.settler === run.settlerEntry(index, shelter.occupants - 1)[0] && shelter.vacantSince === null), "camp shelter occupant");
      }
      run.shelters.push(shelter);
      run.cache.clear();
      if (!run.closedTiles.size) valid(ports.every(port => run.route(port, shelter.entrance) !== null), "camp shelter entrance");
      run.cache.clear();
      run.navigationRevision++;
      if (shelter.status === "commissioned" && shelter.settler !== null) run.addSettler(shelter);
    }
    // Cabins (M5.6 ticket 2): each upgrades its own commissioned shelter in place, in shelter order.
    // M5.6 ticket 5: the camp's furniture, clothes and lamps, only with comforts on.
    valid(run.comfortsOn() ? record(save.comforts) : save.comforts === undefined, "comforts record");
    if (run.comfortsOn()) {
      const c = save.comforts;
      valid(Object.keys(c).length === 7 && whole(c.furnished) && c.furnished <= 64 && whole(c.lamps) && c.lamps <= 32
        && whole(c.issued) && whole(c.burned) && Number.isSafeInteger(c.night) && c.night >= -1 && whole(c.lit) && c.lit <= c.lamps
        && Array.isArray(c.worn) && c.worn.length <= run.workers.length && c.worn.length <= c.issued
        && c.worn.every((issued, index) => whole(issued) && issued <= save.tick && (index === 0 || issued >= c.worn[index - 1]))
        && (c.lamps === 0 || run.industry.press?.status === "commissioned") && c.burned <= c.night * 64 + 64, "comforts");
      run.comforts = { furnished: c.furnished, lamps: c.lamps, issued: c.issued, burned: c.burned, night: c.night, lit: c.lit, worn: [...c.worn] };
    }
    // M5.6 ticket 6: the carpentry shop and station repairs, only with upkeep on.
    valid(run.upkeepOn() ? record(save.upkeep) : save.upkeep === undefined, "upkeep record");
    if (run.upkeepOn()) {
      const u = save.upkeep;
      const kinds = value => record(value) && Object.keys(value).every(kind => ROAMING_INDUSTRY.includes(kind) && whole(value[kind]));
      valid(Object.keys(u).length === 5 && typeof u.shop === "boolean" && kinds(u.repaired) && kinds(u.until) && whole(u.boards) && whole(u.repairs)
        && Object.entries(u.repaired).every(([kind, batches]) => batches <= (run.industry[kind]?.batches ?? 0))
        && Object.values(u.until).every(until => until <= save.tick + REPAIR_TICKS)
        && Object.keys(u.until).every(kind => Object.hasOwn(u.repaired, kind)) && u.repairs >= Object.keys(u.repaired).length
        && (!u.shop || run.bench?.status === "commissioned" && u.repairs + u.boards > 0)
        && u.boards >= u.repairs * SHOP_REPAIR_COST.Boards + (u.shop ? SHOP_COST.Boards : 0)
        && u.boards <= u.repairs * REPAIR_COST.Boards + (u.shop ? SHOP_COST.Boards : 0), "upkeep");
      run.upkeep = { shop: u.shop, repaired: { ...u.repaired }, until: { ...u.until }, boards: u.boards, repairs: u.repairs };
    }
    const cabins = save.cabins ?? [];
    valid(Array.isArray(cabins) && cabins.length <= shelters.length && (!cabins.length || run.brickOn()), "camp cabins");
    for (const [index, cabin] of cabins.entries()) {
      const shelter = shelters[index];
      validateSite(cabin, [shelter.tile], run.cabinCost(), STOCKPILE_SIZE, STOCKPILE_SIZE, "camp cabin site");
      valid(shelter.status === "commissioned" && cabin.id === `cabin-${index + 1}` && cabin.kind === "cabin"
        && frontierSameTile(cabin.tile, shelter.tile) && cabin.orientation === shelter.orientation
        && frontierSameTile(cabin.entrance, shelter.entrance) && cabin.proposedTick >= shelter.commissionedTick
        && (index === 0 || cabins[index - 1].status === "commissioned" && cabin.proposedTick >= cabins[index - 1].commissionedTick), "camp cabin");
      run.cabins.push(cabin);
    }
    valid(!run.industry.kiln || run.buildOrdered(run.industry.kiln) || shelters[0]?.status === "commissioned" && run.industry.kiln.proposedTick >= shelters[0].commissionedTick, "brick kiln");
    valid(!run.industry.salvage || run.industry.furnace?.status === "commissioned", "salvage bench");
    // An operator order (P1 ticket 4) may put a station up before the chain that would call for it.
    valid(!run.industry.glassworks || run.buildOrdered(run.industry.glassworks) || run.industry.kiln?.status === "commissioned" && shelters[0]?.status === "commissioned", "glassworks");
    // Market (M5 ticket 1). Older saves have none: an empty book and no credits.
    if (save.market !== undefined) {
      // Saves from ticket 1 have no post, caravan or shipments yet.
      const market = { ...frontierMarket(), ...save.market };
      const items = value => record(value) && Object.entries(value).every(([item, count]) => MARKET_ITEMS.includes(item) && whole(count));
      const order = (value, open) => record(value) && whole(value.id) && value.id > 0 && value.id < market.nextOrder
        && MARKET_OWNERS.includes(value.owner) && ["buy", "sell"].includes(value.side) && MARKET_ITEMS.includes(value.item)
        && whole(value.quantity) && value.quantity >= 1 && value.quantity <= MARKET_MAX_QUANTITY
        && whole(value.filled) && value.filled <= value.quantity
        && whole(value.price) && value.price >= 1 && value.price <= MARKET_MAX_PRICE
        && whole(value.minFill) && value.minFill >= 1 && value.minFill <= value.quantity
        && whole(value.placedTick) && value.placedTick <= tick && ["depot", "post"].includes(value.deliver)
        && (value.deliver === "depot" || market.post?.status === "commissioned")
        && typeof value.why === "string" && value.why.length <= 300
        && (open ? value.status === "open" && value.filled < value.quantity
          && (value.expires === null || whole(value.expires) && value.expires > tick)
          : ["filled", "cancelled", "expired"].includes(value.status) && whole(value.closedTick) && value.closedTick <= tick
            && (value.expires === null || whole(value.expires)));
      valid(record(market) && ["treasury", "escrow", "earned", "spent"].every(key => whole(market[key]))
        && whole(market.nextOrder) && market.nextOrder >= 1 && whole(market.nextFill) && market.nextFill >= 1
        && ["crate", "received", "imported", "exported"].every(key => items(market[key]))
        && market.treasury + market.escrow === market.earned - market.spent, "market treasury");
      valid(Array.isArray(market.orders) && market.orders.every((entry, index) => order(entry, true)
        && entry.id > (market.orders[index - 1]?.id ?? 0))
        && Array.isArray(market.done) && market.done.length <= MARKET_DONE_LOG && market.done.every(entry => order(entry, false))
        && Array.isArray(market.fills) && market.fills.length <= MARKET_FILL_LOG && market.fills.every((fill, index) => record(fill)
          && whole(fill.id) && fill.id < market.nextFill && fill.id > (market.fills[index - 1]?.id ?? 0)
          && MARKET_ITEMS.includes(fill.item) && whole(fill.quantity) && fill.quantity >= 1 && whole(fill.price) && fill.price >= 1
          && whole(fill.buy) && whole(fill.sell) && whole(fill.tick) && fill.tick <= tick && ["settled", "shipping", "failed"].includes(fill.status)
          // M5 ticket 4: a fill still shipping remembers that one of its loads failed.
          && (fill.failed === undefined || fill.failed === true && fill.status === "shipping")), "market orders");
      // Trade post, caravan and shipments (M5 ticket 2).
      valid(typeof market.wantPost === "boolean" && (market.post === null || market.wantPost), "trade post request");
      const goods = market.goods;
      valid(record(goods) && Object.keys(goods).length === 2 && record(goods.open) && Object.keys(goods.open).length === 2
        && typeof goods.open.Boards === "boolean" && typeof goods.open.Alloy === "boolean"
        && record(goods.batches) && Object.keys(goods.batches).length === GOODS_KINDS.length
        && GOODS_KINDS.every(kind => whole(goods.batches[kind])), "trade goods");
      validateSite(market.post, run.spaceEdgeSites(), TRADE_POST_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "trade post");
      valid(market.contracts === undefined || validContracts(run, market, tick), "contracts");
      const caravan = market.caravan;
      const live = market.post?.status === "commissioned";
      valid(record(caravan) && whole(caravan.visits) && (caravan.status === "away"
        ? caravan.leaveTick === null && (live ? whole(caravan.nextTick) : caravan.nextTick === null && caravan.visits === 0)
        : caravan.status === "camped" && live && whole(caravan.leaveTick) && caravan.visits > 0 && whole(caravan.nextTick)),
        "caravan");
      // Once the post stands, caravan orders come and go with its visits.
      valid(market.orders.every(entry => entry.owner !== "caravan" || !live
        || caravan.status === "camped" && entry.expires === caravan.leaveTick),
        "caravan orders");
      const shipment = (entry, open) => record(entry) && whole(entry.id) && entry.id > 0 && entry.id < market.nextShipment
        && ["in", "out"].includes(entry.direction) && MARKET_ITEMS.includes(entry.item)
        && whole(entry.quantity) && entry.quantity >= 1 && entry.quantity <= SHIPMENT_LOAD
        && whole(entry.price) && entry.price >= 1 && whole(entry.escrowPrice)
        && (entry.direction === "in" ? entry.escrowPrice >= entry.price : entry.escrowPrice <= entry.price)
        && whole(entry.fill) && entry.fill < market.nextFill && whole(entry.acceptedTick) && entry.acceptedTick <= tick
        && (open ? ["accepted", "in-transit"].includes(entry.status) : entry.status === "settled" && whole(entry.settledTick)
          || entry.status === "failed" && whole(entry.failedTick) && entry.failedTick <= tick && Object.hasOwn(SHIPMENT_FAILURES, entry.cause)
            && entry.reason === SHIPMENT_FAILURES[entry.cause] && typeof entry.recovery === "string" && entry.recovery.length <= 300
            && (entry.recoveredBy === "Camp" || FRONTIER_NAMES.some(([name]) => name === entry.recoveredBy)));
      valid(whole(market.nextShipment) && market.nextShipment >= 1
        && Array.isArray(market.shipments) && market.shipments.every((entry, index) => shipment(entry, true)
          && entry.id > (market.shipments[index - 1]?.id ?? 0))
        && (!market.shipments.length || live)
        && Array.isArray(market.shipped) && market.shipped.length <= SHIPMENT_LOG && market.shipped.every(entry => shipment(entry, false)),
        "shipments");
      const colonyLeft = (side, item) => market.orders.filter(entry => entry.owner === "colony" && entry.side === side
        && (!item || entry.item === item)).reduce((sum, entry) => sum + (entry.quantity - entry.filled) * (side === "buy" ? entry.price : 1), 0)
        // An accepted shipment is still held: its items in the crate, or its credits in escrow.
        + market.shipments.filter(entry => entry.status === "accepted" && entry.direction === (side === "buy" ? "in" : "out")
          && (!item || entry.item === item)).reduce((sum, entry) => sum + entry.quantity * (side === "buy" ? entry.escrowPrice : 1), 0);
      valid(market.escrow === colonyLeft("buy") && MARKET_ITEMS.every(item => (market.crate[item] ?? 0) === colonyLeft("sell", item)),
        "market escrow");
      run.market = market;
    }
    const nodeCount = run.nodes.length - (save.schemaVersion < 3 ? 1 : 0);
    valid(Array.isArray(nodes) && nodes.length >= nodeCount, "resource nodes");
    run.nodes.forEach((node, index) => {
      if (index >= nodeCount) return;
      const saved = nodes[index];
      valid(record(saved) && saved.id === node.id && saved.item === node.item && pair(saved.tile)
        && frontierSameTile(saved.tile, node.tile) && saved.capacity === node.capacity && saved.recovery === node.recovery
        && whole(saved.remaining) && saved.remaining <= node.capacity && whole(saved.gathered), "resource node");
      valid(node.recovery ? saved.gathered >= node.capacity - saved.remaining
        && (saved.gathered - node.capacity + saved.remaining) % node.capacity === 0
        && (saved.remaining ? saved.recoveryTick === null : whole(saved.recoveryTick)
          && saved.recoveryTick > tick && saved.recoveryTick - tick <= node.recovery)
        : saved.gathered === node.capacity - saved.remaining && saved.recoveryTick === null, "depletion or recovery");
      Object.assign(node, { remaining: saved.remaining, recoveryTick: saved.recoveryTick, gathered: saved.gathered });
    });
    // Deposits made by clearing land (space ticket 2) follow the map's own, in the order cleared.
    const districtNodes = run.district?.status === "open" ? run.districtDeposits() : [];
    for (const saved of nodes.slice(nodeCount)) {
      // The opened district's deposits (space ticket 4) sit at the waystation's entrance.
      const deposit = record(saved) && districtNodes.find(entry => entry.id === saved.id);
      if (deposit) {
        valid(!run.nodes.some(node => node.id === saved.id) && saved.item === deposit.item && saved.capacity === deposit.capacity
          && pair(saved.tile) && frontierSameTile(saved.tile, run.district.site.entrance) && saved.district === run.district.edge
          && saved.recovery === 0 && saved.recoveryTick === null && whole(saved.remaining) && saved.remaining <= deposit.capacity
          && saved.gathered === deposit.capacity - saved.remaining, "district deposit");
        run.nodes.push({ id: saved.id, item: deposit.item, tile: [...saved.tile], capacity: deposit.capacity, remaining: saved.remaining,
          recovery: 0, recoveryTick: null, gathered: saved.gathered, district: run.district.edge });
        continue;
      }
      // Planted stands (frontier/forestry.js): nothing to cut while growing, GROVE_WOOD once grown,
      // and every planting on the tile adds GROVE_WOOD to what it can ever give.
      if (record(saved) && saved.planted !== undefined) {
        valid(pair(saved.tile) && saved.id === `grove-${saved.tile[0]}-${saved.tile[1]}` && saved.item === "Wood"
          && !run.nodes.some(node => node.id === saved.id || frontierSameTile(node.tile, saved.tile)) && run.plantGround(saved.tile)
          && saved.capacity === GROVE_WOOD && saved.recovery === 0 && saved.recoveryTick === null
          && whole(saved.planted) && saved.planted <= tick && whole(saved.plantings) && saved.plantings > 0
          && whole(saved.remaining) && saved.remaining <= GROVE_WOOD && whole(saved.gathered)
          && (saved.readyTick === null ? saved.gathered + saved.remaining === saved.plantings * GROVE_WOOD
            : whole(saved.readyTick) && saved.readyTick > tick && saved.readyTick > saved.planted && saved.remaining === 0
              && saved.gathered === (saved.plantings - 1) * GROVE_WOOD), "planted stand");
        run.nodes.push({ id: saved.id, item: "Wood", tile: [...saved.tile], capacity: GROVE_WOOD, remaining: saved.remaining,
          recovery: 0, recoveryTick: null, gathered: saved.gathered, planted: saved.planted, readyTick: saved.readyTick, plantings: saved.plantings });
        continue;
      }
      const biome = record(saved) && pair(saved.tile) && !run.nodes.some(node => frontierSameTile(node.tile, saved.tile))
        ? run.spaceClearBiome(saved.tile) : null;
      const [item, count] = biome ? Object.entries(SPACE_CLEAR_YIELD[biome])[0] : [];
      valid(biome && saved.id === `cleared-${saved.tile[0]}-${saved.tile[1]}` && saved.biome === biome
        && saved.item === item && saved.capacity === count && saved.recovery === 0 && saved.recoveryTick === null
        && whole(saved.remaining) && saved.remaining <= count && saved.gathered === count - saved.remaining
        && whole(saved.cleared) && saved.cleared <= tick
        && !run.nodes.some(node => node.cleared !== undefined && node.cleared > saved.cleared), "cleared land");
      run.nodes.push({ id: saved.id, item, tile: [...saved.tile], capacity: count, remaining: saved.remaining,
        recovery: 0, recoveryTick: null, gathered: saved.gathered, biome, cleared: saved.cleared });
    }
    valid(districtNodes.every(entry => run.nodes.some(node => node.id === entry.id)), "district deposits");
    const gatherWork = job => paced(105) + (run.nodes.find(node => node.id === job.node)?.district ? SPACE_DISTRICT_TRIP : 0);
    valid(Array.isArray(workers) && workers.length === run.workers.length, "crew");
    const shipmentsCarried = new Set();
    run.workers.forEach((worker, index) => {
      const saved = workers[index];
      valid(record(saved) && saved.name === worker.name && saved.color === worker.color
        && pair(saved.tile) && run.walkable(saved.tile) && between(saved.energy, 0, 100) && whole(saved.meals)
        && inventory(saved.cargo, FRONTIER_ITEMS) && countSlots(saved.cargo) <= FRONTIER_CAPACITY
        && (saved.cargo.Tools === 1 || saved.cargo.Tools === 0 && worn > 0) && saved.cargo.Rations <= 4
        // Saves from before ticket 3 counted wear up to 6 (the old TOOL_WEAR_USES); loading caps it at today's limit.
        && (saved.toolWear === undefined || whole(saved.toolWear) && saved.toolWear <= Math.max(6, TOOL_WEAR_USES))
        && ["east", "south", "west", "north"].includes(saved.facing), "worker or carry capacity");
      const { nextTile, job, tile, x, y } = saved;
      valid(nextTile === null || (pair(nextTile) && run.walkable(nextTile)
        && Math.abs(nextTile[0] - tile[0]) + Math.abs(nextTile[1] - tile[1]) === 1), "movement");
      const end = nextTile || tile;
      valid([x, y].every((value, axis) => between(value, Math.min(tile[axis], end[axis]) + 0.5,
        Math.max(tile[axis], end[axis]) + 0.5)), "worker position");
      if (job !== null) {
        valid(record(job), "worker job");
        const hasPile = INTO_PILE.includes(job.purpose) || (OUT_OF_PILE.includes(job.purpose) || job.purpose === "power-supply" || job.purpose === "logistics-supply" || job.purpose === "district-supply") && !job.node;
        const fabricationJob = ["fabricate", "workshop", "workshop-supply", "fabrication-input", "fabrication-store"].includes(job.purpose)
          || job.node && ["bench-input", "farm-supply"].includes(job.purpose);
        valid(fabricationJob ? ["bench", "workshop", "farm"].includes(job.station) && run[job.station]
          : job.station === undefined, "fabrication job endpoint");
        const industrial = typeof job.purpose === "string" && job.purpose.startsWith("industry");
        valid(industrial ? Object.hasOwn(INDUSTRY, job.machine) && run.industry[job.machine] : job.machine === undefined,
          "industry job endpoint");
        valid((hasPile ? Boolean(run.pile(job.pileId)?.inventory) : job.pileId === undefined)
          && (["pile", "pile-supply"].includes(job.purpose)
            ? run.extraPiles.some(pile => pile.id === job.targetPile) : job.targetPile === undefined)
          && (["camp-supply", "camp-build"].includes(job.purpose)
            ? run.campSites().some(site => site.id === job.targetSite) : job.targetSite === undefined), "stockpile job endpoints");
        if (job.stage === "build") {
          valid((job.purpose === "project" && project?.status === "building")
            || (job.purpose === "bench" && bench?.status === "building")
            || (job.purpose === "farm" && farm?.status === "building")
            || (job.purpose === "pile" && run.pile(job.targetPile).status === "building")
            || (job.purpose === "camp-build" && run.campSite(job.targetSite).status === "building")
            || (job.purpose === "industry" && run.industry[job.machine].status === "building")
            || (job.purpose === "workshop" && job.station === "workshop" && run.workshop?.status === "building")
            || (job.purpose === "power-build" && run.powerSite(job.powerSite)?.status === "building")
            || (job.purpose === "logistics-build" && run.logistics.leg?.status === "building")
            || (job.purpose === "splitter-build" && run.logistics.splitter?.status === "building")
            || (job.purpose === "waystation-build" && run.district?.status === "approved" && run.district.site.status === "building")
            || (job.purpose === "post-build" && run.market.post?.status === "building"), "building job");
        } else if (job.stage === "fabricate") {
          const recipe = FABRICATION[job.recipe];
          valid(job.purpose === "fabricate" && (recipe?.station === job.station || job.recipe === "replacement" && job.station === "workshop")
            && run[job.station]?.status === "commissioned"
            && run.fabrication.batches[job.recipe] < (job.recipe === "fittings" ? FITTINGS_BATCH_TARGET
              : job.recipe === "replacement" ? Number(run.fabrication.spareRequested) + kits : 1)
            && (job.recipe !== "replacement" || run.fabrication.spareRequested || kits > 0)
            && typeof job.started === "boolean" && between(job.work, 0, paced(run.fabricationWork(job))) && job.work < paced(run.fabricationWork(job))
            // Power is settled before jobs start, so a workshop batch can take its inputs on a tick with
            // no power allocated yet and still have zero work when saved.
            && (job.started ? (job.work > 0 || job.station === "workshop") && nextTile === null && frontierSameTile(tile, run[job.station].entrance) : job.work === 0),
            "fabrication batch");
        } else if (fabricationJob) {
          const site = run[job.station];
          const buffers = job.station === "farm" ? null : run.fabricationBuffers(job.station);
          const allowed = {
            "workshop-supply": job.station === "workshop" && site.status === "supplying" && Object.hasOwn(WORKSHOP_COST, job.item),
            "fabrication-input": site.status === "commissioned" && buffers && Object.hasOwn(buffers.input, job.item),
            "fabrication-store": site.status === "commissioned" && buffers && Object.hasOwn(buffers.output, job.item),
            "bench-input": job.station === "bench" && site.status === "commissioned" && job.item === "Wood",
            "farm-supply": job.station === "farm" && site.status === "supplying" && job.item === "Wood",
          };
          valid(allowed[job.purpose] && whole(job.count) && job.count > 0 && job.count <= 3
            && (job.node ? ["workshop-supply", "bench-input", "farm-supply"].includes(job.purpose)
              && run.nodes.some(node => node.id === job.node && node.item === job.item)
              && ["gather", "deliver"].includes(job.stage) : ["pickup", "deliver"].includes(job.stage))
            && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
            && (job.stage === "deliver" ? saved.cargo[job.item] === job.count
              : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY), "workshop haul");
        } else if (job.stage === "process") {
          const site = run.industry[job.machine];
          const recipe = INDUSTRY[job.machine];
          valid(job.purpose === "industry" && site?.status === "commissioned"
            && site.batches < industryCap(Boolean(recipe.fuel), Boolean(run.workshop), run.fabrication.spareRequested, job.machine) && typeof job.started === "boolean"
            && between(job.work, 0, paced(recipe.work)) && job.work < paced(recipe.work)
            && (job.started ? job.work > 0 && frontierSameTile(tile, site.entrance) && nextTile === null
              : job.work === 0), "industry batch");
        } else if (industrial) {
          const site = run.industry[job.machine];
          const recipe = INDUSTRY[job.machine];
          const allowed = {
            "industry-supply": site.status === "supplying" && Object.hasOwn(recipe.cost, job.item),
            "industry-input": site.status === "commissioned" && job.item === recipe.input,
            "industry-fuel": site.kind === "furnace" && site.status === "commissioned" && job.item === "Charcoal",
            "industry-store": site.status === "commissioned" && (site.kind === "furnace" && job.item === "Alloy"
              || site.kind === "kiln" && job.item === "Bricks" || site.kind === "glassworks" && job.item === "Glass" || site.kind === "salvage" && job.item === "Radio parts" || COMFORT_KINDS.includes(site.kind) && job.item === INDUSTRY[site.kind].output),
          };
          const nodeJob = Boolean(job.node);
          valid(allowed[job.purpose] && whole(job.count) && job.count > 0 && job.count <= 3
            && (nodeJob ? ["industry-supply", "industry-input"].includes(job.purpose)
              && run.nodes.some(node => node.id === job.node && node.item === job.item)
              && ["gather", "deliver"].includes(job.stage) : ["pickup", "deliver"].includes(job.stage))
            && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
            && (job.stage === "deliver" ? saved.cargo[job.item] === job.count
              : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY), "industry haul");
        } else if (FARM_JOBS.includes(job.stage)) {
          valid(job.purpose === "farm" && farm?.status === "commissioned" && between(job.work, 0, paced(120)) && job.work < paced(120)
            && (job.stage === "harvest" ? farm.crop === "ready" && !farm.food : farm.crop === "planting"
              && (job.stage === "plant" ? farm.plantedTick === null && farm.seed === 1 : farm.plantedTick !== null)), "crop job");
        } else if (job.stage === "survey") {
          valid(job.purpose === "workshop" && run.nodes.some(node => node.id === job.node && WORKSHOP_SURVEYS.includes(node.item))
            && between(job.work, 0, paced(60)) && job.work < paced(60), "survey job");
        } else if (job.stage === "craft") {
          valid(job.purpose === "bench" && bench?.status === "commissioned"
            && bench.batches < boardCap(run.fabrication.spareRequested) && typeof job.started === "boolean"
            && between(job.work, 0, paced(CRAFT_WORK)) && job.work < paced(CRAFT_WORK)
            && (job.started ? job.work > 0 && frontierSameTile(tile, bench.entrance) && nextTile === null
              : job.work === 0), "board craft");
        } else if (job.purpose === "camp-supply" || job.purpose === "pile-supply" && job.node) {
          // Camp growth: a field's bill, or a camp stockpile's bill gathered straight from a deposit.
          const site = job.purpose === "camp-supply" ? run.campSite(job.targetSite) : run.pile(job.targetPile);
          const cost = job.purpose === "camp-supply" ? run.campCost(site?.kind) ?? {} : EXTRA_COST;
          valid(site?.status === "supplying" && Object.hasOwn(cost, job.item) && whole(job.count) && job.count > 0 && job.count <= 3
            && (job.purpose === "camp-supply" || site.camp === true)
            && (job.node ? run.nodes.some(node => node.id === job.node && node.item === job.item) && ["gather", "deliver"].includes(job.stage)
              : ["pickup", "deliver"].includes(job.stage))
            && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
            && (job.stage === "deliver" ? saved.cargo[job.item] >= job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY),
          "camp haul");
        } else if (["bench-supply", "bench-input", "board-store", "farm-stock", "farm-supply", "farm-meal", "stock-meal", "pile-supply", "tool-kit"].includes(job.purpose)) {
          const allowed = {
            "bench-supply": bench?.status === "supplying" && materials.includes(job.item),
            "bench-input": bench?.status === "commissioned" && job.item === "Wood",
            "board-store": bench?.status === "commissioned" && job.item === "Boards",
            "farm-supply": farm?.status === "supplying" && job.item === "Wood",
            "farm-stock": farm?.status === "commissioned" && job.item === "Crops",
            "farm-meal": farm?.status === "commissioned" && job.item === "Crops" && job.stage === "pickup",
            "stock-meal": job.item === "Crops" && job.stage === "pickup",
            "pile-supply": materials.includes(job.item) && run.pile(job.targetPile)?.status === "supplying",
            "tool-kit": job.item === "Tool kits" && job.stage === "pickup" && job.count === 1 && saved.cargo.Tools === 0,
          };
          valid(["pickup", "deliver"].includes(job.stage) && whole(job.count) && job.count > 0 && job.count <= 3
            && job.work === 0 && (job.stage === "pickup" ? countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY
              : saved.cargo[job.item] >= job.count) && allowed[job.purpose], "haul claim");
        } else if (job.purpose === "power-supply" || job.purpose === "power-fuel") {
          const site = run.powerSite(job.powerSite);
          const cost = job.powerSite === "generator" ? GENERATOR_COST : POLE_COST;
          const nodeJob = Boolean(job.node);
          valid(site && whole(job.count) && job.count > 0 && job.count <= 3
            && (job.purpose === "power-fuel" ? job.powerSite === "generator" && site.status === "commissioned"
              && job.item === "Charcoal" && !nodeJob && ["pickup", "deliver"].includes(job.stage) && job.work === 0
              : site.status === "supplying" && Object.hasOwn(cost, job.item)
                && (nodeJob ? run.nodes.some(node => node.id === job.node && node.item === job.item)
                  && ["gather", "deliver"].includes(job.stage) && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
                  : ["pickup", "deliver"].includes(job.stage) && job.work === 0))
            && (job.stage === "deliver" ? saved.cargo[job.item] === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY),
          "power haul");
        } else if (job.stage === "replant") {
          valid(job.purpose === "replant" && pair(job.tile) && run.plantGround(job.tile)
            && between(job.work, 0, paced(TREE_PLANT_WORK)) && job.work < paced(TREE_PLANT_WORK)
            && Object.keys(job).length === 4, "tree planting job");
        } else if (job.stage === "extinguish") {
          valid(run.stakesOn() && job.purpose === "pit-fire" && pair(job.tile)
            && between(job.work, 0, paced(FIRE_OUT_WORK)) && job.work < paced(FIRE_OUT_WORK)
            && Object.keys(job).length === 4, "pit fire job");
        } else if (job.stage === "clear") {
          const biome = pair(job.tile) && !run.nodes.some(node => frontierSameTile(node.tile, job.tile))
            ? run.spaceClearBiome(job.tile) : null;
          const [item, count] = biome ? Object.entries(SPACE_CLEAR_YIELD[biome])[0] : [];
          valid(job.purpose === "clear-land" && biome && job.biome === biome && job.item === item && job.count === count
            && saved.cargo.Tools === 1 && between(job.work, 0, paced(SPACE_CLEAR_WORK)) && job.work < paced(SPACE_CLEAR_WORK)
            && Object.keys(job).length === 7, "land clearing job");
        } else if (job.purpose === "post-supply") {
          const post = run.market.post;
          valid(post?.status === "supplying" && Object.hasOwn(TRADE_POST_COST, job.item) && whole(job.count) && job.count > 0
            && job.count <= SHIPMENT_LOAD
            && (job.node ? run.nodes.some(node => node.id === job.node && node.item === job.item) && ["gather", "deliver"].includes(job.stage)
              && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
              : ["pickup", "deliver"].includes(job.stage) && job.work === 0)
            && (job.stage === "deliver" ? saved.cargo[job.item] === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY)
            && post.staged[job.item] + job.count <= TRADE_POST_COST[job.item], "trade post haul");
        } else if (job.purpose === "trade-out" || job.purpose === "trade-in") {
          const entry = run.market.shipments.find(candidate => candidate.id === job.shipment);
          valid(entry && entry.direction === (job.purpose === "trade-out" ? "out" : "in") && entry.item === job.item
            && entry.quantity === job.count && job.work === 0 && !job.node
            && (job.stage === "pickup" ? entry.status === "accepted" && countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY
              : job.stage === "deliver" && entry.status === "in-transit" && entry.carrier === saved.name && saved.cargo[job.item] === job.count)
            && !shipmentsCarried.has(job.shipment), "shipment haul");
          shipmentsCarried.add(job.shipment);
        } else if (job.purpose === "trade-return") {
          // A sale whose shipment failed on the road, carried back to a pile (M5 ticket 4).
          valid(job.stage === "deliver" && MARKET_ITEMS.includes(job.item) && whole(job.count) && job.count >= 1
            && job.count <= SHIPMENT_LOAD && job.work === 0 && !job.node && !job.shipment
            && saved.cargo[job.item] === job.count && run.pile(job.pileId)?.inventory, "trade return");
        } else if (job.purpose === "district-supply") {
          const site = run.district?.site;
          valid(run.district?.status === "staging" && Object.hasOwn(WAYSTATION_COST, job.item) && whole(job.count) && job.count > 0 && job.count <= 3
            && (job.node ? run.nodes.some(node => node.id === job.node && node.item === job.item) && ["gather", "deliver"].includes(job.stage)
              && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
              : ["pickup", "deliver"].includes(job.stage) && job.work === 0)
            && (job.stage === "deliver" ? saved.cargo[job.item] === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY)
            && site.staged[job.item] < WAYSTATION_COST[job.item], "waystation haul");
        } else if (job.purpose === "logistics-supply") {
          const leg = run.logistics.leg;
          valid(leg && leg.status === "supplying" && job.item === "Fittings" && !job.node
            && ["pickup", "deliver"].includes(job.stage) && whole(job.count) && job.count > 0 && job.count <= 3 && job.work === 0
            && (job.stage === "deliver" ? saved.cargo.Fittings === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY),
          "fuel leg haul");
        } else {
          const node = run.nodes.find(source => source.id === job.node);
          valid(node && node.item === job.item && ["gather", "deliver"].includes(job.stage)
            && whole(job.count) && job.count > 0 && job.count <= 3
            && between(job.work, 0, gatherWork(job)) && (job.stage === "gather" ? job.work < gatherWork(job)
              && countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY : job.work === 0 && saved.cargo[job.item] === job.count)
            && (job.purpose === "project" ? project?.status === "supplying" && materials.includes(job.item)
              : job.purpose === "storage" ? project?.status === "commissioned" && ["Wood", "Stone", "Clay", "Ore"].includes(job.item)
              : job.purpose === "farm-seed" ? Boolean(farm) && job.item === "Seed" && job.count === 1
                : (job.purpose === "forage" && job.stage === "gather" && job.item === "Berries")
                  || job.purpose === "wood-yield"), "gather or delivery claim");
        }
      }
      valid(["Wood", "Stone", "Clay", "Ore", "Boards", "Seed", "Charcoal", "Alloy", "Fittings", "Tool kits", "Drive assemblies"].every(item =>
        saved.cargo[item] === (job?.stage === "deliver" && job.item === item ? job.count : 0)), "unassigned material");
      Object.assign(worker, { tile, x, y, energy: saved.energy, meals: saved.meals, job, nextTile, facing: saved.facing, cargo: saved.cargo });
      if (saved.toolWear !== undefined) worker.toolWear = Math.min(saved.toolWear, TOOL_WEAR_USES);
      if (job && !run.closedTiles.size) valid(run.route(nextTile || tile, run.jobTile(worker)) !== null, "unreachable job");
    });
    // Every shipment on the road is in a carrier's hands, in the deliver stage.
    valid(run.market.shipments.every(entry => entry.status !== "in-transit" || run.workers.some(worker => worker.name === entry.carrier
      && worker.job?.shipment === entry.id && worker.job.stage === "deliver")), "shipment carrier");
    valid(run.nodes.every(node => run.nodeClaims(node) <= node.remaining), "resource overclaimed");
    if (project) {
      valid(materials.every(item => run.projectClaims(item) + project.staged[item] <= STOCKPILE_COST[item])
        && run.workers.filter(worker => worker.job?.stage === "build" && worker.job.purpose === "project").length
          === (project.status === "building" ? 1 : 0), "project overclaimed");
    }
    run.storage = storage;
    for (const pile of run.piles()) {
      if (pile.inventory) valid(run.stockpileFree(pile.id) >= 0
        && FRONTIER_ITEMS.every(item => run.freeStock(item, pile.id) >= run.powerPickupClaims(pile.id, item)), "storage overclaimed");
    }
    if (run.logistics.leg) {
      const leg = run.logistics.leg;
      const claimed = run.logisticsClaims();
      valid(leg.staged.Fittings + claimed <= LEG_COST.Fittings
        && run.freeStock("Fittings") >= run.workers.reduce((sum, { job }) => sum + (job?.purpose === "logistics-supply" && job.stage === "pickup" ? job.count : 0), 0)
        && run.workers.filter(({ job }) => job?.purpose === "logistics-build").length === (leg.status === "building" ? 1 : 0),
      "fuel leg overclaimed");
    }
    for (const pile of run.extraPiles) {
      valid(materials.every(item => run.stagingClaims(pile, item) + pile.staged[item] <= EXTRA_COST[item])
        && run.workers.filter(({ job }) => job?.purpose === "pile" && job.targetPile === pile.id).length
          === (pile.status === "building" ? 1 : 0), "extra stockpile construction overclaimed");
    }
    const operator = run.benchOperator();
    const boardOperator = operator?.job.stage === "craft" ? operator : null;
    if (bench) {
      valid(materials.every(item => run.claimed("bench-supply", item) + bench.staged[item] <= BENCH_COST[item])
        && run.workers.filter(worker => worker.job?.stage === "build" && worker.job.purpose === "bench").length
          === (bench.status === "building" ? 1 : 0), "workbench construction overclaimed");
      valid(run.workers.filter(({ job }) => job?.stage === "craft" || job?.stage === "fabricate" && job.station === "bench").length <= 1
        && (!boardOperator || boardOperator.job.started || bench.input >= WOOD_PER_BATCH)
        && bench.input + run.claimed("bench-input") + countSlots(run.fabrication.input)
          + run.fabricationClaims("bench", "fabrication-input") <= BENCH_INPUT
        && bench.output + (boardOperator ? BOARDS_PER_BATCH : 0) + countSlots(run.fabrication.output)
          + (operator?.job.stage === "fabricate" ? FABRICATION[operator.job.recipe].count : 0) <= BENCH_OUTPUT
        && bench.output >= run.claimed("board-store", "Boards", "pickup"), "workbench capacity overclaimed");
    }
    if (run.workshop) {
      const site = run.workshop;
      const active = run.fabricationOperator("workshop")?.job;
      valid(Object.entries(WORKSHOP_COST).every(([item, count]) => site.staged[item]
        + run.fabricationClaims("workshop", "workshop-supply", item) <= count)
        && run.workers.filter(({ job }) => job?.stage === "build" && job.station === "workshop").length
          === (site.status === "building" ? 1 : 0)
        && run.workers.filter(({ job }) => job?.stage === "fabricate" && job.station === "workshop").length <= 1,
      "workshop overclaimed");
      valid(countSlots(site.input) + run.fabricationClaims("workshop", "fabrication-input") <= WORKSHOP_INPUT
        && countSlots(site.output) + (active ? FABRICATION[active.recipe].count : 0) <= WORKSHOP_OUTPUT,
      "workshop capacity");
      for (const station of ["bench", "workshop"]) {
        const buffers = run.fabricationBuffers(station);
        const job = run.fabricationOperator(station)?.job;
        valid(Object.entries(buffers.output).every(([item, count]) =>
          run.fabricationClaims(station, "fabrication-store", item, "pickup") <= count)
          && (job?.stage !== "fabricate" || job.started
            || Object.entries(FABRICATION[job.recipe].inputs).every(([item, count]) => buffers.input[item] >= count)),
        "fabrication materials overclaimed");
      }
    }
    if (farm) {
      const cropWorkers = run.workers.filter(worker => FARM_JOBS.includes(worker.job?.stage));
      valid(run.claimed("farm-supply", "Wood") + farm.staged.Wood <= FARM_COST.Wood
        && run.workers.filter(worker => worker.job?.stage === "build" && worker.job.purpose === "farm").length
        === (farm.status === "building" ? 1 : 0)
        && cropWorkers.length <= 1 && (farm.crop !== "planting" || farm.plantedTick !== null || cropWorkers.length === 1)
        && run.farmFoodFree() >= 0 && run.claimed("farm-seed") <= 1, "farm overclaimed");
    }
    for (const [kind, site] of Object.entries(run.industry)) {
      if (!site) continue;
      const recipe = INDUSTRY[kind];
      const operators = run.workers.filter(({ job }) => job?.machine === kind && job.stage === "process");
      const active = operators[0]?.job;
      valid(operators.length <= 1 && (!active || active.started || site.input >= 3 && site.fuel >= recipe.fuel)
        && site.output + (active ? 2 : 0) <= INDUSTRY_OUTPUT
        && site.input + run.industryClaims(kind, "industry-input", recipe.input) <= INDUSTRY_INPUT
        && site.fuel + run.industryClaims(kind, "industry-fuel", "Charcoal") <= (recipe.fuel ? FURNACE_FUEL : 0)
        && site.output >= (kind === "charcoal" ? run.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup")
          + run.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "pickup" ? job.count : 0), 0)
          : run.industryClaims(kind, "industry-store", recipe.output, "pickup")), "industry overclaimed");
      valid(Object.entries(recipe.cost).every(([item, cost]) => site.staged[item] + run.industryClaims(kind, "industry-supply", item) <= cost)
        && run.workers.filter(({ job }) => job?.machine === kind && job.stage === "build").length
          === (site.status === "building" ? 1 : 0), "industry construction overclaimed");
    }
    if (run.power.generator) {
      const generator = run.power.generator;
      valid(Object.entries(GENERATOR_COST).every(([item, count]) => generator.staged[item] + run.powerClaims("generator", item) <= count)
        && run.workers.filter(({ job }) => job?.purpose === "power-build" && job.powerSite === "generator").length
          === (generator.status === "building" ? 1 : 0)
        && generator.fuel + run.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "deliver" ? job.count : 0), 0)
          <= GENERATOR_FUEL, "generator overclaimed");
      for (const pole of run.power.poles) {
        valid(Object.entries(POLE_COST).every(([item, count]) => pole.staged[item] + run.powerClaims(pole.id, item) <= count)
          && run.workers.filter(({ job }) => job?.purpose === "power-build" && job.powerSite === pole.id).length
            === (pole.status === "building" ? 1 : 0), "camp stake overclaimed");
      }
    }
    valid(record(surveys) && Object.entries(surveys).every(([id, observed]) => whole(observed) && observed <= tick
      && run.nodes.some(node => node.id === id && WORKSHOP_SURVEYS.includes(node.item))), "workshop surveys");
    const surveyTargets = run.workers.filter(worker => worker.job?.stage === "survey").map(worker => worker.job.node);
    valid((!surveyTargets.length || farm) && new Set(surveyTargets).size === surveyTargets.length
      && surveyTargets.every(id => !Object.hasOwn(surveys, id)), "survey claims");
    valid(inventory(harvested, FRONTIER_ITEMS) && whole(rationMeals) && whole(berryMeals) && whole(cropMeals)
      && (save.departedMeals === undefined || run.stakesOn() && whole(save.departedMeals) && save.departedMeals > 0)
      && run.workers.reduce((sum, worker) => sum + worker.meals, 0) + (save.departedMeals ?? 0) === rationMeals + berryMeals + cropMeals
      && run.workers.reduce((sum, worker) => sum + worker.cargo.Rations, 0) + rationMeals === 16, "meal accounting");
    const { charcoal, furnace, kiln, glassworks, salvage } = run.industry;
    const batchesUsed = kind => (run.industry[kind]?.batches ?? 0)
      + Number(run.industryOperator(kind)?.job.started ?? false)
      + Number(kind === "charcoal" && run.industry.charcoal?.autoFed === true);
    for (const item of ["Wood", "Stone", "Clay", "Ore", "Berries", "Seed", "Sand", "Scrap", "Reeds"]) {
      const physical = run.workers.reduce((sum, worker) => sum + worker.cargo[item], 0)
        + (project?.staged[item] || 0) + (bench?.staged[item] || 0) + (farm?.staged[item] || 0) + run.stored(item) + run.extraPiles.reduce((sum, pile) => sum + (pile.staged[item] || 0), 0)
        + Object.values(run.industry).reduce((sum, site) => sum + (site?.staged[item] ?? 0), 0) + (run.workshop?.staged[item] ?? 0) + run.powerStaged(item)
        + (run.district?.site.staged[item] ?? 0) + run.marketHeld(item) + (run.market.post?.staged[item] ?? 0)
        + run.campSites().reduce((sum, site) => sum + (site.staged[item] || 0), 0)
        + (item === "Wood" ? (charcoal?.input ?? 0) + (batchesUsed("charcoal") + (save.stakes?.more?.fire?.lost ?? 0)) * 3 : 0)
        + (item === "Ore" ? (furnace?.input ?? 0) + batchesUsed("furnace") * 3 : 0)
        + (item === "Clay" ? (kiln?.input ?? 0) + batchesUsed("kiln") * 3 : 0)
        + (item === "Sand" ? (glassworks?.input ?? 0) + batchesUsed("glassworks") * 3 : 0)
        + (item === "Scrap" ? (salvage?.input ?? 0) + batchesUsed("salvage") * 3 : 0)
        + (item === "Reeds" ? (run.industry.loom?.input ?? 0) + batchesUsed("loom") * 3 : 0)
        + (item === "Wood" ? (run.industry.joinery?.input ?? 0) + batchesUsed("joinery") * 3 + (run.industry.press?.input ?? 0) + batchesUsed("press") * 3 : 0)
        + (item === "Berries" ? berryMeals : 0)
        + (item === "Seed" && farm ? farm.seed + Number(farm.plantedTick !== null) : 0)
        + (item === "Wood" && bench ? bench.input + bench.batches * WOOD_PER_BATCH
          + (boardOperator?.job.started ? WOOD_PER_BATCH : 0) : 0);
      valid(harvested[item] === physical && harvested[item] === run.nodes.reduce((sum, node) =>
        sum + (node.item === item ? node.gathered : 0), 0), "material accounting for " + item);
    }
    const inCargo = item => run.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
    valid(!harvested.Charcoal && !run.stored("Charcoal")
      && (charcoal?.batches ?? 0) * 2 === (charcoal?.output ?? 0) + (furnace?.fuel ?? 0) + inCargo("Charcoal") + batchesUsed("furnace")
        + (run.power.generator?.fuel ?? 0) + run.power.burned + run.legCharcoal() + (run.stakesOn() ? save.stakes?.burned ?? 0 : 0),
      "charcoal accounting");
    // Bricks: every brick fired is in the kiln's output, a stockpile, a cart, or staged for a cabin.
    valid(!harvested.Bricks && (kiln?.batches ?? 0) * 2 === (kiln?.output ?? 0) + run.stored("Bricks") + inCargo("Bricks")
      + run.campSites().reduce((sum, site) => sum + (site.staged.Bricks ?? 0), 0), "brick accounting");
    // Glass: every pane fired is in the glassworks' output, a stockpile, a cart, or staged for a cabin's windows.
    valid(!harvested.Glass && (glassworks?.batches ?? 0) * 2 === (glassworks?.output ?? 0) + run.stored("Glass") + inCargo("Glass")
      + run.campSites().reduce((sum, site) => sum + (site.staged.Glass ?? 0), 0) + run.comforts.lamps * LAMP_GLASS, "glass accounting");
    // Radio parts: every part made is in the bench's output, a stockpile or a cart (nothing spends them yet).
    valid(!harvested["Radio parts"] && (salvage?.batches ?? 0) * 2 === (salvage?.output ?? 0) + run.stored("Radio parts") + inCargo("Radio parts"),
      "radio parts accounting");
    // Comforts: every good made is in its station's output, a stockpile, a cart, or used (furnished, issued, burned).
    const made = kind => (run.industry[kind]?.batches ?? 0) * 2;
    const held = kind => (run.industry[kind]?.output ?? 0) + run.stored(INDUSTRY[kind].output) + inCargo(INDUSTRY[kind].output);
    valid(["Furniture", "Clothing", "Lamp oil", "Reeds"].every(item => !harvested[item] || item === "Reeds")
      && made("joinery") === held("joinery") + run.comforts.furnished
      && made("loom") === held("loom") + run.comforts.issued
      && made("press") === held("press") + run.comforts.burned, "comforts accounting");
    const fabricatedInputs = item => Object.entries(FABRICATION).reduce((sum, [key, recipe]) => {
      const started = run.workers.filter(({ job }) => job?.stage === "fabricate" && job.recipe === key && job.started).length;
      return sum + (recipe.inputs[item] ?? 0) * (run.fabrication.batches[key] + started);
    }, 0);
    const kitStock = run.stored("Tool kits") + inCargo("Tool kits") + run.fabrication.output["Tool kits"]
      + (run.workshop?.output["Tool kits"] ?? 0) + run.marketHeld("Tool kits");
    const driveStock = run.stored("Drive assemblies") + inCargo("Drive assemblies") + (run.workshop?.output["Drive assemblies"] ?? 0);
    valid(!harvested.Alloy && (furnace?.batches ?? 0) * 2 === (furnace?.output ?? 0) + run.stored("Alloy") + inCargo("Alloy")
      + run.fabrication.input.Alloy + (run.workshop?.input.Alloy ?? 0) + fabricatedInputs("Alloy") + run.powerStaged("Alloy")
      + run.marketHeld("Alloy"), "alloy accounting");
    valid(!harvested.Fittings && run.fabrication.batches.fittings * FABRICATION.fittings.count === run.stored("Fittings")
      + inCargo("Fittings") + run.fabrication.output.Fittings + (run.workshop?.staged.Fittings ?? 0)
      + (run.workshop?.input.Fittings ?? 0) + fabricatedInputs("Fittings")
      + (run.logistics.leg?.staged.Fittings ?? 0), "fittings accounting");
    valid(!harvested["Tool kits"] && !harvested["Drive assemblies"]
      && kitStock === run.fabrication.batches.replacement - (run.fabrication.kitsUsed ?? 0) && driveStock === run.fabrication.batches.drive,
      "fabricated goods accounting");
    valid(run.workers.filter(worker => !worker.cargo.Tools).length === (run.fabrication.toolsWorn ?? 0) - (run.fabrication.kitsUsed ?? 0) - (run.fabrication.toolsPatched ?? 0),
      "tool accounting");
    const boards = run.stored("Boards") + (bench?.output || 0) + run.workers.reduce((sum, worker) => sum + worker.cargo.Boards, 0);
    valid(!harvested.Boards && boards + run.fabrication.input.Boards + (run.workshop?.staged.Boards ?? 0) + (run.workshop?.input.Boards ?? 0)
      + fabricatedInputs("Boards") + run.powerStaged("Boards") + run.marketHeld("Boards") + run.upkeep.boards === (bench?.batches ?? 0) * BOARDS_PER_BATCH, "board accounting");
    const crops = run.stored("Crops") + (farm?.food || 0) + cropMeals
      + run.workers.reduce((sum, worker) => sum + worker.cargo.Crops, 0);
    valid(!harvested.Crops && crops + (run.stakesOn() ? save.stakes?.more?.blight?.lost ?? 0 : 0) === run.cropsGrown(), "crop accounting");
    valid(!harvested.Tools && !harvested.Rations && Array.isArray(messages) && messages.length <= 35
      && messages.every(entry => record(entry) && typeof entry.from === "string" && typeof entry.message === "string"), "radio");
    valid(Array.isArray(events) && whole(sequence) && sequence > 0
      && events.length === Math.min(64, sequence - 1) && events.every((event, index) => record(event)
        && event.id === sequence - events.length + index && whole(event.tick)
        && event.tick <= tick && event.tick >= (events[index - 1]?.tick ?? 0)
        && ["proposed", "gathered", "depleted", "staged", "stored", "commissioned", "meal",
          "bench-proposed", "bench-pickup", "bench-staged", "bench-fed", "bench-commissioned",
          "boards-crafted", "boards-stored", "farm-proposed", "farm-pickup", "farm-staged", "seed-staged",
          "farm-commissioned", "farm-planted", "farm-watered", "farm-harvested", "crops-stored", "surveyed", "pile-proposed", "pile-staged", "pile-haul-released",
          "industry-proposed", "industry-pickup", "industry-delivered", "industry-commissioned", "industry-processed", "operator-released", "workshop-proposed", "workshop-commissioned", "fabricated", "fabrication-pickup", "fabrication-delivered", "stock-haul-rerouted",
          "power-proposed", "power-delivered", "power-refueled", "power-commissioned",
          "logistics-proposed", "logistics-delivered", "logistics-commissioned",
          "splitter-commissioned", "splitter-diverted",
          "wood-proposed", "wood-delivered", "wood-commissioned", "tools-worn", "tool-kit-fitted", "tools-patched", "land-cleared", "district-proposed", "district-staged", "district-ready",
          "district-approved", "district-declined", "district-opened",
          "order-placed", "order-filled", "order-cancelled", "order-expired", "post-proposed", "post-delivered", "post-commissioned",
          "shipment-picked", "shipment-settled", "shipment-failed", "caravan-arrived", "caravan-left", "field-proposed", "field-commissioned", "shelter-proposed", "shelter-commissioned", "settler-arrived", "settler-left", "cabin-proposed", "cabin-commissioned", "contract-offered", "contract-accepted", "contract-declined", "contract-lapsed", "contract-failed", "contract-filled", "contract-delivering", "cold-night", "dust-storm", "pit-fire", "pit-fire-out", "blight",
          "seeds-kept", "tree-planted", "stand-grown"].includes(event.type)
        && (event.worker === null && (event.type === "splitter-diverted" || event.type.startsWith("order-") || event.type.startsWith("caravan-") || event.type.startsWith("contract-")
          || event.type === "shipment-failed" || event.type === "stand-grown" || ["cold-night", "dust-storm", "pit-fire", "blight"].includes(event.type))
          || FRONTIER_NAMES.some(([name]) => name === event.worker))), "event history");
    if (save.schemaVersion >= 7) {
      const state = save.continuity;
      const clock = value => whole(value) && value <= tick;
      const optionalTick = value => value === null || clock(value);
      const snapshot = value => record(value) && ["carried", "reachableFood", "berries", "pending", "free", "blockedFor"]
        .every(key => whole(value[key])) && Number.isSafeInteger(value.margin) && (value.harvestTick === null || whole(value.harvestTick));
      const choices = value => Array.isArray(value) && value.length >= 4 && value.every(choice =>
        record(choice) && typeof choice.action === "string" && typeof choice.reason === "string" && typeof choice.feasible === "boolean");
      const goal = value => record(value) && whole(value.id) && value.id > 0 && value.id < state.nextId
        && ["food", "logistics", "workshop", "wood-yield", "pressure", "space", "district", "ambition", "camp", "trade", "replant", "spirits"].includes(value.kind) && clock(value.startedTick)
        && (value.kind === "camp" ? typeof value.site === "string" && /^(field|stockpile|shelter|cabin)-\d+$/.test(value.site) : value.site === undefined)
        // Trade goals (M5 ticket 3): building the post, or the orders placed with one caravan visit.
        && (value.kind === "trade" ? ["post", "orders"].includes(value.stage) && Array.isArray(value.orders)
          && value.orders.length <= MARKET_ITEMS.length * 2 && value.orders.every(id => whole(id) && id > 0 && id < run.market.nextOrder)
          && (value.stage === "orders" || !value.orders.length)
          : value.stage === undefined && value.orders === undefined)
        && (value.targetPile === null || value.kind === "logistics" && run.extraPiles.some(pile =>
          pile.id === value.targetPile && pile.proposedTick >= value.startedTick))
        && (value.kind === "workshop" || whole(value.delivered) && snapshot(value.evidence) && choices(value.choices))
        // Optional since pitch step 4: older saves have neither.
        && (value.why === undefined || typeof value.why === "string" && value.why.length <= 600)
        && (value.basis === undefined || typeof value.basis === "string" && value.basis.length <= 1200
          && GROWTH_GOALS.includes(value.kind))
        // Optional since operator voice ticket 1: the operator's answer, or the crew's own pick (a pin also answers trade and replant goals).
        && (value.answer === undefined || typeof value.answer === "string" && value.answer.length <= 300
          && ANSWER_KINDS.includes(value.kind));
      valid(record(state) && optionalTick(state.startedTick) && optionalTick(state.lastCheck) && optionalTick(state.blockedSince)
        && whole(state.foodCooldown) && state.foodCooldown <= tick + EXPANSION_WAIT
        && whole(state.storageCooldown) && state.storageCooldown <= tick + CONTINUITY_COOLDOWN
        && whole(state.nextId) && state.nextId > 0 && typeof state.threshold === "string"
        && (state.dirty === null || typeof state.dirty === "string")
        && Array.isArray(state.history) && state.history.length <= CONTINUITY_HISTORY
        && (state.growthLevel === undefined || [0, 1, 2].includes(state.growthLevel) && (!state.growthLevel || state.startedTick !== null))
        && (state.pressureCooldown === undefined || whole(state.pressureCooldown))
        && (state.campCooldown === undefined || whole(state.campCooldown))
        && (state.replantCooldown === undefined || whole(state.replantCooldown))
        && (state.spiritsCooldown === undefined || whole(state.spiritsCooldown) && run.stakesOn())
        && (state.tradeVisit === undefined || whole(state.tradeVisit) && state.tradeVisit <= run.market.caravan.visits),
        "continuous colony");
      valid(state.history.every((entry, index) => goal(entry) && clock(entry.finishedTick)
        && entry.finishedTick >= entry.startedTick && entry.id > (state.history[index - 1]?.id ?? 0)
        && typeof entry.outcome === "string")
        && (state.active === null || goal(state.active) && state.active.kind !== "workshop"
          && state.active.id > (state.history.at(-1)?.id ?? 0)), "continuous goal history");
      valid(state.startedTick === null ? state.lastCheck === null && state.decision === null && state.active === null && !state.history.length
        : run.stored("Drive assemblies") > 0 && clock(state.lastCheck) && state.startedTick <= state.lastCheck
          && record(state.decision) && state.decision.tick === state.lastCheck
          && ["food", "clear", "expand", "wait", "wood-yield", "pressure", "space", "district", "ambition", "camp", "trade", "replant", "spirits"].includes(state.decision.chosen)
          && typeof state.decision.trigger === "string" && typeof state.decision.why === "string"
          && snapshot(state.decision.evidence) && choices(state.decision.choices), "continuous goal decision");
      valid(state.questions === undefined || run.validQuestions(state.questions, state, tick), "crew questions");
      run.continuity = state;
    }
    // Tree seeds (frontier/forestry.js); older saves have none. Every seed a felled stand left is
    // still kept, going into the ground, or planted.
    const forestry = save.forestry ?? frontierForestry();
    const groves = run.groves();
    const planting = run.workers.filter(worker => worker.job?.stage === "replant");
    valid(record(forestry) && Object.keys(forestry).length === 2 && whole(forestry.seeds) && whole(forestry.dropped)
      && forestry.dropped === forestry.seeds + planting.length + groves.reduce((sum, node) => sum + node.plantings, 0)
      && groves.length <= GROVE_CAP
      && new Set(planting.map(worker => frontierKey(worker.job.tile))).size === planting.length, "tree seeds");
    run.forestry = { seeds: forestry.seeds, dropped: forestry.dropped };
    // Stakes ticket 2: one morale record per worker, in crew order, only with stakes on.
    if (run.stakesOn()) {
      // A break is set with the day length when it starts, and the pace can change mid-break, so
      // bound it by the longest day setPace allows (3), not the current one.
      const breakTicks = Math.round(Math.max(SPIRITS_BREAK_DAYS, LEAVE_DAY_OFF) * 151 * 3 * 60);
      // miserableSince and warnedAt (ticket 3) are the clocks of a settler thinking of leaving.
      // Saves from ticket 2 have three fields; the two clocks start empty for them.
      if (Array.isArray(save.morale)) save.morale = save.morale.map(entry => record(entry) && Object.keys(entry).length === 3
        ? { ...entry, miserableSince: null, warnedAt: null } : entry);
      valid(Array.isArray(save.morale) && save.morale.length === run.workers.length && save.morale.every((entry, index) => record(entry)
        && Object.keys(entry).length === 5 && between(entry.score, 0, 100) && whole(entry.stretch) && entry.stretch <= tick
        && (entry.breakUntil === null || whole(entry.breakUntil) && entry.breakUntil <= tick + breakTicks)
        && (entry.miserableSince === null || whole(entry.miserableSince) && entry.miserableSince <= tick)
        && (entry.warnedAt === null || whole(entry.warnedAt) && entry.warnedAt <= tick && entry.miserableSince !== null
          && entry.warnedAt >= entry.miserableSince && run.shelterOf(run.workers[index]) >= 0)), "morale");
      run.morale = save.morale.map(({ score, stretch, breakUntil, miserableSince, warnedAt }) => ({ score, stretch, breakUntil, miserableSince, warnedAt }));
      // Ticket 4: the last event day handled, the cold night forecast or under way, and the charcoal the huts have burned (part of the charcoal accounting). Older stakes saves have none.
      const stakes = save.stakes ?? { handled: 0, current: null, burned: 0 };
      const longestDay = 151 * 3 * 60;
      // Ticket 5: the storm, the pit fire and the blight (`more`, made on first use; older stakes saves have none).
      const more = stakes.more;
      const idle = (entry, keys, ok) => record(entry) && Object.keys(entry).length === keys && whole(entry.handled) && (entry.current === null || record(entry.current) && ok(entry.current));
      const moreOk = more === undefined || record(more) && Object.keys(more).length === 3
        && idle(more.storm, 2, current => Object.keys(current).length === 3 && current.day === more.storm.handled && whole(current.start) && whole(current.end)
          && current.end > current.start && current.end - current.start <= longestDay && current.start - tick <= longestDay / 2 && current.end > tick)
        && idle(more.fire, 3, current => Object.keys(current).length === 2 && current.day === more.fire.handled && whole(current.start) && current.start <= tick
          && run.industry.charcoal?.status === "commissioned" && !run.industryOperator("charcoal") && run.industry.charcoal.autoFed !== true)
        && whole(more.fire.lost) && more.fire.lost >= (more.fire.current ? 1 : 0)
        && idle(more.blight, 3, current => Object.keys(current).length === 1 && current.harvest === more.blight.handled
          && ["growing", "ready"].includes(run.farm?.crop) && run.farm.harvests + 1 === current.harvest && run.eventDays("blight", current.harvest).includes(current.harvest))
        && whole(more.blight.lost);
      const putOut = run.workers.filter(worker => worker.job?.stage === "extinguish");
      valid(moreOk && putOut.length <= (more?.fire.current ? 1 : 0)
        && putOut.every(worker => frontierSameTile(worker.job.tile, run.industry.charcoal.entrance)), "stakes events");
      valid(record(stakes) && Object.keys(stakes).length === 3 + Number(more !== undefined) && whole(stakes.handled) && whole(stakes.burned) && (stakes.current === null || record(stakes.current)
        && Object.keys(stakes.current).length === 5 && stakes.current.day === stakes.handled && whole(stakes.current.start) && whole(stakes.current.end)
        && stakes.current.start - tick <= longestDay / 2 && stakes.current.end > stakes.current.start && stakes.current.end - stakes.current.start <= longestDay
        && stakes.current.end > tick - longestDay && whole(stakes.current.need) && stakes.current.need >= 1 && stakes.current.need <= run.workers.length + 8
        && (stakes.current.warm === null ? tick < stakes.current.start : typeof stakes.current.warm === "boolean" && tick >= stakes.current.start)), "stakes events");
      run.stakes = stakes.current === null ? { handled: stakes.handled, current: null, burned: stakes.burned }
        : { handled: stakes.handled, current: { day: stakes.current.day, start: stakes.current.start, end: stakes.current.end, need: stakes.current.need, warm: stakes.current.warm }, burned: stakes.burned };
      if (more !== undefined) run.stakes.more = {
        storm: { handled: more.storm.handled, current: more.storm.current && { day: more.storm.current.day, start: more.storm.current.start, end: more.storm.current.end } },
        fire: { handled: more.fire.handled, current: more.fire.current && { day: more.fire.current.day, start: more.fire.current.start }, lost: more.fire.lost },
        blight: { handled: more.blight.handled, current: more.blight.current && { harvest: more.blight.current.harvest }, lost: more.blight.lost } };
    } else valid(save.morale === undefined && save.stakes === undefined, "morale");
    Object.assign(run, { tick, storage, messages, events, sequence, harvested, rationMeals, berryMeals, cropMeals, surveys });
    if (save.departedMeals) run.departedMeals = save.departedMeals;
    // P1 ticket 3: operator blueprints. Older saves have none.
    if (save.blueprints !== undefined) {
      valid(run.validBlueprints(save.blueprints, tick), "blueprints");
      run.blueprintNext = save.blueprints.next;
      run.blueprints = save.blueprints.list.map(entry => ({ ...entry, tile: [...entry.tile] }));
    }
    // P1 ticket 4: held crew proposals. Older saves have none.
    if (save.buildVetoes !== undefined) {
      valid(run.validVetoes(save.buildVetoes, tick), "build vetoes");
      run.buildVetoes = { ...save.buildVetoes };
    }
    return run;
  }
});
