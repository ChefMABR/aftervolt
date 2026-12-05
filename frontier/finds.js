"use strict";

// M6 Research ticket 10 `finds`. With `fog: true` the fog hides finds as well as deposits, placed once when the run
// starts (the same map and flags always give the same finds; `findSites`):
// - Caches: a one-off stash (fittings, seed, or scrap in a salvage run) left on open ground. A cache is a deposit node
//   (`cache: true`) that never grows back; once in sight and the field lab stands, a free worker carries fittings or scrap
//   to storage (purpose `cache`), the farm plants from a seed cache like wild seed, and a project's samples or the salvage bench may take
//   from it like any deposit.
// - Ruins (research runs only): an old survey camp's field notes. A free worker walks out and searches a ruin in sight
//   (job stage `scout`, purpose `ruin`); one find trip (cache or ruin) at a time, none before the field lab; each searched ruin is one set of field notes, and a set is worth half a
//   write-up: once a project's paper is in, a set left over does half its write-up (`useFieldNotes`), one per project.
// - Survey charts: while the caravan is camped, once a visit, the crew buys a chart for CHART_PRICE credits within half
//   of what it holds, when an item has no known source or, once the field lab stands, a find is still out of sight. The chart reveals the ground
//   round the nearest hidden deposit of that item, or the nearest hidden find (CHART_SIGHT).
// A find coming into sight is called in on the radio. Saved as `save.finds` (schema 20, fog runs only):
// `{ placed, searched, notes, charts }`: whether this run has caches and ruins (fog saves from before schema 20 have
// none), the ruins searched, the techs field notes went into, and the caravan visits a chart was bought on.
// Art: finds-art.js (a pin over a find in sight, a crate with a glint for a cache, a broken wall for a ruin).
const FIND_CACHES = Object.freeze([
  { item: "Fittings", count: 4 }, { item: "Seed", count: 4 }, { item: "Scrap", count: 6 }, { item: "Fittings", count: 3 },
]);
const FIND_RUINS = 3;
// Finds lie past the start, within FIND_REACH tiles of camp, at least FIND_SPACING apart.
const FIND_REACH = 42;
const FIND_SPACING = 9;
const CHART_PRICE = 6;
const CHART_SIGHT = 7;
const FINDS_KEYS = "placed,searched,notes,charts";

frontierMixin(FrontierColony, class {
  // Where this run's finds lie: { ruins: [{ id, tile }], caches: [{ id, item, count, tile }] }. Found once (kept off the
  // colony's own keys); a fog save from before schema 20 clears them (saveFindsBlock).
  findSites() {
    if (this.findCache) return this.findCache;
    const sites = { ruins: [], caches: [] };
    if (this.fogOn()) {
      const spots = this.findSpots();
      const taken = [];
      const pick = (want, ok) => {
        const chosen = [];
        for (const spot of spots) {
          if (chosen.length === want) break;
          if (!ok(spot) || taken.some(tile => Math.hypot(tile[0] - spot[0], tile[1] - spot[1]) < FIND_SPACING)
            || this.route(this.map.camp, spot) === null) continue;
          taken.push(spot);
          chosen.push(spot);
        }
        return chosen;
      };
      if (this.researchOn()) {
        const foundry = typeof this.map.biomeAt === "function" ? pick(FIND_RUINS, ([x, y]) => this.map.biomeAt(x, y) === "foundry") : [];
        const ruins = [...foundry, ...pick(FIND_RUINS - foundry.length, () => true)];
        sites.ruins = ruins.map((tile, index) => ({ id: `ruin-${index + 1}`, tile }));
      }
      const stash = FIND_CACHES.map(entry => entry.item === "Scrap" && !this.salvageOn() ? { item: "Seed", count: 4 } : entry);
      sites.caches = pick(stash.length, () => true).map((tile, index) => ({ id: `cache-${index + 1}`, ...stash[index], tile }));
    }
    this.setFindSites(sites);
    return sites;
  }

  setFindSites(sites) {
    Object.defineProperty(this, "findCache", { value: sites, writable: true, configurable: true, enumerable: false });
  }

  // Open land past the start and within reach, clear of the map's sites and deposits, in a fixed order mixed by the
  // map seed (so finds are spread out, not ringed round camp).
  findSpots() {
    const { width, height, camp } = this.map;
    const start = this.fogStart();
    const taken = new Set(this.nodes.map(node => frontierKey(node.tile)));
    for (const sites of Object.values(this.map.sites)) {
      for (const [x, y] of sites) for (const point of frontierFootprint([x, y], 3, 3, 0)) taken.add(frontierKey(point));
    }
    const seed = this.configuration.seed >>> 0;
    const mix = (x, y) => {
      let value = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ seed) >>> 0;
      value = Math.imul(value ^ value >>> 16, 0x7feb352d) >>> 0;
      return (value ^ value >>> 15) >>> 0;
    };
    const spots = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x - camp[0], y - camp[1]);
      if (start[y * width + x] || distance > FIND_REACH || taken.has(frontierKey([x, y])) || this.surface(x, y) !== "land"
        || !this.walkable([x, y])) continue;
      spots.push({ tile: [x, y], order: mix(x, y) });
    }
    return spots.sort((a, b) => a.order - b.order).map(spot => spot.tile);
  }

  // The caches as deposit nodes, after the fishing grounds (colony.js), so every other node keeps its index.
  cacheNodes() {
    return this.findSites().caches.map(({ id, item, count, tile }) => ({ id, item, tile: [...tile], capacity: count, remaining: count,
      recovery: 0, recoveryTick: null, gathered: 0, cache: true }));
  }

  findsState() {
    if (!this.finds) this.finds = { placed: true, searched: [], notes: [], charts: [] };
    return this.finds;
  }

  // Ruins in sight that nobody has searched yet.
  ruinsOpen() {
    if (!this.fogOn()) return [];
    const { searched } = this.findsState();
    return this.findSites().ruins.filter(ruin => !searched.includes(ruin.id) && this.tileKnown(ruin.tile));
  }

  // Field notes from searched ruins not yet put into a write-up.
  notesLeft() {
    if (!this.fogOn()) return 0;
    const { searched, notes } = this.findsState();
    return searched.length - notes.length;
  }

  ruinSearches() { return this.workers.filter(worker => worker.job?.stage === "scout" && worker.job.purpose === "ruin"); }

  // Workers out on a find: carrying in a cache or searching a ruin.
  findTrips() { return this.workers.filter(({ job }) => job?.purpose === "cache" || job?.stage === "scout" && job.purpose === "ruin"); }

  // Before scouting, once the field lab stands (or in a fog run without research) and one worker at a time (a long walk
  // out pulls a hand away from camp, and early on that cost the lab days): bring in a cache in sight, or search a ruin
  // in sight. Returns true when a job starts.
  chooseFind(worker) {
    if (!this.fogOn() || this.researchOn() && this.industry.lab?.status !== "commissioned" || this.findTrips().length) return false;
    for (const node of this.nodes) {
      // Seed has no place in storage: the farm plants from a seed cache like any wild seed.
      if (!node.cache || node.item === "Seed" || node.remaining <= this.nodeClaims(node) || !this.tileKnown(node.tile) || this.route(worker.tile, node.tile) === null) continue;
      const pile = this.piles().find(entry => entry.inventory && this.stockpileFree(entry.id) > 0 && this.route(node.tile, entry.entrance) !== null);
      const count = pile ? Math.min(3, FRONTIER_CAPACITY - countSlots(worker.cargo), node.remaining - this.nodeClaims(node), this.stockpileFree(pile.id)) : 0;
      if (count <= 0) continue;
      worker.job = { stage: "gather", purpose: "cache", item: node.item, count, node: node.id, work: 0, ...this.pileRef(pile) };
      return true;
    }
    if (worker.energy < SCOUT_ENERGY) return false;
    const ruin = this.ruinsOpen().find(entry => this.walkable(entry.tile) && this.route(worker.tile, entry.tile) !== null);
    if (!ruin) return false;
    worker.job = { stage: "scout", purpose: "ruin", tile: [...ruin.tile], work: 0 };
    return true;
  }

  // The search is done: one more set of field notes.
  searchRuin(worker) {
    const ruin = this.findSites().ruins.find(entry => frontierSameTile(entry.tile, worker.job.tile));
    worker.job = null;
    const state = this.findsState();
    if (!ruin || state.searched.includes(ruin.id)) return;
    state.searched.push(ruin.id);
    this.note("ruin-searched", worker, { ruin: ruin.id, tile: [...ruin.tile] });
    this.say(worker.name, this.researchOn() ? "Searched the ruin: an old survey camp's field notes. They will do half of a write-up at the field lab."
      : "Searched the ruin: an old survey camp's field notes.");
  }

  // A find just came into sight (scouting.js `reveal`): called in on the radio.
  spotFinds(fresh, who) {
    const { width } = this.map;
    const seen = ({ tile }) => fresh.has(tile[1] * width + tile[0]);
    const sites = this.findSites();
    for (const ruin of sites.ruins.filter(seen)) this.say(who, `Spotted a ruin at ${ruin.tile.join(",")}. Someone should search it.`);
    for (const cache of sites.caches.filter(seen)) {
      this.say(who, `Found a cache at ${cache.tile.join(",")}: ${cache.count} ${cache.item.toLowerCase()} left by someone before us.`);
    }
  }

  // A project's paper is in and the write-up is under way: a set of field notes does half of it, one set per project.
  useFieldNotes(project) {
    if (project.stage !== "write-up" || project.held.Paper < LAB_PAPER || this.notesLeft() <= 0) return;
    const state = this.findsState();
    if (state.notes.includes(project.tech)) return;
    const row = this.projectRow(project);
    const need = this.projectWork(row, "write-up");
    project.write = Math.min(need - 1, project.write + Math.ceil(need / 2));
    state.notes.push(project.tech);
    this.say("Camp", `The ruin's field notes went into the write-up on ${row.label}: half of it is done.`);
  }

  // Where a chart would look: the nearest hidden deposit of an item with no known source, else (once the field lab
  // stands, so the credits wait for real need early on) the nearest hidden find.
  chartTarget() {
    const [cx, cy] = this.map.camp;
    const near = tiles => tiles.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0] ?? null;
    const needs = this.scoutNeeds();
    const hidden = this.nodes.filter(node => !node.district && !node.cache && node.remaining > 0 && needs.includes(node.item) && !this.tileKnown(node.tile));
    if (hidden.length) return near(hidden.map(node => node.tile));
    if (this.industry.lab?.status !== "commissioned") return null;
    const { searched } = this.findsState();
    const sites = this.findSites();
    const finds = [...sites.ruins.filter(ruin => !searched.includes(ruin.id)), ...sites.caches.filter(cache => this.nodes.some(node => node.id === cache.id && node.remaining > 0))];
    return near(finds.map(find => find.tile).filter(tile => !this.tileKnown(tile)));
  }

  // End of every step: while the caravan is camped, buy one chart a visit when it shows something wanted.
  advanceFinds() {
    const { caravan, post } = this.market;
    if (post?.status !== "commissioned" || caravan.status !== "camped" || this.tick % 60 !== 0) return;
    const state = this.findsState();
    if (state.charts.at(-1) === caravan.visits || this.tradeBudget() < CHART_PRICE) return;
    const target = this.chartTarget();
    if (!target) return;
    this.market.treasury -= CHART_PRICE;
    this.market.spent += CHART_PRICE;
    state.charts.push(caravan.visits);
    this.note("chart-bought", null, { visit: caravan.visits, tile: [...target], price: CHART_PRICE });
    this.say("Camp", `Bought a survey chart from the caravan for ${CHART_PRICE} credits. It shows the ground near ${target.join(",")}.`);
    this.reveal(target, CHART_SIGHT);
  }
});

// Early, before the nodes: a fog run's finds block. Older fog saves (before schema 20) have no caches or ruins, so the
// colony drops the ones it placed; the block keeps that (`placed: false`) for later saves.
function saveFindsBlock(ctx) {
  const { record, run, save, valid } = ctx;
  if (!run.fogOn()) {
    valid(save.finds === undefined, "finds");
    return;
  }
  if (save.schemaVersion < 20) valid(save.finds === undefined, "legacy finds");
  const block = save.schemaVersion >= 20 ? save.finds : { placed: false, searched: [], notes: [], charts: [] };
  const ids = list => Array.isArray(list) && list.every(id => typeof id === "string") && new Set(list).size === list.length;
  valid(record(block) && Object.keys(block).join() === FINDS_KEYS && typeof block.placed === "boolean" && ids(block.searched) && ids(block.notes)
    && Array.isArray(block.charts) && block.charts.every((visit, index) => Number.isSafeInteger(visit) && visit > (block.charts[index - 1] ?? 0)), "finds");
  if (!block.placed) {
    const caches = new Set(run.findSites().caches.map(cache => cache.id));
    run.nodes = run.nodes.filter(node => !caches.has(node.id));
    run.setFindSites({ ruins: [], caches: [] });
  }
  const ruins = run.findSites().ruins.map(ruin => ruin.id);
  valid(block.searched.every(id => ruins.includes(id)) && block.notes.length <= block.searched.length
    && block.notes.every(id => run.researchTechs().some(row => row.id === id)), "finds");
  run.finds = { placed: block.placed, searched: [...block.searched], notes: [...block.notes], charts: [...block.charts] };
}

// After the crew and the market: one find trip at most, once the lab stands; ruin searches head for an unsearched ruin
// in sight; field notes went into
// learned techs or the project's write-up; charts were bought on caravan visits and paid for.
function saveFindsChecks(ctx) {
  const { between, paced, run, save, valid } = ctx;
  const searches = run.ruinSearches();
  valid(run.fogOn() || !searches.length, "ruin search");
  if (!run.fogOn()) return;
  const open = run.ruinsOpen().map(ruin => frontierKey(ruin.tile));
  const tiles = searches.map(worker => frontierKey(worker.job.tile));
  valid(run.findTrips().length <= 1 && (!run.findTrips().length || !run.researchOn() || run.industry.lab?.status === "commissioned")
    && new Set(tiles).size === tiles.length && searches.every(({ job }) => open.includes(frontierKey(job.tile))
    && between(job.work, 0, paced(SCOUT_WORK)) && job.work < paced(SCOUT_WORK) && Object.keys(job).length === 4), "ruin search");
  const { notes, charts } = run.findsState();
  const project = run.labProject();
  const known = save.research?.known;
  valid(notes.every(id => project?.tech === id ? ["write-up", "review"].includes(project.stage) : Array.isArray(known) && known.includes(id)), "field notes");
  valid(charts.every(visit => visit <= run.market.caravan.visits) && charts.length * CHART_PRICE <= run.market.spent, "survey charts");
  // M6.5 Relay ticket 3: the relay footing's rubble is a cache too (frontier/relay.js).
  valid(run.nodes.every(node => !node.cache || node.id === RELAY_RUBBLE || run.findSites().caches.some(cache => cache.id === node.id)), "caches");
}
