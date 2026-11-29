"use strict";

// Save loading, part 3: district, camp fields, shelters, comforts, upkeep and cabins.
// Each function takes the shared `ctx` built by saveContext (frontier/save.js) and runs in order from fromSave.

// District proposal and its waystation (space ticket 3).
function saveDistrict(ctx) {
  const { record, run, save, tick, valid, validateSite, whole } = ctx;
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
}

// Camp fields (frontier/growth.js).
function saveFields(ctx) {
  const { bench, farm, project, run, save, valid, validateSite, whole } = ctx;
  // Camp growth fields (frontier/growth.js). Older saves have none.
  const fields = save.fields ?? [];
  valid(Array.isArray(fields) && fields.length <= FIELD_CAP && (!fields.length || farm?.status === "commissioned"
    && whole(save.continuity?.startedTick)), "camp fields");
  for (const [index, field] of fields.entries()) {
    validateSite(field, [field?.tile ?? [-1, -1]], FIELD_COST, FARM_SIZE, FARM_SIZE, "camp field site");
    const footprint = frontierFootprint(field.tile, FARM_SIZE, FARM_SIZE, field.orientation);
    const ports = [project, bench, farm, ...run.extraPiles, ...Object.values(run.industry), run.workshop,
      run.power.generator, ...run.power.poles, run.district?.site, ...run.fields].filter(Boolean).map(site => site.entrance);
    // M6 Research ticket 8: a field on drained ground only once Drainage is known (saveResearch loads it last).
    valid(field.id === `field-${index + 1}` && field.kind === "field"
      && run.fieldWaterAccess(field.entrance, run.researchOn() && Boolean(save.research?.known?.includes?.("drainage")))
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
}

// Camp shelters; each commissioned one has brought its settler.
function saveShelters(ctx) {
  const { bench, farm, project, run, save, tick, valid, validateSite, whole } = ctx;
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
      // Households ticket 4: a finished shelter is an empty bed (0 people so far) until a settler walks in.
      valid((run.stakesOn() || run.householdsOn()) && shelter.status === "commissioned" && whole(shelter.occupants)
        && (shelter.occupants >= 1 || run.householdsOn() && (shelter.settler === null || run.isChildName(shelter.settler)))
        && shelter.occupants <= SETTLER_OCCUPANTS
        && (shelter.settler === null ? whole(shelter.vacantSince) && shelter.vacantSince >= shelter.commissionedTick && shelter.vacantSince <= tick
          : (run.householdsOn() && run.isChildName(shelter.settler) || shelter.occupants >= 1 && run.bedNameFits(index, shelter.occupants - 1, shelter.settler))
            && shelter.vacantSince === null), "camp shelter occupant");
    }
    run.shelters.push(shelter);
    run.cache.clear();
    if (!run.closedTiles.size) valid(ports.every(port => run.route(port, shelter.entrance) !== null), "camp shelter entrance");
    run.cache.clear();
    run.navigationRevision++;
    if (shelter.status === "commissioned" && shelter.settler !== null) run.addSettler(shelter);
  }
  ctx.shelters = shelters;
}

// Furniture, clothes and lamps (only with comforts on).
function saveComforts(ctx) {
  const { record, run, save, valid, whole } = ctx;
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
}

// Carpentry shop and station repairs (only with upkeep on).
function saveUpkeep(ctx) {
  const { record, run, save, valid, whole } = ctx;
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
}

// Cabins upgrade their own commissioned shelter, in shelter order.
function saveCabins(ctx) {
  const { run, save, shelters, valid, validateSite } = ctx;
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
  // With research on, a picked project's field lab may call the kiln and glassworks before any shelter (field-lab.js).
  valid(!run.industry.kiln || run.buildOrdered(run.industry.kiln) || run.researchOn()
    || shelters[0]?.status === "commissioned" && run.industry.kiln.proposedTick >= shelters[0].commissionedTick, "brick kiln");
  valid(!run.industry.salvage || run.industry.furnace?.status === "commissioned", "salvage bench");
  // An operator order (P1 ticket 4) may put a station up before the chain that would call for it.
  valid(!run.industry.glassworks || run.buildOrdered(run.industry.glassworks) || run.industry.kiln?.status === "commissioned" && (shelters[0]?.status === "commissioned" || run.researchOn()), "glassworks");
}

// Bunkhouses and their beds (M5.8 Households ticket 4, frontier/housing.js), after the cabins.
function saveBunkhouses(ctx) {
  ctx.run.loadBunkhouses(ctx);
}
