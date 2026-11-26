"use strict";

// M5 ticket 2: the trade post and the visiting caravan. The crew builds a post at the map edge;
// the caravan camps there, posts its orders and leaves; colony fills at the post become
// shipments of at most three that the crew carries and settles one at a time, and every save
// along the way checks the books and the cargo.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", tradeGoods: false, terrain: "frontier-generated", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
while (colony.tick < 4000) colony.step();
const roundTrip = label => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, label);
};
const books = () => {
  const m = colony.market;
  assert.equal(m.treasury + m.escrow, m.earned - m.spent, "every credit has a sale behind it");
};
const day = colony.dayTicks() * 60;

// Normal play never asks for a post, so the market panel stays quiet.
assert.equal(colony.marketView().active, false);
assert.equal(colony.market.post, null);
const save = colony.exportSave();

// 1. The post is marked at the map edge and built from wood and stone.
const post = colony.requestTradePost();
assert.equal(post.status, "supplying");
assert.equal(colony.requestTradePost(), post, "asking again keeps the same post");
assert.equal(colony.market.wantPost, true);
assert.equal(colony.marketView().active, true);
assert.equal(colony.walkable(post.tile), false, "the post blocks its tile at once");
roundTrip("post proposed");
while (post.status !== "commissioned") {
  colony.step();
  assert.ok(colony.tick < 20000, "the post is built within four days");
  if (colony.tick % 400 === 0) roundTrip(`building the post, tick ${colony.tick}`);
}
assert.deepEqual(post.staged, { Wood: 4, Stone: 2 });
assert.equal(post.commissionedTick, colony.tick);
assert.equal(colony.market.caravan.status, "away");
assert.equal(colony.market.caravan.nextTick, colony.tick + Math.round(day / 2));
roundTrip("post commissioned");

// 2. A colony order placed once the post stands delivers there, and rests until the caravan comes.
assert.equal(colony.freeStock("Boards"), 6);
const sell = colony.placeOrder({ side: "sell", item: "Boards", quantity: 5, price: 4, why: "surplus boards" });
assert.equal(sell.deliver, "post");
assert.equal(sell.status, "open");
roundTrip("sell resting");

// 3. The caravan arrives, camps for a day and posts its orders.
while (colony.market.caravan.status !== "camped") colony.step();
const caravan = colony.market.caravan;
assert.equal(caravan.visits, 1);
assert.equal(caravan.leaveTick, colony.tick + day);
const leaveTick = caravan.leaveTick;
const caravanOrders = colony.market.orders.filter(entry => entry.owner === "caravan");
assert.deepEqual(caravanOrders.map(entry => [entry.side, entry.item]).slice(0, 3), [["buy", "Boards"], ["buy", "Alloy"], ["buy", "Tool kits"]]);
assert.ok(caravanOrders.every(entry => entry.expires === caravan.leaveTick));

// 4. The resting sell fills against the caravan's bid and splits into loads of three or fewer.
assert.equal(sell.status, "filled");
const outbound = colony.market.shipments.filter(entry => entry.direction === "out");
assert.deepEqual(outbound.map(entry => entry.quantity), [3, 2]);
assert.equal(colony.market.fills.at(-1).status, "shipping");
assert.equal(colony.market.treasury, 0, "nothing is paid until a load reaches the post");
books();
roundTrip("shipments accepted");
const settledBefore = colony.market.shipped.length;
while (colony.market.shipments.length) {
  colony.step();
  assert.ok(colony.tick < leaveTick, "the boards reach the post before the caravan leaves");
  if (colony.tick % 60 === 0) roundTrip(`boards on the road, tick ${colony.tick}`);
  books();
}
assert.equal(colony.market.shipped.length - settledBefore, 2);
assert.equal(colony.market.treasury, 20);
assert.equal(colony.market.exported.Boards, 5);
assert.equal(colony.market.crate.Boards ?? 0, 0);
assert.equal(colony.market.fills.at(-1).status, "settled");
roundTrip("boards sold");

// 5. A buy at the post: credits are escrowed at the bid, the ore is fetched to a pile, and the
// difference between the bid and the caravan's price comes back when the load arrives.
const buy = colony.placeOrder({ side: "buy", item: "Ore", quantity: 3, price: 6, why: "ore for alloy" });
assert.equal(buy.status, "filled");
assert.equal(colony.market.escrow, 18);
assert.equal(colony.market.treasury, 2);
const ore = colony.stored("Ore");
while (colony.market.shipments.length) {
  colony.step();
  if (colony.tick % 60 === 0) roundTrip(`ore on the road, tick ${colony.tick}`);
  books();
}
assert.equal(colony.market.escrow, 0);
assert.equal(colony.market.spent, 15);
assert.equal(colony.market.treasury, 5, "20 earned - 15 spent");
assert.equal(colony.market.imported.Ore, 3);
assert.ok(colony.stored("Ore") + colony.workers.reduce((sum, worker) => sum + worker.cargo.Ore, 0) >= ore, "the ore came home");
roundTrip("ore bought");

// 6. The caravan leaves when its stay ends, its unfilled orders expire, and it comes back later.
while (colony.market.caravan.status === "camped") colony.step();
assert.equal(colony.tick, leaveTick);
assert.equal(colony.market.orders.filter(entry => entry.owner === "caravan").length, 0);
assert.equal(colony.market.caravan.nextTick, colony.tick + 3 * day);
roundTrip("caravan left");
const types = colony.events.map(event => event.type);
for (const type of ["post-commissioned", "caravan-arrived", "shipment-picked", "shipment-settled", "caravan-left"]) {
  assert.ok(types.includes(type), `${type} is in the history`);
}

// 7. The caravan waits while a load is still on the road.
{
  const copy = Colony.fromSave(colony.exportSave());
  while (copy.market.caravan.status !== "camped") copy.step();
  copy.placeOrder({ side: "sell", item: "Boards", quantity: 1, price: 4 });
  assert.equal(copy.market.shipments.length, 1);
  // Shorten this stay (not saved) so it ends while the board is on the road.
  copy.market.caravan.leaveTick = copy.tick + 1;
  for (const entry of copy.market.orders) if (entry.owner === "caravan") entry.expires = copy.tick + 1;
  for (let index = 0; index < 5; index++) copy.step();
  assert.equal(copy.market.caravan.status, "camped", "the caravan stays for the board on the road");
  while (copy.market.shipments.length) copy.step();
  copy.step();
  assert.equal(copy.market.caravan.status, "away");
}

// 8. Saves: forged posts, caravans and shipments are refused; saves from ticket 1 still load.
{
  const copy = Colony.fromSave(colony.exportSave());
  while (copy.market.caravan.status !== "camped") copy.step();
  copy.placeOrder({ side: "sell", item: "Boards", quantity: 1, price: 4 });
  while (!copy.market.shipments.some(entry => entry.status === "in-transit")) copy.step();
  const text = copy.exportSave();
  const forged = (change, message) => {
    const data = JSON.parse(text);
    change(data);
    assert.throws(() => Colony.fromSave(JSON.stringify(data)), new RegExp(message), message);
  };
  forged(data => { data.market.wantPost = false; }, "trade post request");
  forged(data => { data.market.caravan.status = "away"; }, "caravan");
  forged(data => { data.market.shipments[0].quantity = 4; }, "shipments");
  forged(data => { data.market.shipments[0].carrier = "Nobody"; }, "shipment haul|shipment carrier");
  forged(data => { data.workers.find(worker => worker.job?.shipment).job = null; }, "shipment carrier|unassigned material");
  forged(data => { data.market.post.staged.Wood = 1; }, "incomplete bill");

  const old = JSON.parse(save);
  for (const key of ["wantPost", "post", "caravan", "nextShipment", "shipments", "shipped"]) delete old.market[key];
  const loaded = Colony.fromSave(JSON.stringify(old));
  assert.equal(loaded.market.post, null);
  assert.equal(loaded.market.caravan.status, "away");
  assert.deepEqual(loaded.market.shipments, []);
}

// 9. A post asked for late, with no wood or stone in storage, is built from gathered materials
// (review on PR #23).
{
  const late = new Colony({ scenario: "frontier", tradeGoods: false, terrain: "frontier-generated", generatorVersion: 5,
    size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
  while (late.tick < 84000) late.step();
  assert.equal(late.freeStock("Wood") + late.freeStock("Stone"), 0, "storage holds no wood or stone");
  const latePost = late.requestTradePost();
  let gathered = false;
  while (latePost.status !== "commissioned") {
    late.step();
    assert.ok(late.tick < 94000, "the late post is built within about a day");
    if (late.workers.some(worker => worker.job?.purpose === "post-supply" && worker.job.stage === "gather")) {
      if (!gathered) {
        const text = late.exportSave();
        assert.equal(Colony.fromSave(text).exportSave(), text, "a gathering trip for the post saves");
      }
      gathered = true;
    }
  }
  assert.ok(gathered, "the crew gathered for the post");
}

// 10. A post built at batch duration 0.5 has half the work of one built at 1, and its saves load
// (review on PR #23).
{
  const quick = new Colony({ scenario: "frontier", tradeGoods: false, terrain: "frontier-generated", generatorVersion: 5,
    size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
  while (quick.tick < 4000) quick.step();
  const quickPost = quick.requestTradePost();
  while (quickPost.status === "supplying") quick.step();
  quick.setPace({ batchDuration: 0.5 });
  while (quickPost.status !== "commissioned") {
    quick.step();
    assert.ok(quick.tick < 20000, "the quick post is built");
  }
  assert.ok(quickPost.work < 180, "the post took less than batch-1 work");
  const text = quick.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, "a post built at batch 0.5 saves and loads");
}

console.log("frontier-trade-post ok");
