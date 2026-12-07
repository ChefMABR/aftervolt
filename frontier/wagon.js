"use strict";

// I2 Freight ticket 7: the motor wagon (docs/context/freight.md). With the motor depot standing and the second camp marked:
// - Bill: WAGON_BILL (Alloy, Boards, Fittings), set aside a piece at a time, then one hand assembles it at the depot
//   (job stage `wagon`). Meanwhile the road crew paves the haul road, depot to second camp, before the busy tiles
//   (`haulRoadTile`, read by roads.js; the road cap does not count it).
// - Driving: road and bridge tiles only (`wagonPath`), WAGON_PACE times walking speed, no driver. It burns 1 spirit per
//   WAGON_TILES_PER_SPIRIT tiles from its own can, filled at the depot's spirit tank before each trip with the trip there
//   and back plus WAGON_RESERVE_TILES (less what is on board). Short of that, or with no road through, it waits
//   (`wagon.wait` says why) and the crew keeps carrying the depot home on foot.
// - A trip: it leaves once the second camp's depot holds WAGON_MIN_LOAD, loads up to WAGON_LOAD there, drives home and
//   unloads into the stockpiles (what does not fit stays on board until there is room).
// State `colony.wagon`, null until the bill starts, saved as `save.wagon` only with freight on.
const WAGON_BILL = Object.freeze({ Alloy: 4, Boards: 6, Fittings: 4 });
const WAGON_PAID = Object.freeze({ Alloy: "alloy", Boards: "boards", Fittings: "fittings" });
const WAGON_WORK = 400;
const WAGON_LOAD = 32;
const WAGON_PACE = 3;
const WAGON_TILES_PER_SPIRIT = 100;
const WAGON_RESERVE_TILES = 10;
const WAGON_MIN_LOAD = 12;
const WAGON_STOP = 120;
// A smaller load goes once it has waited this share of a day at home (the depot's hands may be slow to fill it).
const WAGON_IDLE_DAYS = 0.5;
const WAGON_LEGS = Object.freeze(["paying", "paid", "home", "out", "loading", "back", "unloading"]);

const frontierWagon = () => ({ leg: "paying", alloy: 0, boards: 0, fittings: 0, path: [], progress: 0, stop: 0, idle: 0,
  cargo: Object.fromEntries(OUTPOST_ITEMS.map(item => [item, 0])), fuelled: 0, driven: 0, loads: 0, wait: null });

frontierMixin(FrontierColony, class {
  wagonOn() { return this.motorOn() && this.depotLive() && Boolean(this.outpost); }

  wagonBuilt() { return Boolean(this.wagon) && !["paying", "paid"].includes(this.wagon.leg); }

  wagonHeld(item) { return this.wagon?.cargo[item] ?? 0; }

  // Tiles the spirit in the wagon's can still covers, and whole units of it left.
  wagonTilesLeft() { return this.wagon ? this.wagon.fuelled * WAGON_TILES_PER_SPIRIT - this.wagon.driven : 0; }
  wagonFuel() { return Math.floor(this.wagonTilesLeft() / WAGON_TILES_PER_SPIRIT); }

  // Where the wagon stands: the depot at home, else its place on the path.
  wagonTile() {
    const wagon = this.wagon;
    if (!this.wagonBuilt()) return null;
    if (!wagon.path.length) return wagon.leg === "loading" ? this.outpost.entrance : this.motorDepot.entrance;
    return wagon.path[Math.min(wagon.path.length - 1, Math.floor(wagon.progress))];
  }

  // Where to draw it: a tile-centre point between path tiles and the way it faces.
  wagonPlace() {
    const wagon = this.wagon;
    const at = this.wagonTile();
    if (!at) return null;
    const index = Math.floor(wagon.progress);
    const from = wagon.path[index] ?? at;
    const to = wagon.path[index + 1] ?? from;
    const part = wagon.path.length ? wagon.progress - index : 0;
    const [dx, dy] = to === from ? [1, 0] : [to[0] - from[0], to[1] - from[1]];
    return { x: from[0] + 0.5 + (to[0] - from[0]) * part, y: from[1] + 0.5 + (to[1] - from[1]) * part, dx, dy };
  }

  drivable(tile, ends) {
    return ends.some(end => frontierSameTile(end, tile)) || this.walkable(tile) && (this.roadAt(tile) || this.bridgeAt(tile));
  }

  // A road-only route from `from` to `to` (both included), or null.
  wagonPath(from, to) {
    const ends = [from, to];
    const queue = [from];
    const parents = new Map([[frontierKey(from), null]]);
    for (let i = 0; i < queue.length; i++) {
      const point = queue[i];
      if (frontierSameTile(point, to)) {
        const path = [];
        for (let at = point; at; at = parents.get(frontierKey(at))) path.unshift(at);
        return path;
      }
      for (const [dx, dy] of frontierSteps) {
        const next = [point[0] + dx, point[1] + dy];
        if (!parents.has(frontierKey(next)) && this.drivable(next, ends)) { parents.set(frontierKey(next), point); queue.push(next); }
      }
    }
    return null;
  }

  // The haul road, depot to second camp: the road the wagon already reaches from the depot, then the walking route on from
  // its nearest tile to the camp. `tiles` is the whole line (sites keep off it), `next` the first unpaved tile, or null
  // once the wagon can drive through. Kept per tick and road count.
  haulRoad() {
    const key = `${this.tick}|${this.roads.tiles.length}|${this.roads.paid.length}|${this.navigationRevision}`;
    if (this.haulCache?.key === key) return this.haulCache;
    const ends = [this.motorDepot.entrance, this.outpost.entrance];
    const reach = new Map([[frontierKey(ends[0]), null]]);
    const queue = [ends[0]];
    for (let i = 0; i < queue.length; i++) {
      for (const [dx, dy] of frontierSteps) {
        const next = [queue[i][0] + dx, queue[i][1] + dy];
        if (!reach.has(frontierKey(next)) && this.drivable(next, ends)) { reach.set(frontierKey(next), queue[i]); queue.push(next); }
      }
    }
    let end = reach.has(frontierKey(ends[1])) ? ends[1] : null;
    const path = [];
    if (!end) {
      const parents = new Map(queue.map(point => [frontierKey(point), null]));
      for (let i = 0; i < queue.length && !end; i++) {
        for (const [dx, dy] of frontierSteps) {
          const next = [queue[i][0] + dx, queue[i][1] + dy];
          if (parents.has(frontierKey(next)) || !this.walkable(next)) continue;
          parents.set(frontierKey(next), queue[i]);
          queue.push(next);
          if (frontierSameTile(next, ends[1])) { end = next; break; }
        }
      }
      for (let at = end; at && !reach.has(frontierKey(at)); at = parents.get(frontierKey(at))) path.unshift(at);
      end = path.length ? parents.get(frontierKey(path[0])) : null;
    }
    for (let at = end; at; at = reach.get(frontierKey(at))) path.unshift(at);
    const taken = this.roadTaken();
    const next = reach.has(frontierKey(ends[1])) ? null : path.find(point => !taken.has(frontierKey(point)) && !this.bridgeAt(point) && this.tileKnown(point)) ?? null;
    const cache = { key, tiles: new Set(path.map(frontierKey)), next };
    Object.defineProperty(this, "haulCache", { value: cache, writable: true, configurable: true, enumerable: false });
    return cache;
  }

  // The haul road's next tile to pave (roads.js pays it before the busy tiles, outside the road cap), or null.
  haulRoadTile() {
    if (!this.wagonOn() || !this.roadsOn() || this.roads.tiles.length + this.roads.paid.length >= ROAD_CAP + ROAD_HAUL_MAX) return null;
    return this.haulRoad().next;
  }

  // Tiles no site may cover: the haul road (colony.js chooseFootprint).
  haulKeys() {
    if (!this.wagonOn()) return null;
    // Ticket 10: the canal's landings and cut too (frontier/canal.js).
    const canal = this.canal;
    return canal ? new Set([...this.haulRoad().tiles, frontierKey(canal.home.landing), frontierKey(canal.far.landing), ...canal.cut.map(frontierKey)]) : this.haulRoad().tiles;
  }

  // Spirit a round trip burns, on the current road.
  // Spirit to add before a round trip on this path, after what the can still holds.
  wagonTripSpirit(path) { return Math.ceil(Math.max(0, 2 * (path.length - 1) + WAGON_RESERVE_TILES - this.wagonTilesLeft()) / WAGON_TILES_PER_SPIRIT); }

  advanceWagon() {
    if (!this.wagonOn()) return;
    if (!this.wagon) {
      this.wagon = frontierWagon();
      return;
    }
    const wagon = this.wagon;
    if (wagon.leg === "paying") {
      if (this.tick % 30 !== 0) return;
      for (const [item, key] of Object.entries(WAGON_PAID)) {
        if (wagon[key] < WAGON_BILL[item] && this.freeStock(item) >= 2) { this.takeStored(item); wagon[key]++; }
      }
      if (Object.entries(WAGON_PAID).every(([item, key]) => wagon[key] === WAGON_BILL[item])) wagon.leg = "paid";
      return;
    }
    if (wagon.leg === "paid") return;
    if (wagon.leg === "home") return this.dispatchWagon();
    if (wagon.leg === "loading" || wagon.leg === "unloading") {
      if (wagon.stop > 0) { wagon.stop--; return; }
      if (wagon.leg === "loading") return this.loadWagon();
      return this.unloadWagon();
    }
    this.driveWagon();
  }

  dispatchWagon() {
    const wagon = this.wagon;
    if (this.tick % 30 !== 0) return;
    const path = this.wagonPath(this.motorDepot.entrance, this.outpost.entrance);
    if (!path) { wagon.wait = "road"; return; }
    wagon.wait = null;
    const load = this.depotTotal();
    // A worked-out camp's last few go at once, so the camp can move on (freight-recovery.js moveOutpost).
    const last = load > 0 && !this.outpostNodes(this.outpost.entrance).length && !this.workers.some(({ job }) => job?.purpose === "outpost-haul");
    wagon.idle = load >= OUTPOST_HAUL_MIN ? wagon.idle + 30 : 0;
    if (load < WAGON_MIN_LOAD && !last && wagon.idle < WAGON_IDLE_DAYS * this.dayTicks() * 60) return;
    // I2 Freight ticket 11: no trip while the camp's store has no room for the load (it would wait at the depot for days).
    if (this.piles().filter(entry => entry.inventory).reduce((sum, pile) => sum + Math.max(0, this.stockpileFree(pile.id)), 0) < Math.min(load, WAGON_LOAD)) { wagon.wait = "storage"; return; }
    const need = this.wagonTripSpirit(path);
    if (need > 0 && this.fluidHeld("Spirit") < need) { wagon.wait = "spirit"; return; }
    if (need > 0) { this.fluidUse("Spirit", need, "wagon"); wagon.fuelled += need; }
    Object.assign(wagon, { leg: "out", path, progress: 0, idle: 0 });
  }

  driveWagon() {
    const wagon = this.wagon;
    const before = Math.floor(wagon.progress);
    const next = wagon.path[before + 1];
    const goal = wagon.path[wagon.path.length - 1];
    // A tile closed or built over ahead: find another road from here, or wait for one.
    if (next && !this.drivable(next, [goal])) {
      if (this.tick % 30 !== 0) return;
      const path = this.wagonPath(wagon.path[before], goal);
      wagon.wait = path ? null : "road";
      if (path) Object.assign(wagon, { path, progress: 0 });
      return;
    }
    // Out of spirit before the next tile: stranded where it stands (ticket 8 brings a can).
    if (wagon.driven + 1 > wagon.fuelled * WAGON_TILES_PER_SPIRIT && Math.floor(wagon.progress + WAGON_PACE * 1.9 / 60) > before) {
      wagon.wait = "spirit";
      return;
    }
    wagon.progress = Math.min(wagon.path.length - 1, wagon.progress + WAGON_PACE * 1.9 / 60);
    wagon.driven += Math.floor(wagon.progress) - before;
    if (wagon.progress < wagon.path.length - 1) return;
    Object.assign(wagon, { leg: wagon.leg === "out" ? "loading" : "unloading", path: [], progress: 0, stop: WAGON_STOP });
  }

  // Fullest depot heaps first, up to the wagon's slots.
  loadWagon() {
    const wagon = this.wagon;
    // What a walker already set out to carry home stays for them (a camp's last few may go both ways).
    const free = item => this.outpostHeld(item) - this.workers.reduce((sum, { job }) => sum + (job?.purpose === "outpost-haul" && job.stage === "pickup" && job.item === item ? job.count : 0), 0);
    for (const item of [...OUTPOST_ITEMS].sort((a, b) => free(b) - free(a))) {
      const count = Math.max(0, Math.min(free(item), WAGON_LOAD - countSlots(wagon.cargo)));
      this.outpost.depot[item] -= count;
      wagon.cargo[item] += count;
    }
    const path = this.wagonPath(this.outpost.entrance, this.motorDepot.entrance);
    if (!path) { wagon.wait = "road"; return; }
    Object.assign(wagon, { leg: "back", path, progress: 0, wait: null });
  }

  unloadWagon() {
    const wagon = this.wagon;
    for (const item of OUTPOST_ITEMS) {
      for (const pile of this.piles().filter(entry => entry.inventory)) {
        const put = Math.min(wagon.cargo[item], Math.max(0, this.stockpileFree(pile.id)));
        pile.inventory[item] += put;
        wagon.cargo[item] -= put;
      }
    }
    if (countSlots(wagon.cargo)) { wagon.wait = "storage"; wagon.stop = 30; return; }
    wagon.loads++;
    Object.assign(wagon, { leg: "home", wait: null });
    this.note("wagon-unloaded", null, { loads: wagon.loads });
  }

  // The wagon runs the depot home itself while it has a road and can fill its can.
  wagonRunning() { return this.wagonBuilt() && !this.wagon.wait; }

  // One hand assembles the paid wagon at the depot.
  chooseWagonWork(worker) {
    if (this.wagon?.leg !== "paid" || this.workers.some(({ job }) => job?.stage === "wagon") || this.route(worker.tile, this.motorDepot.entrance) === null) return false;
    worker.job = { stage: "wagon", purpose: "wagon", tile: [...this.motorDepot.entrance], work: 0 };
    return true;
  }

  finishWagon(worker) {
    worker.job = null;
    this.wagon.leg = "home";
    this.note("wagon-built", worker, {});
    this.say(worker.name, "The motor wagon runs. It will fetch the second camp's depot along the road.");
  }

  // Bench, workshop and furnace targets: what the wagon's bill still owes.
  wagonOwed(item) { return this.wagonOn() && (this.wagon?.leg ?? "paying") === "paying" ? WAGON_BILL[item] - (this.wagon?.[WAGON_PAID[item]] ?? 0) : 0; }

  wagonLabel() { return "Assembling the motor wagon"; }

  wagonWaitText() {
    const wait = this.wagon?.wait;
    return wait === "spirit" ? "The wagon waits for spirit." : wait === "road" ? "The wagon waits for a road through." : wait === "storage" ? "The wagon waits for room in storage." : null;
  }
});

// Load section, after the depot (accounting reads it): the wagon only with freight on and the depot built; its bill paid
// in order; a path of neighbouring map tiles; cargo the second camp holds, within its slots; spirit loaded is spirit used.
function saveWagonBlock(ctx) {
  const { inventory, pair, record, run, save, valid, whole } = ctx;
  const used = save.fluids?.used?.wagon ?? 0;
  if (!run.freightOn() || save.wagon === undefined || save.wagon === null) {
    valid((save.wagon === undefined || run.freightOn() && save.wagon === null) && used === 0, "wagon record");
    return;
  }
  const saved = save.wagon;
  const keys = "leg,alloy,boards,fittings,path,progress,stop,idle,cargo,fuelled,driven,loads,wait";
  const paid = record(saved) && Object.entries(WAGON_PAID).every(([item, key]) => whole(saved[key]) && saved[key] <= WAGON_BILL[item]);
  const full = paid && Object.entries(WAGON_PAID).every(([item, key]) => saved[key] === WAGON_BILL[item]);
  const path = record(saved) && Array.isArray(saved.path) && saved.path.every(pair) && saved.path.every(([x, y], index) => x >= 0 && y >= 0 && x < run.map.width && y < run.map.height
    && (index === 0 || Math.abs(x - saved.path[index - 1][0]) + Math.abs(y - saved.path[index - 1][1]) === 1));
  const moving = record(saved) && ["out", "back"].includes(saved.leg);
  valid(record(saved) && Object.keys(saved).join() === keys && run.motorDepot?.status === "built" && run.outpost !== null && WAGON_LEGS.includes(saved.leg)
    && paid && (saved.leg === "paying" || full) && path && (moving ? saved.path.length >= 2 : saved.path.length === 0)
    && typeof saved.progress === "number" && saved.progress >= 0 && (moving ? saved.progress <= saved.path.length - 1 : saved.progress === 0)
    && whole(saved.stop) && saved.stop <= WAGON_STOP && whole(saved.idle) && (saved.leg === "home" || saved.idle === 0) && inventory(saved.cargo, OUTPOST_ITEMS) && countSlots(saved.cargo) <= WAGON_LOAD
    && whole(saved.fuelled) && whole(saved.driven) && whole(saved.loads) && saved.fuelled + savedCanSpirit(save) === used
    && saved.driven <= saved.fuelled * WAGON_TILES_PER_SPIRIT
    && [null, "spirit", "road", "storage"].includes(saved.wait)
    && (["paying", "paid"].includes(saved.leg) ? saved.fuelled === 0 && saved.driven === 0 && countSlots(saved.cargo) === 0 : true), "wagon record");
  run.wagon = { ...saved, path: saved.path.map(tile => [...tile]), cargo: { ...saved.cargo } };
}

// Load check for assembling the wagon (saveJobOther).
function validWagonJob(run, saved, ctx) {
  const { between, pair } = ctx;
  const { job } = saved;
  return run.wagon?.leg === "paid" && job.purpose === "wagon" && pair(job.tile) && frontierSameTile(job.tile, run.motorDepot.entrance)
    && between(job.work, 0, run.workTicks(WAGON_WORK)) && job.work < run.workTicks(WAGON_WORK) && Object.keys(job).length === 4;
}
