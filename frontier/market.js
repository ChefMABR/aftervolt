"use strict";

// Market (M5 ticket 1): the colony treasury and an order book with escrow.
//
// Credits are whole numbers. The colony starts with none (chef, 2026-11-26): every credit the
// treasury holds came from a sale (earned) and every credit that left went on a purchase
// (spent), so treasury + escrowed credits === earned - spent at all times.
//
// An order: owner ("colony" or "caravan"), side (buy or sell), item, quantity, price per unit,
// minimum fill, expiry tick and delivery point ("depot"; ticket 2 adds the trade post).
//   - Placing a colony sell order sets its items aside from storage into the market crate.
//   - Placing a colony buy order moves quantity x price credits from the treasury into escrow.
//   - The caravan is outside the colony; its side needs no escrow here (ticket 2 gives it stock).
// Matching: an incoming order meets resting orders of the other side for the same item and
// another owner, best price first (lowest sell for a buy, highest buy for a sell), then the
// oldest order. A fill trades at the resting order's price and must be at least each side's
// minimum fill (or what is left of it). Delivery is at the depot for now, so a fill settles at
// once: items move out of the crate (exported) or into received (imported), credits move, and
// a buy's unused escrow (bought below its limit) goes back to the treasury.
// Cancelling, or reaching the expiry tick, releases what is still escrowed. A filled, cancelled
// or expired order leaves the book; the fill log keeps the last MARKET_FILL_LOG fills.
const MARKET_OWNERS = Object.freeze(["colony", "caravan"]);
const MARKET_ITEMS = Object.freeze(["Wood", "Stone", "Ore", "Boards", "Alloy", "Tool kits", "Signal valves"]);
const MARKET_FILL_LOG = 24;
const MARKET_DONE_LOG = 24;
const MARKET_MAX_PRICE = 1000;
const MARKET_MAX_QUANTITY = 200;

// M5 ticket 2: the trade post and the caravan.
// The crew builds a trade post on an edge site (the waystation site list) from TRADE_POST_COST,
// once something asks for one (wantPost: the trade goal in ticket 3, or the operator). With the
// post commissioned, a caravan camps there CARAVAN_FIRST after it opens and then every
// CARAVAN_EVERY (sooner while the relay answers, frontier/relay-ending.js), for CARAVAN_STAY, and posts its standing orders (CARAVAN_OFFERS) until it
// leaves. Orders placed while the post stands deliver there: a fill becomes shipments of at
// most 3 items that workers haul. A colony sale settles when its cargo is handed over at the
// post; a colony purchase settles when a worker takes the cargo at the post, then is hauled
// into storage. The caravan does not leave while a shipment with it is still open.
const TRADE_POST_COST = Object.freeze({ Wood: 4, Stone: 2 });
const TRADE_POST_WORK = 180;
const CARAVAN_FIRST = 0.5;
const CARAVAN_EVERY = 3;
const CARAVAN_STAY = 1;
const CARAVAN_OFFERS = Object.freeze([
  { side: "buy", item: "Boards", quantity: 6, price: 4 },
  { side: "buy", item: "Alloy", quantity: 4, price: 6 },
  { side: "buy", item: "Tool kits", quantity: 2, price: 14 },
  { side: "sell", item: "Ore", quantity: 9, price: 5 },
  { side: "sell", item: "Wood", quantity: 9, price: 2 },
  { side: "sell", item: "Stone", quantity: 6, price: 2 },
]);
const SHIPMENT_LOAD = 3;
const SHIPMENT_LOG = 24;

// M5 ticket 3: the trade goal. The crew trades for a reason, within a budget:
//   - It sells only what storage holds above its reserves: every tool kit is kept for a full
//     set of spares (one per worker), and boards and alloy are kept for the kits owed plus
//     TRADE_KEEP for upkeep. The caravan buys boards, alloy and tool kits.
//   - It buys only what the crew is waiting on new land for (the space survey's shortfall), and
//     commits at most half of the credits it holds (treasury plus escrow) to open buy orders.
//   - A colony with surplus and no post asks for one, if storage and deposits can pay for it.
//   - It trades once per caravan visit; every order records why it was placed.
// The space survey lists "Buy from the caravan" between clearing land and a district: it is
// the crew's choice when the post stands, the caravan sells what is short, and half the
// credits cover it.
const TRADE_KEEP = Object.freeze({ Boards: 2, Alloy: 2 });

// M5 ticket 5: trade goods. With 0 starting credits and the reserves above, storage never held
// anything to sell, so the crew never traded. Now, once the drive is stored, while the crew has
// spare hands (nothing wrong, food ahead, no building goal open) and the wood and ore left in
// reach, after what is owed, are at least GOODS_FLOOR, the bench and furnace run extra batches
// until storage holds TRADE_STOCK above the reserves (the caravan's bid sizes). That surplus is
// what the trade goal sells. The check runs with each goal reassessment (updateTradeGoods);
// batches started for goods are counted in market.goods.batches, which the save caps allow.
const TRADE_STOCK = Object.freeze({ Boards: 6, Alloy: 4 });
const GOODS_FLOOR = Object.freeze({ Wood: 6, Ore: 3 });
const GOODS_GOALS = Object.freeze(["ambition", "trade", "replant"]);
const GOODS_KINDS = Object.freeze(["bench", "furnace", "charcoal"]);

// M5 ticket 4: failed shipments. A load fails, visibly and with its recovery named, when:
//   - the road is closed: a load waiting for a carrier has no route between the depot (or a pile
//     with room) and the post, checked every SHIPMENT_CHECK ticks;
//   - stock is missing: the crate no longer holds a sale's goods when a carrier comes for them;
//   - the caravan leaves early: it stays at most CARAVAN_GRACE sim days past its time for loads
//     still at the post or on the road (or leaves at once on caravanLeave()).
// Recovery: a sale not yet picked up goes back from the crate to storage; a sale on the road is
// carried back to a pile by its carrier; a purchase not yet picked up returns its escrowed
// credits to the treasury. A purchase already picked up is the colony's and is hauled in as usual.
const SHIPMENT_CHECK = 60;
const CARAVAN_GRACE = 0.5;
const SHIPMENT_FAILURES = Object.freeze({
  route: "The road to the trade post is closed.",
  stock: "The crate no longer holds the goods.",
  caravan: "The caravan left before the load was handed over.",
});
const TRADE_WAITING = "Buying from the caravan covers the shortfall. Waiting for its next visit to the trade post.";

function frontierMarket() {
  return { treasury: 0, escrow: 0, earned: 0, spent: 0, nextOrder: 1, nextFill: 1,
    crate: {}, received: {}, imported: {}, exported: {}, orders: [], done: [], fills: [],
    wantPost: false, post: null, caravan: { status: "away", nextTick: null, leaveTick: null, visits: 0 },
    nextShipment: 1, shipments: [], shipped: [],
    goods: { open: { Boards: false, Alloy: false }, batches: { bench: 0, furnace: 0, charcoal: 0 } } };
}

frontierMixin(FrontierColony, class {
  // Items that left (+) or entered (-) the colony through trade, plus what sits in the crate
  // and the received pile. The material accounting in save.js adds this to its physical count.
  marketHeld(item) {
    const market = this.market;
    return (market.crate[item] ?? 0) + (market.received[item] ?? 0) + (market.exported[item] ?? 0) - (market.imported[item] ?? 0);
  }

  // Place an order. Returns the order, or throws with a reason a person can read.
  placeOrder({ owner = "colony", side, item, quantity, price, minFill = 1, expires = null, why = "" }) {
    if (!MARKET_OWNERS.includes(owner)) throw new Error("Unknown market owner.");
    if (side !== "buy" && side !== "sell") throw new Error("An order buys or sells.");
    if (!MARKET_ITEMS.includes(item)) throw new Error(`${item} is not traded.`);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MARKET_MAX_QUANTITY) throw new Error("Order a whole quantity from 1 to 200.");
    if (!Number.isSafeInteger(price) || price < 1 || price > MARKET_MAX_PRICE) throw new Error("Price is a whole number of credits from 1 to 1000.");
    if (!Number.isSafeInteger(minFill) || minFill < 1 || minFill > quantity) throw new Error("Minimum fill is from 1 to the quantity.");
    if (expires !== null && (!Number.isSafeInteger(expires) || expires <= this.tick)) throw new Error("An order expires after now.");
    const market = this.market;
    if (owner === "colony" && side === "sell") {
      if (this.freeStock(item) < quantity) throw new Error(`Only ${this.freeStock(item)} ${item.toLowerCase()} is free to sell.`);
      this.setAside(item, quantity);
    }
    if (owner === "colony" && side === "buy") {
      if (market.treasury < quantity * price) throw new Error(`The treasury holds ${market.treasury} credits; this order needs ${quantity * price}.`);
      market.treasury -= quantity * price;
      market.escrow += quantity * price;
    }
    const order = { id: market.nextOrder++, owner, side, item, quantity, filled: 0, price, minFill, expires,
      deliver: this.market.post?.status === "commissioned" ? "post" : "depot", placedTick: this.tick, status: "open", why: String(why).slice(0, 300) };
    this.note("order-placed", null, { order: order.id, owner, side, item, quantity, price });
    this.matchOrder(order);
    if (order.status === "open") market.orders.push(order);
    else this.closeOrder(order, order.status);
    return order;
  }

  // Take items out of storage, emptiest pile last, into the market crate.
  setAside(item, quantity) {
    let left = quantity;
    for (const pile of this.piles()) {
      const take = Math.min(left, Math.max(0, this.freeStock(item, pile.id)));
      if (!take) continue;
      pile.inventory[item] -= take;
      left -= take;
      if (!left) break;
    }
    this.market.crate[item] = (this.market.crate[item] ?? 0) + quantity - left;
  }

  orderLeft(order) {
    return order.quantity - order.filled;
  }

  // The smallest fill an order accepts now: its minimum, or all of what is left if less.
  orderFloor(order) {
    return Math.min(order.minFill, this.orderLeft(order));
  }

  // Passes repeat until one fills nothing: a fill can shrink the incoming order's remainder
  // below its minimum, which makes a resting order skipped earlier in the pass eligible.
  matchOrder(incoming) {
    const market = this.market;
    const buy = incoming.side === "buy";
    for (let filled = true; filled && this.orderLeft(incoming);) {
      filled = false;
      const candidates = market.orders.filter(order => order.status === "open" && order.item === incoming.item
        && order.side !== incoming.side && order.owner !== incoming.owner
        && (buy ? order.price <= incoming.price : order.price >= incoming.price))
        .sort((a, b) => (buy ? a.price - b.price : b.price - a.price) || a.id - b.id);
      for (const resting of candidates) {
        const left = this.orderLeft(incoming);
        if (!left) break;
        const quantity = Math.min(left, this.orderLeft(resting));
        if (quantity < this.orderFloor(incoming) || quantity < this.orderFloor(resting)) continue;
        this.settleFill(buy ? incoming : resting, buy ? resting : incoming, quantity, resting.price);
        filled = true;
        if (!this.orderLeft(resting)) {
          resting.status = "filled";
          market.orders = market.orders.filter(order => order !== resting);
          this.closeOrder(resting, "filled");
        }
      }
    }
    if (!this.orderLeft(incoming)) incoming.status = "filled";
  }

  settleFill(buyOrder, sellOrder, quantity, price) {
    const market = this.market;
    const item = buyOrder.item;
    const value = quantity * price;
    buyOrder.filled += quantity;
    sellOrder.filled += quantity;
    const colonyOrder = buyOrder.owner === "colony" ? buyOrder : sellOrder.owner === "colony" ? sellOrder : null;
    if (colonyOrder?.deliver === "post") {
      // Hauled, not instant: the crate (a sale) or the escrow (a purchase) keeps holding it.
      const fill = { id: market.nextFill++, buy: buyOrder.id, sell: sellOrder.id, item, quantity, price, tick: this.tick, status: "shipping" };
      market.fills.push(fill);
      if (market.fills.length > MARKET_FILL_LOG) market.fills.shift();
      for (let left = quantity; left > 0; left -= SHIPMENT_LOAD) {
        market.shipments.push({ id: market.nextShipment++, fill: fill.id, direction: colonyOrder.side === "sell" ? "out" : "in",
          item, quantity: Math.min(SHIPMENT_LOAD, left), price, escrowPrice: colonyOrder.price, status: "accepted", acceptedTick: this.tick });
      }
      this.note("order-filled", null, { fill: fill.id, item, quantity, price });
      return fill;
    }
    if (sellOrder.owner === "colony") {
      market.crate[item] -= quantity;
      market.exported[item] = (market.exported[item] ?? 0) + quantity;
      market.treasury += value;
      market.earned += value;
    }
    if (buyOrder.owner === "colony") {
      // Escrow was taken at the buy order's limit; anything bought below it comes back.
      market.escrow -= quantity * buyOrder.price;
      market.treasury += quantity * (buyOrder.price - price);
      market.spent += value;
      market.received[item] = (market.received[item] ?? 0) + quantity;
      market.imported[item] = (market.imported[item] ?? 0) + quantity;
    }
    const fill = { id: market.nextFill++, buy: buyOrder.id, sell: sellOrder.id, item, quantity, price, tick: this.tick, status: "settled" };
    market.fills.push(fill);
    if (market.fills.length > MARKET_FILL_LOG) market.fills.shift();
    this.note("order-filled", null, { fill: fill.id, item, quantity, price });
    return fill;
  }

  // Release whatever an order still holds in escrow: items back to storage, credits to the treasury.
  releaseOrder(order) {
    const left = this.orderLeft(order);
    if (!left || order.owner !== "colony") return { items: 0, credits: 0 };
    const market = this.market;
    if (order.side === "buy") {
      market.escrow -= left * order.price;
      market.treasury += left * order.price;
      return { items: 0, credits: left * order.price };
    }
    this.uncrate(order.item, left);
    return { items: left, credits: 0 };
  }

  // Crate goods back into the piles with room, the primary pile first; the rest waits in received.
  uncrate(item, count) {
    const market = this.market;
    market.crate[item] -= count;
    let back = count;
    for (const pile of this.piles()) {
      const room = Math.min(back, Math.max(0, this.stockpileFree(pile.id)));
      if (!room) continue;
      pile.inventory[item] = (pile.inventory[item] ?? 0) + room;
      back -= room;
      if (!back) break;
    }
    if (back) market.received[item] = (market.received[item] ?? 0) + back;
  }

  closeOrder(order, status) {
    order.status = status;
    order.closedTick = this.tick;
    const released = this.releaseOrder(order);
    const market = this.market;
    market.done.push({ ...order, released });
    if (market.done.length > MARKET_DONE_LOG) market.done.shift();
    if (status !== "filled") this.note(`order-${status}`, null, { order: order.id, ...released });
    return released;
  }

  // Operator or crew command: cancel an open order. Returns what was released.
  cancelOrder(id) {
    const order = this.market.orders.find(entry => entry.id === id);
    if (!order) throw new Error("That order is not open.");
    this.market.orders = this.market.orders.filter(entry => entry !== order);
    return this.closeOrder(order, "cancelled");
  }

  // Called every tick: expire orders whose time is up. Does nothing while the book is empty.
  advanceMarket() {
    const market = this.market;
    if (market.post?.status === "commissioned") this.advanceCaravan();
    if (!market.orders.length) return;
    const expired = market.orders.filter(order => order.expires !== null && this.tick >= order.expires);
    if (!expired.length) return;
    market.orders = market.orders.filter(order => !expired.includes(order));
    for (const order of expired) this.closeOrder(order, "expired");
  }

  marketView() {
    const market = this.market;
    return { treasury: market.treasury, escrow: market.escrow, earned: market.earned, spent: market.spent,
      orders: market.orders.map(order => ({ ...order, left: this.orderLeft(order) })),
      fills: market.fills.slice(), done: market.done.slice(),
      crate: { ...market.crate }, received: { ...market.received },
      post: market.post, caravan: { ...market.caravan }, shipments: market.shipments.slice(), shipped: market.shipped.slice(),
      goods: Object.keys(market.goods.open).filter(item => market.goods.open[item]),
      active: market.orders.length > 0 || market.fills.length > 0 || market.done.length > 0 || market.treasury > 0
        || Boolean(market.post) || market.wantPost || market.goods.open.Boards || market.goods.open.Alloy };
  }

  // ---- Trade post (M5 ticket 2) ----

  // Ask for a trade post. The crew picks the edge site and stages its kit. Returns the site or null.
  requestTradePost(reason = "A trade post at the map edge lets the caravan camp and trade with us.") {
    const market = this.market;
    if (market.post) return market.post;
    if (!this.project || this.project.status !== "commissioned" || !this.available("trade-post")) return null;
    const sponsor = this.workers.find(worker => !worker.job) ?? this.workers[0];
    const choice = this.chooseFootprint("waystation", [], this.spaceEdgeSites());
    if (!choice) return null;
    market.wantPost = true;
    market.post = { tile: choice.tile, entrance: choice.entrance, orientation: choice.orientation, sponsor: sponsor.name, reason,
      proposedTick: this.tick, status: "supplying", staged: { Wood: 0, Stone: 0 }, work: 0, trips: 0, commissionedTick: null };
    this.cache.clear();
    this.navigationRevision++;
    this.note("post-proposed", sponsor, { tile: [...choice.tile] });
    this.say(sponsor.name, `I marked a trade post at (${choice.tile.join(", ")}). It needs ${TRADE_POST_COST.Wood} wood and ${TRADE_POST_COST.Stone} stone.`);
    return market.post;
  }

  postClaims(item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "post-supply" && job.item === item ? job.count : 0), 0);
  }

  // Worker choice: stage and build the post, then haul shipments. Nothing here runs without a post.
  chooseTradeWork(worker) {
    const post = this.market.post;
    if (!post) return false;
    if (post.status === "supplying") {
      for (const [item, cost] of Object.entries(TRADE_POST_COST)) {
        const missing = cost - post.staged[item] - this.postClaims(item);
        if (missing <= 0) continue;
        const pile = this.piles().find(entry => entry.inventory && this.freeStock(item, entry.id) > 0
          && this.route(worker.tile, entry.entrance) && this.route(entry.entrance, post.entrance));
        // Nothing in storage: gather it from a deposit and carry it straight to the post.
        if (!pile) {
          if (this.chooseGather(worker, item, Math.min(missing, SHIPMENT_LOAD), "post-supply")) return true;
          continue;
        }
        const count = Math.min(missing, SHIPMENT_LOAD, this.freeStock(item, pile.id), FRONTIER_CAPACITY - countSlots(worker.cargo));
        if (count <= 0) continue;
        worker.job = { stage: "pickup", purpose: "post-supply", item, count, work: 0, ...this.pileRef(pile) };
        return true;
      }
      if (Object.entries(TRADE_POST_COST).every(([item, cost]) => post.staged[item] === cost)) post.status = "building";
      else return false;
    }
    if (post.status === "building") {
      if (this.workers.some(member => member.job?.purpose === "post-build")) return false;
      if (!this.route(worker.tile, post.entrance)) return false;
      worker.job = { stage: "build", purpose: "post-build", work: 0 };
      return true;
    }
    return this.chooseShipment(worker);
  }

  shipmentClaimed(shipment) {
    return this.workers.some(({ job }) => job?.shipment === shipment.id);
  }

  chooseShipment(worker) {
    if (this.stormOn()) return false;
    const post = this.market.post;
    const room = FRONTIER_CAPACITY - countSlots(worker.cargo);
    for (const shipment of this.market.shipments) {
      if (shipment.status !== "accepted" || this.shipmentClaimed(shipment) || shipment.quantity > room) continue;
      if (shipment.direction === "out") {
        const depot = this.project.entrance;
        if (!this.route(worker.tile, depot) || !this.route(depot, post.entrance)) continue;
        worker.job = { stage: "pickup", purpose: "trade-out", item: shipment.item, count: shipment.quantity, work: 0, shipment: shipment.id };
        return true;
      }
      const pile = this.piles().find(entry => entry.inventory && this.stockpileFree(entry.id) >= shipment.quantity
        && this.route(post.entrance, entry.entrance));
      if (!pile || !this.route(worker.tile, post.entrance)) continue;
      worker.job = { stage: "pickup", purpose: "trade-in", item: shipment.item, count: shipment.quantity, work: 0,
        shipment: shipment.id, ...this.pileRef(pile) };
      return true;
    }
    return false;
  }

  shipment(id) {
    return this.market.shipments.find(entry => entry.id === id);
  }

  // Pickup of a shipment: a sale leaves the crate; a purchase is checked in and paid for.
  pickupShipment(worker) {
    const { job } = worker;
    const market = this.market;
    const shipment = this.shipment(job.shipment);
    if (job.purpose === "trade-out" && (market.crate[job.item] ?? 0) < job.count) {
      worker.job = null;
      this.failShipment(shipment, "stock", worker);
      return;
    }
    if (job.purpose === "trade-out") {
      market.crate[job.item] -= job.count;
    } else {
      market.imported[job.item] = (market.imported[job.item] ?? 0) + job.count;
      market.escrow -= job.count * shipment.escrowPrice;
      market.treasury += job.count * (shipment.escrowPrice - shipment.price);
      market.spent += job.count * shipment.price;
    }
    worker.cargo[job.item] += job.count;
    shipment.status = "in-transit";
    shipment.carrier = worker.name;
    job.stage = "deliver";
    this.note("shipment-picked", worker, { shipment: shipment.id, item: job.item, count: job.count });
  }

  // Delivery of a sale at the post: the caravan takes it and pays.
  deliverShipment(worker) {
    const { job } = worker;
    const market = this.market;
    const shipment = this.shipment(job.shipment);
    market.exported[job.item] = (market.exported[job.item] ?? 0) + job.count;
    market.treasury += job.count * shipment.price;
    market.earned += job.count * shipment.price;
    this.finishShipment(shipment, worker);
  }

  finishShipment(shipment, worker) {
    shipment.status = "settled";
    shipment.settledTick = this.tick;
    delete shipment.carrier;
    this.closeShipment(shipment);
    this.note("shipment-settled", worker, { shipment: shipment.id, item: shipment.item, count: shipment.quantity });
  }

  // A shipment leaves the open list for the log; its fill closes once none of its loads is open,
  // as "failed" if any of them failed.
  closeShipment(shipment) {
    const market = this.market;
    market.shipments = market.shipments.filter(entry => entry !== shipment);
    market.shipped.push(shipment);
    if (market.shipped.length > SHIPMENT_LOG) market.shipped.shift();
    const fill = market.fills.find(entry => entry.id === shipment.fill);
    if (!fill) return;
    if (shipment.status === "failed") fill.failed = true;
    if (!market.shipments.some(entry => entry.fill === fill.id)) {
      fill.status = fill.failed ? "failed" : "settled";
      delete fill.failed;
    }
  }

  // Fail a load, put back what it held, and say who recovers it (M5 ticket 4).
  failShipment(shipment, cause, worker = null) {
    const market = this.market;
    const goods = this.tradeUnits(shipment.quantity, shipment.item);
    let by = "Camp";
    let recovery;
    // A carrier still walking to collect this load has nothing to collect now.
    for (const member of this.workers) {
      if (member.job?.shipment === shipment.id && member.job.stage === "pickup") member.job = null;
    }
    if (shipment.status === "in-transit") {
      // Only a sale is failed on the road: its carrier takes the goods back to a pile with room,
      // or, with storage full, sets them down with the trade goods waiting to come in.
      const carrier = this.workers.find(member => member.name === shipment.carrier);
      const pile = this.piles().filter(entry => entry.inventory && this.stockpileFree(entry.id) >= shipment.quantity)
        .sort((a, b) => this.stockpileFree(b.id) - this.stockpileFree(a.id))[0];
      by = carrier.name;
      if (pile) {
        carrier.job = { stage: "deliver", purpose: "trade-return", item: shipment.item, count: shipment.quantity, work: 0, ...this.pileRef(pile) };
        recovery = `${carrier.name} carries the ${goods} back to ${pile.id === PRIMARY_PILE ? "the main stockpile" : pile.id}.`;
      } else {
        carrier.cargo[shipment.item] -= shipment.quantity;
        carrier.job = null;
        market.received[shipment.item] = (market.received[shipment.item] ?? 0) + shipment.quantity;
        recovery = `Storage is full, so ${carrier.name} sets the ${goods} down with the goods waiting to come in.`;
      }
    } else if (shipment.direction === "out") {
      this.uncrate(shipment.item, Math.min(shipment.quantity, market.crate[shipment.item] ?? 0));
      recovery = `The ${goods} go back from the trade crate to storage.`;
    } else {
      const credits = shipment.quantity * shipment.escrowPrice;
      market.escrow -= credits;
      market.treasury += credits;
      recovery = `${credits} escrowed credits go back to the treasury.`;
    }
    Object.assign(shipment, { status: "failed", failedTick: this.tick, cause, reason: SHIPMENT_FAILURES[cause], recovery, recoveredBy: by });
    delete shipment.carrier;
    this.closeShipment(shipment);
    this.note("shipment-failed", worker, { shipment: shipment.id, item: shipment.item, count: shipment.quantity, cause, by });
    this.say(by === "Camp" ? "Camp" : by, `Shipment of ${goods} ${shipment.direction === "out" ? "to" : "from"} the caravan failed. ${SHIPMENT_FAILURES[cause]} ${recovery}`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "shipment failed";
  }

  // Loads waiting for a carrier whose road is closed fail. Checked every SHIPMENT_CHECK ticks
  // and only while a load waits, so a book with nothing to ship costs nothing.
  checkShipmentRoutes() {
    const market = this.market;
    if (this.tick % SHIPMENT_CHECK !== 0 || !market.shipments.some(entry => entry.status === "accepted")) return;
    const post = market.post.entrance;
    const depot = this.project.entrance;
    for (const shipment of market.shipments.filter(entry => entry.status === "accepted")) {
      // A purchase that waits only for room in storage is not failed here; the caravan's grace covers it.
      const open = shipment.direction === "out" ? this.route(depot, post) !== null
        : this.piles().some(pile => pile.inventory && this.route(post, pile.entrance) !== null);
      if (!open) this.failShipment(shipment, "route");
    }
  }

  // Operator command (or a test): the caravan breaks camp now. Loads it has not received fail.
  caravanLeave() {
    const caravan = this.market.caravan;
    if (caravan.status !== "camped") throw new Error("No caravan is camped at the trade post.");
    this.departCaravan();
  }

  departCaravan() {
    const market = this.market;
    const caravan = market.caravan;
    // A purchase already picked up is the colony's; everything else still with the caravan fails.
    for (const shipment of market.shipments.filter(entry => entry.status === "accepted" || entry.direction === "out")) {
      this.failShipment(shipment, "caravan");
    }
    for (const order of market.orders.filter(entry => entry.owner === "caravan")) {
      market.orders = market.orders.filter(entry => entry !== order);
      this.closeOrder(order, "expired");
    }
    this.settleContracts();
    caravan.status = "away";
    caravan.leaveTick = null;
    caravan.nextTick = this.tick + Math.round(this.caravanEvery() * this.dayTicks() * 60);
    this.note("caravan-left", null, { visit: caravan.visits });
  }

  // ---- Trade goal (M5 ticket 3) ----

  // "1 tool kit", "3 boards", "2 ore".
  tradeUnits(count, item) {
    const single = { "Tool kits": "tool kit", Boards: "board" }[item];
    return `${count} ${count === 1 && single ? single : item.toLowerCase()}`;
  }

  // What the crew keeps back from sale.
  tradeReserve(item) {
    if (item === "Tool kits") return this.workers.length;
    // An accepted contract's goods (M5.7 ticket 2) are kept for the caravan, not sold at the standing bid.
    return (FABRICATION.replacement.inputs[item] ?? 0) * this.kitDemand(true) + (TRADE_KEEP[item] ?? 0) + this.contractOwed(item) + this.housingOwed(item) + this.labBillOwed(item) + this.relayBillOwed(item);
  }

  // Items the caravan buys that storage holds above the reserve.
  tradeSurplus() {
    return CARAVAN_OFFERS.filter(offer => offer.side === "buy").flatMap(({ item }) => {
      const free = this.freeStock(item);
      const reserve = this.tradeReserve(item);
      return free > reserve ? [{ item, free, reserve, count: free - reserve }] : [];
    });
  }

  // ---- Trade goods (M5 ticket 5) ----

  // Open or close goods-making. spare: the drive is stored and the crew has spare hands. Wood and
  // ore left are counted without the goods batches, so making goods cannot close itself.
  updateTradeGoods(spare) {
    const goods = this.market.goods;
    const was = { ...goods.open };
    goods.open = { Boards: false, Alloy: false };
    const left = row => row.onHand + row.inReach - row.demand;
    const wood = spare && this.configuration.tradeGoods !== false && left(this.woodPressure()) >= GOODS_FLOOR.Wood;
    goods.open = { Boards: wood && this.bench?.status === "commissioned",
      Alloy: wood && this.industry.furnace?.status === "commissioned" && left(this.orePressure()) >= GOODS_FLOOR.Ore };
    // Said once per kind of goods, the first time it opens.
    const opened = Object.keys(goods.open).filter(item => goods.open[item] && !was[item]);
    const text = `We have spare hands, so we will make ${opened.map(item => item.toLowerCase()).join(" and ")} to sell to the caravan while the deposits last.`;
    if (opened.length && GOODS_KINDS.every(kind => goods.batches[kind] === 0) && !this.messages.some(entry => entry.message === text)) {
      this.say("Camp", text);
    }
    return goods.open;
  }

  // Extra batches that would bring storage to TRADE_STOCK above the reserve. Zero while closed.
  goodsBatches(kind) {
    if (ROAMING_INDUSTRY.includes(kind)) return 0;
    const open = this.market.goods.open;
    const crate = item => this.market.crate[item] ?? 0;
    if (kind === "bench") {
      if (!open.Boards) return 0;
      const want = this.tradeReserve("Boards") + TRADE_STOCK.Boards;
      return Math.ceil(Math.max(0, want - this.boardsMade() - crate("Boards")) / BOARDS_PER_BATCH);
    }
    if (!open.Alloy) return 0;
    const want = this.tradeReserve("Alloy") + TRADE_STOCK.Alloy;
    const alloyBatches = Math.ceil(Math.max(0, want - this.alloyMade() - crate("Alloy")) / 2);
    if (kind === "furnace") return alloyBatches;
    const fuelBatches = Math.max(alloyBatches, this.kitBatches("furnace"));
    return Math.ceil(Math.max(0, fuelBatches * INDUSTRY.furnace.fuel - this.fuelMade()) / 2);
  }

  // A batch is starting: count it as goods when the target without goods would not have run it.
  countGoodsBatch(kind) {
    if (!this.goodsBatches(kind)) return;
    const done = kind === "bench" ? this.bench.batches : this.industry[kind].batches;
    const target = kind === "bench" ? this.boardBatchTarget(false) : this.industryBatchTarget(kind, false);
    if (done >= target) this.market.goods.batches[kind]++;
  }

  // Credits the crew may still commit to buy orders: half of what it holds, less what is escrowed.
  tradeBudget() {
    const market = this.market;
    return Math.max(0, Math.floor((market.treasury + market.escrow) / 2) - market.escrow);
  }

  caravanOrder(side, item) {
    return this.market.orders.find(order => order.owner === "caravan" && order.side === side && order.item === item && this.orderLeft(order) > 0) ?? null;
  }

  // The orders the crew would place with the camped caravan now: surplus to sell, and the
  // shortfall to buy within the budget. Null unless the post stands and the caravan is camped.
  tradePlan(short = []) {
    const market = this.market;
    if (market.post?.status !== "commissioned" || market.caravan.status !== "camped") return null;
    const expires = market.caravan.leaveTick > this.tick ? market.caravan.leaveTick : null;
    const sells = this.tradeSurplus().flatMap(({ item, free, reserve, count }) => {
      const bid = this.caravanOrder("buy", item);
      const quantity = bid ? Math.min(count, this.orderLeft(bid)) : 0;
      return quantity > 0 ? [{ side: "sell", item, quantity, price: bid.price, expires,
        why: `${this.tradeUnits(free, item)} in storage and ${reserve} kept for kits and upkeep. Selling ${quantity} at ${bid.price} credits each.` }] : [];
    });
    let budget = this.tradeBudget();
    const held = market.treasury + market.escrow;
    const buys = [...short, ...this.relayTradeShort()].flatMap(({ item, missing, why }) => {
      const ask = this.caravanOrder("sell", item);
      const quantity = ask ? Math.min(missing, this.orderLeft(ask), Math.floor(budget / ask.price)) : 0;
      if (quantity <= 0) return [];
      budget -= quantity * ask.price;
      return [{ side: "buy", item, quantity, price: ask.price, expires,
        why: `${this.tradeUnits(missing, item)} short for ${why ?? "tool kits"} and none left in reach. Buying ${quantity} at ${ask.price} credits each, within half of the ${held} credits held.` }];
    });
    return { sells, buys };
  }

  // The space survey's trade option: buy the shortfall from the caravan.
  spaceTrade(short) {
    const market = this.market;
    const live = market.post?.status === "commissioned";
    const prices = short.map(entry => ({ ...entry, offer: CARAVAN_OFFERS.find(offer => offer.side === "sell" && offer.item === entry.item) }));
    // M6.5 Relay ticket 10: a visit's stock short of the need still covers it, the rest on later visits (a mined-out map
    // otherwise waited on ore forever: the caravan sells 9 a visit and the alloy owed can be more).
    const sold = prices.every(entry => entry.offer);
    const cost = prices.reduce((sum, entry) => sum + (entry.offer ? entry.offer.price * Math.min(entry.missing, entry.offer.quantity) : 0), 0);
    const budget = this.tradeBudget();
    const covers = short.length > 0 && live && sold && cost <= budget;
    const reason = !live ? "No trade post stands, so no caravan comes to buy from."
      : !short.length ? "Nothing is short to buy."
      : !sold ? "The caravan does not sell enough of what is short."
      : covers ? `The caravan sells it for ${cost} credits, within half of the ${market.treasury + market.escrow} credits held.`
      : `It costs ${cost} credits; half of the ${market.treasury + market.escrow} credits held is ${budget}.`;
    return spaceOption("trade", "Buy from the caravan", covers ? "possible" : "declined", { covers, needsOperator: false, cost }, reason);
  }

  // Place the planned orders; returns their ids. An order that cannot be placed any more (stock
  // moved since the plan) is skipped.
  placeTradeOrders(plan) {
    const ids = [];
    for (const entry of [...plan.sells, ...plan.buys]) {
      try {
        ids.push(this.placeOrder({ owner: "colony", ...entry }).id);
      } catch {
        // The plan was made a moment ago; skip what no longer fits.
      }
    }
    return ids;
  }

  // "Sold 3 boards for 12 credits. Bought 2 ore for 10 credits." from the goal's orders.
  // Loads that failed (ticket 4) are left out of what was traded and named on their own.
  tradeOutcome(ids) {
    const market = this.market;
    const orders = market.done.filter(order => ids.includes(order.id));
    const failed = order => market.shipped.filter(entry => entry.status === "failed"
      && market.fills.some(fill => fill.id === entry.fill && fill[order.side] === order.id));
    const parts = orders.filter(order => order.filled > 0).map(order => {
      const lost = failed(order);
      const lostCount = lost.reduce((sum, entry) => sum + entry.quantity, 0);
      const done = order.filled - lostCount;
      const traded = done > 0 ? `${order.side === "sell" ? "Sold" : "Bought"} ${this.tradeUnits(done, order.item)} for ${done * order.price} credits.` : "";
      const lostText = lostCount ? ` ${this.tradeUnits(lostCount, order.item)} failed: ${lost[0].reason}` : "";
      return `${traded}${lostText}`.trim();
    });
    return parts.length ? `${parts.join(" ")} The treasury holds ${this.market.treasury} credits.`
      : "The caravan took none of our orders.";
  }

  commissionTradePost(worker) {
    const post = this.market.post;
    post.status = "commissioned";
    post.commissionedTick = this.tick;
    this.market.caravan.nextTick = this.tick + Math.round(CARAVAN_FIRST * this.dayTicks() * 60);
    this.note("post-commissioned", worker, { tile: [...post.tile] });
    this.say(worker.name, "The trade post is up. A caravan can camp here now.");
  }

  // The caravan camps on schedule, posts its standing orders until it leaves, and does not
  // leave while a shipment with it is still open.
  advanceCaravan() {
    const market = this.market;
    const caravan = market.caravan;
    const day = this.dayTicks() * 60;
    if (caravan.status === "away" && caravan.nextTick !== null && this.tick >= caravan.nextTick) {
      caravan.status = "camped";
      caravan.leaveTick = this.tick + Math.round(CARAVAN_STAY * day);
      caravan.visits++;
      for (const offer of [...CARAVAN_OFFERS, ...this.relayValveOffers()]) {
        this.placeOrder({ owner: "caravan", ...offer, expires: caravan.leaveTick, why: "Caravan standing offer." });
      }
      this.note("caravan-arrived", null, { visit: caravan.visits });
      this.offerContract();
      this.say("Camp", `A caravan has camped at the trade post until ${Math.round(CARAVAN_STAY * 24)} hours from now.`);
      return;
    }
    this.advanceContract();
    if (market.shipments.length) this.checkShipmentRoutes();
    // The caravan waits for loads still owed to it, but only CARAVAN_GRACE days past its time.
    const owed = market.shipments.some(entry => entry.status === "accepted" || entry.direction === "out");
    if (caravan.status === "camped" && this.tick >= caravan.leaveTick
      && (!owed || this.tick >= caravan.leaveTick + Math.round(CARAVAN_GRACE * day))) {
      this.departCaravan();
    }
  }
});
