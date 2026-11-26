"use strict";

// M5 ticket 1: the treasury and the order book. Escrow on placement, best price then oldest,
// the resting order's price, minimum fills, partial fills that settle once, cancel and expiry
// that release every unused credit and item, and saves that check all of it.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const fresh = () => {
  const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5,
    size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
  while (colony.tick < 4000) colony.step();
  return colony;
};
const base = fresh();
assert.equal(base.freeStock("Boards"), 6, "six boards in storage at tick 4,000");
const start = base.exportSave();
const load = () => Colony.fromSave(start);
const roundTrip = (colony, label) => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, label);
};
const books = colony => {
  const m = colony.market;
  assert.equal(m.treasury + m.escrow, m.earned - m.spent, "every credit has a sale behind it");
};

// Normal play places no orders: the book stays empty and the treasury at zero.
assert.deepEqual(base.marketView(), { ...base.marketView(), treasury: 0, escrow: 0, orders: [], fills: [], active: false });

// 1. The gate: a partial fill settles once, and cancelling the remainder releases its escrow.
{
  const colony = load();
  const bid = colony.placeOrder({ owner: "caravan", side: "buy", item: "Boards", quantity: 4, price: 6, why: "caravan wants boards" });
  assert.equal(bid.status, "open");
  const ask = colony.placeOrder({ side: "sell", item: "Boards", quantity: 6, price: 5, why: "surplus boards" });
  // Four trade at the resting bid's price (6), not the ask's (5).
  assert.deepEqual(colony.market.fills.map(({ quantity, price, buy, sell }) => ({ quantity, price, buy, sell })),
    [{ quantity: 4, price: 6, buy: bid.id, sell: ask.id }]);
  assert.equal(bid.status, "filled");
  assert.equal(ask.status, "open");
  assert.equal(ask.filled, 4);
  assert.equal(colony.market.treasury, 24);
  assert.equal(colony.market.crate.Boards, 2, "the unsold two wait in the crate");
  assert.equal(colony.freeStock("Boards"), 0);
  assert.equal(colony.market.exported.Boards, 4);
  books(colony);
  roundTrip(colony, "partial fill saves");
  // Settles once: stepping does not pay again.
  for (let index = 0; index < 120; index++) colony.step();
  assert.equal(colony.market.treasury, 24);
  assert.equal(colony.market.fills.length, 1);
  const released = colony.cancelOrder(ask.id);
  assert.deepEqual(released, { items: 2, credits: 0 });
  assert.equal(colony.market.crate.Boards, 0);
  assert.equal(colony.stored("Boards") + (colony.market.received.Boards ?? 0) >= 2, true, "the two boards are back");
  assert.equal(colony.market.orders.length, 0);
  assert.deepEqual(colony.market.done.map(({ id, status }) => [id, status]), [[bid.id, "filled"], [ask.id, "cancelled"]]);
  books(colony);
  roundTrip(colony, "after cancel");
  assert.throws(() => colony.cancelOrder(ask.id), /not open/);

  // 2. A buy with the credits earned: escrow at the limit, fills at the resting price, the rest
  // expires and comes back.
  const buy = colony.placeOrder({ side: "buy", item: "Ore", quantity: 4, price: 5, expires: colony.tick + 300, why: "ore for alloy" });
  assert.equal(colony.market.treasury, 4);
  assert.equal(colony.market.escrow, 20);
  colony.placeOrder({ owner: "caravan", side: "sell", item: "Ore", quantity: 3, price: 4 });
  assert.equal(buy.filled, 3);
  assert.equal(colony.market.fills.at(-1).price, 5, "the colony's bid was resting, so its price stands");
  assert.equal(colony.market.escrow, 5);
  assert.equal(colony.market.spent, 15);
  assert.equal(colony.market.received.Ore, 3);
  assert.equal(colony.market.imported.Ore, 3);
  books(colony);
  roundTrip(colony, "buy partly filled");
  while (colony.market.orders.length) colony.step();
  assert.equal(colony.tick, buy.expires);
  assert.equal(colony.market.done.at(-1).status, "expired");
  assert.equal(colony.market.escrow, 0);
  assert.equal(colony.market.treasury, 9, "24 earned - 15 spent");
  books(colony);
  // The crew plays on with boards sold and ore bought, and every save still checks.
  for (let index = 0; index < 3000; index++) colony.step();
  roundTrip(colony, "after trading");
}

// 3. Best price first, then the oldest; a buy below its limit gets the difference back.
{
  const colony = load();
  colony.market.treasury = 100;
  colony.market.earned = 100;
  const dear = colony.placeOrder({ owner: "caravan", side: "sell", item: "Stone", quantity: 2, price: 4 });
  const cheapOld = colony.placeOrder({ owner: "caravan", side: "sell", item: "Stone", quantity: 2, price: 3 });
  const cheapNew = colony.placeOrder({ owner: "caravan", side: "sell", item: "Stone", quantity: 2, price: 3 });
  const buy = colony.placeOrder({ side: "buy", item: "Stone", quantity: 5, price: 4 });
  assert.deepEqual(colony.market.fills.map(fill => [fill.sell, fill.quantity, fill.price]),
    [[cheapOld.id, 2, 3], [cheapNew.id, 2, 3], [dear.id, 1, 4]]);
  assert.equal(buy.status, "filled");
  assert.equal(colony.market.spent, 16);
  assert.equal(colony.market.treasury, 84, "escrowed 20, spent 16, 4 back");
  assert.equal(colony.market.escrow, 0);
  books(colony);
  roundTrip(colony, "best price then oldest");
}

// 4. Minimum fill: a fill smaller than either side's minimum does not happen.
{
  const colony = load();
  const bid = colony.placeOrder({ owner: "caravan", side: "buy", item: "Ore", quantity: 10, price: 5, minFill: 5 });
  const ask = colony.placeOrder({ side: "sell", item: "Ore", quantity: 3, price: 5 });
  assert.equal(colony.market.fills.length, 0);
  assert.equal(ask.status, "open");
  assert.equal(colony.market.crate.Ore, 3);
  colony.cancelOrder(ask.id);
  const big = colony.placeOrder({ side: "sell", item: "Ore", quantity: 6, price: 5, minFill: 6 });
  assert.equal(big.status, "filled");
  assert.equal(bid.filled, 6);
  assert.equal(colony.market.treasury, 30);
  books(colony);
}

// 4b. A fill that shrinks the remainder below its minimum makes a skipped order eligible
// (review on PR #21): 3 ore at 2 is skipped while 10 are wanted at 5 a fill, then taken.
{
  const colony = load();
  colony.market.treasury = 30;
  colony.market.earned = 30;
  const cheap = colony.placeOrder({ owner: "caravan", side: "sell", item: "Ore", quantity: 3, price: 2 });
  const dear = colony.placeOrder({ owner: "caravan", side: "sell", item: "Ore", quantity: 7, price: 3 });
  const buy = colony.placeOrder({ side: "buy", item: "Ore", quantity: 10, price: 3, minFill: 5 });
  assert.deepEqual(colony.market.fills.map(fill => [fill.sell, fill.quantity, fill.price]), [[dear.id, 7, 3], [cheap.id, 3, 2]]);
  assert.equal(buy.status, "filled");
  assert.equal(colony.market.escrow, 0);
  assert.equal(colony.market.treasury, 3, "30 - 21 - 6");
  books(colony);
}

// 5. Refusals leave nothing behind.
{
  const colony = load();
  const before = colony.exportSave();
  assert.throws(() => colony.placeOrder({ side: "sell", item: "Boards", quantity: 7, price: 5 }), /Only 6 boards is free/);
  assert.throws(() => colony.placeOrder({ side: "buy", item: "Ore", quantity: 1, price: 5 }), /treasury holds 0 credits/);
  assert.throws(() => colony.placeOrder({ side: "sell", item: "Rations", quantity: 1, price: 5 }), /not traded/);
  assert.throws(() => colony.placeOrder({ side: "sell", item: "Ore", quantity: 2, price: 5, minFill: 3 }), /Minimum fill/);
  assert.throws(() => colony.placeOrder({ side: "sell", item: "Ore", quantity: 2, price: 0 }), /Price/);
  assert.throws(() => colony.placeOrder({ side: "sell", item: "Ore", quantity: 2, price: 5, expires: colony.tick }), /expires after now/);
  assert.equal(colony.exportSave(), before);
}

// 6. Saves: forged books are refused, and saves from before the market load with an empty one.
{
  const colony = load();
  colony.placeOrder({ owner: "caravan", side: "buy", item: "Boards", quantity: 2, price: 6 });
  colony.placeOrder({ side: "sell", item: "Boards", quantity: 4, price: 6 });
  const save = colony.exportSave();
  const forged = (change, message) => {
    const copy = JSON.parse(save);
    change(copy);
    assert.throws(() => Colony.fromSave(JSON.stringify(copy)), new RegExp(message), message);
  };
  forged(copy => { copy.market.treasury += 1; }, "market treasury");
  forged(copy => { copy.market.crate.Boards += 1; }, "market escrow|material accounting");
  forged(copy => { copy.market.crate.Boards -= 1; copy.storage.Boards += 1; }, "market escrow");
  forged(copy => { copy.market.orders[0].price = 0; }, "market orders");
  forged(copy => { copy.market.orders[0].expires = copy.tick; }, "market orders");
  forged(copy => { copy.market.exported.Boards -= 1; }, "board accounting");
  forged(copy => { copy.market.imported.Ore = 2; }, "material accounting for Ore");
  const old = JSON.parse(start);
  delete old.market;
  const loaded = Colony.fromSave(JSON.stringify(old));
  assert.equal(loaded.market.treasury, 0);
  assert.deepEqual(loaded.market.orders, []);
}

console.log("frontier-market ok");
