"use strict";

// Save and load: exportSave and fromSave validation.
frontierMixin(FrontierColony, class {
  exportSave() {
    const { configuration, tick, project, bench, farm, storage, workers, nodes, messages, events, sequence,
      harvested, rationMeals, berryMeals, cropMeals, surveys, extraPiles, pressureSince, lastExpansionCheck, industry, workshop, fabrication, continuity, district, market, fields, shelters, cabins, forestry } = this;
    const power = { generator: this.power.generator, poles: this.power.poles, burnWt: this.power.burnWt, burned: this.power.burned, skipped: this.power.skipped };
    const logistics = { skipped: this.logistics.skipped, leg: this.logistics.leg, wood: this.logistics.wood, splitter: this.logistics.splitter };
    return JSON.stringify({ kind: "frontier", schemaVersion: 32, configuration, tick, project, bench, farm, storage, workers,
      nodes, messages, events, sequence, harvested, rationMeals, berryMeals, cropMeals, surveys, extraPiles, pressureSince, lastExpansionCheck, industry, workshop, fabrication, continuity, power, logistics, district, market, fields, shelters, cabins, forestry,
      // Stakes ticket 2: morale is saved only with stakes on, so other saves are unchanged.
      ...(this.stakesOn() ? { morale: this.moraleRecords(), stakes: this.stakesState() } : {}),
      // M5.6 ticket 5: what the camp has made use of, only with comforts on.
      ...(this.comfortsOn() ? { comforts: this.comforts } : {}),
      // M5.6 ticket 6: carpentry shop and repairs, only with upkeep on.
      ...(this.upkeepOn() ? { upkeep: this.upkeep } : {}),
      // M5.8 Households ticket 7: mended roofs and paid mends, only with households and upkeep on.
      ...(this.rehousingOn() ? { rehousing: this.rehousing } : {}),
      // M5.8 Households ticket 4: bunkhouses and their beds, only once one is marked.
      ...(this.bunkhouses.length ? { bunkhouses: this.bunkhouses } : {}),
      // M5.8 Households ticket 5: households, their children and pending births, only once one forms.
      ...(this.householdList().length ? { households: this.households } : {}),
      // M6 Research ticket 2: the techs known, only with research on.
      ...(this.researchOn() ? { research: this.researchState() } : {}),
      // M6 Research ticket 9: the known tiles, only with fog on (frontier/scouting.js).
      ...(this.fogOn() ? { fog: { known: fogEncode(this.fogKnown()) } } : {}),
      // M6 Research ticket 10: finds searched, field notes used and charts bought, only with fog on (frontier/finds.js).
      ...(this.fogOn() ? { finds: this.findsState() } : {}),
      // I1 Process ticket 3: pipes, tanks and the pond, only with process on (frontier/fluids.js).
      ...(this.processOn() ? { fluids: this.fluids } : {}),
      // I1 Process ticket 5: felt roofs and paid felt, only with process on (frontier/tar-goods.js).
      ...(this.processOn() ? { tarGoods: this.tarGoods } : {}),
      // I1 Process ticket 7: ash toward the pan and grit in the kiln, only with process on (frontier/leaching.js).
      ...(this.processOn() ? { leaching: this.leaching } : {}),
      // I1 Process ticket 8: washes taken and who washed lately, only with process on (frontier/wash-house.js).
      ...(this.processOn() ? { washHouse: this.washHouse } : {}),
      // I1 Process ticket 9: the battery bank's charge, only with process on (frontier/storage-cells.js).
      ...(this.processOn() ? { cellBank: this.cellBank } : {}),
      // I1 Process ticket 10: the belt manifold, only with process on (frontier/manifold.js).
      ...(this.processOn() ? { manifold: this.manifold } : {}),
      // M6.5 Relay ticket 3: the beacon heard and the stages done, only with the relay on (frontier/relay.js).
      ...(this.relayOn() ? { relay: this.relayState() } : {}),
      // I2 Freight ticket 2: roads and the traffic they plan from, only with freight on (frontier/roads.js).
      ...(this.freightOn() ? { roads: this.roadsState() } : {}),
      // Ticket 3: handcarts, only with freight on (frontier/handcarts.js).
      ...(this.freightOn() ? { carts: this.carts } : {}),
      // Ticket 4: bridges, only with freight on (frontier/bridges.js).
      ...(this.freightOn() ? { bridges: this.bridges } : {}),
      // Ticket 5: the second camp, only with freight on (frontier/outpost.js).
      ...(this.freightOn() ? { outpost: this.outpost } : {}),
      // Ticket 6: the motor depot, only with freight on (frontier/spirit.js).
      ...(this.freightOn() ? { motorDepot: this.motorDepot } : {}),
      // Ticket 7: the motor wagon, only with freight on (frontier/wagon.js).
      ...(this.freightOn() ? { wagon: this.wagon } : {}),
      // Ticket 10: the canal and barge, only with freight on (frontier/canal.js).
      ...(this.freightOn() ? { canal: this.canal } : {}),
      // M5.8 Households ticket 3: stew eaten, only with households on.
      ...(this.householdsOn() ? { stewMeals: this.stewMeals } : {}),
      // Stakes ticket 3: meals eaten by settlers who left, so the meal accounting still adds up.
      ...(this.departedMeals ? { departedMeals: this.departedMeals } : {}),
      // P1 ticket 3: operator blueprints (frontier/blueprints.js), only once the operator has placed one.
      ...(this.blueprintNext > 1 ? { blueprints: { next: this.blueprintNext, list: this.blueprints } } : {}),
      // P1 ticket 4: crew proposals the operator cancelled, held for a day, only while one holds.
      ...(Object.keys(this.activeVetoes()).length ? { buildVetoes: this.activeVetoes() } : {}), closedTiles: [...this.closedTiles],
      // M6.5 Relay ticket 1: milestones reached, in every save (frontier/milestones.js).
      milestones: this.milestoneState(),
      // M6.5 Relay ticket 7: one row a day for the colony charts, in every save (frontier/chronicle.js).
      chronicle: this.chronicleState(),
      // M6.5 Relay ticket 9: the scenario's contracts and result, only in a scenario run (frontier/scenarios.js).
      ...(this.scenario() ? { scenarioRun: this.scenarioState() } : {}) }, null, 2);
  }

  static fromSave(save) {
    // One section per rule family, run in this order (the order decides which error a forged save reports first).
    const ctx = saveContext(save);
    saveFaceSouth(ctx);
    saveLegacy(ctx);
    saveLimits(ctx);
    // M6 Research ticket 9: the known tiles, before any site check asks what is known (frontier/scouting.js).
    saveFogBlock(ctx);
    // M6 Research ticket 10: the finds block; an older fog save drops the caches before the nodes load (frontier/finds.js).
    saveFindsBlock(ctx);
    // M6.5 Relay ticket 3: the beacon and stages, before the footing's site check reads them (frontier/relay.js).
    saveRelayBlock(ctx);
    // I2 Freight ticket 2: roads, before the crew's road jobs and the stone and grit accounting (frontier/roads.js).
    saveRoadsBlock(ctx);
    saveCartsBlock(ctx);
    saveBridgesBlock(ctx);
    saveOutpostBlock(ctx);
    saveMotorDepotBlock(ctx);
    saveWagonBlock(ctx);
    saveCanalBlock(ctx);
    saveBasics(ctx);
    saveExtraPiles(ctx);
    saveIndustry(ctx);
    // After the lab, before the workshop: the fittings cap, sample hauls, lab jobs and accounting read the project
    // (frontier/projects.js).
    saveProjects(ctx);
    saveWorkshop(ctx);
    saveRoutes(ctx);
    savePower(ctx);
    saveFuelLine(ctx);
    // Before the crew: a build job and its tile read the manifold (checked in full by saveManifold).
    ctx.run.restoreManifold(ctx);
    saveDistrict(ctx);
    saveFields(ctx);
    saveShelters(ctx);
    saveUpkeep(ctx);
    saveCabins(ctx);
    saveBunkhouses(ctx);
    // After every home: roofs, paid mends and roof jobs (frontier/rehousing.js).
    saveRehousing(ctx);
    // After the bunkhouses: clothes worn are checked against the whole crew, bunk settlers too.
    saveComforts(ctx);
    saveMarket(ctx);
    saveNodes(ctx);
    saveWorkers(ctx);
    saveFogChecks(ctx);
    saveFindsChecks(ctx);
    // After the crew (a running pot), before the accounting that counts water's crops and stew (frontier/water-works.js).
    saveFluids(ctx);
    saveRetort(ctx);
    // After the crew (felt jobs and carts) and the fluids (the tar the dips took).
    saveTarGoods(ctx);
    // After the tar goods, before the claims and materials that read the kiln's grit.
    saveLeaching(ctx);
    // After the crew (the names that washed) and the fluids (the lye and water it used).
    saveWashHouse(ctx);
    // After the fluids (the lye the cells used) and the stockpiles and cargo (the cells made).
    saveCells(ctx);
    // M6.5 Relay ticket 4: after the cells (the rack stands), its charge and stage 2 (frontier/relay-grid.js).
    saveRelayPower(ctx);
    // Ticket 5: stage 3 and the Signal valves (frontier/relay-parts.js).
    saveRelayParts(ctx);
    // Ticket 6: stage 4's hold and the keepers' shifts (frontier/relay-signal.js).
    saveRelaySignal(ctx);
    // Ticket 8: after the market, the contracts the relay counted and the ending (frontier/relay-ending.js).
    saveRelayEnding(ctx);
    // After the retort (its batches) and the crew (a batch running).
    saveManifold(ctx);
    saveClaims(ctx);
    saveStationClaims(ctx);
    saveSurveyMeals(ctx);
    saveMaterials(ctx);
    saveLabSupplies(ctx);
    saveProjectClaims(ctx);
    saveEvents(ctx);
    saveContinuity(ctx);
    saveForestry(ctx);
    saveStakes(ctx);
    saveHouseholds(ctx);
    saveFinish(ctx);
    // Last: a tech counts as known when one of its buildings stands (frontier/research.js).
    saveResearch(ctx);
    // M6.5 Relay ticket 1: after research, whose techs a legacy save's milestones read (frontier/milestones.js).
    saveMilestones(ctx);
    // Ticket 7: the colony charts (frontier/chronicle.js).
    saveChronicle(ctx);
    // Ticket 9: after the milestones (Dry valley's target) and the market (frontier/scenarios.js).
    saveScenario(ctx);
    return ctx.run;
  }
});

// Everything fromSave's sections share: the checks, the colony being rebuilt and the saved top-level fields.
function saveContext(save) {
  const valid = (condition, label) => {
    if (!condition) throw new Error("Invalid Frontier save: " + label + ".");
  };
  const record = value => value && typeof value === "object" && !Array.isArray(value);
  const whole = value => Number.isSafeInteger(value) && value >= 0;
  const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const pair = value => Array.isArray(value) && value.length === 2 && value.every(Number.isInteger);
  const inventory = (value, keys) => record(value) && Object.keys(value).length === keys.length
    && keys.every(key => Object.hasOwn(value, key) && whole(value[key]));
  valid([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32].includes(save.schemaVersion) && whole(save.tick) && save.tick < Number.MAX_SAFE_INTEGER, "version or clock");
  const run = new FrontierColony(save.configuration);
  valid(save.schemaVersion >= 4 || run.configuration.terrain === "frontier-fixed", "legacy map");
  const { tick, workers, storage, nodes, harvested, rationMeals, berryMeals, messages, events, sequence } = save;
  return { save, run, valid, record, whole, between, pair, inventory, tick, workers, storage, nodes, harvested,
    rationMeals, berryMeals, messages, events, sequence, project: save.project };
}

// Earlier saves have no orientation: every building defaults to facing south.
function saveFaceSouth(ctx) {
  const { project, save } = ctx;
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
  ctx.project = save.project;
}

// Older schema versions gain the inventory fields and station slots added since (one block per schema).
function saveLegacy(ctx) {
  const { harvested, record, run, save, storage, valid, workers } = ctx;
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
  // Schema 13 (M5.8 Households ticket 3) adds Fish and Stew to every inventory and kitchen and jetty slots.
  if (save.schemaVersion < 13) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    const added = ["Fish", "Stew"];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && added.every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy kitchen inventory");
      for (const item of added) entry[item] = 0;
    }
    if (record(save.industry)) for (const kind of KITCHEN_KINDS) if (!Object.hasOwn(save.industry, kind)) save.industry[kind] = null;
    // A households run from before this ticket gains the fishing grounds (untouched, closed until a jetty) and a stew tally of 0.
    if (run.kitchenOn()) {
      const first = run.nodes.findIndex(node => node.item === "Fish");
      if (first >= 0 && Array.isArray(save.nodes)) {
        valid(save.nodes.length >= first && save.nodes.every(node => node?.item !== "Fish"), "legacy fishing grounds");
        save.nodes.splice(first, 0, ...run.nodes.filter(node => node.item === "Fish").map(node => ({ ...node, tile: [...node.tile] })));
      }
      valid(save.stewMeals === undefined, "legacy stew meals");
      save.stewMeals = 0;
    }
  }
  // Schema 15 (M6 Research ticket 3) adds Paper and Instruments to every inventory, the instruments batch count
  // and a weave to a research run's loom (frontier/lab-supplies.js); saveWorkshop adds the workshop's glass and instrument slots.
  if (save.schemaVersion < 15) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && LAB_SUPPLIES.every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy lab supplies inventory");
      // Re-added at the end, where a new inventory keeps them, even when a test's forged save left them in place.
      for (const item of LAB_SUPPLIES) { delete entry[item]; entry[item] = 0; }
    }
    if (record(save.fabrication?.batches)) {
      valid([undefined, 0].includes(save.fabrication.batches.instruments), "legacy instruments");
      delete save.fabrication.batches.instruments;
      save.fabrication.batches.instruments = 0;
    }
    const loom = save.industry?.loom;
    if (run.researchOn() && record(loom) && loom.weave === undefined && loom.woven === undefined) {
      // The weave sits after the batch count, where a new loom keeps it (before commissionedTick).
      const weave = { weave: "Clothing", woven: { Clothing: loom.batches, Paper: 0 } };
      const rebuilt = {};
      for (const [key, value] of Object.entries(loom)) {
        if (key === "commissionedTick") Object.assign(rebuilt, weave);
        rebuilt[key] = value;
      }
      save.industry.loom = { ...rebuilt, ...weave };
    }
  }
  // Schema 16 (M6 Research ticket 4) adds the field lab's slot and a research run's pick (none yet).
  if (save.schemaVersion < 16) {
    if (record(save.industry)) {
      valid(!Object.hasOwn(save.industry, "lab") || save.industry.lab === null, "legacy field lab");
      delete save.industry.lab;
      save.industry.lab = null;
    }
    if (record(save.research)) {
      valid([undefined, null].includes(save.research.pick), "legacy research pick");
      delete save.research.pick;
      save.research.pick = null;
    }
  }
  // Schema 17 (M6 Research ticket 5) adds a research run's project under way and what learned projects used (none yet).
  if (save.schemaVersion < 17 && record(save.research)) {
    const { project, used } = save.research;
    valid([undefined, null].includes(project) && (used === undefined || record(used) && !Object.keys(used).length), "legacy research project");
    delete save.research.project;
    delete save.research.used;
    save.research.project = null;
    save.research.used = {};
  }
  // Schema 18 (M6 Research ticket 8) adds the radio mast's slot.
  if (save.schemaVersion < 18 && record(save.industry)) {
    valid(!Object.hasOwn(save.industry, "mast") || save.industry.mast === null, "legacy radio mast");
    delete save.industry.mast;
    save.industry.mast = null;
  }
  // Schema 19 (M6 Research ticket 9) adds the scout post's slot.
  if (save.schemaVersion < 19 && record(save.industry)) {
    valid(!Object.hasOwn(save.industry, "scout") || save.industry.scout === null, "legacy scout post");
    delete save.industry.scout;
    save.industry.scout = null;
  }
  // Schema 21 (I1 Process ticket 3) adds the shore pump's and the water tank's slots.
  if (save.schemaVersion < 21 && record(save.industry)) {
    for (const kind of ["pump", "tank"]) {
      valid(!Object.hasOwn(save.industry, kind) || save.industry[kind] === null, "legacy water works");
      delete save.industry[kind];
      save.industry[kind] = null;
    }
  }
  // Schema 22 (I1 Process ticket 4) adds the retort's and the tar tank's slots.
  if (save.schemaVersion < 22 && record(save.industry)) {
    for (const kind of ["retort", "tar"]) {
      valid(!Object.hasOwn(save.industry, kind) || save.industry[kind] === null, "legacy retort");
      delete save.industry[kind];
      save.industry[kind] = null;
    }
  }
  // Schema 23 (I1 Process ticket 5) adds Roofing felt and Insulated wire to every inventory and a dip record to a tar
  // tank (before Tar works it has dipped nothing).
  if (save.schemaVersion < 23) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && TAR_WEAVES.every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy tar goods inventory");
      for (const item of TAR_WEAVES) { delete entry[item]; entry[item] = 0; }
    }
    const tar = save.industry?.tar;
    if (record(tar)) {
      valid(tar.weave === undefined && tar.woven === undefined, "legacy tar tank");
      Object.assign(tar, run.tarRecord());
    }
  }
  // Schema 24 (I1 Process ticket 7) adds Ash and Grit to every inventory and the ash pan's and the leach's slots.
  if (save.schemaVersion < 24) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && ["Ash", "Grit"].every(item => !Object.hasOwn(entry, item) || entry[item] === 0), "legacy leaching inventory");
      for (const item of ["Ash", "Grit"]) { delete entry[item]; entry[item] = 0; }
    }
    if (record(save.industry)) {
      for (const kind of ["ash", "leach"]) {
        valid(!Object.hasOwn(save.industry, kind) || save.industry[kind] === null, "legacy leaching");
        delete save.industry[kind];
        save.industry[kind] = null;
      }
    }
  }
  // Schema 25 (I1 Process ticket 8) adds Soap to every inventory and the wash house's slot.
  if (save.schemaVersion < 25) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && (!Object.hasOwn(entry, "Soap") || entry.Soap === 0), "legacy wash house inventory");
      delete entry.Soap;
      entry.Soap = 0;
    }
    if (record(save.industry)) {
      valid(!Object.hasOwn(save.industry, "wash") || save.industry.wash === null, "legacy wash house");
      delete save.industry.wash;
      save.industry.wash = null;
    }
  }
  // Schema 26 (I1 Process ticket 9) adds Cells to every inventory and the cell bench's and battery bank's slots.
  if (save.schemaVersion < 26) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && (!Object.hasOwn(entry, "Cells") || entry.Cells === 0), "legacy storage cells inventory");
      delete entry.Cells;
      entry.Cells = 0;
    }
    if (record(save.industry)) {
      for (const kind of ["cell", "bank"]) {
        valid(!Object.hasOwn(save.industry, kind) || save.industry[kind] === null, "legacy storage cells");
        delete save.industry[kind];
        save.industry[kind] = null;
      }
    }
  }
  // Schema 28 (M6.5 Relay ticket 3) adds the relay footing's slot.
  if (save.schemaVersion < 28 && record(save.industry)) {
    valid(!Object.hasOwn(save.industry, "relay") || save.industry.relay === null, "legacy relay");
    delete save.industry.relay;
    save.industry.relay = null;
  }
  // Schema 29 (M6.5 Relay ticket 4) adds the relay's cell rack slot (the rack's charge is in saveRelayBlock).
  if (save.schemaVersion < 29 && record(save.industry)) {
    valid(!Object.hasOwn(save.industry, "rack") || save.industry.rack === null, "legacy rack");
    delete save.industry.rack;
    save.industry.rack = null;
  }
  // Schema 30 (M6.5 Relay ticket 5) adds Signal valves to every inventory and the relay's transmitter slot.
  if (save.schemaVersion < 30) {
    const inventories = [harvested, storage, ...(Array.isArray(workers) ? workers.map(worker => worker?.cargo) : []),
      ...(Array.isArray(save.extraPiles) ? save.extraPiles.filter(pile => pile?.inventory).map(pile => pile.inventory) : [])];
    for (const entry of inventories.filter(value => value !== null)) {
      valid(record(entry) && (!Object.hasOwn(entry, "Signal valves") || entry["Signal valves"] === 0), "legacy signal valves inventory");
      delete entry["Signal valves"];
      entry["Signal valves"] = 0;
    }
    if (record(save.industry)) {
      valid(!Object.hasOwn(save.industry, "transmitter") || save.industry.transmitter === null, "legacy transmitter");
      delete save.industry.transmitter;
      save.industry.transmitter = null;
    }
  }
  // Schema 18 changed Coppicing's and Radio repair's samples: a project under way keeps what the lab was given.
  if (save.schemaVersion < 18 && run.researchOn() && record(save.research)) migrateFirstTechSamples(save, run.researchTechs());
  ctx.bench = bench;
  ctx.cropMeals = cropMeals;
  ctx.farm = farm;
  ctx.surveys = surveys;
}

// Batch caps, work caps and the shared site check every later section uses.
function saveLimits(ctx) {
  const { between, inventory, pair, record, save, tick, valid, whole } = ctx;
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
  // Households ticket 4: each bunkhouse built or going up, and the next one, adds its boards, bricks and glass.
  const bunkBills = save.configuration?.households === true ? Math.min(BUNKHOUSE_CAP, (Array.isArray(save.bunkhouses) ? save.bunkhouses.length : 0) + 1) : 0;
  // M6 Research ticket 4: a research run adds one field lab's boards, bricks and glass (its own and its instruments').
  const labBill = save.configuration?.research === true ? 1 : 0;
  // M6.5 Relay ticket 10: the glassworks and salvage bench also make every glass and radio parts sample the lab's projects take (frontier/lab-supplies.js).
  const samples = item => labBill * Math.ceil(RESEARCH_TECHS.reduce((sum, row) => sum + (row.samples?.[item] ?? 0), 0) / 2);
  // M6.5 Relay ticket 3: a relay run adds the footing's boards and bricks; ticket 4 the cell rack's glass; ticket 5 the
  // transmitter's glass (its own and its instruments') and radio parts.
  const relayBill = save.configuration?.relay === true ? 1 : 0;
  const housing = kind => bunkBills * Math.ceil((kind === "bench" ? BUNKHOUSE_COST.Boards / BOARDS_PER_BATCH : kind === "kiln" ? BUNKHOUSE_COST.Bricks / 2
    : kind === "glassworks" ? BUNKHOUSE_COST.Glass / 2 : 0)) + labBill * Math.ceil(kind === "bench" ? LAB_COST.Boards / BOARDS_PER_BATCH
    : kind === "kiln" ? LAB_COST.Bricks / 2 : kind === "glassworks" ? (LAB_COST.Glass + LAB_COST.Instruments * FABRICATION.instruments.inputs.Glass) / 2 : 0)
    + relayBill * Math.ceil(kind === "bench" ? INDUSTRY.relay.cost.Boards / BOARDS_PER_BATCH : kind === "kiln" ? INDUSTRY.relay.cost.Bricks / 2
      : kind === "glassworks" ? (INDUSTRY.rack.cost.Glass + INDUSTRY.transmitter.cost.Glass + INDUSTRY.transmitter.cost.Instruments * FABRICATION.instruments.inputs.Glass) / 2
      : kind === "salvage" ? INDUSTRY.transmitter.cost["Radio parts"] / 2 : 0) + (kind === "glassworks" ? samples("Glass") : kind === "salvage" ? samples("Radio parts") : 0);
  const boardCap = spare => kits + goodsMade("bench") + housing("bench") + (powerEra ? 6 : BOARD_GOAL / BOARDS_PER_BATCH + Number(spare));
  // Each two charcoal the generator burned can be replaced by one refill pit batch (M4 brownout recovery).
  const burned = Number.isInteger(save.power?.burned) && save.power.burned > 0 ? save.power.burned : 0;
  // Clothes wear out and lamps burn every night, so those stations keep adding batches for as long as the run lasts.
  // The kitchen cooks for as long as the crew eats, the retort for as long as fuel burns and the tar tank for as long
  // as roofs wear: a batch takes at least a
  // quarter of its work (the fastest pace).
  const comfortCap = kind => COMFORT_KINDS.includes(kind) ? Math.ceil(save.tick / 2265) * 4
    : ["kitchen", "retort", "tar", "ash", "leach", "wash", "cell", "bank"].includes(kind) ? Math.ceil(save.tick / (INDUSTRY[kind].work * 0.25)) : 0;
  // M6 Research ticket 8: the radio mast's calls, and the salvage batches for their parts, run as long as the caravan comes.
  const mastCap = kind => save.configuration?.research === true && ["mast", "salvage"].includes(kind) ? Math.ceil(save.tick / 2265) + 4 : 0;
  const industryCap = (usesFuel, workshopOpen, spare, kind) => (kind === "relay" ? RELAY_FOOTING_SHIFTS : 0) + mastCap(kind) + comfortCap(kind) + housing(kind) + kits + goodsMade(kind) + (usesFuel ? 0 : Math.ceil(burned / 2)) + (powerEra ? 8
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
  ctx.BUILD_WORK_CAP = BUILD_WORK_CAP;
  ctx.PACE_FASTEST = PACE_FASTEST;
  ctx.boardCap = boardCap;
  ctx.industryCap = industryCap;
  ctx.kits = kits;
  ctx.materials = materials;
  ctx.paced = paced;
  ctx.powerEra = powerEra;
  ctx.validateSite = validateSite;
  ctx.worn = worn;
}
