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

function frontierMarket() {
  return { treasury: 0, escrow: 0, earned: 0, spent: 0, nextOrder: 1, nextFill: 1,
    crate: {}, received: {}, imported: {}, exported: {}, orders: [], done: [], fills: [] };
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
      deliver: "depot", placedTick: this.tick, status: "open", why: String(why).slice(0, 300) };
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
      active: market.orders.length > 0 || market.fills.length > 0 || market.done.length > 0 || market.treasury > 0 };
  }
});
