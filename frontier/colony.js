"use strict";

// FrontierColony core: state fields, constructor, pace, terrain, routing, footprints and radio.
class FrontierColony {
  frontier = true;
  tick = 0;
  project = null;
  bench = null;
  farm = null;
  industry = { charcoal: null, furnace: null, kiln: null, glassworks: null, salvage: null, joinery: null, loom: null, press: null, kitchen: null, jetty: null, lab: null, mast: null, scout: null, pump: null, tank: null, retort: null, tar: null, ash: null, leach: null, wash: null, cell: null, bank: null, relay: null, rack: null, transmitter: null };
  // I1 Process ticket 3: pipes, tanks and the pond (frontier/fluids.js), saved only with process on.
  fluids = frontierFluids();
  // I2 Freight ticket 2: gravel roads (frontier/roads.js), saved only with freight on.
  roads = frontierRoads();
  // I2 Freight ticket 3: handcarts (frontier/handcarts.js), saved only with freight on.
  carts = frontierCarts();
  // I2 Freight ticket 4: timber bridges (frontier/bridges.js), saved only with freight on.
  bridges = frontierBridges();
  // I2 Freight ticket 5: the second camp (frontier/outpost.js), null until marked; saved only with freight on.
  outpost = null;
  // Ticket 6: the motor depot (frontier/spirit.js), null until marked; saved only with freight on.
  motorDepot = null;
  // Ticket 7: the motor wagon (frontier/wagon.js), null until its bill starts; saved only with freight on.
  wagon = null;
  // Ticket 10: the canal (frontier/canal.js), null until planned; saved only with freight on.
  canal = null;
  // M5.6 ticket 5: what the camp has made use of (frontier/comforts.js). Saved only with comforts on.
  comforts = { furnished: 0, lamps: 0, issued: 0, burned: 0, night: -1, lit: 0, worn: [] };
  // M5.6 ticket 6: carpentry shop, station wear and repairs (frontier/upkeep.js). Saved only with upkeep on.
  upkeep = { shop: false, repaired: {}, until: {}, boards: 0, repairs: 0 };
  workshop = null;
  continuity = { startedTick: null, lastCheck: null, dirty: null, threshold: "", blockedSince: null,
    foodCooldown: 0, storageCooldown: 0, nextId: 1, active: null, decision: null, history: [] };
  fabrication = { input: { Alloy: 0, Boards: 0 }, output: { Fittings: 0, "Tool kits": 0 },
    batches: { fittings: 0, replacement: 0, drive: 0, instruments: 0 }, spareRequested: false };
  closedTiles = new Set();
  power = { generator: null, poles: [], burnWt: 0, burned: 0, skipped: false, reading: null };
  logistics = { skipped: false, leg: null, wood: null, splitter: null };
  surveys = {};
  storage = null;
  extraPiles = [];
  fields = [];
  shelters = [];
  // P1 ticket 3: operator blueprints waiting for the crew (frontier/blueprints.js), and the next id.
  blueprints = [];
  blueprintNext = 1;
  // P1 ticket 4: crew proposals the operator cancelled stay on hold until this tick, by kind (frontier/blueprint-queue.js).
  buildVetoes = {};
  // M5.6 ticket 2: cabins upgrade shelters in place (frontier/bricks.js), one per shelter, in shelter order.
  cabins = [];
  // M5.8 Households ticket 4: bunkhouses (frontier/housing.js), 4 beds each, once every shelter stands.
  bunkhouses = [];
  // M6 Research ticket 2: the techs known (frontier/research.js), made on first use, saved only with research on.
  research = null;
  // M5.8 Households ticket 7: mended roofs and paid roof mends (frontier/rehousing.js), saved only with rehousing on.
  rehousing = { roofs: {}, mending: [] };
  // I1 Process ticket 5: felt roofs and paid felt (frontier/tar-goods.js), saved only with process on.
  tarGoods = { felted: {}, felting: [], laid: 0, spare: 0 };
  // I1 Process ticket 7: ash toward the pan, grit in the kiln and kiln batches fired with it (frontier/leaching.js).
  leaching = frontierLeaching();
  // I1 Process ticket 8: washes taken and when each person last washed (frontier/wash-house.js).
  washHouse = frontierWashHouse();
  // I1 Process ticket 9: the battery bank's charge and its totals in and out (frontier/storage-cells.js).
  cellBank = frontierCellBank();
  // I1 Process ticket 10: the belt manifold and the retort's fire box (frontier/manifold.js).
  manifold = frontierManifold();
  district = null;
  // M5: treasury, order book and trade crate (frontier/market.js).
  market = frontierMarket();
  // Tree seeds kept from felled stands (frontier/forestry.js).
  forestry = frontierForestry();
  pressureSince = null;
  lastExpansionCheck = -60;
  events = [];
  sequence = 1;
  messages = [];
  rationMeals = 0;
  berryMeals = 0;
  cropMeals = 0;
  // M5.8 Households ticket 3: stew eaten (frontier/kitchen.js), saved only with households on.
  stewMeals = 0;
  harvested = frontierCounts();
  cache = new Map();
  // Derived answers kept between calls (never saved): see livePoles(), legInsideSupply() and blockedTiles().
  livePoleCache = null;
  legSupplyCache = null;
  blockedCache = null;
  // The water pipe layout last searched for spurs (frontier/water-works.js).
  spurCheck = null;
  navigationRevision = 0;
  constructor(configuration, map) {
    if (configuration?.scenario !== "frontier" || !Number.isInteger(configuration.seed)
      || configuration.seed < 0 || configuration.seed > 0xffffffff) throw new Error("Enter a seed from 0 to 4294967295.");
    const { terrain, generatorVersion, seed, scenario } = configuration;
    this.configuration = Object.freeze({ terrain, generatorVersion, seed, scenario,
      ...([5, 6, 7, 8].includes(generatorVersion) ? { size: configuration.size, patchSettings: normalizePatchSettings(configuration.patchSettings) }
        : terrain === "frontier-generated" ? {
        size: configuration.size, woodAbundance: configuration.woodAbundance, stoneAbundance: configuration.stoneAbundance,
        ...([3, 4].includes(generatorVersion) ? {
          clayAbundance: configuration.clayAbundance, oreAbundance: configuration.oreAbundance, forageAbundance: configuration.forageAbundance,
        } : {}),
      } : {}),
      ...(configuration.pace ? { pace: Object.freeze({ ...FRONTIER_PACE, ...configuration.pace }) } : { pace: FRONTIER_PACE }),
      // M5 ticket 5: tradeGoods false keeps spare hands from making goods to sell (older suites pin play before it).
      ...(configuration.tradeGoods === false ? { tradeGoods: false } : {}),
      // Stakes ticket 2: stakes true turns morale on (frontier/morale.js). Off unless asked for.
      ...(configuration.stakes === true ? { stakes: true } : {}),
      // M5.6 ticket 2: bricks true lets the crew build a brick kiln and upgrade shelters to cabins. Off unless asked for.
      ...(configuration.bricks === true ? { bricks: true } : {}),
      // M5.6 ticket 3: glass true adds sand bars and a glassworks (needs bricks). Off unless asked for.
      ...(configuration.glass === true ? { glass: true } : {}),
      // M5.6 ticket 4: salvage true adds scrap piles in the ruins and a salvage bench. Off unless asked for.
      ...(configuration.salvage === true ? { salvage: true } : {}),
      // M5.6 ticket 5: comforts true adds reed beds, a joinery, a loom and a lamp press (needs glass). Off unless asked for.
      ...(configuration.comforts === true ? { comforts: true } : {}),
      // M5.6 ticket 6: upkeep true adds a carpentry shop upgrade and wear and repair on the new stations. Off unless asked for.
      ...(configuration.upkeep === true ? { upkeep: true } : {}),
      // M5.7 ticket 1: contracts true lets the caravan offer contracts (frontier/contracts.js). Off unless asked for.
      ...(configuration.contracts === true ? { contracts: true } : {}),
      // M5.8 Households ticket 2: households true grows the camp on food made per day (frontier/households.js). Off unless asked for.
      ...(configuration.households === true ? { households: true } : {}),
      // M5.8 Households ticket 8: traits false keeps households play without traits (older households suites pin it).
      ...(configuration.traits === false ? { traits: false } : {}),
      // M5.8 Households ticket 9: skills false keeps households play without skills (older households suites pin it).
      ...(configuration.skills === false ? { skills: false } : {}),
      // M5.8 Households ticket 10: candidates false lets settlers walk in with no choice on the radio (older households suites pin it).
      ...(configuration.candidates === false ? { candidates: false } : {}),
      // M5.8 Households ticket 11: requests false keeps workers from asking for things (older households suites pin it).
      ...(configuration.requests === false ? { requests: false } : {}),
      // M6 Research ticket 2: research true locks new content behind techs (frontier/research.js). Off unless asked for.
      ...(configuration.research === true ? { research: true } : {}),
      // M6 Research ticket 9: fog true hides the map beyond the start until the crew walks or scouts it (frontier/scouting.js).
      ...(configuration.fog === true ? { fog: true } : {}),
      // 2026-11-29: earlyResearch true starts with only hand work and farming; tiers 1 and 2 are camp trials (frontier/projects.js).
      ...(configuration.earlyResearch === true ? { earlyResearch: true } : {}),
      // M6 Research ticket 7: crewPicks false keeps the crew from picking research itself (older research suites pin it).
      ...(configuration.crewPicks === false ? { crewPicks: false } : {}),
      // I1 Process ticket 2: process true adds the tier 4 techs (frontier/research.js); later tickets add their content. Off unless asked for.
      ...(configuration.process === true ? { process: true } : {}),
      // M6.5 Relay ticket 2: relay true adds the tier 5 techs (frontier/research.js; needs process); later tickets add the relay. Off unless asked for.
      ...(configuration.relay === true ? { relay: true } : {}),
      // I2 Freight ticket 1: freight true adds the freight techs (frontier/research.js; needs process). Off unless asked for.
      ...(configuration.freight === true ? { freight: true } : {}),
      // M6.5 Relay ticket 9: the New Colony scenario picked (frontier/scenarios.js), kept only when it is one.
      ...(scenarioRow(configuration.scenarioId) ? { scenarioId: configuration.scenarioId } : {}),
      // Map generator v8 ticket 1: validated map settings, kept only when given (frontier/mapsettings.js).
      ...(configuration.mapSettings ? { mapSettings: mapgenSettings(configuration.mapSettings) } : {}),
    });
    this.map = map ?? frontierMap(this.configuration);
    if (this.map.error) throw new Error(this.map.error);
    const [cx, cy] = this.map.camp;
    this.workers = FRONTIER_CREW.map(([name, color, fx, fy]) => {
      const x = cx + fx - FRONTIER_CAMP[0];
      const y = cy + fy - FRONTIER_CAMP[1];
      return { name, color, tile: [x, y], x: x + 0.5, y: y + 0.5,
        energy: 78, meals: 0, job: null, nextTile: null, facing: "south", cargo: { ...frontierCounts(), Tools: 1, Rations: 4 },
        // Households ticket 9: practice per job family, kept from the start so a load keeps the same key order.
        ...(this.skillsOn() ? { skills: {} } : {}) };
    });
    this.nodes = this.map.nodes.map(([id, item, x, y, capacity, recovery = 0]) => ({
      id, item, tile: [x, y], capacity, remaining: capacity, recovery: item === "Clay" && configuration.bricks === true ? CLAY_RECOVERY : recovery,
      recoveryTick: null, gathered: 0,
    }));
    if (terrain === "frontier-fixed" && (!this.nodes.every(node => this.workers.every(worker => this.route(worker.tile, node.tile) !== null))
      || !this.chooseFootprint())) throw new Error("Frontier starter resources or stockpile site are unreachable.");
    // Sand bars (M5.6 ticket 3) come after the map's own nodes, so a glass run keeps every other node's index.
    this.nodes.push(...this.sandNodes());
    // Scrap piles (M5.6 ticket 4) come after the sand bars for the same reason.
    this.nodes.push(...this.scrapNodes());
    // Reed beds (M5.6 ticket 5) come last.
    this.nodes.push(...this.reedNodes());
    // Fishing grounds (M5.8 Households ticket 3) come after the reed beds.
    this.nodes.push(...this.fishNodes());
    // M6 Research ticket 10: a fog run's caches come last (frontier/finds.js).
    this.nodes.push(...this.cacheNodes());
    // M6.5 Relay ticket 3: the relay's place, found once from the fresh map (frontier/relay.js).
    this.relaySite();
    this.say("Camp", "Four workers arrived with hand tools and four rations each.");
    this.power.reading = this.previewPower();
  }

  get time() { return this.tick / 60; }

  get pace() {
    const base = this.configuration.pace;
    return Object.freeze({
      dayLength: this._paceDayLength ?? base.dayLength,
      batchDuration: this._paceBatchDuration ?? base.batchDuration,
      urgency: this._paceUrgency ?? base.urgency,
    });
  }

  // The pacing controls belong to the run, not to the tab: a reload, the active-settings
  // string and an exported save all keep the day length, batch duration and urgency picked.
  setPace({ dayLength, batchDuration, urgency } = {}) {
    const clamp = value => (Number.isFinite(value) ? Math.min(3, Math.max(0.25, value)) : undefined);
    if (clamp(dayLength) !== undefined) this._paceDayLength = clamp(dayLength);
    if (clamp(batchDuration) !== undefined) this._paceBatchDuration = clamp(batchDuration);
    if (clamp(urgency) !== undefined) this._paceUrgency = clamp(urgency);
    this.configuration = Object.freeze({ ...this.configuration, pace: this.pace });
    return this.pace;
  }

  dayTicks() { return 151 * this.pace.dayLength; }

  workTicks(baseWork) { return baseWork * this.pace.batchDuration; }

  urgencyTicks(baseTicks) { return baseTicks * this.pace.urgency; }

  surface(x, y) { return this.map.water(x, y) ? "water" : this.map.cliff && this.map.cliff(x, y) ? "cliff" : "land"; }

  farmWaterAccess([x, y]) {
    return this.configuration.generatorVersion >= 3
      ? frontierSteps.some(([dx, dy]) => this.surface(x + dx, y + dy) === "water")
      : this.surface(x + 1, y) === "water";
  }

  // Every placed structure's footprint, turned to its own orientation.
  structureFootprints() {
    const boxes = [
      [this.project, STOCKPILE_SIZE, STOCKPILE_SIZE], [this.bench, BENCH_WIDTH, 1],
      [this.farm, FARM_SIZE, FARM_SIZE], [this.workshop, 3, 2],
      [this.power?.generator, 2, 2],
      ...Object.values(this.industry).map(site => [site, 2, 2]),
      ...(this.power?.poles ?? []).map(pole => [pole, 1, 1]),
      ...this.extraPiles.map(pile => [pile, STOCKPILE_SIZE, STOCKPILE_SIZE]),
      [this.district?.site, STOCKPILE_SIZE, STOCKPILE_SIZE],
      [this.market.post, STOCKPILE_SIZE, STOCKPILE_SIZE],
      ...this.fields.map(field => [field, FARM_SIZE, FARM_SIZE]),
      ...this.homeSites().map(shelter => [shelter, STOCKPILE_SIZE, STOCKPILE_SIZE]),
      [this.outpost, STOCKPILE_SIZE, STOCKPILE_SIZE], [this.motorDepot, STOCKPILE_SIZE, STOCKPILE_SIZE],
    ];
    return boxes.filter(([site]) => site?.tile).map(([site, width, depth]) =>
      ({ tile: site.tile, width, depth, orientation: frontierOrientation(site) }));
  }

  // Every tile under a placed structure, as frontierKey strings. A route search asks walkable()
  // for thousands of tiles, and each ask used to rebuild every footprint, so the set is kept
  // until a structure is placed, moved or turned (the key holds each site and its tile).
  blockedTiles() {
    const boxes = this.structureFootprints();
    const key = [boxes.length];
    for (const box of boxes) key.push(box.tile, box.width, box.depth, box.orientation);
    const cached = this.blockedCache;
    if (cached && cached.key.length === key.length && cached.key.every((value, index) => value === key[index])) return cached.blocked;
    const blocked = new Set();
    for (const box of boxes) {
      for (const point of frontierFootprint(box.tile, box.width, box.depth, box.orientation)) blocked.add(frontierKey(point));
    }
    this.blockedCache = { key, blocked };
    return blocked;
  }

  walkable(tile, extra, blocked = this.blockedTiles()) {
    const [x, y] = tile;
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.map.width && y < this.map.height
      && (this.surface(x, y) === "land" || this.bridgeAt(tile))
      && !this.closedTiles.has(frontierKey(tile))
      && !blocked.has(frontierKey(tile))
      && !(extra && frontierFootprint(extra[0], extra[1], extra[2], extra[3] ?? 0).some(point => frontierSameTile(point, tile)));
  }

  setTileClosed(x, y, closed) {
    const tile = [x, y];
    const key = frontierKey(tile);
    if (closed === this.closedTiles.has(key)) return;
    if (closed && (!this.walkable(tile) || this.workers.some(worker => frontierSameTile(worker.tile, tile)
      || (worker.nextTile && frontierSameTile(worker.nextTile, tile))))) throw new Error("That tile is occupied or impassable.");
    if (closed) this.closedTiles.add(key);
    else this.closedTiles.delete(key);
    this.cache.clear();
    this.navigationRevision++;
    if (this.continuity.startedTick !== null) this.continuity.dirty = "access changed";
  }

  route(from, to, footprint, cached = true) {
    const key = frontierKey(from) + "|" + frontierKey(to);
    if (cached && this.cache.has(key)) return this.cache.get(key);
    const blocked = this.blockedTiles();
    if (!this.walkable(from, footprint, blocked) || !this.walkable(to, footprint, blocked)) return null;
    const queue = [from];
    const parents = new Map([[frontierKey(from), null]]);
    let result = null;
    for (let i = 0; i < queue.length; i++) {
      const point = queue[i];
      if (frontierSameTile(point, to)) {
        result = [];
        for (let at = point; parents.get(frontierKey(at)); at = parents.get(frontierKey(at))) result.unshift(at);
        break;
      }
      for (const [dx, dy] of frontierSteps) {
        const next = [point[0] + dx, point[1] + dy];
        const id = frontierKey(next);
        if (!parents.has(id) && this.walkable(next, footprint, blocked)) {
          parents.set(id, point);
          queue.push(next);
        }
      }
    }
    if (cached) this.cache.set(key, result);
    return result;
  }

  // `options.orientations` tries only those turns (the blueprint check); `options.except` is a blueprint id whose own tiles are free.
  chooseFootprint(kind = "stockpile", demand = [], siteList = null, options = {}) {
    const size = kind === "farm" ? FARM_SIZE : STOCKPILE_SIZE;
    const width = kind === "bench" ? BENCH_WIDTH : kind === "workshop" ? 3 : kind === "pole" ? 1 : size;
    const depth = kind === "bench" || kind === "pole" ? 1 : size;
    const locations = siteList || this.map.sites[kind];
    if (!locations?.length) return null;
    const sites = [this.project, this.bench, this.farm, this.workshop, this.power?.generator, ...(this.power?.poles ?? []),
      ...this.extraPiles, ...Object.values(this.industry), this.district?.site, this.market.post, ...this.fields, ...this.homeSites(), this.outpost, this.motorDepot].filter(Boolean);
    const reserved = this.blueprints.length ? this.blueprintTiles(options.except) : null;
    // I2 Freight ticket 7: no site covers the wagon's haul road (frontier/wagon.js).
    const haulKeys = this.haulKeys();
    // I1 ticket 1: sand bars the camp still reaches stay in reach (v8 5150's stations boxed its shore in, so it never
    // fired glass for the field lab or gathered Drainage's sand).
    const sand = this.glassOn() ? this.nodes.filter(node => node.item === "Sand" && this.route(this.map.camp, node.tile) !== null).map(node => node.tile) : [];
    // I2 Freight ticket 11: so do stone, clay and ore deposits (v8 197's battery bank closed the last gap past the joinery
    // and the stone, and the relay stalled). One deposit per cluster; checked only for the best site, then the next best
    // (a check per candidate cost large maps 5 ms a tick); only a route the footprint crosses is searched again.
    let deposits = null;
    const keepsDeposits = ({ tile, orientation }) => {
      if (!deposits) {
        deposits = [];
        for (const node of this.nodes) {
          if (!["Stone", "Clay", "Ore"].includes(node.item) || node.district || node.remaining <= 0
            || deposits.some(kept => this.kingDistance(kept.to, node.tile) <= 3)) continue;
          const path = this.route(this.map.camp, node.tile);
          if (path) deposits.push({ to: node.tile, path: new Set(path.map(frontierKey)) });
        }
      }
      const footprint = frontierFootprint(tile, width, depth, orientation);
      const draft = [tile, width, depth, orientation];
      return !deposits.some(deposit => footprint.some(point => deposit.path.has(frontierKey(point))) && this.route(this.map.camp, deposit.to, draft, false) === null);
    };
    // M6.5 Relay ticket 10: a site never cuts a worker off from the job under way (v8 197's leach walled in a fisher, and
    // the save refused the stranded job). Only a route the footprint crosses is searched again.
    const jobs = this.workers.filter(worker => worker.job).map(worker => {
      const from = worker.nextTile || worker.tile;
      const to = this.jobTile(worker);
      return { from, to, path: new Set(this.route(from, to)?.map(frontierKey) ?? []) };
    }).filter(job => job.path.size);
    const score = (tile, orientation) => {
      const entrance = frontierEntrance(tile, width, depth, orientation);
      const footprint = frontierFootprint(tile, width, depth, orientation);
      const draft = [tile, width, depth, orientation];
      // M6 Research ticket 9: the crew marks sites only on known ground; the map edge's road-in sites are always open.
      if (!footprint.every(point => this.walkable(point) && !this.bridgeAt(point) && (kind === "waystation" || this.tileKnown(point)))
        || footprint.some(point => frontierSameTile(point, this.map.camp)
          || sites.some(site => frontierSameTile(point, site.entrance))
          || this.nodes.some(node => frontierSameTile(node.tile, point)) || reserved?.has(frontierKey(point)) || haulKeys?.has(frontierKey(point)))) return null;
      if (jobs.some(job => footprint.some(point => job.path.has(frontierKey(point))) && this.route(job.from, job.to, draft, false) === null)) return null;
      const approach = this.workers.map(worker => this.route(worker.nextTile || worker.tile, entrance, draft, false));
      const delivery = kind !== "stockpile" ? this.route(this.project.entrance, entrance, draft, false) : [];
      if (kind === "farm" && !(options.drained ? this.fieldWaterAccess(entrance) : this.farmWaterAccess(entrance))) return null;
      if (sites.some(site => this.route(entrance, site.entrance, draft, false) === null)) return null;
      if (approach.some(path => path === null) || this.workers.some(worker => !this.walkable(worker.tile, draft))
        || delivery === null || (this.configuration.generatorVersion < 5 || this.closedTiles.size)
          && !this.nodes.every(node => this.route(entrance, node.tile, draft, false) !== null)) return null;
      // A candidate that cuts the entrance off from a demanded tile (sand, clay) is no site at all.
      if ([...demand, ...sand].some(stop => this.route(entrance, stop, draft, false) === null)) return null;
      const haul = demand.reduce((sum, stop) => sum + this.route(entrance, stop, draft, false).length, 0);
      return { tile, entrance, orientation, haul, distance: approach.reduce((sum, path) => sum + path.length, 0) + delivery.length * 2 + haul * 4 };
    };
    const best = candidates => candidates.filter(Boolean).sort((a, b) => a.distance - b.distance || a.orientation - b.orientation).find(keepsDeposits) || null;
    // South stays the default so existing layouts do not move. A turned site is used only
    // when no south-facing site works, so rotation fills gaps without reshuffling the colony.
    if (options.orientations) return best(locations.flatMap(tile => options.orientations.map(orientation => score(tile, orientation))));
    const south = best(locations.map(tile => score(tile, 0)));
    if (south) return south;
    return best(locations.flatMap(tile => [1, 2, 3].map(orientation => score(tile, orientation))));
  }

  say(from, message) {
    // The same line was pushed on every crop cycle, so the radio filled with 35 copies of
    // "The Frontier crop is ready to harvest" and nothing else. Repeat a line only when it says
    // something new; each entry also records the tick it was said.
    if (this.messages[0]?.from === from && this.messages[0]?.message === message) {
      this.messages[0].count = (this.messages[0].count ?? 1) + 1;
      this.messages[0].tick = this.tick;
      return;
    }
    this.messages.unshift({ from, message, tick: this.tick });
    this.messages.length = Math.min(35, this.messages.length);
  }

  note(type, worker, details) {
    this.events.push({ id: this.sequence++, tick: this.tick, type, worker: worker?.name ?? null, ...details });
    if (this.events.length > 64) this.events.shift();
  }

  propose(worker) {
    const free = this.workers.reduce((sum, member) => sum + FRONTIER_CAPACITY - countSlots(member.cargo), 0);
    if (this.project || free >= 16) return;
    const site = this.chooseFootprint();
    if (!site) return;
    this.project = {
      tile: site.tile, entrance: site.entrance, orientation: site.orientation, sponsor: worker.name, status: "supplying", proposedTick: this.tick,
      reason: `The crew has only ${free} free carry slots in total and nowhere to unload gathered supplies.`,
      staged: { Wood: 0, Stone: 0 }, work: 0, trips: 0,
    };
    this.cache.clear();
    this.navigationRevision++;
    this.note("proposed", worker, { tile: [...site.tile] });
    this.say(worker.name, "We need somewhere to unload materials. I marked a reachable stockpile site.");
  }
}

// Each system file adds its methods with frontierMixin(FrontierColony, class { ... }).
// Methods keep class semantics (non-enumerable); a duplicate name is an error.
function frontierMixin(target, source) {
  const copy = (to, from, skip) => {
    for (const key of Object.getOwnPropertyNames(from)) {
      if (skip.includes(key)) continue;
      if (Object.prototype.hasOwnProperty.call(to, key)) throw new Error("FrontierColony already has " + key);
      Object.defineProperty(to, key, Object.getOwnPropertyDescriptor(from, key));
    }
  };
  copy(target.prototype, source.prototype, ["constructor"]);
  copy(target, source, ["length", "name", "prototype"]);
}
