"use strict";

// I2 Freight ticket 5: the second camp (docs/context/freight.md). With Second camp known (freight, research):
// - Site: every quarter day until it is marked, the crew scores each deposit of ore, stone, wood or clay at least
//   OUTPOST_MIN steps from the stockpile by what lies within OUTPOST_RADIUS of it (ore counts most), and marks a 2 x 2
//   site beside the best.
// - Bill: Boards 4 and Stone 6, set aside a piece at a time (one of each left in the store), then one hand builds it
//   (job stage `outpost`).
// - Hands: once it stands, one worker lives and works out there (two from 9 people). A hand gathers from the deposits
//   round it into its depot (gather purpose `outpost`, DEPOT_CAP at most) before other work.
// - Freight home: anyone free carries depot stock to a camp stockpile (purpose `outpost-haul`; a handcart doubles it).
//   The motor wagon (ticket 7) takes this over.
// State `colony.outpost`, null until marked, saved as `save.outpost` only with freight on.
const OUTPOST_MIN = 20;
const OUTPOST_RADIUS = 8;
const OUTPOST_BILL = Object.freeze({ Boards: 4, Stone: 6 });
const OUTPOST_WORK = 300;
const DEPOT_CAP = 24;
const OUTPOST_ITEMS = Object.freeze(["Ore", "Stone", "Wood", "Clay"]);
const OUTPOST_HAUL_MIN = 3;
// What a deposit is worth to the second camp: ore is what the far walk is mostly for.
const OUTPOST_WEIGHT = Object.freeze({ Ore: 3, Stone: 2, Wood: 1, Clay: 1 });

const frontierDepot = () => Object.fromEntries(OUTPOST_ITEMS.map(item => [item, 0]));

frontierMixin(FrontierColony, class {
  outpostOn() { return this.freightOn() && this.researchOn() && this.available("outpost"); }

  outpostLive() { return this.outpost?.status === "built"; }

  outpostHeld(item) { return this.outpost?.depot[item] ?? 0; }

  depotTotal() { return OUTPOST_ITEMS.reduce((sum, item) => sum + this.outpostHeld(item), 0); }

  // Deposits of the depot's items within reach of `tile`, as nodes with stock left.
  outpostNodes(tile) {
    return this.nodes.filter(node => OUTPOST_ITEMS.includes(node.item) && node.remaining > 0 && !node.district && this.nodeOpen(node)
      && Math.abs(node.tile[0] - tile[0]) + Math.abs(node.tile[1] - tile[1]) <= OUTPOST_RADIUS);
  }

  // The best far deposit cluster and a site beside it, or null.
  outpostSite() {
    const home = this.project?.entrance;
    if (!home) return null;
    let best = null;
    for (const node of this.nodes) {
      if (!OUTPOST_ITEMS.includes(node.item) || node.remaining <= 0 || node.district || !this.tileKnown(node.tile)) continue;
      const cluster = this.outpostNodes(node.tile);
      const score = cluster.reduce((sum, other) => sum + other.remaining * OUTPOST_WEIGHT[other.item], 0);
      // I2 Freight ticket 11: a cluster worth a camp holds at least a full depot (v8 197's moved 13 times in 40 days).
      if (best && score <= best.score || cluster.reduce((sum, other) => sum + other.remaining, 0) < 2 * DEPOT_CAP) continue;
      const path = this.route(home, node.tile);
      if (path && path.length >= OUTPOST_MIN) best = { node, score };
    }
    if (!best) return null;
    const [cx, cy] = best.node.tile;
    const tiles = [];
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) tiles.push([cx + dx, cy + dy]);
    tiles.sort((a, b) => Math.abs(a[0] - cx) + Math.abs(a[1] - cy) - Math.abs(b[0] - cx) - Math.abs(b[1] - cy) || a[1] - b[1] || a[0] - b[0]);
    return this.chooseFootprint("outpost", [], tiles.slice(0, 40));
  }

  // A worked-out camp that has nowhere to move keeps nobody out there.
  outpostHandTarget() { return !this.outpostLive() || !this.outpostNodes(this.outpost.entrance).length ? 0 : this.workers.length >= 9 ? 2 : this.workers.length >= 6 ? 1 : 0; }

  // Boards every second camp has taken or owes, added to the bench's cumulative target.
  outpostBoardsNeeded() { return this.outpost ? OUTPOST_BILL.Boards * (1 + (this.outpost.moves ?? 0)) : 0; }

  isOutpostHand(worker) { return this.outpost?.hands.includes(worker.name) ?? false; }

  advanceOutpost() {
    if (!this.outpostOn()) return;
    const quarter = Math.max(1, Math.round(this.dayTicks() * 60 / 4));
    if (!this.outpost) {
      if (this.tick % quarter !== 0) return;
      const site = this.outpostSite();
      if (!site) return;
      this.outpost = { tile: [...site.tile], entrance: [...site.entrance], orientation: site.orientation, status: "paying", boards: 0, stone: 0,
        depot: frontierDepot(), hands: [], moves: 0 };
      this.cache.clear();
      this.navigationRevision++;
      this.note("outpost-proposed", null, { tile: [...site.tile] });
      this.say("Camp", "The crew marks a second camp out by the far deposits.");
      return;
    }
    const outpost = this.outpost;
    if (outpost.status === "paying" && this.tick % 30 === 0) {
      if (outpost.boards < OUTPOST_BILL.Boards && this.freeStock("Boards") >= 2) { this.takeStored("Boards"); outpost.boards++; }
      if (outpost.stone < OUTPOST_BILL.Stone && this.freeStock("Stone") >= 2) { this.takeStored("Stone"); outpost.stone++; }
      if (outpost.boards === OUTPOST_BILL.Boards && outpost.stone === OUTPOST_BILL.Stone) outpost.status = "paid";
    }
    // Ticket 8: a worked-out camp moves (frontier/freight-recovery.js).
    if (outpost.status === "built") this.moveOutpost();
    if (outpost.status === "built" && this.outpost === outpost && this.tick % 30 === 0) {
      const names = new Set(this.workers.map(worker => worker.name));
      outpost.hands = outpost.hands.filter(name => names.has(name)).slice(0, this.outpostHandTarget());
      // The newest arrivals go out: founders keep the camp's stations.
      for (const worker of [...this.workers].reverse()) {
        if (outpost.hands.length >= this.outpostHandTarget()) break;
        if (!worker.child && !outpost.hands.includes(worker.name)) {
          outpost.hands.push(worker.name);
          this.say(worker.name, "I'll live out at the second camp and keep its depot filled.");
        }
      }
    }
  }

  // I2 Freight ticket 11: stone the second camp's or the motor depot's bill still owes is fetched into storage, one hand
  // at a time (v8 197's camp waited weeks for stone nobody gathered).
  // The still's wood too, while the spirit tank is under half and the tar tank is short (spirit.js spiritFromWood).
  chooseFreightStone(worker) {
    const owed = (this.outpost?.status === "paying" ? OUTPOST_BILL.Stone - this.outpost.stone : 0)
      + (this.motorDepot?.status === "paying" ? DEPOT_BILL.Stone - this.motorDepot.stone : 0);
    const item = owed && this.freeStock("Stone") < 2 ? "Stone" : this.stillShortOfWood() ? "Wood" : null;
    if (!item || this.claimed("storage", item) > 0) return false;
    const pile = this.piles().find(entry => entry.inventory && this.stockpileFree(entry.id) >= 3 && this.route(worker.tile, entry.entrance) !== null);
    return Boolean(pile) && this.chooseGather(worker, item, 3, "storage", pile);
  }

  // Building the paid site, one hand at a time.
  chooseOutpostBuild(worker) {
    const outpost = this.outpost;
    if (outpost?.status !== "paid" || this.workers.some(({ job }) => job?.stage === "outpost") || this.route(worker.tile, outpost.entrance) === null) return false;
    worker.job = { stage: "outpost", purpose: "outpost", tile: [...outpost.entrance], work: 0 };
    return true;
  }

  finishOutpost(worker) {
    this.outpost.status = "built";
    this.note("outpost-built", worker, {});
    this.say(worker.name, "The second camp stands. Its depot will gather what lies out there.");
    worker.job = null;
  }

  // A hand gathers the depot's emptiest item from the nearest deposit round it.
  chooseOutpostWork(worker) {
    const outpost = this.outpost;
    if (!this.outpostLive() || !this.isOutpostHand(worker)) return false;
    // A hand with worn tools fetches a kit first, or wood and ore would stall out there.
    if (!worker.cargo.Tools && (this.chooseToolKit(worker) || this.patchTools(worker))) return true;
    // And food to eat out there: a far camp is a long walk back to the farm for every meal.
    if (frontierFood(worker) < 2 && this.chooseFoodPickup(worker)) return true;
    const claimed = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "outpost" && job.stage !== "outpost" ? job.count : 0), 0);
    const room = DEPOT_CAP - this.depotTotal() - claimed;
    const free = FRONTIER_CAPACITY - countSlots(worker.cargo);
    if (room <= 0 || free <= 0) return false;
    const options = this.outpostNodes(outpost.entrance)
      .filter(node => node.remaining > this.nodeClaims(node) && (worker.cargo.Tools || !["Wood", "Ore"].includes(node.item)))
      .map(node => ({ node, path: this.route(outpost.entrance, node.tile), held: this.outpostHeld(node.item) }))
      .filter(option => option.path && this.route(worker.tile, option.node.tile))
      .sort((a, b) => a.held - b.held || a.path.length - b.path.length || a.node.id.localeCompare(b.node.id));
    if (!options.length) return false;
    const { node } = options[0];
    const count = Math.min(3, room, free, node.remaining - this.nodeClaims(node));
    worker.job = { stage: "gather", purpose: "outpost", item: node.item, count, node: node.id, work: 0 };
    return true;
  }

  deliverOutpost(worker) {
    const { item, count } = worker.job;
    this.outpost.depot[item] += count;
  }

  // Anyone free carries depot stock home: the item it holds most of, to the nearest camp stockpile with room.
  chooseOutpostHaul(worker) {
    const outpost = this.outpost;
    if (!this.outpostLive() || this.isOutpostHand(worker) || this.wagonRunning() || this.bargeRunning()) return false;
    // A canal being paid or dug for this camp will fetch the depot: nobody walks it home meanwhile.
    if (this.canal && this.canal.status !== "built" && frontierSameTile(this.canal.outpost, outpost.tile)) return false;
    const hauling = this.workers.filter(({ job }) => job?.purpose === "outpost-haul" && job.stage === "pickup");
    const owed = item => hauling.reduce((sum, { job }) => sum + (job.item === item ? job.count : 0), 0);
    const item = OUTPOST_ITEMS.map(entry => ({ entry, left: this.outpostHeld(entry) - owed(entry) }))
      .sort((a, b) => b.left - a.left)[0];
    // A worked-out camp's last few go too, so the camp can move on (freight-recovery.js moveOutpost).
    const last = item.left > 0 && !this.outpostNodes(outpost.entrance).length;
    if ((item.left < OUTPOST_HAUL_MIN && !last) || hauling.length >= 2 || this.route(worker.tile, outpost.entrance) === null) return false;
    const load = Math.min(item.left, this.tripLoad(worker, { tile: outpost.entrance }, "outpost-haul"), FRONTIER_CAPACITY - countSlots(worker.cargo));
    const pile = this.piles().filter(entry => entry.inventory && this.stockpileFree(entry.id) >= load && this.route(outpost.entrance, entry.entrance) !== null)
      .sort((a, b) => this.route(outpost.entrance, a.entrance).length - this.route(outpost.entrance, b.entrance).length)[0];
    if (!pile || load <= 0) return false;
    worker.job = { stage: "pickup", purpose: "outpost-haul", item: item.entry, count: load, work: 0, ...this.pileRef(pile) };
    if (load > 3) this.takeCart(worker);
    return true;
  }

  outpostLabel(job) {
    if (job.stage === "outpost") return "Building the second camp";
    return job.purpose === "outpost-haul" ? `Carrying ${job.count} ${job.item.toLowerCase()} home from the second camp` : `Gathering ${job.item.toLowerCase()} for the second camp's depot`;
  }
});

// Load section, early (footprints, jobs and accounting read it): the second camp only with freight on, a site the map
// allows, the bill paid in order, a depot within its cap, and hands from the crew.
function saveOutpostBlock(ctx) {
  const { inventory, pair, record, run, save, valid, whole } = ctx;
  if (!run.freightOn() || save.outpost === undefined || save.outpost === null) {
    valid(save.outpost === undefined || run.freightOn() && save.outpost === null, "outpost record");
    return;
  }
  // Saves from before ticket 8 have no moves: the camp has not moved yet.
  const saved = save.outpost && typeof save.outpost === "object" && !("moves" in save.outpost) ? { ...save.outpost, moves: 0 } : save.outpost;
  const names = new Set((save.workers ?? []).map(worker => worker?.name));
  valid(record(saved) && Object.keys(saved).join() === "tile,entrance,orientation,status,boards,stone,depot,hands,moves" && pair(saved.tile) && pair(saved.entrance)
    && [0, 1, 2, 3].includes(saved.orientation) && frontierSameTile(frontierEntrance(saved.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, saved.orientation), saved.entrance)
    && frontierFootprint(saved.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, saved.orientation).every(([x, y]) => x >= 0 && y >= 0 && x < run.map.width && y < run.map.height && run.surface(x, y) === "land")
    && ["paying", "paid", "built"].includes(saved.status) && whole(saved.boards) && whole(saved.stone)
    && saved.boards <= OUTPOST_BILL.Boards && saved.stone <= OUTPOST_BILL.Stone
    && (saved.status === "paying" || saved.boards === OUTPOST_BILL.Boards && saved.stone === OUTPOST_BILL.Stone)
    && inventory(saved.depot, OUTPOST_ITEMS) && countSlots(saved.depot) <= DEPOT_CAP
    && (saved.status === "built" || countSlots(saved.depot) === 0)
    && Array.isArray(saved.hands) && saved.hands.length <= 2 && saved.hands.every(name => names.has(name)) && new Set(saved.hands).size === saved.hands.length
    && (saved.status === "built" || !saved.hands.length) && whole(saved.moves), "outpost record");
  run.outpost = { ...saved, tile: [...saved.tile], entrance: [...saved.entrance], depot: { ...saved.depot }, hands: [...saved.hands] };
}

// Load checks for the outpost's jobs (saveJobOther): building it, and a haul home.
function validOutpostJob(run, saved, ctx) {
  const { between, pair, whole } = ctx;
  const { job } = saved;
  const outpost = run.outpost;
  if (job.stage === "outpost") {
    return outpost?.status === "paid" && job.purpose === "outpost" && pair(job.tile) && frontierSameTile(job.tile, outpost.entrance)
      && between(job.work, 0, run.workTicks(OUTPOST_WORK)) && job.work < run.workTicks(OUTPOST_WORK) && Object.keys(job).length === 4;
  }
  return run.outpostLive() && OUTPOST_ITEMS.includes(job.item) && ["pickup", "deliver"].includes(job.stage) && whole(job.count) && job.count > 0
    && job.count <= (run.carts.list.some(cart => cart.holder === saved.name) ? CART_LOAD : 3) && job.work === 0
    && (job.stage === "pickup" ? countSlots(saved.cargo) + job.count <= FRONTIER_CAPACITY : saved.cargo[job.item] >= job.count);
}
