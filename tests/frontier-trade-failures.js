"use strict";

// M5 ticket 4: failed shipments, and the M5 gate. A buyer and a seller settle a partial trade,
// the remainder is cancelled and every unused credit comes back; a closed road, missing stock
// and a caravan leaving early each fail a shipment visibly, put back what it held and name who
// recovers it.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const base = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
while (base.tick < 4000) base.step();
const post = base.requestTradePost();
while (post.status !== "commissioned") {
  base.step();
  assert.ok(base.tick < 20000, "the post is built");
}
while (base.market.caravan.status !== "camped") base.step();
// A stand-in for earlier sales: credits the colony earned before this test starts.
base.market.treasury += 100;
base.market.earned += 100;
const camped = base.exportSave();
const roundTrip = (colony, label) => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, label);
  return text;
};
const books = colony => {
  const m = colony.market;
  assert.equal(m.treasury + m.escrow, m.earned - m.spent, "every credit has a sale behind it");
};
const failedLoads = colony => colony.market.shipped.filter(entry => entry.status === "failed");
roundTrip(base, "caravan camped with credits");

// 1. The M5 gate, first half: a partial fill settles, the remainder is cancelled, and every
// unused credit comes back.
{
  const colony = Colony.fromSave(camped);
  const order = colony.placeOrder({ side: "buy", item: "Ore", quantity: 12, price: 5, why: "Ore for the furnace." });
  assert.equal(order.filled, 9, "the caravan sells 9 of the 12");
  assert.equal(order.status, "open");
  assert.equal(colony.market.escrow, 60);
  assert.equal(colony.market.shipments.length, 3, "nine ore in loads of three");
  const released = colony.cancelOrder(order.id);
  assert.deepEqual(released, { items: 0, credits: 15 }, "the 3 unfilled ore return their credits");
  assert.equal(colony.market.escrow, 45, "the loads still hold theirs");
  roundTrip(colony, "partial buy, remainder cancelled");
  while (colony.market.shipments.length) {
    colony.step();
    assert.ok(colony.tick < 40000, "the ore is hauled in");
  }
  assert.equal(colony.market.escrow, 0);
  assert.equal(colony.market.spent, 45);
  assert.equal(colony.market.treasury, 55, "100 - 45 spent");
  assert.equal(colony.market.imported.Ore, 9);
  assert.equal(failedLoads(colony).length, 0);
  books(colony);
  roundTrip(colony, "partial trade settled");
}

// 2. A closed road: the loads waiting at the post fail, and their escrow comes back.
{
  const colony = Colony.fromSave(camped);
  colony.placeOrder({ side: "buy", item: "Ore", quantity: 6, price: 5, why: "Ore for the furnace." });
  assert.equal(colony.market.escrow, 30);
  // Close every free tile around the post so nothing reaches it.
  const [ex, ey] = colony.market.post.entrance;
  colony.setTileClosed(ex, ey, true);
  for (let index = 0; index < 61 && colony.market.shipments.some(entry => entry.status === "accepted"); index++) colony.step();
  const failed = failedLoads(colony);
  assert.equal(failed.length, 2, "both loads fail");
  for (const entry of failed) {
    assert.equal(entry.cause, "route");
    assert.equal(entry.reason, "The road to the trade post is closed.");
    assert.equal(entry.recovery, "15 escrowed credits go back to the treasury.");
    assert.equal(entry.recoveredBy, "Camp");
  }
  assert.equal(colony.market.escrow, 0);
  assert.equal(colony.market.treasury, 100, "every credit is back");
  assert.equal(colony.market.spent, 0);
  assert.equal(colony.market.fills.at(-1).status, "failed");
  assert.ok(colony.events.some(event => event.type === "shipment-failed" && event.cause === "route"));
  assert.ok(colony.messages.some(message => /Shipment of 3 ore from the caravan failed\. The road to the trade post is closed\./.test(message.message)));
  books(colony);
  roundTrip(colony, "failed on a closed road");
  colony.setTileClosed(ex, ey, false);
  roundTrip(colony, "road open again");
}

// 3. The caravan leaves early while a sale is on the road: the carrier brings it back.
{
  const colony = Colony.fromSave(camped);
  // Boards are the one good the camp holds at this point.
  while (colony.freeStock("Boards") < 1) colony.step();
  colony.placeOrder({ side: "sell", item: "Boards", quantity: 1, price: 4, why: "A spare board." });
  const shipment = colony.market.shipments[0];
  while (shipment.status !== "in-transit") {
    colony.step();
    assert.ok(colony.market.caravan.status === "camped", "the board is picked up while the caravan is here");
  }
  const carrier = colony.workers.find(worker => worker.job?.shipment === shipment.id);
  colony.caravanLeave();
  assert.equal(colony.market.caravan.status, "away");
  assert.equal(shipment.status, "failed");
  assert.equal(shipment.cause, "caravan");
  assert.equal(shipment.reason, "The caravan left before the load was handed over.");
  assert.equal(shipment.recoveredBy, carrier.name, "the carrier recovers it");
  assert.match(shipment.recovery, new RegExp(`^${carrier.name} carries the 1 board back to `));
  assert.equal(carrier.job.purpose, "trade-return");
  assert.equal(carrier.cargo.Boards, 1);
  roundTrip(colony, "board on its way back");
  while (carrier.job?.purpose === "trade-return") {
    colony.step();
    assert.ok(colony.tick < 60000, "the board is brought back");
  }
  // The crew may use it at once, so check the delivery rather than the stock.
  assert.ok(colony.events.some(event => event.type === "stored" && event.purpose === "trade-return" && event.item === "Boards"
    && event.worker === carrier.name), "the board is stored again");
  assert.equal(colony.market.earned, 100, "nothing was paid for it");
  assert.equal(colony.market.exported.Boards ?? 0, 0);
  assert.equal(colony.market.crate.Boards ?? 0, 0);
  books(colony);
  roundTrip(colony, "board back");
  // The Market section lists the failure with its reason and who recovered it.
  const view = colony.marketView();
  assert.ok(view.shipped.some(entry => entry.status === "failed" && entry.recoveredBy === carrier.name));
}

// 4. The caravan leaving early with a purchase still at the post returns its credits; a purchase
// already picked up is the colony's and is hauled in as usual.
{
  const colony = Colony.fromSave(camped);
  colony.placeOrder({ side: "buy", item: "Ore", quantity: 6, price: 5 });
  const [first, second] = colony.market.shipments;
  while (first.status === "accepted" && second.status === "accepted") colony.step();
  const picked = first.status === "in-transit" ? first : second;
  const waiting = picked === first ? second : first;
  assert.equal(waiting.status, "accepted", "one load still waits at the post");
  {
    colony.caravanLeave();
    assert.equal(waiting.status, "failed");
    assert.equal(waiting.recovery, "15 escrowed credits go back to the treasury.");
    assert.equal(picked.status, "in-transit", "the bought load on the road stays the colony's");
    roundTrip(colony, "caravan gone, one load on the road");
    while (colony.market.shipments.length) colony.step();
    assert.equal(picked.status, "settled");
    assert.equal(colony.market.spent, 15);
    assert.equal(colony.market.treasury, 85);
  }
  books(colony);
}

// 5. Missing stock: a sale whose goods are no longer in the crate fails when a carrier comes.
{
  const colony = Colony.fromSave(camped);
  while (colony.freeStock("Boards") < 1) colony.step();
  colony.placeOrder({ side: "sell", item: "Boards", quantity: 1, price: 4 });
  const shipment = colony.market.shipments[0];
  colony.market.crate.Boards = 0; // forged: the goods went missing
  while (shipment.status === "accepted") {
    colony.step();
    assert.ok(colony.tick < 60000, "a carrier comes for it");
  }
  assert.equal(shipment.status, "failed");
  assert.equal(shipment.cause, "stock");
  assert.equal(shipment.reason, "The crate no longer holds the goods.");
  assert.ok(colony.events.some(event => event.type === "shipment-failed" && event.cause === "stock" && event.worker));
}

// 5b. A carrier walking to collect a load when it fails is released (review on PR #29).
{
  const colony = Colony.fromSave(camped);
  colony.placeOrder({ side: "buy", item: "Ore", quantity: 3, price: 5 });
  const shipment = colony.market.shipments[0];
  while (!colony.workers.some(worker => worker.job?.shipment === shipment.id)) colony.step();
  const walker = colony.workers.find(worker => worker.job?.shipment === shipment.id);
  assert.equal(walker.job.stage, "pickup");
  colony.caravanLeave();
  assert.equal(walker.job, null, "the pickup is released");
  roundTrip(colony, "released pickup saves");
  for (let index = 0; index < 200; index++) colony.step();
  books(colony);
}

// 5c. A sale on the road when storage is full is set down with the goods waiting to come in
// (review on PR #29).
{
  const colony = Colony.fromSave(camped);
  while (colony.freeStock("Boards") < 1) colony.step();
  colony.placeOrder({ side: "sell", item: "Boards", quantity: 1, price: 4 });
  const shipment = colony.market.shipments[0];
  while (shipment.status !== "in-transit") colony.step();
  const carrier = colony.workers.find(worker => worker.job?.shipment === shipment.id);
  const received = colony.market.received.Boards ?? 0;
  const free = colony.stockpileFree;
  colony.stockpileFree = () => 0; // stand-in for full storage
  colony.caravanLeave();
  colony.stockpileFree = free;
  assert.equal(carrier.job, null);
  assert.equal(carrier.cargo.Boards, 0);
  assert.equal(colony.market.received.Boards, received + 1);
  assert.match(shipment.recovery, new RegExp(`^Storage is full, so ${carrier.name} sets the 1 board down`));
  roundTrip(colony, "board set down");
  books(colony);
}

// 6. Saves: a forged failed shipment is refused.
{
  const colony = Colony.fromSave(camped);
  colony.placeOrder({ side: "buy", item: "Ore", quantity: 3, price: 5 });
  colony.caravanLeave();
  const good = roundTrip(colony, "a failed purchase saves");
  const forged = JSON.parse(good);
  forged.market.shipped.at(-1).cause = "weather";
  assert.throws(() => Colony.fromSave(JSON.stringify(forged)), /shipments/);
  const anonymous = JSON.parse(good);
  anonymous.market.shipped.at(-1).recoveredBy = "Nobody";
  assert.throws(() => Colony.fromSave(JSON.stringify(anonymous)), /shipments/);
  assert.throws(() => colony.caravanLeave(), /No caravan is camped/);
}

console.log("frontier-trade-failures ok");
