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
const MARKET_ITEMS = Object.freeze(["Wood", "Stone", "Ore", "Boards", "Alloy", "Tool kits"]);
const MARKET_FILL_LOG = 24;
const MARKET_DONE_LOG = 24;
const MARKET_MAX_PRICE = 1000;
const MARKET_MAX_QUANTITY = 200;

// M5 ticket 2: the trade post and the caravan.
// The crew builds a trade post on an edge site (the waystation site list) from TRADE_POST_COST,
// once something asks for one (wantPost: the trade goal in ticket 3, or the operator). With the
// post commissioned, a caravan camps there CARAVAN_FIRST after it opens and then every
// CARAVAN_EVERY, for CARAVAN_STAY, and posts its standing orders (CARAVAN_OFFERS) until it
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
const TRADE_WAITING = "Buying from the caravan covers the shortfall. Waiting for its next visit to the trade post.";

function frontierMarket() {
  return { treasury: 0, escrow: 0, earned: 0, spent: 0, nextOrder: 1, nextFill: 1,
    crate: {}, received: {}, imported: {}, exported: {}, orders: [], done: [], fills: [],
    wantPost: false, post: null, caravan: { status: "away", nextTick: null, leaveTick: null, visits: 0 },
    nextShipment: 1, shipments: [], shipped: [] };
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
    market.crate[order.item] -= left;
    // Back into the piles with room, the primary pile first; the rest waits in received.
    let back = left;
    for (const pile of this.piles()) {
      const room = Math.min(back, Math.max(0, this.stockpileFree(pile.id)));
      if (!room) continue;
      pile.inventory[order.item] = (pile.inventory[order.item] ?? 0) + room;
      back -= room;
      if (!back) break;
    }
    if (back) market.received[order.item] = (market.received[order.item] ?? 0) + back;
    return { items: left, credits: 0 };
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
      active: market.orders.length > 0 || market.fills.length > 0 || market.done.length > 0 || market.treasury > 0
        || Boolean(market.post) || market.wantPost };
  }

  // ---- Trade post (M5 ticket 2) ----

  // Ask for a trade post. The crew picks the edge site and stages its kit. Returns the site or null.
  requestTradePost(reason = "A trade post at the map edge lets the caravan camp and trade with us.") {
    const market = this.market;
    if (market.post) return market.post;
    if (!this.project || this.project.status !== "commissioned") return null;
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
    const market = this.market;
    shipment.status = "settled";
    shipment.settledTick = this.tick;
    delete shipment.carrier;
    market.shipments = market.shipments.filter(entry => entry !== shipment);
    market.shipped.push(shipment);
    if (market.shipped.length > SHIPMENT_LOG) market.shipped.shift();
    const fill = market.fills.find(entry => entry.id === shipment.fill);
    if (fill && !market.shipments.some(entry => entry.fill === fill.id)) fill.status = "settled";
    this.note("shipment-settled", worker, { shipment: shipment.id, item: shipment.item, count: shipment.quantity });
  }

  // ---- Trade goal (M5 ticket 3) ----

  // "1 tool kit", "3 boards", "2 ore".
  tradeUnits(count, item) {
    return `${count} ${count === 1 && item === "Tool kits" ? "tool kit" : item.toLowerCase()}`;
  }

  // What the crew keeps back from sale.
  tradeReserve(item) {
    if (item === "Tool kits") return this.workers.length;
    return (FABRICATION.replacement.inputs[item] ?? 0) * this.kitDemand(true) + (TRADE_KEEP[item] ?? 0);
  }

  // Items the caravan buys that storage holds above the reserve.
  tradeSurplus() {
    return CARAVAN_OFFERS.filter(offer => offer.side === "buy").flatMap(({ item }) => {
      const free = this.freeStock(item);
      const reserve = this.tradeReserve(item);
      return free > reserve ? [{ item, free, reserve, count: free - reserve }] : [];
    });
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
    const buys = short.flatMap(({ item, missing }) => {
      const ask = this.caravanOrder("sell", item);
      const quantity = ask ? Math.min(missing, this.orderLeft(ask), Math.floor(budget / ask.price)) : 0;
      if (quantity <= 0) return [];
      budget -= quantity * ask.price;
      return [{ side: "buy", item, quantity, price: ask.price, expires,
        why: `${this.tradeUnits(missing, item)} short for tool kits and none left in reach. Buying ${quantity} at ${ask.price} credits each, within half of the ${held} credits held.` }];
    });
    return { sells, buys };
  }

  // The space survey's trade option: buy the shortfall from the caravan.
  spaceTrade(short) {
    const market = this.market;
    const live = market.post?.status === "commissioned";
    const prices = short.map(entry => ({ ...entry, offer: CARAVAN_OFFERS.find(offer => offer.side === "sell" && offer.item === entry.item) }));
    const sold = prices.every(entry => entry.offer && entry.offer.quantity >= entry.missing);
    const cost = prices.reduce((sum, entry) => sum + (entry.offer ? entry.offer.price * entry.missing : 0), 0);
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
  tradeOutcome(ids) {
    const orders = this.market.done.filter(order => ids.includes(order.id));
    const parts = orders.filter(order => order.filled > 0).map(order =>
      `${order.side === "sell" ? "Sold" : "Bought"} ${this.tradeUnits(order.filled, order.item)} for ${order.filled * order.price} credits.`);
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
      for (const offer of CARAVAN_OFFERS) {
        this.placeOrder({ owner: "caravan", ...offer, expires: caravan.leaveTick, why: "Caravan standing offer." });
      }
      this.note("caravan-arrived", null, { visit: caravan.visits });
      this.say("Camp", `A caravan has camped at the trade post until ${Math.round(CARAVAN_STAY * 24)} hours from now.`);
      return;
    }
    if (caravan.status === "camped" && this.tick >= caravan.leaveTick && !market.shipments.length) {
      for (const order of market.orders.filter(entry => entry.owner === "caravan")) {
        market.orders = market.orders.filter(entry => entry !== order);
        this.closeOrder(order, "expired");
      }
      caravan.status = "away";
      caravan.leaveTick = null;
      caravan.nextTick = this.tick + Math.round(CARAVAN_EVERY * day);
      this.note("caravan-left", null, { visit: caravan.visits });
    }
  }
});
