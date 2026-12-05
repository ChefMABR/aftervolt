"use strict";

// Save loading, part 2: stockpile, workbench, farm, extra stockpiles, stations, workshop, power and fuel line.
// Each function takes the shared `ctx` built by saveContext (frontier/save.js) and runs in order from fromSave.

// Stockpile, workbench and farm.
function saveBasics(ctx) {
  const { PACE_FASTEST, bench, boardCap, farm, inventory, paced, project, run, save, storage, tick, valid,
    validateSite, whole } = ctx;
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
      && whole(farm.seed) && farm.seed <= 1 && whole(farm.food) && farm.food <= FARM_YIELD + FIELD_CAP * (FIELD_YIELD + (run.processOn() ? IRRIGATED_YIELD : 0))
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
}

// Extra stockpiles and the storage planner.
function saveExtraPiles(ctx) {
  const { bench, farm, inventory, pair, project, record, run, save, tick, valid, validateSite, whole } = ctx;
  if (save.schemaVersion >= 4) {
    const { extraPiles, pressureSince, lastExpansionCheck } = save;
    valid(Array.isArray(extraPiles) && extraPiles.length <= run.map.sites.expansion.length + CAMP_PILE_EXTRA
      && Number.isInteger(lastExpansionCheck) && lastExpansionCheck >= -60 && lastExpansionCheck <= tick
      && (pressureSince === null || whole(pressureSince) && pressureSince <= lastExpansionCheck), "storage planner");
    Object.assign(run, { pressureSince, lastExpansionCheck });
    for (const [index, pile] of extraPiles.entries()) {
      // An operator's pile stands where it was ordered; a crew pile on a slot, or on open land near camp once the slots were covered.
      // Near the campfire, or near a finished pile, home or station (the same anchors as campAnchors in growth.js).
      const finished = list => (Array.isArray(list) ? list : []).filter(site => site?.status === "commissioned" && site !== pile).map(site => site.tile);
      const anchors = [run.map.camp, ...finished(extraPiles), ...finished(save.shelters), ...finished(save.bunkhouses), ...finished(Object.values(save.industry ?? {}))].filter(pair);
      const nearCamp = pair(pile?.tile) && anchors.some(from => Math.max(Math.abs(pile.tile[0] - from[0]), Math.abs(pile.tile[1] - from[1])) <= SHELTER_RADIUS);
      const onSlot = pair(pile?.tile) && run.map.sites.expansion.some(tile => frontierSameTile(tile, pile.tile));
      validateSite(pile, pile?.operator === true && pair(pile.tile) || !onSlot && nearCamp ? [pile.tile] : run.map.sites.expansion, EXTRA_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "extra stockpile site");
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
}

// Pit, furnace and the other roaming stations.
function saveIndustry(ctx) {
  const { bench, farm, industryCap, project, record, run, save, valid, validateSite, whole } = ctx;
  if (save.schemaVersion >= 5) {
    const { industry } = save;
    valid(record(industry) && Object.keys(industry).length === Object.keys(INDUSTRY).length, "industry");
    for (const [kind, recipe] of Object.entries(INDUSTRY)) {
      const site = industry[kind];
      if (site === null) continue;
      // The kiln and glassworks have no fixed map site: they stand on open land near camp (frontier/bricks.js, glass.js).
      const roaming = ROAMING_INDUSTRY.includes(kind);
      valid(record(site) && site.kind === kind && (kind === "kiln" ? run.brickOn() : kind === "glassworks" ? run.glassOn() : kind === "salvage" ? run.salvageOn() : COMFORT_KINDS.includes(kind) ? run.comfortsOn() : KITCHEN_KINDS.includes(kind) ? run.kitchenOn() : kind === "lab" ? validLab(run, site) : kind === "mast" ? validMast(run, site, save) : kind === "scout" ? validScout(run, site, save) : kind === "pump" || kind === "tank" ? validWaterSite(run, site, save) : kind === "retort" || kind === "tar" ? validRetortSite(run, site, save) : kind === "ash" || kind === "leach" ? validLeachingSite(run, site, save) : kind === "wash" ? validWashSite(run, site, save) : kind === "cell" || kind === "bank" ? validCellSite(run, site, save) : kind === "relay" ? validRelaySite(run, site, save) : kind === "rack" ? validRackSite(run, site, save) : kind === "transmitter" ? validTransmitterSite(run, site, save) : run.map.sites[kind])
        && project?.status === "commissioned" && bench?.status === "commissioned", "industry site");
      validateSite(site, roaming ? [site.tile] : run.map.sites[kind], recipe.cost, 2, 2, recipe.label);
      const [x, y] = site.tile;
      const footprint = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
      const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry)].filter(Boolean).map(s => s.entrance);
      valid(footprint.every(tile => run.walkable(tile) && !frontierSameTile(tile, run.map.camp)
        && !ports.some(port => frontierSameTile(port, tile)) && !run.nodes.some(node => frontierSameTile(node.tile, tile))),
      "industry footprint");
      valid(whole(site.input) && site.input <= INDUSTRY_INPUT && whole(site.output) && site.output <= industryOutputCap(kind)
        && whole(site.fuel) && site.fuel <= (recipe.fuel ? FURNACE_FUEL : 0)
        && whole(site.batches) && site.batches <= industryCap(Boolean(recipe.fuel), Boolean(save.workshop), save.fabrication?.spareRequested === true, kind)
        && (site.status === "commissioned" || !(site.input || site.output || site.fuel || site.batches))
        && (kind !== "furnace" || run.industry.charcoal?.status === "commissioned"), "industry buffers");
      // The kitchen's pot holds one food at a time and counts the pots put on by kind (frontier/kitchen.js); the jetty
      // never takes a batch and stands only beside a cooking kitchen (or by the operator's order).
      valid(kind === "kitchen" ? KITCHEN_POT_ITEMS.includes(site.pot) && record(site.cooked)
        && Object.keys(site.cooked).length === 2 && KITCHEN_POT_ITEMS.every(item => whole(site.cooked[item]))
        && site.cooked.Crops + site.cooked.Fish - site.batches >= 0 && site.cooked.Crops + site.cooked.Fish - site.batches <= 1
        : site.pot === undefined && site.cooked === undefined, "kitchen pot");
      // M6 Research ticket 3: a research run's loom weaves clothing or paper and counts batches by weave (the tar tank's
      // dips are checked with it, validRetortSite).
      valid(kind === "tar" || run.validLoomWeave(site), "loom weave");
      valid(kind !== "jetty" || site.batches === 0 && site.input === 0 && site.output === 0
        && (run.buildOrdered(site) || run.industry.kitchen?.status === "commissioned"), "fishing jetty");
      run.industry[kind] = site;
      run.cache.clear();
      valid(ports.every(port => run.route(port, site.entrance) !== null), "industry entrance");
    }
  }
}

// Fabrication data and the workshop.
function saveWorkshop(ctx) {
  const { bench, farm, inventory, kits, project, record, run, save, valid, validateSite, whole, worn } = ctx;
  if (save.schemaVersion >= 6) {
    const { workshop, fabrication } = save;
    valid(record(fabrication) && inventory(fabrication.input, ["Alloy", "Boards"])
      && inventory(fabrication.output, ["Fittings", "Tool kits"])
      && inventory(fabrication.batches, Object.keys(FABRICATION)) && typeof fabrication.spareRequested === "boolean"
      && fabrication.batches.fittings <= run.fittingsCap(fabrication.batches) && fabrication.batches.drive <= 1
      && (run.researchOn() || !fabrication.batches.instruments)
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
      // Turned workshops (orientation 1 or 3) stand 2 wide and 3 deep.
      const footprint = frontierFootprint(workshop.tile, 3, 2, workshop.orientation);
      const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry)].filter(Boolean).map(site => site.entrance);
      valid(footprint.every(tile => run.walkable(tile) && !frontierSameTile(tile, run.map.camp)
        && !ports.some(port => frontierSameTile(port, tile)) && !run.nodes.some(node => frontierSameTile(node.tile, tile))), "workshop footprint");
      // Workshops saved before post-drive kits moved there have no Boards input or Tool kits output.
      if (record(workshop.input) && !Object.hasOwn(workshop.input, "Boards")) workshop.input.Boards = 0;
      if (record(workshop.output) && !Object.hasOwn(workshop.output, "Tool kits")) workshop.output["Tool kits"] = 0;
      // Schema 15 (M6 Research ticket 3): glass in and instruments out, last in each buffer as a new workshop keeps them.
      if (save.schemaVersion < 15 && record(workshop.input) && record(workshop.output)) {
        valid([undefined, 0].includes(workshop.input.Glass) && [undefined, 0].includes(workshop.output.Instruments), "legacy workshop slots");
        delete workshop.input.Glass;
        delete workshop.output.Instruments;
        workshop.input.Glass = 0;
        workshop.output.Instruments = 0;
      }
      valid(inventory(workshop.input, ["Alloy", "Fittings", "Boards", "Glass"]) && inventory(workshop.output, ["Drive assemblies", "Tool kits", "Instruments"])
        && (workshop.status === "commissioned" || !countSlots(workshop.input) && !countSlots(workshop.output) && !fabrication.batches.drive),
        "workshop buffers");
      run.workshop = workshop;
      run.cache.clear();
      valid(ports.every(port => run.route(port, workshop.entrance) !== null), "workshop entrance");
    }
  }
}

// Station entrances are reachable; closed tiles.
function saveRoutes(ctx) {
  const { bench, farm, pair, project, run, save, valid } = ctx;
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
}

// Generator and camp stakes.
function savePower(ctx) {
  const { BUILD_WORK_CAP, between, inventory, pair, powerEra, project, record, run, save, tick, valid, whole } = ctx;
  if (powerEra) {
    const power = save.power;
    // I1 Process ticket 6: line poles and pylons only in a process research run that knows Line work, capped apart.
    const lineWork = run.processOn() && run.researchOn() && Boolean(save.research?.known?.includes?.("line-work"));
    const tiers = Array.isArray(power?.poles) ? power.poles.map(pole => pole?.tier) : [];
    valid(record(power) && Array.isArray(power.poles) && tiers.filter(tier => tier === "short").length <= MAX_POLES
      && tiers.every(tier => tier === "short" || (tier === "line" || tier === "pylon" || tier === "relay") && lineWork)
      && tiers.filter(tier => tier === "line" || tier === "pylon").length <= MAX_LINE_POLES && validRelayPylons(run, save, tiers)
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
        const bill = POLE_TIERS[pole.tier].cost;
        const cost = Object.entries(bill);
        valid(record(pole) && pole.id === `pole-${index + 1}` && pair(pole.tile) && pair(pole.entrance)
          && frontierSteps.some(([dx, dy]) => frontierSameTile(pole.entrance, [pole.tile[0] + dx, pole.tile[1] + dy]))
          && whole(pole.proposedTick) && pole.proposedTick >= generator.proposedTick && pole.proposedTick <= tick
          && FRONTIER_NAMES.some(([name]) => name === pole.sponsor) && typeof pole.reason === "string"
          && ["supplying", "building", "commissioned"].includes(pole.status)
          && inventory(pole.staged, Object.keys(bill)) && cost.every(([item, count]) => pole.staged[item] <= count)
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
}

// Fuel leg and splitter.
function saveFuelLine(ctx) {
  const { BUILD_WORK_CAP, between, inventory, pair, project, record, run, save, tick, valid, whole } = ctx;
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
}
