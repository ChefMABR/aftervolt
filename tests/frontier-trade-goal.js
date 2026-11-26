"use strict";

// M5 ticket 3: the crew trades for a reason. The trade goal sells only what storage holds above
// its reserves, buys only what the crew is short of for tool kits, commits at most half of its
// credits, trades once per caravan visit and records why each order was placed. The space
// survey lists buying from the caravan between clearing land and a district.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const make = () => new Colony({ scenario: "frontier", tradeGoods: false, terrain: "frontier-generated", generatorVersion: 5,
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
const tradeGoals = colony => colony.continuity.history.filter(goal => goal.kind === "trade");

// 1. Normal play: the reserves keep every kit, board and alloy the camp needs, so on seed 197
// the crew never has surplus, never asks for a post and never trades.
const colony = make();
while (colony.tick < 84000) colony.step();
assert.equal(colony.continuity.active, null);
assert.equal(colony.continuity.decision.chosen, "wait", "the crew waits on new land");
assert.equal(colony.tradeReserve("Tool kits"), colony.workers.length, "a full set of spare kits is kept");
assert.equal(colony.tradeReserve("Boards"), colony.kitDemand(true) + 2, "a board per kit owed, plus two");
assert.equal(colony.tradeReserve("Alloy"), colony.kitDemand(true) + 2, "an alloy per kit owed, plus two");
assert.deepEqual(colony.tradeSurplus(), []);
assert.equal(colony.market.post, null);
assert.equal(tradeGoals(colony).length, 0);
const choice = colony.continuity.decision.choices.find(entry => entry.action === "Trade with the caravan");
assert.equal(choice.feasible, false);
assert.match(choice.reason, /Nothing in storage is above its reserves/);
// The survey lists trade, and declines it: there is no post to trade at.
const survey = colony.spaceSurvey(true);
assert.deepEqual(survey.options.map(option => option.id), ["compact", "clear", "trade", "district"]);
const tradeOption = survey.options.find(option => option.id === "trade");
assert.equal(tradeOption.verdict, "declined");
assert.match(tradeOption.reason, /No trade post stands/);
assert.equal(survey.recommended, "district");
const start = roundTrip(colony, "the waiting camp saves");

// 2. With the reserves lowered (a test stand-in for surplus), the kit in storage is surplus:
// the crew asks for a post, builds it, and once the caravan camps sells the kit at its bid.
colony.tradeReserve = () => 0;
while (!colony.continuity.active || colony.continuity.active.kind !== "trade") {
  colony.step();
  assert.ok(colony.tick < 86000, "the trade goal opens");
}
const postGoal = colony.continuity.active;
assert.equal(postGoal.stage, "post");
assert.deepEqual(postGoal.orders, []);
assert.match(postGoal.why, /\d+ tool kits? above reserves to sell\. A trade post at the map edge/);
assert.ok(postGoal.basis, "a growth goal keeps its resource facts");
assert.equal(colony.market.post.reason, postGoal.why, "the post records why it was asked for");
assert.equal(colony.continuity.decision.chosen, "trade");
roundTrip(colony, "trade goal building the post");
while (colony.market.post.status !== "commissioned") {
  colony.step();
  assert.ok(colony.tick < 100000, "the post is built");
}
while (colony.continuity.active === postGoal) colony.step();
assert.equal(tradeGoals(colony).at(-1).outcome, "Built the trade post. A caravan can camp there now.");
while (colony.market.caravan.status !== "camped") {
  colony.step();
  assert.ok(colony.tick < 110000, "the caravan comes");
}
while (colony.continuity.active?.kind !== "trade") {
  colony.step();
  assert.ok(colony.tick < 120000, "the crew trades with the caravan");
}
const orderGoal = colony.continuity.active;
assert.equal(orderGoal.stage, "orders");
assert.equal(orderGoal.orders.length, 1);
assert.equal(colony.continuity.tradeVisit, colony.market.caravan.visits, "one trade per visit");
const sale = [...colony.market.orders, ...colony.market.done].find(order => order.id === orderGoal.orders[0]);
assert.equal(sale.side, "sell");
assert.equal(sale.item, "Tool kits");
assert.equal(sale.price, 14, "sold at the caravan's bid");
// How many kits are spare depends on the run (planted stands leave more wood for kits).
const sold = sale.quantity;
const kits = n => `${n} tool kit${n === 1 ? "" : "s"}`;
assert.ok(sale.why.includes(`${kits(sold)} in storage and 0 kept for kits and upkeep. Selling ${sold} at 14 credits each.`), sale.why);
assert.equal(orderGoal.why, sale.why);
roundTrip(colony, "trade goal with an order");
while (colony.continuity.active === orderGoal) {
  colony.step();
  assert.ok(colony.tick < 130000, "the sale is hauled");
}
assert.equal(tradeGoals(colony).at(-1).outcome, `Sold ${kits(sold)} for ${14 * sold} credits. The treasury holds ${14 * sold} credits.`);
assert.equal(colony.market.treasury, 14 * sold);
books(colony);
// The same visit is not traded with again.
const visit = colony.market.caravan.visits;
for (let i = 0; i < 600 && colony.market.caravan.visits === visit; i++) {
  colony.step();
  assert.notEqual(colony.continuity.active?.kind, "trade");
}
roundTrip(colony, "after the sale");

// 3. The budget is half of the credits held, less what open buys already escrow.
{
  const copy = Colony.fromSave(colony.exportSave());
  assert.equal(copy.tradeBudget(), Math.floor(14 * sold / 2), "half of the credits held");
  const topUp = 100 - copy.market.treasury;
  copy.market.treasury += topUp;
  copy.market.earned += topUp;
  assert.equal(copy.tradeBudget(), 50);
  copy.placeOrder({ side: "buy", item: "Wood", quantity: 10, price: 3 });
  assert.equal(copy.market.escrow, 30);
  assert.equal(copy.tradeBudget(), 20, "half of 100 credits is 50, and 30 are escrowed");
}

// 4. Trade in the space survey: with the post up and enough credits, buying the ore from the
// caravan is the crew's answer to running out of land, ahead of a district. It waits for the
// caravan, then buys only what is short, within half of what it holds.
{
  const rich = Colony.fromSave(colony.exportSave());
  const richTopUp = 1000 - rich.market.treasury;
  rich.market.treasury += richTopUp;
  rich.market.earned += richTopUp;
  // Ore is short (5 credits). Building the post took wood too, so wood (2 credits) may be short as
  // well, unless planted stands have grown enough to cover it.
  const short = rich.spaceSurvey(true).short;
  assert.ok(["Wood,Ore", "Ore"].includes(short.map(entry => entry.item).join()), short.map(entry => entry.item).join());
  const price = { Wood: 2, Ore: 5 };
  const cost = short.reduce((sum, entry) => sum + entry.missing * price[entry.item], 0);
  assert.ok(cost <= 500, "half of 1000 credits covers the shortfall");
  const before = rich.spaceSurvey(true);
  assert.equal(before.recommended, "trade");
  assert.match(before.summary, /Buy from the caravan/);
  assert.match(before.options.find(option => option.id === "trade").reason, new RegExp(`sells it for ${cost} credits, within half of the 1000 credits held`));
  assert.equal(before.options.find(option => option.id === "district").verdict, "declined");
  // Camp growth may run first; once nothing else is open the crew waits on the caravan.
  const asked = rich.tick;
  rich.continuity.dirty = "credits changed";
  while (rich.continuity.decision.tick <= asked || rich.continuity.decision.chosen !== "wait") {
    rich.step();
    assert.ok(rich.tick < colony.tick + 20000, "the crew waits");
  }
  assert.equal(rich.continuity.decision.why, "Buying from the caravan covers the shortfall. Waiting for its next visit to the trade post.");
  assert.equal(rich.spaceNeeded(), true, "the survey stays up while the crew waits for the caravan");
  while (rich.continuity.active?.kind !== "trade") {
    rich.step();
    assert.ok(rich.tick < colony.tick + 70000, "the crew buys when the caravan next camps");
  }
  const goal = rich.continuity.active;
  const buys = goal.orders.map(id => [...rich.market.orders, ...rich.market.done].find(order => order.id === id));
  assert.deepEqual(buys.map(order => `${order.side} ${order.item}`), short.map(entry => `buy ${entry.item}`));
  const held = rich.market.treasury + rich.market.escrow;
  for (const order of buys) {
    // The crew may have grown since the survey above, so the shortfall is read from the order.
    const missing = Number(order.why.match(/^(\d+) /)[1]);
    assert.ok(order.quantity <= missing, "buys no more than is short");
    assert.ok(order.quantity <= 9, "and no more than the caravan sells");
    assert.equal(order.price, price[order.item], "at the caravan's ask");
    assert.match(order.why, new RegExp(`${order.item.toLowerCase()} short for tool kits and none left in reach\\. Buying ${order.quantity} at ${order.price} credits each, within half of the 1000 credits held\\.`));
  }
  assert.ok(buys.reduce((sum, order) => sum + order.quantity * order.price, 0) <= 500, "at most half of the credits");
  assert.ok(held <= 1000);
  roundTrip(rich, "a buy for the shortfall");
  while (rich.continuity.active === goal) {
    rich.step();
    assert.ok(rich.tick < colony.tick + 80000, "the goods are hauled in");
  }
  assert.match(tradeGoals(rich).at(-1).outcome, /^(Bought \d+ wood for \d+ credits\. )?Bought \d+ ore for \d+ credits\./);
  for (const order of buys) assert.ok((rich.market.imported[order.item] ?? 0) >= order.filled);
  books(rich);
  roundTrip(rich, "after the buy");
}

// 5. An order the caravan does not take: the operator cancels it, everything comes back, and the
// goal closes saying so.
{
  const cancelled = Colony.fromSave(colony.exportSave());
  const cancelledTopUp = 1000 - cancelled.market.treasury;
  cancelled.market.treasury += cancelledTopUp;
  cancelled.market.earned += cancelledTopUp;
  while (cancelled.continuity.active?.kind !== "trade") cancelled.step();
  const goal = cancelled.continuity.active;
  // Take the caravan's ore away before the hauling starts: the colony's ore order still rests.
  const ids = goal.orders.slice();
  const open = cancelled.market.orders.filter(order => ids.includes(order.id));
  for (const order of open) cancelled.cancelOrder(order.id);
  while (cancelled.continuity.active === goal) cancelled.step();
  assert.match(tradeGoals(cancelled).at(-1).outcome, /Bought|The caravan took none of our orders/);
  assert.equal(cancelled.market.escrow, 0, "cancelled buys return their credits");
  books(cancelled);
}

// 6. Saves: a forged trade goal is refused, and goals that are not trade goals carry no orders.
{
  const save = JSON.parse(colony.exportSave());
  const last = save.continuity.history.findLast(goal => goal.kind === "trade");
  last.stage = "haggling";
  assert.throws(() => Colony.fromSave(JSON.stringify(save)), /continuous goal history/);
  last.stage = "orders";
  last.orders = [save.market.nextOrder];
  assert.throws(() => Colony.fromSave(JSON.stringify(save)), /continuous goal history/);
  const other = JSON.parse(colony.exportSave());
  const camp = other.continuity.history.find(goal => goal.kind !== "trade" && goal.kind !== "workshop");
  if (camp) {
    camp.orders = [];
    assert.throws(() => Colony.fromSave(JSON.stringify(other)), /continuous goal history/);
  }
  const visitSave = JSON.parse(colony.exportSave());
  visitSave.continuity.tradeVisit = visitSave.market.caravan.visits + 1;
  assert.throws(() => Colony.fromSave(JSON.stringify(visitSave)), /continuous colony/);
}

console.log("frontier-trade-goal ok");
