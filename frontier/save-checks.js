"use strict";

// Save loading, part 6: claims, material accounting, radio and event history.
// Each function takes the shared `ctx` built by saveContext (frontier/save.js) and runs in order from fromSave.

// No node, stockpile, project or fuel leg is promised more than it holds.
function saveClaims(ctx) {
  const { materials, project, run, storage, valid } = ctx;
  valid(run.nodes.every(node => run.nodeClaims(node) <= node.remaining), "resource overclaimed");
  if (project) {
    valid(materials.every(item => run.projectClaims(item) + project.staged[item] <= STOCKPILE_COST[item])
      && run.workers.filter(worker => worker.job?.stage === "build" && worker.job.purpose === "project").length
        === (project.status === "building" ? 1 : 0), "project overclaimed");
  }
  run.storage = storage;
  for (const pile of run.piles()) {
    // Wood-yield trips are left out here: saves from before stockpileFree counted them may hold a full pile with one on the way.
    if (pile.inventory) valid(STOCKPILE_CAPACITY - countSlots(pile.inventory) - run.pileClaims(pile.id, INTO_PILE) >= 0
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
}

// No station, farm or power site is promised more than it holds.
function saveStationClaims(ctx) {
  const { bench, farm, materials, run, valid } = ctx;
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
    valid(operators.length <= 1 && (!active || active.started || site.input >= run.industryBatchNeed(kind) && site.fuel >= recipe.fuel)
      && site.output + (active ? industryBatchOut(kind) : 0) <= industryOutputCap(kind)
      && site.input + run.industryClaims(kind, "industry-input", run.industryInput(kind)) <= INDUSTRY_INPUT
      && site.fuel + run.industryClaims(kind, "industry-fuel", industryFuelItem(kind)) <= (recipe.fuel ? FURNACE_FUEL : 0)
      && site.output >= (kind === "charcoal" ? run.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup")
        + run.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "pickup" ? job.count : 0), 0)
        : run.industryClaims(kind, "industry-store", run.industryOutput(kind), "pickup")), "industry overclaimed");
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
      valid(Object.entries(run.powerCost(pole.id)).every(([item, count]) => pole.staged[item] + run.powerClaims(pole.id, item) <= count)
        && run.workers.filter(({ job }) => job?.purpose === "power-build" && job.powerSite === pole.id).length
          === (pole.status === "building" ? 1 : 0), "camp stake overclaimed");
    }
  }
  ctx.boardOperator = boardOperator;
}

// Workshop surveys and meal accounting.
function saveSurveyMeals(ctx) {
  const { berryMeals, cropMeals, farm, harvested, inventory, rationMeals, record, run, save, surveys, tick, valid, whole } = ctx;
  valid(record(surveys) && Object.entries(surveys).every(([id, observed]) => whole(observed) && observed <= tick
    && run.nodes.some(node => node.id === id && WORKSHOP_SURVEYS.includes(node.item))), "workshop surveys");
  const surveyTargets = run.workers.filter(worker => worker.job?.stage === "survey").map(worker => worker.job.node);
  valid((!surveyTargets.length || farm) && new Set(surveyTargets).size === surveyTargets.length
    && surveyTargets.every(id => !Object.hasOwn(surveys, id)), "survey claims");
  valid(inventory(harvested, FRONTIER_ITEMS) && whole(rationMeals) && whole(berryMeals) && whole(cropMeals)
    && (save.departedMeals === undefined || run.stakesOn() && whole(save.departedMeals) && save.departedMeals > 0)
    && (run.kitchenOn() ? whole(save.stewMeals) : save.stewMeals === undefined)
    && run.workers.reduce((sum, worker) => sum + worker.meals, 0) + (save.departedMeals ?? 0) + childMeals(save) === rationMeals + berryMeals + cropMeals + (save.stewMeals ?? 0)
    && run.workers.reduce((sum, worker) => sum + worker.cargo.Rations, 0) + rationMeals === 16, "meal accounting");
}

// Every item made or gathered is somewhere: material, charcoal, brick, glass, comfort, alloy, board and crop accounting.
function saveMaterials(ctx) {
  const { bench, berryMeals, boardOperator, cropMeals, farm, harvested, messages, project, record, run, save, valid } = ctx;
  const { charcoal, furnace, kiln, glassworks, salvage } = run.industry;
  const batchesUsed = kind => (run.industry[kind]?.batches ?? 0)
    + Number(run.industryOperator(kind)?.job.started ?? false)
    + Number(kind === "charcoal" && run.industry.charcoal?.autoFed === true);
  // The kitchen (M5.8 Households ticket 3): food in its pot, and every pot put on by kind (2 food and 1 wood each).
  const kitchen = run.industry.kitchen;
  const potted = item => (kitchen?.pot === item ? kitchen.input : 0) + (kitchen?.cooked[item] ?? 0) * industryBatchIn("kitchen");
  const pots = kitchen ? kitchen.cooked.Crops + kitchen.cooked.Fish : 0;
  for (const item of ["Wood", "Stone", "Clay", "Ore", "Berries", "Seed", "Sand", "Scrap", "Reeds", "Fish"]) {
    const physical = run.workers.reduce((sum, worker) => sum + worker.cargo[item], 0)
      + (project?.staged[item] || 0) + (bench?.staged[item] || 0) + (farm?.staged[item] || 0) + run.stored(item) + run.extraPiles.reduce((sum, pile) => sum + (pile.staged[item] || 0), 0)
      + Object.values(run.industry).reduce((sum, site) => sum + (site?.staged[item] ?? 0), 0) + (run.workshop?.staged[item] ?? 0) + run.powerStaged(item)
      + (run.district?.site.staged[item] ?? 0) + run.marketHeld(item) + (run.market.post?.staged[item] ?? 0)
      + run.campSites().reduce((sum, site) => sum + (site.staged[item] || 0), 0)
      + (item === "Wood" ? (charcoal?.input ?? 0) + (batchesUsed("charcoal") + (save.stakes?.more?.fire?.lost ?? 0)) * 3 : 0)
      + (item === "Wood" ? (run.industry.retort?.input ?? 0) + batchesUsed("retort") * RETORT_WOOD + (run.motorDepot?.wood ?? 0) * SPIRIT_WOOD : 0)
      + (item === "Ore" ? (furnace?.input ?? 0) + batchesUsed("furnace") * 3 : 0)
      + (item === "Clay" ? (kiln?.input ?? 0) + batchesUsed("kiln") * 3 - run.leaching.gritFired * (3 - GRIT_BRICK_CLAY) : 0)
      + (item === "Sand" ? (glassworks?.input ?? 0) + batchesUsed("glassworks") * 3 : 0)
      + (item === "Scrap" ? (salvage?.input ?? 0) + batchesUsed("salvage") * 3 : 0)
      + (item === "Reeds" ? (run.industry.loom?.input ?? 0) + batchesUsed("loom") * 3 + run.dipInputs("Reeds") : 0)
      + (item === "Wood" ? (run.industry.joinery?.input ?? 0) + batchesUsed("joinery") * 3 + (run.industry.press?.input ?? 0) + batchesUsed("press") * 3 : 0)
      + (item === "Berries" ? berryMeals : 0) + (item === "Stone" ? run.roads.stone + (run.outpost ? run.outpost.stone + run.outpost.moves * OUTPOST_BILL.Stone : 0) + (run.motorDepot?.stone ?? 0) : 0) + run.outpostHeld(item) + run.wagonHeld(item) + run.bargeHeld(item)
      + (item === "Fish" ? potted("Fish") : 0) + (item === "Wood" ? (kitchen?.fuel ?? 0) + pots * KITCHEN_WOOD : 0)
      + (item === "Seed" && farm ? farm.seed + Number(farm.plantedTick !== null) : 0) + run.labSamples(item)
      + (item === "Wood" && bench ? bench.input + bench.batches * WOOD_PER_BATCH
        + (boardOperator?.job.started ? WOOD_PER_BATCH : 0) : 0);
    valid(harvested[item] === physical && harvested[item] === run.nodes.reduce((sum, node) =>
      sum + (node.item === item ? node.gathered : 0), 0), "material accounting for " + item);
  }
  const inCargo = item => run.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
  valid(!harvested.Charcoal && !run.stored("Charcoal")
    && (charcoal?.batches ?? 0) * 2 + (run.industry.retort?.batches ?? 0) * RETORT_CHARCOAL === (charcoal?.output ?? 0) + (furnace?.fuel ?? 0) + inCargo("Charcoal") + batchesUsed("furnace")
      + (run.power.generator?.fuel ?? 0) + run.power.burned + run.legCharcoal() + (save.manifold ? save.manifold.fire + save.manifold.burned : 0) + (run.stakesOn() ? save.stakes?.burned ?? 0 : 0),
    "charcoal accounting");
  // Bricks: every brick fired is in the kiln's output, a stockpile, a cart, or staged for a cabin or the field lab.
  valid(!harvested.Bricks && (kiln?.batches ?? 0) * 2 === (kiln?.output ?? 0) + run.stored("Bricks") + inCargo("Bricks")
    + run.campSites().reduce((sum, site) => sum + (site.staged.Bricks ?? 0), 0) + (run.industry.lab?.staged.Bricks ?? 0) + (run.industry.relay?.staged.Bricks ?? 0), "brick accounting");
  const fabricatedInputs = item => Object.entries(FABRICATION).reduce((sum, [key, recipe]) => {
    const started = run.workers.filter(({ job }) => job?.stage === "fabricate" && job.recipe === key && job.started).length;
    return sum + (recipe.inputs[item] ?? 0) * (run.fabrication.batches[key] + started);
  }, 0);
  // Glass: every pane fired is in the glassworks' output, a stockpile, a cart, or staged for a cabin's windows or the field lab.
  valid(!harvested.Glass && (glassworks?.batches ?? 0) * 2 === (glassworks?.output ?? 0) + run.stored("Glass") + inCargo("Glass")
    + run.campSites().reduce((sum, site) => sum + (site.staged.Glass ?? 0), 0) + run.comforts.lamps * LAMP_GLASS
    + (run.workshop?.input.Glass ?? 0) + fabricatedInputs("Glass") + (run.industry.bank?.staged.Glass ?? 0) + (run.industry.rack?.staged.Glass ?? 0) + (run.industry.transmitter?.staged.Glass ?? 0) + (run.industry.lab?.staged.Glass ?? 0) + run.labSamples("Glass"), "glass accounting");
  // Radio parts: every part made is in the bench's output, a stockpile, a cart, used by a research project, or the
  // radio mast's (staged for its bill, waiting for a call, or spent on calls), or staged for the relay's transmitter.
  const mast = run.industry.mast;
  const mastParts = (mast?.staged["Radio parts"] ?? 0) + (mast?.input ?? 0) + batchesUsed("mast") * industryBatchIn("mast");
  valid(!harvested["Radio parts"] && (salvage?.batches ?? 0) * 2 === (salvage?.output ?? 0) + run.stored("Radio parts") + inCargo("Radio parts") + run.labSamples("Radio parts") + mastParts
    + (run.industry.transmitter?.staged["Radio parts"] ?? 0),
    "radio parts accounting");
  // Comforts: every good made is in its station's output, a stockpile, a cart, or used (furnished, issued, burned).
  // A research run's loom counts clothing and paper batches apart (paper: saveLabSupplies in frontier/lab-supplies.js).
  const made = kind => (run.industry[kind]?.woven?.Clothing ?? run.industry[kind]?.batches ?? 0) * 2;
  const held = kind => (run.industryOutput(kind) === INDUSTRY[kind].output ? run.industry[kind]?.output ?? 0 : 0)
    + run.stored(INDUSTRY[kind].output) + inCargo(INDUSTRY[kind].output);
  // I1 Process ticket 8: the wash house's lamp oil, loaded or boiled into soap (frontier/wash-house.js).
  const washOil = (run.industry.wash?.input ?? 0) + batchesUsed("wash") * SOAP_OIL;
  valid(["Furniture", "Clothing", "Lamp oil", "Reeds"].every(item => !harvested[item] || item === "Reeds")
    && made("joinery") === held("joinery") + run.comforts.furnished + run.campSites().reduce((sum, site) => sum + (site.staged.Furniture ?? 0), 0)
    && made("loom") === held("loom") + run.comforts.issued
    && made("press") === held("press") + run.comforts.burned + washOil, "comforts accounting");
  const kitStock = run.stored("Tool kits") + inCargo("Tool kits") + run.fabrication.output["Tool kits"]
    + (run.workshop?.output["Tool kits"] ?? 0) + run.marketHeld("Tool kits");
  const driveStock = run.stored("Drive assemblies") + inCargo("Drive assemblies") + (run.workshop?.output["Drive assemblies"] ?? 0);
  valid(!harvested.Alloy && (furnace?.batches ?? 0) * 2 === (furnace?.output ?? 0) + run.stored("Alloy") + inCargo("Alloy")
    + run.fabrication.input.Alloy + (run.workshop?.input.Alloy ?? 0) + fabricatedInputs("Alloy") + run.powerStaged("Alloy")
    + run.marketHeld("Alloy") + (run.industry.cell?.input ?? 0) + batchesUsed("cell") * CELL_ALLOY + (run.wagon?.alloy ?? 0), "alloy accounting");
  // M6 Research ticket 10: fittings carried in from a cache (frontier/finds.js) count as made.
  valid(harvested.Fittings === run.nodes.reduce((sum, node) => sum + (node.item === "Fittings" ? node.gathered : 0), 0)
    && run.fabrication.batches.fittings * FABRICATION.fittings.count + harvested.Fittings === run.stored("Fittings")
    + inCargo("Fittings") + run.fabrication.output.Fittings + (run.workshop?.staged.Fittings ?? 0)
    + (run.workshop?.input.Fittings ?? 0) + fabricatedInputs("Fittings")
    + (run.logistics.leg?.staged.Fittings ?? 0) + run.labSamples("Fittings") + run.dipInputs("Fittings") + (run.industry.transmitter?.staged.Fittings ?? 0) + run.cartFittings() + run.bridges.fittings + (run.motorDepot?.fittings ?? 0) + (run.wagon?.fittings ?? 0) + (run.canal?.fittings ?? 0), "fittings accounting");
  valid(!harvested["Tool kits"] && !harvested["Drive assemblies"]
    && kitStock === run.fabrication.batches.replacement - (run.fabrication.kitsUsed ?? 0) && driveStock === run.fabrication.batches.drive,
    "fabricated goods accounting");
  valid(run.workers.filter(worker => !worker.cargo.Tools).length === (run.fabrication.toolsWorn ?? 0) - (run.fabrication.kitsUsed ?? 0) - (run.fabrication.toolsPatched ?? 0),
    "tool accounting");
  const boards = run.stored("Boards") + (bench?.output || 0) + run.workers.reduce((sum, worker) => sum + worker.cargo.Boards, 0);
  valid(!harvested.Boards && boards + run.fabrication.input.Boards + (run.workshop?.staged.Boards ?? 0) + (run.workshop?.input.Boards ?? 0)
    + fabricatedInputs("Boards") + run.powerStaged("Boards") + run.marketHeld("Boards") + run.upkeep.boards + run.cartBoards() + run.bridges.boards + (run.outpost ? run.outpost.boards + run.outpost.moves * OUTPOST_BILL.Boards : 0) + (run.motorDepot?.boards ?? 0) + (run.wagon?.boards ?? 0) + (run.canal?.boards ?? 0)
    + run.campSites().reduce((sum, site) => sum + (site.staged.Boards ?? 0), 0) + (run.industry.lab?.staged.Boards ?? 0) + (run.industry.relay?.staged.Boards ?? 0) + run.labSamples("Boards") === (bench?.batches ?? 0) * BOARDS_PER_BATCH, "board accounting");
  // Stew: every pot cooked is in the kitchen's output, a stockpile, a cart, or eaten.
  // I1 Process ticket 3: each pot that took water and is cooked gave one more (frontier/water-works.js).
  valid(!harvested.Stew && (kitchen?.batches ?? 0) * industryBatchOut("kitchen") + run.wateredStew() === (kitchen?.output ?? 0) + run.stored("Stew") + inCargo("Stew")
    + (save.stewMeals ?? 0) && pots - (kitchen?.batches ?? 0) === Number(run.industryOperator("kitchen")?.job.started === true), "stew accounting");
  const crops = run.stored("Crops") + (farm?.food || 0) + cropMeals + potted("Crops")
    + run.workers.reduce((sum, worker) => sum + worker.cargo.Crops, 0);
  valid(!harvested.Crops && crops + (run.stakesOn() ? save.stakes?.more?.blight?.lost ?? 0 : 0) === run.cropsGrown(), "crop accounting");
  valid(!harvested.Tools && !harvested.Rations && Array.isArray(messages) && messages.length <= 35
    && messages.every(entry => record(entry) && typeof entry.from === "string" && typeof entry.message === "string"), "radio");
}

// Radio log and event history.
function saveEvents(ctx) {
  const { events, record, sequence, tick, valid, whole } = ctx;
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
        "splitter-commissioned", "splitter-diverted", "manifold-commissioned",
        "wood-proposed", "wood-delivered", "wood-commissioned", "tools-worn", "tool-kit-fitted", "tools-patched", "land-cleared", "district-proposed", "district-staged", "district-ready",
        "district-approved", "district-declined", "district-opened",
        "order-placed", "order-filled", "order-cancelled", "order-expired", "post-proposed", "post-delivered", "post-commissioned",
        "shipment-picked", "shipment-settled", "shipment-failed", "caravan-arrived", "caravan-left", "field-proposed", "field-commissioned", "shelter-proposed", "shelter-commissioned", "settler-arrived", "settler-left", "cabin-proposed", "cabin-commissioned", "bunkhouse-proposed", "bunkhouse-commissioned", "household-formed", "birth-expected", "child-born", "child-fed", "child-grown", "roof-mended", "roads-begun", "cart-built", "bridge-built", "outpost-proposed", "outpost-built", "depot-proposed", "depot-built", "wagon-built", "wagon-unloaded", "wagon-refuelled", "outpost-moved", "canal-planned", "barge-built", "barge-unloaded", "contract-offered", "contract-accepted", "contract-declined", "contract-lapsed", "contract-failed", "contract-filled", "contract-delivering", "cold-night", "dust-storm", "pit-fire", "pit-fire-out", "blight",
        "seeds-kept", "tree-planted", "stand-grown", "stand-coppiced", "mast-called", "tech-learned", "scouted", "ruin-searched", "chart-bought", "pipe-laid", "pond-dry", "fields-irrigated", "tar-full", "felt-laid", "lye-full", "first-wash", "grit-tipped", "relay-heard", "relay-footing", "relay-power", "relay-parts", "relay-signal"].includes(event.type)
      && (event.worker === null && (event.type === "splitter-diverted" || event.type.startsWith("order-") || event.type.startsWith("caravan-") || event.type.startsWith("contract-")
        || event.type === "shipment-failed" || event.type === "stand-grown" || event.type === "stand-coppiced" || event.type === "tech-learned" || event.type === "chart-bought" || ["pipe-laid", "pond-dry", "fields-irrigated", "tar-full", "lye-full", "grit-tipped", "roads-begun", "outpost-proposed", "depot-proposed", "wagon-unloaded", "outpost-moved", "canal-planned", "barge-unloaded", "relay-heard", "relay-power", "relay-parts", "relay-signal"].includes(event.type) || ["cold-night", "dust-storm", "pit-fire", "blight"].includes(event.type))
        || FRONTIER_NAMES.some(([name]) => name === event.worker))), "event history");
}
