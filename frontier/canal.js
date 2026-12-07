"use strict";

// I2 Freight ticket 10: canal freight (docs/context/freight.md). With Canal freight known and the second camp standing:
// - Plan (every quarter day while there is none): a home landing on the shore nearest the motor depot and a far landing
//   on the shore nearest the second camp, joined by water and at most CUT_MAX dug land tiles (the cut). Only where the
//   barge (BARGE_PACE times walking) would beat the walk between the depots.
// - Bill: CANAL_BILL (two plank landings and the barge), set aside a piece at a time; then one hand at a time digs the
//   cut, a tile at a time from it or the bank beside it (stage `cut`; a plank footbridge keeps it walkable), and builds
//   the barge (stage `barge`).
// - The barge is poled (no spirit): it leaves home once the second camp's depot holds BARGE_MIN_LOAD (or a smaller load
//   after half a day) while the wagon is not out for it, loads up to BARGE_LOAD at the far landing, and unloads home.
//   If the second camp moves (ticket 11), an unpaid plan is drawn again for it, and a built canal takes a new far landing
//   on water the barge already reaches, where that still beats the walk; otherwise the barge stays home.
// State `colony.canal`, null until planned, saved as `save.canal` only with freight on.
const CUT_MAX = 6;
const CUT_WORK = 400;
const BARGE_WORK = 400;
const BARGE_LOAD = 48;
const BARGE_PACE = 2;
const BARGE_MIN_LOAD = 16;
const LANDING_REACH = 12;
const CANAL_BILL = Object.freeze({ Boards: 16, Fittings: 4, "Roofing felt": 2 });
const CANAL_PAID = Object.freeze({ Boards: "boards", Fittings: "fittings", "Roofing felt": "felt" });
const BARGE_LEGS = Object.freeze(["home", "out", "loading", "back", "unloading"]);

frontierMixin(FrontierColony, class {
  canalOn() { return this.freightOn() && this.researchOn() && this.available("landing") && this.outpostLive() && this.depotLive(); }

  // Cut tiles dug so far, as keys (the barge floats on them; no site covers them).
  cutKeys() { return new Set((this.canal?.cut ?? []).slice(0, this.canal?.dug ?? 0).map(frontierKey)); }

  navigable(tile, cut = this.cutKeys()) {
    const [x, y] = tile;
    return x >= 0 && y >= 0 && x < this.map.width && y < this.map.height && (this.map.water(x, y) || cut.has(frontierKey(tile)));
  }

  // Shore tiles (land, walkable, known, beside water) within LANDING_REACH steps of `from`: { landing, water }, nearest first.
  landingsNear(from) {
    const steps = new Map([[frontierKey(from), 0]]);
    const queue = [from];
    const out = [];
    for (let i = 0; i < queue.length; i++) {
      const point = queue[i];
      const water = frontierSteps.map(([dx, dy]) => [point[0] + dx, point[1] + dy]).find(next => this.navigable(next, new Set()));
      // A bridge deck is walkable water: walk over it, never land there.
      if (water && this.surface(point[0], point[1]) === "land" && this.tileKnown(point) && !this.nodes.some(node => frontierSameTile(node.tile, point))) out.push({ landing: point, water });
      if (steps.get(frontierKey(point)) >= LANDING_REACH) continue;
      for (const [dx, dy] of frontierSteps) {
        const next = [point[0] + dx, point[1] + dy];
        if (!steps.has(frontierKey(next)) && this.walkable(next)) { steps.set(frontierKey(next), steps.get(frontierKey(point)) + 1); queue.push(next); }
      }
    }
    return out;
  }

  // Water from any of `froms` to any of `tos`, fewest land tiles first, then fewest steps: { path, cut } or null
  // (Dijkstra; land tiles cost 1000 and at most `cutMax` of them).
  waterRoute(froms, tos, cutMax = CUT_MAX) {
    const { width, height } = this.map;
    const index = ([x, y]) => y * width + x;
    const cost = new Float64Array(width * height).fill(Infinity);
    const parent = new Int32Array(width * height).fill(-1);
    const targets = new Set(tos.map(index));
    const heap = froms.map(tile => [0, index(tile)]);
    for (const [, at] of heap) cost[at] = 0;
    const blocked = this.blockedTiles();
    // Only land the crew can stand on or beside is dug (an islet cut off by water is not).
    const reach = new Set(cutMax ? [frontierKey(this.motorDepot.entrance)] : []);
    const walk = cutMax ? [this.motorDepot.entrance] : [];
    for (let i = 0; i < walk.length; i++) {
      for (const [dx, dy] of frontierSteps) {
        const next = [walk[i][0] + dx, walk[i][1] + dy];
        if (!reach.has(frontierKey(next)) && this.walkable(next, null, blocked)) { reach.add(frontierKey(next)); walk.push(next); }
      }
    }
    const beside = tile => reach.has(frontierKey(tile)) || frontierSteps.some(([dx, dy]) => reach.has(frontierKey([tile[0] + dx, tile[1] + dy])));
    const diggable = tile => this.surface(...tile) === "land" && !blocked.has(frontierKey(tile)) && !this.bridgeAt(tile)
      && !this.nodes.some(node => frontierSameTile(node.tile, tile)) && this.tileKnown(tile) && beside(tile);
    let end = -1;
    while (heap.length) {
      let best = 0;
      for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[best][0]) best = i;
      const [value, at] = heap.splice(best, 1)[0];
      if (value > cost[at]) continue;
      if (targets.has(at)) { end = at; break; }
      const [x, y] = [at % width, Math.floor(at / width)];
      for (const [dx, dy] of frontierSteps) {
        const next = [x + dx, y + dy];
        if (next[0] < 0 || next[1] < 0 || next[0] >= width || next[1] >= height) continue;
        const step = this.navigable(next) ? 1 : diggable(next) ? 1000 : null;
        if (step === null || value + step >= cost[index(next)] || value + step >= (cutMax + 1) * 1000) continue;
        cost[index(next)] = value + step;
        parent[index(next)] = at;
        heap.push([value + step, index(next)]);
      }
    }
    if (end < 0) return null;
    const path = [];
    for (let at = end; at >= 0; at = parent[at]) path.unshift([at % width, Math.floor(at / width)]);
    return { path, cut: path.filter(tile => !this.navigable(tile)) };
  }

  canalPlan() {
    const homes = this.landingsNear(this.motorDepot.entrance);
    const fars = this.landingsNear(this.outpost.entrance);
    if (!homes.length || !fars.length) return null;
    const route = this.waterRoute(homes.map(end => end.water), fars.map(end => end.water));
    const walk = this.route(this.motorDepot.entrance, this.outpost.entrance);
    // Landings on one water tile are no trip at all (and a moving barge needs a path of two tiles or more).
    if (!route || !walk || route.path.length < 2 || (route.path.length - 1) / BARGE_PACE >= walk.length) return null;
    const home = homes.find(end => frontierSameTile(end.water, route.path[0]));
    const far = fars.find(end => frontierSameTile(end.water, route.path.at(-1)));
    return frontierSameTile(home.landing, far.landing) ? null : { home, far, cut: route.cut };
  }

  canalBuilt() { return this.canal?.status === "built"; }

  // The second camp moved: re-plan while unpaid; once built, a far landing the barge reaches without more digging.
  canalFollowsCamp() {
    const canal = this.canal;
    if (!this.outpostLive() || frontierSameTile(canal.outpost, this.outpost.tile) || canal.status === "building") return;
    if (canal.status === "paying") {
      const plan = this.canalPlan();
      if (plan) Object.assign(canal, { home: plan.home, far: plan.far, outpost: [...this.outpost.tile], cut: plan.cut });
      return;
    }
    if (canal.barge?.leg !== "home") return;
    const fars = this.landingsNear(this.outpost.entrance);
    const route = fars.length ? this.waterRoute([canal.home.water], fars.map(end => end.water), 0) : null;
    const walk = this.route(this.motorDepot.entrance, this.outpost.entrance);
    const far = route && fars.find(end => frontierSameTile(end.water, route.path.at(-1)));
    if (!far || !walk || route.path.length < 2 || (route.path.length - 1) / BARGE_PACE >= walk.length || frontierSameTile(far.landing, canal.home.landing)) return;
    Object.assign(canal, { far, outpost: [...this.outpost.tile] });
  }

  bargeHeld(item) { return this.canal?.barge?.cargo[item] ?? 0; }

  // The barge's water route home to far (or back), on the cut dug so far.
  bargePath(back = false) {
    const { home, far } = this.canal;
    return this.waterRoute([back ? far.water : home.water], [back ? home.water : far.water], 0)?.path ?? null;
  }

  advanceCanal() {
    if (!this.freightOn()) return;
    const canal = this.canal;
    if (!canal) {
      const quarter = Math.max(1, Math.round(this.dayTicks() * 60 / 4));
      if (!this.canalOn() || this.tick % quarter !== 0) return;
      const plan = this.canalPlan();
      if (!plan) return;
      this.canal = { home: plan.home, far: plan.far, outpost: [...this.outpost.tile], cut: plan.cut, dug: 0, status: "paying", boards: 0, fittings: 0, felt: 0, barge: null };
      this.note("canal-planned", null, { cut: plan.cut.length });
      this.say("Camp", plan.cut.length ? `The crew plans a barge run to the second camp, with a ${plan.cut.length}-tile cut to dig.` : "The crew plans a barge run to the second camp across the water.");
      return;
    }
    if (this.tick % 30 === 0) this.canalFollowsCamp();
    if (canal.status === "paying") {
      if (this.tick % 30 !== 0) return;
      for (const [item, key] of Object.entries(CANAL_PAID)) {
        if (canal[key] < CANAL_BILL[item] && this.freeStock(item) >= 2) { this.takeStored(item); canal[key]++; }
      }
      if (Object.entries(CANAL_PAID).every(([item, key]) => canal[key] === CANAL_BILL[item])) canal.status = "building";
      return;
    }
    if (canal.status === "built") this.runBarge();
  }

  runBarge() {
    const { barge } = this.canal;
    if (barge.leg === "home") {
      if (this.tick % 30 !== 0 || !this.outpostLive() || !frontierSameTile(this.outpost.tile, this.canal.outpost)) return;
      const load = this.depotTotal();
      barge.idle = load >= OUTPOST_HAUL_MIN ? barge.idle + 30 : 0;
      const last = load > 0 && !this.outpostNodes(this.outpost.entrance).length && !this.workers.some(({ job }) => job?.purpose === "outpost-haul");
      if (load < BARGE_MIN_LOAD && !last && barge.idle < WAGON_IDLE_DAYS * this.dayTicks() * 60 || ["out", "loading"].includes(this.wagon?.leg)) return;
      const path = this.bargePath();
      if (path) Object.assign(barge, { leg: "out", path, progress: 0, idle: 0 });
      return;
    }
    if (barge.leg === "loading" || barge.leg === "unloading") {
      if (barge.stop > 0) { barge.stop--; return; }
      if (barge.leg === "loading") {
        const free = item => this.outpostHeld(item) - this.workers.reduce((sum, { job }) => sum + (job?.purpose === "outpost-haul" && job.stage === "pickup" && job.item === item ? job.count : 0), 0);
        for (const item of [...OUTPOST_ITEMS].sort((a, b) => free(b) - free(a))) {
          const count = Math.max(0, Math.min(free(item), BARGE_LOAD - countSlots(barge.cargo)));
          this.outpost.depot[item] -= count;
          barge.cargo[item] += count;
        }
        const path = this.bargePath(true);
        if (path) Object.assign(barge, { leg: "back", path, progress: 0 });
        else barge.stop = 30;
        return;
      }
      for (const item of OUTPOST_ITEMS) {
        for (const pile of this.piles().filter(entry => entry.inventory)) {
          const put = Math.min(barge.cargo[item], Math.max(0, this.stockpileFree(pile.id)));
          pile.inventory[item] += put;
          barge.cargo[item] -= put;
        }
      }
      if (countSlots(barge.cargo)) { barge.stop = 30; return; }
      barge.loads++;
      barge.leg = "home";
      this.note("barge-unloaded", null, { loads: barge.loads });
      return;
    }
    barge.progress = Math.min(barge.path.length - 1, barge.progress + BARGE_PACE * 1.9 / 60);
    if (barge.progress < barge.path.length - 1) return;
    Object.assign(barge, { leg: barge.leg === "out" ? "loading" : "unloading", path: [], progress: 0, stop: WAGON_STOP });
  }

  bargeRunning() { return this.canalBuilt() && frontierSameTile(this.outpost?.tile ?? [-1, -1], this.canal.outpost); }

  // Where the barge floats: its home water at rest, the far water while loading, else its place on the path.
  bargePlace() {
    const barge = this.canal?.barge;
    if (!barge) return null;
    if (!barge.path.length) {
      const [x, y] = barge.leg === "loading" ? this.canal.far.water : this.canal.home.water;
      return { x: x + 0.5, y: y + 0.5, dx: 1, dy: 0 };
    }
    const index = Math.floor(barge.progress);
    const from = barge.path[index];
    const to = barge.path[index + 1] ?? from;
    const part = barge.progress - index;
    const [dx, dy] = to === from ? [1, 0] : [to[0] - from[0], to[1] - from[1]];
    return { x: from[0] + 0.5 + (to[0] - from[0]) * part, y: from[1] + 0.5 + (to[1] - from[1]) * part, dx, dy };
  }

  // One hand at a time digs the next cut tile, then builds the barge at the home landing.
  chooseCanalWork(worker) {
    const canal = this.canal;
    if (canal?.status !== "building" || this.workers.some(({ job }) => job?.purpose === "canal")) return false;
    const digging = canal.dug < canal.cut.length;
    // A cut tile between two waters may be an islet: it is dug from the bank beside it.
    const at = digging ? canal.cut[canal.dug] : canal.home.landing;
    const tile = [at, ...frontierSteps.map(([dx, dy]) => [at[0] + dx, at[1] + dy])].find(point => this.route(worker.tile, point) !== null);
    if (!tile || !digging && tile !== at) return false;
    worker.job = { stage: digging ? "cut" : "barge", purpose: "canal", tile: [...tile], work: 0 };
    return true;
  }

  canalWork(worker, effort) {
    const job = worker.job;
    job.work += effort;
    if (job.work < this.workTicks(job.stage === "cut" ? CUT_WORK : BARGE_WORK)) return;
    worker.job = null;
    const canal = this.canal;
    if (job.stage === "cut") {
      canal.dug++;
      this.say(worker.name, canal.dug < canal.cut.length ? `Dug ${canal.dug} of ${canal.cut.length} tiles of the cut.` : "The cut is through. Water runs from one side to the other.");
      return;
    }
    canal.status = "built";
    canal.barge = { leg: "home", path: [], progress: 0, stop: 0, idle: 0, cargo: Object.fromEntries(OUTPOST_ITEMS.map(item => [item, 0])), loads: 0 };
    this.note("barge-built", worker, {});
    this.say(worker.name, "The barge floats at the landing. It will pole the second camp's depot home.");
  }

  canalLabel(job) { return job.stage === "cut" ? "Digging the canal cut" : "Building the barge"; }

  // What the bill still owes (bench, workshop and felt targets).
  canalOwed(item) { return this.canal?.status === "paying" ? CANAL_BILL[item] - this.canal[CANAL_PAID[item]] : 0; }
});

// Load section, after the wagon (accounting reads it): landings on shores, a cut of land tiles in order, the bill in
// order, and a barge only once built, its cargo within its slots and its path on water and the dug cut.
function saveCanalBlock(ctx) {
  const { inventory, pair, record, run, save, valid, whole } = ctx;
  if (!run.freightOn() || save.canal === undefined || save.canal === null) {
    valid(save.canal === undefined || run.freightOn() && save.canal === null, "canal record");
    return;
  }
  const saved = save.canal;
  const onMap = tile => pair(tile) && tile[0] >= 0 && tile[1] >= 0 && tile[0] < run.map.width && tile[1] < run.map.height;
  const shore = end => record(end) && Object.keys(end).join() === "landing,water" && onMap(end.landing) && onMap(end.water)
    && run.surface(...end.landing) === "land" && run.map.water(...end.water)
    && Math.abs(end.landing[0] - end.water[0]) + Math.abs(end.landing[1] - end.water[1]) === 1;
  const paid = record(saved) && Object.entries(CANAL_PAID).every(([item, key]) => whole(saved[key]) && saved[key] <= CANAL_BILL[item]);
  const full = paid && Object.entries(CANAL_PAID).every(([item, key]) => saved[key] === CANAL_BILL[item]);
  const cut = record(saved) && Array.isArray(saved.cut) && saved.cut.length <= CUT_MAX && saved.cut.every(tile => onMap(tile) && run.surface(...tile) === "land")
    && new Set(saved.cut.map(frontierKey)).size === saved.cut.length;
  valid(record(saved) && Object.keys(saved).join() === "home,far,outpost,cut,dug,status,boards,fittings,felt,barge" && shore(saved.home) && shore(saved.far)
    && onMap(saved.outpost) && cut && whole(saved.dug) && saved.dug <= saved.cut.length && ["paying", "building", "built"].includes(saved.status)
    && paid && (saved.status === "paying" ? saved.dug === 0 : full) && (saved.status === "built" ? saved.dug === saved.cut.length : true)
    && (saved.status === "built") === (saved.barge !== null), "canal record");
  run.canal = { ...saved, home: { landing: [...saved.home.landing], water: [...saved.home.water] }, far: { landing: [...saved.far.landing], water: [...saved.far.water] },
    outpost: [...saved.outpost], cut: saved.cut.map(tile => [...tile]), barge: null };
  if (!saved.barge) return;
  const barge = saved.barge;
  const moving = record(barge) && ["out", "back"].includes(barge.leg);
  const keys = run.cutKeys();
  valid(record(barge) && Object.keys(barge).join() === "leg,path,progress,stop,idle,cargo,loads" && BARGE_LEGS.includes(barge.leg)
    && Array.isArray(barge.path) && barge.path.every(tile => onMap(tile) && run.navigable(tile, keys))
    && barge.path.every((tile, index) => index === 0 || Math.abs(tile[0] - barge.path[index - 1][0]) + Math.abs(tile[1] - barge.path[index - 1][1]) === 1)
    && (moving ? barge.path.length >= 2 && typeof barge.progress === "number" && barge.progress >= 0 && barge.progress <= barge.path.length - 1 : barge.path.length === 0 && barge.progress === 0)
    && whole(barge.stop) && barge.stop <= WAGON_STOP && whole(barge.idle) && whole(barge.loads)
    && inventory(barge.cargo, OUTPOST_ITEMS) && countSlots(barge.cargo) <= BARGE_LOAD, "barge record");
  run.canal.barge = { ...barge, path: barge.path.map(tile => [...tile]), cargo: { ...barge.cargo } };
}

// Load check for digging the cut or building the barge (saveJobOther).
function validCanalJob(run, saved, ctx) {
  const { between, pair } = ctx;
  const { job } = saved;
  const canal = run.canal;
  const tile = canal?.status === "building" ? (job.stage === "cut" ? canal.cut[canal.dug] : canal.dug === canal.cut.length ? canal.home.landing : null) : null;
  const work = run.workTicks(job.stage === "cut" ? CUT_WORK : BARGE_WORK);
  return Boolean(tile) && job.purpose === "canal" && pair(job.tile)
    && (frontierSameTile(job.tile, tile) || job.stage === "cut" && Math.abs(job.tile[0] - tile[0]) + Math.abs(job.tile[1] - tile[1]) === 1)
    && between(job.work, 0, work) && job.work < work && Object.keys(job).length === 4;
}
