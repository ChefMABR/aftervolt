"use strict";

// Save loading, part 5: resource nodes, workers and their jobs.
// Each function takes the shared `ctx` built by saveContext (frontier/save.js) and runs in order from fromSave.

// Resource nodes, then the nodes made later (cleared land, district deposits, planted stands).
function saveNodes(ctx) {
  const { nodes, pair, record, run, save, tick, valid, whole } = ctx;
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
    // Planted stands (frontier/forestry.js): nothing to cut while growing, their capacity once grown, and every
    // growth on the tile adds GROVE_WOOD to what it can ever give, or COPPICE_WOOD for the `coppiced` plantings and the
    // `sprouts` from the stump (M6 Research ticket 8: only once Coppicing is known, and every growth after is coppiced).
    if (record(saved) && saved.planted !== undefined) {
      const coppiced = saved.coppiced ?? 0;
      const sprouts = saved.sprouts ?? 0;
      const wood = coppiced || sprouts ? COPPICE_WOOD : GROVE_WOOD;
      const total = whole(saved.plantings) && whole(coppiced) && whole(sprouts)
        ? (saved.plantings - coppiced) * GROVE_WOOD + (coppiced + sprouts) * COPPICE_WOOD : NaN;
      const coppicing = run.researchOn() && Boolean(save.research?.known?.includes?.("coppicing"));
      valid(pair(saved.tile) && saved.id === `grove-${saved.tile[0]}-${saved.tile[1]}` && saved.item === "Wood"
        && !run.nodes.some(node => node.id === saved.id || frontierSameTile(node.tile, saved.tile)) && run.plantGround(saved.tile)
        && (saved.coppiced === undefined || whole(coppiced) && coppiced > 0 && coppiced <= saved.plantings && coppicing)
        && (saved.sprouts === undefined || whole(sprouts) && sprouts > 0 && coppicing)
        && saved.capacity === wood && saved.recovery === 0 && saved.recoveryTick === null
        && whole(saved.planted) && saved.planted <= tick && whole(saved.plantings) && saved.plantings > 0
        && whole(saved.remaining) && saved.remaining <= wood && whole(saved.gathered)
        && (saved.readyTick === null ? saved.gathered + saved.remaining === total
          : whole(saved.readyTick) && saved.readyTick > tick && saved.readyTick > saved.planted && saved.remaining === 0
            && saved.gathered === total - wood), "planted stand");
      run.nodes.push({ id: saved.id, item: "Wood", tile: [...saved.tile], capacity: wood, remaining: saved.remaining,
        recovery: 0, recoveryTick: null, gathered: saved.gathered, planted: saved.planted, readyTick: saved.readyTick, plantings: saved.plantings,
        ...(saved.coppiced === undefined ? {} : { coppiced }), ...(saved.sprouts === undefined ? {} : { sprouts }) });
      continue;
    }
    // M6.5 Relay ticket 3: the rubble left by the relay's footing (frontier/relay.js).
    if (record(saved) && saved.id === RELAY_RUBBLE) {
      validRelayRubble(run, saved, valid, whole);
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
  valid(run.relayStage() === 0 || run.nodes.some(node => node.id === RELAY_RUBBLE), "relay rubble");
}

// The crew: one record per worker, then the shipments on the road.
function saveWorkers(ctx) {
  const { paced, run, valid, workers } = ctx;
  const gatherWork = job => paced(105) + (run.nodes.find(node => node.id === job.node)?.district ? SPACE_DISTRICT_TRIP : 0);
  valid(Array.isArray(workers) && workers.length === run.workers.length, "crew");
  const shipmentsCarried = new Set();
  ctx.gatherWork = gatherWork;
  ctx.shipmentsCarried = shipmentsCarried;
  run.workers.forEach((worker, index) => saveWorker(ctx, worker, index));
  // Every shipment on the road is in a carrier's hands, in the deliver stage.
  valid(run.market.shipments.every(entry => entry.status !== "in-transit" || run.workers.some(worker => worker.name === entry.carrier
    && worker.job?.shipment === entry.id && worker.job.stage === "deliver")), "shipment carrier");
}

// One worker: body, position and carried goods; then the job.
function saveWorker(ctx, worker, index) {
  const { between, inventory, pair, record, run, valid, whole, workers, worn } = ctx;
  const saved = workers[index];
  valid(record(saved) && saved.name === worker.name && saved.color === worker.color
    && pair(saved.tile) && run.walkable(saved.tile) && between(saved.energy, 0, 100) && whole(saved.meals)
    && inventory(saved.cargo, FRONTIER_ITEMS) && countSlots(saved.cargo) <= FRONTIER_CAPACITY
    && (saved.cargo.Tools === 1 || saved.cargo.Tools === 0 && worn > 0) && saved.cargo.Rations <= 4
    // Saves from before ticket 3 counted wear up to 6 (the old TOOL_WEAR_USES); loading caps it at today's limit.
    && (saved.toolWear === undefined || whole(saved.toolWear) && saved.toolWear <= Math.max(6, TOOL_WEAR_USES))
    && ["east", "south", "west", "north"].includes(saved.facing), "worker or carry capacity");
  // Households ticket 9: practice days per job family, each 0 to SKILL_FULL_DAYS[family] (older saves have none).
  valid(saved.skills === undefined || record(saved.skills) && Object.entries(saved.skills).every(([family, days]) =>
    SKILL_FAMILIES.includes(family) && between(days, 0, SKILL_FULL_DAYS[family])), "worker skills");
  const { nextTile, job, tile, x, y } = saved;
  valid(nextTile === null || (pair(nextTile) && run.walkable(nextTile)
    && Math.abs(nextTile[0] - tile[0]) + Math.abs(nextTile[1] - tile[1]) === 1), "movement");
  const end = nextTile || tile;
  valid([x, y].every((value, axis) => between(value, Math.min(tile[axis], end[axis]) + 0.5,
    Math.max(tile[axis], end[axis]) + 0.5)), "worker position");
  if (job !== null) saveJob(ctx, saved);
  valid(["Wood", "Stone", "Clay", "Ore", "Boards", "Seed", "Charcoal", "Alloy", "Fittings", "Tool kits", "Drive assemblies"].every(item =>
    saved.cargo[item] === (job?.stage === "deliver" && job.item === item ? job.count : 0)), "unassigned material");
  Object.assign(worker, { tile, x, y, energy: saved.energy, meals: saved.meals, job, nextTile, facing: saved.facing, cargo: saved.cargo });
  if (saved.toolWear !== undefined) worker.toolWear = Math.min(saved.toolWear, TOOL_WEAR_USES);
  if (saved.skills !== undefined) worker.skills = { ...saved.skills };
  if (job && !run.closedTiles.size) valid(run.route(nextTile || tile, run.jobTile(worker)) !== null, "unreachable job");
}

// A job needs matching stockpiles, stations and claims; the branches are in the helpers below.
function saveJob(ctx, saved) {
  const { record, run, valid } = ctx;
  const { job } = saved;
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
  if (saveJobStage(ctx, saved, fabricationJob, industrial) || saveJobSupply(ctx, saved) || saveJobOther(ctx, saved)) return;
  saveJobGather(ctx, saved);
}

// Build, fabricate, process, farm, survey and craft jobs. True when the job is one of these.
function saveJobStage(ctx, saved, fabricationJob, industrial) {
  const { bench, between, boardCap, farm, gatherWork, industryCap, kits, paced, project, run, valid, whole } = ctx;
  const { job, tile, nextTile } = saved;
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
      || (job.purpose === "manifold-build" && run.manifold.status === "building")
      || (job.purpose === "waystation-build" && run.district?.status === "approved" && run.district.site.status === "building")
      || (job.purpose === "post-build" && run.market.post?.status === "building"), "building job");
    return true;
  }
  if (job.stage === "fabricate") {
    const recipe = FABRICATION[job.recipe];
    valid(job.purpose === "fabricate" && (recipe?.station === job.station || job.recipe === "replacement" && job.station === "workshop")
      && run[job.station]?.status === "commissioned"
      && run.fabrication.batches[job.recipe] < (job.recipe === "fittings" ? run.fittingsCap(run.fabrication.batches)
        : job.recipe === "replacement" ? Number(run.fabrication.spareRequested) + kits
        : job.recipe === "instruments" ? (run.researchOn() ? Infinity : 0) : 1)
      && (job.recipe !== "replacement" || run.fabrication.spareRequested || kits > 0)
      && typeof job.started === "boolean" && between(job.work, 0, paced(run.fabricationWork(job))) && job.work < paced(run.fabricationWork(job))
      // Power is settled before jobs start, so a workshop batch can take its inputs on a tick with
      // no power allocated yet and still have zero work when saved.
      && (job.started ? (job.work > 0 || job.station === "workshop") && nextTile === null && frontierSameTile(tile, run[job.station].entrance) : job.work === 0),
      "fabrication batch");
    return true;
  }
  if (fabricationJob) {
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
    return true;
  }
  if (job.stage === "process") {
    const site = run.industry[job.machine];
    const recipe = INDUSTRY[job.machine];
    valid(job.purpose === "industry" && site?.status === "commissioned"
      && site.batches < industryCap(Boolean(recipe.fuel), Boolean(run.workshop), run.fabrication.spareRequested, job.machine) && typeof job.started === "boolean"
      && between(job.work, 0, paced(recipe.work)) && job.work < paced(recipe.work)
      && (job.started ? job.work > 0 && frontierSameTile(tile, site.entrance) && nextTile === null
        : job.work === 0), "industry batch");
    return true;
  }
  if (industrial) {
    const site = run.industry[job.machine];
    const recipe = INDUSTRY[job.machine];
    const allowed = {
      "industry-supply": site.status === "supplying" && Object.hasOwn(recipe.cost, job.item),
      "industry-input": site.status === "commissioned" && !["jetty", "lab"].includes(site.kind) && (job.item === run.industryInput(site.kind)
        || site.kind === "kiln" && job.item === "Grit" && run.gritBricksOn()),
      // M6 Research ticket 5: a sample or paper for the field lab's project (frontier/projects.js).
      "industry-sample": site.kind === "lab" && site.status === "commissioned" && run.sampleJobFits(job.item),
      "industry-fuel": ["furnace", "kitchen"].includes(site.kind) && site.status === "commissioned" && job.item === industryFuelItem(site.kind),
      "industry-store": site.status === "commissioned" && (site.kind === "furnace" && job.item === "Alloy"
        || site.kind === "kiln" && job.item === "Bricks" || site.kind === "glassworks" && job.item === "Glass" || site.kind === "salvage" && job.item === "Radio parts" || [...COMFORT_KINDS, ...PROCESS_STORE_KINDS].includes(site.kind) && job.item === run.industryOutput(site.kind)
        || site.kind === "kitchen" && job.item === "Stew"),
    };
    const nodeJob = Boolean(job.node);
    // A fuel haul fills the furnace or kitchen fuel slot in one trip, up to FURNACE_FUEL (4); other hauls carry at most 3.
    valid(allowed[job.purpose] && whole(job.count) && job.count > 0 && job.count <= (job.purpose === "industry-fuel" ? FURNACE_FUEL : cartLoad(run, saved, job))
      && (nodeJob ? (["industry-supply", "industry-input", "industry-sample"].includes(job.purpose) || job.purpose === "industry-fuel" && site.kind === "kitchen")
        && run.nodes.some(node => node.id === job.node && node.item === job.item)
        && ["gather", "deliver"].includes(job.stage) : ["pickup", "deliver"].includes(job.stage))
      && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
      // Food hauled to or from the kitchen may ride with the worker's own meals (crops or stew in their pocket).
      && (job.stage === "deliver" ? (FOOD_ITEMS.includes(job.item) ? saved.cargo[job.item] >= job.count : saved.cargo[job.item] === job.count)
        : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY), "industry haul");
    return true;
  }
  if (FARM_JOBS.includes(job.stage)) {
    valid(job.purpose === "farm" && farm?.status === "commissioned" && between(job.work, 0, paced(120)) && job.work < paced(120)
      && (job.stage === "harvest" ? farm.crop === "ready" && !farm.food : farm.crop === "planting"
        && (job.stage === "plant" ? farm.plantedTick === null && farm.seed === 1 : farm.plantedTick !== null)), "crop job");
    return true;
  }
  if (job.stage === "survey") {
    valid(job.purpose === "workshop" && run.nodes.some(node => node.id === job.node && WORKSHOP_SURVEYS.includes(node.item))
      && between(job.work, 0, paced(60)) && job.work < paced(60), "survey job");
    return true;
  }
  if (job.stage === "craft") {
    valid(job.purpose === "bench" && bench?.status === "commissioned"
      && bench.batches < boardCap(run.fabrication.spareRequested) && typeof job.started === "boolean"
      && between(job.work, 0, paced(CRAFT_WORK)) && job.work < paced(CRAFT_WORK)
      && (job.started ? job.work > 0 && frontierSameTile(tile, bench.entrance) && nextTile === null
        : job.work === 0), "board craft");
    return true;
  }
  return false;
}

// Camp, haul and power supply jobs. True when the job is one of these.
function saveJobSupply(ctx, saved) {
  const { bench, between, farm, gatherWork, materials, run, valid, whole } = ctx;
  const { job } = saved;
  if (job.purpose === "camp-supply" || job.purpose === "pile-supply" && job.node) {
    // Camp growth: a field's bill, or a stockpile's bill gathered straight from a deposit (any stockpile: a store
    // jammed with goods may hold no wood or stone).
    const site = job.purpose === "camp-supply" ? run.campSite(job.targetSite) : run.pile(job.targetPile);
    const cost = job.purpose === "camp-supply" ? run.campCost(site?.kind) ?? {} : EXTRA_COST;
    valid(site?.status === "supplying" && Object.hasOwn(cost, job.item) && whole(job.count) && job.count > 0 && job.count <= 3
      && (job.node ? run.nodes.some(node => node.id === job.node && node.item === job.item) && ["gather", "deliver"].includes(job.stage)
        : ["pickup", "deliver"].includes(job.stage))
      && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
      && (job.stage === "deliver" ? saved.cargo[job.item] >= job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY),
    "camp haul");
    return true;
  }
  if (["bench-supply", "bench-input", "board-store", "farm-stock", "farm-supply", "farm-meal", "stock-meal", "pile-supply", "tool-kit"].includes(job.purpose)) {
    const allowed = {
      "bench-supply": bench?.status === "supplying" && materials.includes(job.item),
      "bench-input": bench?.status === "commissioned" && job.item === "Wood",
      "board-store": bench?.status === "commissioned" && job.item === "Boards",
      "farm-supply": farm?.status === "supplying" && job.item === "Wood",
      "farm-stock": farm?.status === "commissioned" && job.item === "Crops",
      "farm-meal": farm?.status === "commissioned" && job.item === "Crops" && job.stage === "pickup",
      "stock-meal": (job.item === "Crops" || job.item === "Stew" && run.kitchenOn()) && job.stage === "pickup",
      "pile-supply": materials.includes(job.item) && run.pile(job.targetPile)?.status === "supplying",
      "tool-kit": job.item === "Tool kits" && job.stage === "pickup" && job.count === 1 && saved.cargo.Tools === 0,
    };
    valid(["pickup", "deliver"].includes(job.stage) && whole(job.count) && job.count > 0 && job.count <= 3
      && job.work === 0 && (job.stage === "pickup" ? countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY
        : saved.cargo[job.item] >= job.count) && allowed[job.purpose], "haul claim");
    return true;
  }
  if (job.purpose === "power-supply" || job.purpose === "power-fuel") {
    const site = run.powerSite(job.powerSite);
    const cost = run.powerCost(job.powerSite);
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
    return true;
  }
  return false;
}

// Replant, fire, clearing, trade, waystation and fuel leg jobs. True when the job is one of these.
function saveJobOther(ctx, saved) {
  const { between, gatherWork, paced, pair, run, shipmentsCarried, valid, whole } = ctx;
  const { job } = saved;
  // I2 Freight ticket 5: building the second camp, or carrying its depot home (frontier/outpost.js).
  if (job.stage === "outpost" || job.purpose === "outpost-haul") {
    valid(validOutpostJob(run, saved, ctx), "outpost job");
    return true;
  }
  // Ticket 6: building the motor depot, or a still run (frontier/spirit.js).
  if (job.purpose === "canal") {
    valid(validCanalJob(run, saved, ctx), "canal job");
    return true;
  }
  if (job.stage === "can") {
    valid(validCanJob(run, saved, ctx), "spirit can job");
    return true;
  }
  if (job.stage === "wagon") {
    valid(validWagonJob(run, saved, ctx), "wagon job");
    return true;
  }
  if (job.stage === "depot" || job.stage === "distil") {
    valid(validMotorJob(run, saved, ctx), "motor depot job");
    return true;
  }
  if (job.stage === "replant") {
    valid(job.purpose === "replant" && pair(job.tile) && run.plantGround(job.tile)
      && between(job.work, 0, paced(TREE_PLANT_WORK)) && job.work < paced(TREE_PLANT_WORK)
      && Object.keys(job).length === 4, "tree planting job");
    return true;
  }
  // Households ticket 4: a settler walking in from the map edge to their bed's door (frontier/housing.js).
  if (job.stage === "arrive") {
    valid(run.householdsOn() && job.purpose === "arrive" && pair(job.tile) && job.work === 0 && Object.keys(job).length === 4
      && run.bedOf(saved) >= 0 && frontierSameTile(run.bedSite(run.bedOf(saved)).entrance, job.tile), "arrival walk");
    return true;
  }
  // Households ticket 6: a parent at home feeding and minding a child (frontier/families.js; the child and door are checked there).
  if (job.stage === "care") {
    valid(run.householdsOn() && job.purpose === "care" && pair(job.tile) && whole(job.child) && between(job.work, 0, paced(CHILD_CARE_WORK))
      && job.work < paced(CHILD_CARE_WORK) && Object.keys(job).length === 5, "care job");
    return true;
  }
  // Households ticket 7: a worker mending a worn roof at a home's door (the home and its paid mend are checked in saveRehousing).
  // I1 Process ticket 5: or laying felt on it (purpose `felt`, checked in saveTarGoods).
  if (job.stage === "roof") {
    valid((job.purpose === "roof" ? run.rehousingOn() : job.purpose === "felt" && run.processOn()) && pair(job.tile) && typeof job.site === "string" && between(job.work, 0, paced(ROOF_MEND_WORK))
      && job.work < paced(ROOF_MEND_WORK) && Object.keys(job).length === 5, "roof job");
    return true;
  }
  // M6 Research ticket 5: a bench test or write-up shift at the field lab's door (frontier/projects.js).
  if (job.stage === "lab") {
    valid(run.researchOn() && run.validLabJob(job) && between(job.work, 0, paced(LAB_SHIFT)) && job.work < paced(LAB_SHIFT)
      && Object.keys(job).length === 4, "lab job");
    return true;
  }
  // M6 Research ticket 9: a scout's trip; its tile and the cap are checked in saveFogChecks (frontier/scouting.js).
  if (job.stage === "scout") return true;
  // I2 Freight ticket 2: laying a paid road tile (frontier/roads.js).
  if (job.stage === "road") {
    valid(validRoadJob(run, job, ctx), "road job");
    return true;
  }
  // Ticket 3: building a paid handcart (frontier/handcarts.js).
  if (job.stage === "cart") {
    valid(validCartJob(run, job, ctx), "cart job");
    return true;
  }
  // Ticket 4: building a paid bridge from a bank (frontier/bridges.js).
  if (job.stage === "bridge") {
    valid(validBridgeJob(run, job, ctx), "bridge job");
    return true;
  }
  if (job.stage === "extinguish") {
    valid(run.stakesOn() && job.purpose === "pit-fire" && pair(job.tile)
      && between(job.work, 0, paced(FIRE_OUT_WORK)) && job.work < paced(FIRE_OUT_WORK)
      && Object.keys(job).length === 4, "pit fire job");
    return true;
  }
  if (job.stage === "clear") {
    const biome = pair(job.tile) && !run.nodes.some(node => frontierSameTile(node.tile, job.tile))
      ? run.spaceClearBiome(job.tile) : null;
    const [item, count] = biome ? Object.entries(SPACE_CLEAR_YIELD[biome])[0] : [];
    valid(job.purpose === "clear-land" && biome && job.biome === biome && job.item === item && job.count === count
      && saved.cargo.Tools === 1 && between(job.work, 0, paced(SPACE_CLEAR_WORK)) && job.work < paced(SPACE_CLEAR_WORK)
      && Object.keys(job).length === 7, "land clearing job");
    return true;
  }
  if (job.purpose === "post-supply") {
    const post = run.market.post;
    valid(post?.status === "supplying" && Object.hasOwn(TRADE_POST_COST, job.item) && whole(job.count) && job.count > 0
      && job.count <= SHIPMENT_LOAD
      && (job.node ? run.nodes.some(node => node.id === job.node && node.item === job.item) && ["gather", "deliver"].includes(job.stage)
        && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
        : ["pickup", "deliver"].includes(job.stage) && job.work === 0)
      && (job.stage === "deliver" ? saved.cargo[job.item] === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY)
      && post.staged[job.item] + job.count <= TRADE_POST_COST[job.item], "trade post haul");
    return true;
  }
  if (job.purpose === "trade-out" || job.purpose === "trade-in") {
    const entry = run.market.shipments.find(candidate => candidate.id === job.shipment);
    valid(entry && entry.direction === (job.purpose === "trade-out" ? "out" : "in") && entry.item === job.item
      && entry.quantity === job.count && job.work === 0 && !job.node
      && (job.stage === "pickup" ? entry.status === "accepted" && countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY
        : job.stage === "deliver" && entry.status === "in-transit" && entry.carrier === saved.name && saved.cargo[job.item] === job.count)
      && !shipmentsCarried.has(job.shipment), "shipment haul");
    shipmentsCarried.add(job.shipment);
    return true;
  }
  if (job.purpose === "trade-return") {
    // A sale whose shipment failed on the road, carried back to a pile (M5 ticket 4).
    valid(job.stage === "deliver" && MARKET_ITEMS.includes(job.item) && whole(job.count) && job.count >= 1
      && job.count <= SHIPMENT_LOAD && job.work === 0 && !job.node && !job.shipment
      && saved.cargo[job.item] === job.count && run.pile(job.pileId)?.inventory, "trade return");
    return true;
  }
  if (job.purpose === "district-supply") {
    const site = run.district?.site;
    valid(run.district?.status === "staging" && Object.hasOwn(WAYSTATION_COST, job.item) && whole(job.count) && job.count > 0 && job.count <= 3
      && (job.node ? run.nodes.some(node => node.id === job.node && node.item === job.item) && ["gather", "deliver"].includes(job.stage)
        && (job.stage === "gather" ? between(job.work, 0, gatherWork(job)) && job.work < gatherWork(job) : job.work === 0)
        : ["pickup", "deliver"].includes(job.stage) && job.work === 0)
      && (job.stage === "deliver" ? saved.cargo[job.item] === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY)
      && site.staged[job.item] < WAYSTATION_COST[job.item], "waystation haul");
    return true;
  }
  if (job.purpose === "logistics-supply") {
    const leg = run.logistics.leg;
    valid(leg && leg.status === "supplying" && job.item === "Fittings" && !job.node
      && ["pickup", "deliver"].includes(job.stage) && whole(job.count) && job.count > 0 && job.count <= 3 && job.work === 0
      && (job.stage === "deliver" ? saved.cargo.Fittings === job.count : countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY),
    "fuel leg haul");
    return true;
  }
  return false;
}

// Plain gather and delivery jobs (the default).
function saveJobGather(ctx, saved) {
  const { between, farm, gatherWork, materials, project, run, valid, whole } = ctx;
  const { job } = saved;
  const node = run.nodes.find(source => source.id === job.node);
  valid(node && node.item === job.item && ["gather", "deliver"].includes(job.stage)
    && whole(job.count) && job.count > 0 && job.count <= cartLoad(run, saved, job)
    && between(job.work, 0, gatherWork(job)) && (job.stage === "gather" ? job.work < gatherWork(job)
      && countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY : job.work === 0 && saved.cargo[job.item] === job.count)
    && (job.purpose === "project" ? project?.status === "supplying" && materials.includes(job.item)
      : job.purpose === "storage" ? project?.status === "commissioned" && ["Wood", "Stone", "Clay", "Ore"].includes(job.item)
      // M6 Research ticket 10: a cache carried to storage (frontier/finds.js).
      : job.purpose === "cache" ? node.cache === true
      // I2 Freight ticket 5: a hand filling the second camp's depot (frontier/outpost.js).
      : job.purpose === "outpost" ? run.outpostLive() && OUTPOST_ITEMS.includes(job.item) && job.count <= 3
      : job.purpose === "farm-seed" ? Boolean(farm) && job.item === "Seed" && job.count === 1
        : (job.purpose === "forage" && job.stage === "gather" && job.item === "Berries")
          || job.purpose === "wood-yield"), "gather or delivery claim");
}
