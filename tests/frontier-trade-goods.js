"use strict";

// M5 ticket 5: spare hands make goods to sell. Once the drive is stored and the crew has spare
// hands, the bench and furnace run extra batches while the wood and ore left in reach stay above
// GOODS_FLOOR, until storage holds TRADE_STOCK above the trade reserves. That surplus is what the
// trade goal sells, so on v5 seed 197 the crew now builds a trade post, sells to the caravan with
// no help, and later spends the credits on wood and ore once the land runs dry. Batches started
// for goods are counted, and the save caps allow exactly those.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const make = () => new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
const roundTrip = (colony, label) => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, label);
  return text;
};
const books = colony => {
  const m = colony.market;
  assert.equal(m.treasury + m.escrow, m.earned - m.spent, "every credit has a sale behind it");
};
const run = (colony, until, label, limit) => {
  while (!until()) {
    colony.step();
    assert.ok(colony.tick < limit, label);
    if (colony.tick % 4999 === 0) roundTrip(colony, `saves round-trip at tick ${colony.tick}`);
  }
};
const outcomes = colony => colony.continuity.history.filter(goal => goal.kind === "trade").map(goal => goal.outcome);

// 1. Before the drive nothing is made for sale.
const colony = make();
const goods = colony.market.goods;
assert.deepEqual(goods, { open: { Boards: false, Alloy: false }, batches: { bench: 0, furnace: 0, charcoal: 0 } });
assert.equal(colony.goodsBatches("bench"), 0);
assert.equal(colony.goodsBatches("furnace"), 0);

// 2. With the drive stored and spare hands, goods open and the crew says so on the radio.
run(colony, () => goods.open.Boards || goods.open.Alloy, "goods open after the drive", 30000);
assert.notEqual(colony.continuity.startedTick, null, "the drive is stored first");
assert.ok(goods.open.Boards && goods.open.Alloy, "wood and ore are both above the floor");
assert.ok(colony.messages.some(message => /spare hands, so we will make boards and alloy to sell to the caravan/.test(message.message)),
  "the crew says what it is doing");
assert.equal(colony.goodsBatches("bench"),
  Math.ceil(Math.max(0, colony.tradeReserve("Boards") + TRADE_STOCK.Boards - colony.boardsMade()) / BOARDS_PER_BATCH));
assert.ok(colony.boardBatchTarget() >= colony.boardBatchTarget(false), "goods only add batches");
assert.ok(colony.industryBatchTarget("furnace") > colony.industryBatchTarget("furnace", false), "the furnace has goods to make");
assert.match(colony.continuity.decision.choices.at(-1).reason, /make boards and alloy to sell to the caravan/);
assert.match(colony.marketView().goods.join(","), /Boards,Alloy/);
assert.equal(colony.marketView().active, true, "the Market section shows while goods are made");

// 3. The goods become surplus, the crew asks for a trade post, and sells to the caravan.
run(colony, () => colony.tradeSurplus().length > 0, "storage holds surplus", 40000);
run(colony, () => colony.market.post?.status === "commissioned", "the trade post is built", 60000);
assert.match(colony.market.post.reason, /above reserves to sell/);
assert.ok(goods.batches.bench > 0, "board batches for sale are counted");
run(colony, () => colony.market.earned > 0, "the caravan buys goods", 80000);
run(colony, () => outcomes(colony).some(text => text.startsWith("Sold")), "the trade goal closes", 90000);
const sold = outcomes(colony).find(text => text.startsWith("Sold"));
assert.match(sold, /^Sold \d+ (boards|alloy)/);
books(colony);
const counted = { ...goods.batches };
assert.ok(counted.furnace > 0 && counted.charcoal > 0, "alloy and its charcoal for sale are counted");
const saleSave = roundTrip(colony, "after the first sale");

// 4. The save caps allow the counted goods batches; the goods block is checked.
{
  // The caps add the counted batches, so a save whose counts were raised still loads, and a
  // malformed goods block is refused.
  const raised = JSON.parse(saleSave);
  raised.market.goods.batches.bench += 5;
  assert.doesNotThrow(() => Colony.fromSave(JSON.stringify(raised)));
  const odd = JSON.parse(saleSave);
  odd.market.goods.open.Boards = "yes";
  assert.throws(() => Colony.fromSave(JSON.stringify(odd)), /trade goods/);
  const extra = JSON.parse(saleSave);
  extra.market.goods.batches.press = 1;
  assert.throws(() => Colony.fromSave(JSON.stringify(extra)), /trade goods/);
  // A ticket 4 save, with no goods block, loads with goods closed and nothing counted.
  const early = make();
  while (early.tick < 4000) early.step();
  const old = JSON.parse(early.exportSave());
  delete old.market.goods;
  assert.deepEqual(Colony.fromSave(JSON.stringify(old)).market.goods, early.market.goods);
}

// 5. Deposits run low: goods close, and the floor is counted without the goods' own batches.
run(colony, () => !goods.open.Boards && !goods.open.Alloy, "goods close as deposits run low", 90000);
{
  const wood = colony.woodPressure();
  const ore = colony.orePressure();
  assert.ok(wood.onHand + wood.inReach - wood.demand < GOODS_FLOOR.Wood
    || colony.continuity.active && !GOODS_GOALS.includes(colony.continuity.active.kind)
    || ore.onHand + ore.inReach - ore.demand < GOODS_FLOOR.Ore, "closed by the floor or a busy crew");
  assert.equal(colony.goodsBatches("bench"), 0);
  assert.equal(colony.goodsBatches("charcoal"), 0);
  assert.equal(colony.boardBatchTarget(), colony.boardBatchTarget(false));
  // No spare hands closes goods whatever the deposits.
  const copy = Colony.fromSave(colony.exportSave());
  copy.market.goods.open = { Boards: true, Alloy: true };
  assert.deepEqual(copy.updateTradeGoods(false), { Boards: false, Alloy: false });
}

// 6. Once the land runs dry, the credits buy what is short from the caravan.
run(colony, () => outcomes(colony).some(text => /Bought/.test(text)), "the crew buys with its credits", 160000);
assert.match(outcomes(colony).find(text => /Bought/.test(text)), /Bought \d+ (wood|ore)/);
books(colony);
assert.ok(colony.market.spent > 0);
roundTrip(colony, "after buying");

console.log(`trade goods: open at the drive, ${sold}, counted ${JSON.stringify(counted)}, then bought at tick ${colony.tick}; ok`);
