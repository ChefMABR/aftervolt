"use strict";

// Save loading, part 4: the market (order book, trade post, caravan, shipments).
// Each function takes the shared `ctx` built by saveContext (frontier/save.js) and runs in order from fromSave.

// Order book, trade post, caravan, goods and shipments (older saves have none).
function saveMarket(ctx) {
  const { record, run, save, tick, valid, validateSite, whole } = ctx;
  // Market (M5 ticket 1). Older saves have none: an empty book and no credits.
  if (save.market !== undefined) {
    // Saves from ticket 1 have no post, caravan or shipments yet.
    const market = { ...frontierMarket(), ...save.market };
    const items = value => record(value) && Object.entries(value).every(([item, count]) => MARKET_ITEMS.includes(item) && whole(count));
    const order = (value, open) => record(value) && whole(value.id) && value.id > 0 && value.id < market.nextOrder
      && MARKET_OWNERS.includes(value.owner) && ["buy", "sell"].includes(value.side) && MARKET_ITEMS.includes(value.item)
      && whole(value.quantity) && value.quantity >= 1 && value.quantity <= MARKET_MAX_QUANTITY
      && whole(value.filled) && value.filled <= value.quantity
      && whole(value.price) && value.price >= 1 && value.price <= MARKET_MAX_PRICE
      && whole(value.minFill) && value.minFill >= 1 && value.minFill <= value.quantity
      && whole(value.placedTick) && value.placedTick <= tick && ["depot", "post"].includes(value.deliver)
      && (value.deliver === "depot" || market.post?.status === "commissioned")
      && typeof value.why === "string" && value.why.length <= 300
      && (open ? value.status === "open" && value.filled < value.quantity
        && (value.expires === null || whole(value.expires) && value.expires > tick)
        : ["filled", "cancelled", "expired"].includes(value.status) && whole(value.closedTick) && value.closedTick <= tick
          && (value.expires === null || whole(value.expires)));
    valid(record(market) && ["treasury", "escrow", "earned", "spent"].every(key => whole(market[key]))
      && whole(market.nextOrder) && market.nextOrder >= 1 && whole(market.nextFill) && market.nextFill >= 1
      && ["crate", "received", "imported", "exported"].every(key => items(market[key]))
      && market.treasury + market.escrow === market.earned - market.spent, "market treasury");
    valid(Array.isArray(market.orders) && market.orders.every((entry, index) => order(entry, true)
      && entry.id > (market.orders[index - 1]?.id ?? 0))
      && Array.isArray(market.done) && market.done.length <= MARKET_DONE_LOG && market.done.every(entry => order(entry, false))
      && Array.isArray(market.fills) && market.fills.length <= MARKET_FILL_LOG && market.fills.every((fill, index) => record(fill)
        && whole(fill.id) && fill.id < market.nextFill && fill.id > (market.fills[index - 1]?.id ?? 0)
        && MARKET_ITEMS.includes(fill.item) && whole(fill.quantity) && fill.quantity >= 1 && whole(fill.price) && fill.price >= 1
        && whole(fill.buy) && whole(fill.sell) && whole(fill.tick) && fill.tick <= tick && ["settled", "shipping", "failed"].includes(fill.status)
        // M5 ticket 4: a fill still shipping remembers that one of its loads failed.
        && (fill.failed === undefined || fill.failed === true && fill.status === "shipping")), "market orders");
    // Trade post, caravan and shipments (M5 ticket 2).
    valid(typeof market.wantPost === "boolean" && (market.post === null || market.wantPost), "trade post request");
    const goods = market.goods;
    valid(record(goods) && Object.keys(goods).length === 2 && record(goods.open) && Object.keys(goods.open).length === 2
      && typeof goods.open.Boards === "boolean" && typeof goods.open.Alloy === "boolean"
      && record(goods.batches) && Object.keys(goods.batches).length === GOODS_KINDS.length
      && GOODS_KINDS.every(kind => whole(goods.batches[kind])), "trade goods");
    validateSite(market.post, run.spaceEdgeSites(), TRADE_POST_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "trade post");
    valid(market.contracts === undefined || validContracts(run, market, tick), "contracts");
    const caravan = market.caravan;
    const live = market.post?.status === "commissioned";
    valid(record(caravan) && whole(caravan.visits) && (caravan.status === "away"
      ? caravan.leaveTick === null && (live ? whole(caravan.nextTick) : caravan.nextTick === null && caravan.visits === 0)
      : caravan.status === "camped" && live && whole(caravan.leaveTick) && caravan.visits > 0 && whole(caravan.nextTick)),
      "caravan");
    // Once the post stands, caravan orders come and go with its visits.
    valid(market.orders.every(entry => entry.owner !== "caravan" || !live
      || caravan.status === "camped" && entry.expires === caravan.leaveTick),
      "caravan orders");
    const shipment = (entry, open) => record(entry) && whole(entry.id) && entry.id > 0 && entry.id < market.nextShipment
      && ["in", "out"].includes(entry.direction) && MARKET_ITEMS.includes(entry.item)
      && whole(entry.quantity) && entry.quantity >= 1 && entry.quantity <= SHIPMENT_LOAD
      && whole(entry.price) && entry.price >= 1 && whole(entry.escrowPrice)
      && (entry.direction === "in" ? entry.escrowPrice >= entry.price : entry.escrowPrice <= entry.price)
      && whole(entry.fill) && entry.fill < market.nextFill && whole(entry.acceptedTick) && entry.acceptedTick <= tick
      && (open ? ["accepted", "in-transit"].includes(entry.status) : entry.status === "settled" && whole(entry.settledTick)
        || entry.status === "failed" && whole(entry.failedTick) && entry.failedTick <= tick && Object.hasOwn(SHIPMENT_FAILURES, entry.cause)
          && entry.reason === SHIPMENT_FAILURES[entry.cause] && typeof entry.recovery === "string" && entry.recovery.length <= 300
          && (entry.recoveredBy === "Camp" || FRONTIER_NAMES.some(([name]) => name === entry.recoveredBy)));
    valid(whole(market.nextShipment) && market.nextShipment >= 1
      && Array.isArray(market.shipments) && market.shipments.every((entry, index) => shipment(entry, true)
        && entry.id > (market.shipments[index - 1]?.id ?? 0))
      && (!market.shipments.length || live)
      && Array.isArray(market.shipped) && market.shipped.length <= SHIPMENT_LOG && market.shipped.every(entry => shipment(entry, false)),
      "shipments");
    const colonyLeft = (side, item) => market.orders.filter(entry => entry.owner === "colony" && entry.side === side
      && (!item || entry.item === item)).reduce((sum, entry) => sum + (entry.quantity - entry.filled) * (side === "buy" ? entry.price : 1), 0)
      // An accepted shipment is still held: its items in the crate, or its credits in escrow.
      + market.shipments.filter(entry => entry.status === "accepted" && entry.direction === (side === "buy" ? "in" : "out")
        && (!item || entry.item === item)).reduce((sum, entry) => sum + entry.quantity * (side === "buy" ? entry.escrowPrice : 1), 0);
    valid(market.escrow === colonyLeft("buy") && MARKET_ITEMS.every(item => (market.crate[item] ?? 0) === colonyLeft("sell", item)),
      "market escrow");
    run.market = market;
  }
}
