"use strict";

// I2 Freight ticket 3: handcarts (docs/context/freight.md). With carts on (freight, research, Cartwright known):
// - Making: while the camp has fewer than CART_CAP carts (one for every 3 people, 4 at most), Boards 3 and Fittings 1 are
//   taken from storage (with a little to spare) and one hand builds a cart at the bench's door, or the stockpile's
//   (job stage `cart`, CART_WORK). Carts are parked at the stockpile; there is no shed.
// - Using: a worker near camp setting out to gather for storage or a station from a deposit CART_REACH or more tiles
//   away takes a free cart: that trip carries CART_LOAD instead of 3, at CART_PACE off a road (full speed on one).
//   The cart comes back when the job ends; each trip wears it.
// - Mending: a parked cart worn by CART_WEAR trips is not taken until a board mends it.
// State `colony.carts`, saved as `save.carts` only with freight on.
const CART_LOAD = 6;
const CART_REACH = 12;
const CART_PACE = 0.85;
const CART_WEAR = 40;
const CART_MAX = 4;
const CART_BOARDS = 3;
const CART_FITTINGS = 1;
const CART_WORK = 120;
const CART_PURPOSES = Object.freeze(["storage", "industry-input", "outpost-haul"]);
// A cart is taken only within this many tiles of the stockpile, where carts are parked.
const CART_PARK = 8;

const frontierCarts = () => ({ list: [], paid: false, made: 0, mended: 0 });

frontierMixin(FrontierColony, class {
  cartsOn() { return this.freightOn() && this.researchOn() && this.available("handcart"); }

  cartCap() { return Math.min(CART_MAX, Math.ceil(this.workers.length / 3)); }

  cartOf(worker) { return this.carts.list.find(cart => cart.holder === worker.name) ?? null; }

  // The trip load for a gather from `node`: CART_LOAD when a sound cart is free, the worker stands near the stockpile
  // and the deposit is far; else the usual 3.
  tripLoad(worker, node, purpose) {
    if (!this.carts.list.length || !CART_PURPOSES.includes(purpose) || !this.project?.entrance) return 3;
    if (this.cartOf(worker)) return CART_LOAD;
    const park = this.project.entrance;
    const near = Math.abs(worker.tile[0] - park[0]) + Math.abs(worker.tile[1] - park[1]) <= CART_PARK;
    const far = Math.abs(node.tile[0] - worker.tile[0]) + Math.abs(node.tile[1] - worker.tile[1]) >= CART_REACH;
    return near && far && this.carts.list.some(cart => cart.holder === null && cart.trips < CART_WEAR) ? CART_LOAD : 3;
  }

  // chooseGather set a job carrying more than 3: the worker takes a free cart for it.
  takeCart(worker) {
    if (this.cartOf(worker)) return;
    const cart = this.carts.list.find(entry => entry.holder === null && entry.trips < CART_WEAR);
    cart.holder = worker.name;
    cart.trips++;
  }

  // Walking pace this step: roads speed it, a cart off the road slows it.
  walkPace(worker) {
    const road = this.roadPace(worker);
    return this.carts.list.length && road === 1 && this.cartOf(worker) ? CART_PACE : road;
  }

  cartSite() {
    const site = this.bench?.status === "commissioned" ? this.bench : this.project;
    return site?.entrance ?? null;
  }

  takeItems(item, count) {
    for (let index = 0; index < count; index++) this.takeStored(item);
  }

  // Every tick: carts come back from jobs that ended; every half minute, pay for the next cart or a mend.
  advanceCarts() {
    const carts = this.carts;
    for (const cart of carts.list) {
      if (cart.holder === null) continue;
      const holder = this.workers.find(worker => worker.name === cart.holder);
      if (!holder?.job || !CART_PURPOSES.includes(holder.job.purpose) || !["gather", "pickup", "deliver"].includes(holder.job.stage)) cart.holder = null;
    }
    if (this.tick % 30 !== 0 || !this.cartsOn()) return;
    const worn = carts.list.find(cart => cart.holder === null && cart.trips >= CART_WEAR);
    if (worn && this.freeStock("Boards") >= 1 + 2) {
      this.takeItems("Boards", 1);
      worn.trips = 0;
      carts.mended++;
    }
    if (!carts.paid && carts.list.length < this.cartCap() && this.cartSite()
      && this.freeStock("Boards") >= CART_BOARDS + 2 && this.freeStock("Fittings") >= CART_FITTINGS + 1) {
      this.takeItems("Boards", CART_BOARDS);
      this.takeItems("Fittings", CART_FITTINGS);
      carts.paid = true;
    }
  }

  // One hand builds a paid cart.
  chooseCartWork(worker) {
    const tile = this.cartSite();
    if (!this.carts.paid || !tile || this.workers.some(({ job }) => job?.stage === "cart") || this.route(worker.tile, tile) === null) return false;
    worker.job = { stage: "cart", purpose: "cart", tile: [...tile], work: 0 };
    return true;
  }

  finishCart(worker) {
    const carts = this.carts;
    carts.paid = false;
    carts.made++;
    carts.list.push({ holder: null, trips: 0 });
    if (carts.made === 1) {
      this.note("cart-built", worker, {});
      this.say(worker.name, "Our first handcart is done. Long hauls take twice the load now.");
    }
    worker.job = null;
  }

  cartLabel() { return "Building a handcart"; }

  // Boards and fittings the carts took, for the save's accounting.
  cartBoards() { return (this.carts.made + Number(this.carts.paid)) * CART_BOARDS + this.carts.mended; }
  cartFittings() { return (this.carts.made + Number(this.carts.paid)) * CART_FITTINGS; }
});

// Load section, early (gather counts and accounting read it): carts only with freight on, one per holder, holders are
// crew members, and a cart job names the cart site of a paid cart.
function saveCartsBlock(ctx) {
  const { record, run, save, valid, whole } = ctx;
  if (!run.freightOn()) {
    valid(save.carts === undefined, "carts record");
    return;
  }
  const saved = save.carts ?? frontierCarts();
  const names = new Set((save.workers ?? []).map(worker => worker?.name));
  valid(record(saved) && Object.keys(saved).join() === "list,paid,made,mended" && Array.isArray(saved.list) && typeof saved.paid === "boolean"
    && whole(saved.made) && whole(saved.mended) && saved.list.length === saved.made && saved.made + Number(saved.paid) <= CART_MAX
    && saved.list.every(cart => record(cart) && Object.keys(cart).join() === "holder,trips" && whole(cart.trips) && cart.trips <= CART_WEAR + 1
      && (cart.holder === null || names.has(cart.holder)))
    && new Set(saved.list.filter(cart => cart.holder !== null).map(cart => cart.holder)).size === saved.list.filter(cart => cart.holder !== null).length,
  "carts record");
  run.carts = { list: saved.list.map(cart => ({ ...cart })), paid: saved.paid, made: saved.made, mended: saved.mended };
}

// The most a saved gather or station haul may carry: a cart's load when the worker holds one.
function cartLoad(run, saved, job) {
  return CART_PURPOSES.includes(job.purpose) && run.carts.list.some(cart => cart.holder === saved.name) ? CART_LOAD : 3;
}

function validCartJob(run, job, ctx) {
  const { between, pair } = ctx;
  return run.freightOn() && run.carts.paid && job.purpose === "cart" && pair(job.tile) && frontierSameTile(job.tile, run.cartSite() ?? [-1, -1])
    && between(job.work, 0, run.workTicks(CART_WORK)) && job.work < run.workTicks(CART_WORK) && Object.keys(job).length === 4;
}
