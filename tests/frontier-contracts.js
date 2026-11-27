"use strict";

// M5.7 tickets 1 and 2: the caravan offers a contract on each visit. With `contracts: true` it posts one
// deal; the operator accepts or declines; an unanswered offer lapses when the caravan leaves; an
// accepted one is due on the next visit (ticket 2 delivers it, so for now it fails). Contracts
// off changes nothing, and a save refuses a forged contract.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = contracts => ({ scenario: "frontier", tradeGoods: false, terrain: "frontier-generated", generatorVersion: 5,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, ...(contracts ? { contracts: true } : {}) });
const roundTrip = (colony, label) => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, label);
};
// Run until the next caravan visit starts (camped), or until it leaves.
const untilCamped = colony => { const visits = colony.market.caravan.visits; while (colony.market.caravan.visits === visits) { colony.step(); assert.ok(colony.tick < 400000, "caravan comes"); } };
const untilAway = colony => { while (colony.market.caravan.status === "camped") colony.step(); };
const withPost = options => {
  const colony = new Colony(configuration(options));
  while (colony.tick < 4000) colony.step();
  const post = colony.requestTradePost();
  while (post.status !== "commissioned") { colony.step(); assert.ok(colony.tick < 20000); }
  return colony;
};

// Off: no contract, no card, and the market saves with no contracts block.
const plain = withPost(false);
untilCamped(plain);
assert.equal(plain.market.contracts, undefined);
assert.equal(plain.contractCard(), null);
assert.equal(plain.acceptContract(), false);
assert.equal(plain.configuration.contracts, undefined);
assert.ok(!plain.exportSave().includes('"contracts"'));

// On: the first visit offers one contract, priced at the standing bid plus half again.
const colony = withPost(true);
assert.equal(colony.configuration.contracts, true);
assert.equal(colony.contractCard(), null, "nothing offered while the caravan is away");
assert.equal(colony.acceptContract(), false);
untilCamped(colony);
const offer = colony.market.contracts.current;
assert.equal(offer.status, "offered");
assert.ok(["Boards", "Alloy"].includes(offer.item));
const bid = colony.caravanOrder("buy", offer.item);
assert.equal(offer.unit, bid.price);
assert.equal(offer.reward, Math.ceil(offer.quantity * offer.unit * 1.5));
const card = colony.contractCard();
assert.equal(card.canDecide, true);
assert.match(card.text, /Offered/);
assert.ok(colony.messages.some(entry => /offers a contract/.test(entry.message)));
roundTrip(colony, "offer open");

// The same seed offers the same contract.
const twin = withPost(true);
untilCamped(twin);
assert.deepEqual(twin.market.contracts.current, offer);

// Declining closes it and nothing else offers until the next visit.
assert.equal(colony.declineContract(), true);
assert.equal(colony.market.contracts.current, null);
assert.equal(colony.market.contracts.log.at(-1).status, "declined");
assert.equal(colony.contractCard().canDecide, false);
assert.equal(colony.declineContract(), false, "no second answer");
roundTrip(colony, "declined");

// Visit 2: accept it. The caravan leaves, nothing came, the next visit's departure fails it.
untilAway(colony);
untilCamped(colony);
const second = colony.market.contracts.current;
assert.equal(second.status, "offered");
assert.equal(second.visit, 2);
assert.equal(colony.acceptContract(), true);
assert.equal(second.status, "accepted");
assert.equal(second.dueVisit, 3);
roundTrip(colony, "accepted");
untilAway(colony);
assert.equal(colony.market.contracts.current.status, "accepted", "carried to the next visit");
roundTrip(colony, "accepted, caravan away");
untilCamped(colony);
assert.equal(colony.market.contracts.current.id, second.id, "no new offer while one is due");
untilAway(colony);
assert.equal(colony.market.contracts.current, null);
assert.equal(colony.market.contracts.log.at(-1).status, "failed");
roundTrip(colony, "failed");

// Visit 4: an offer nobody answers lapses when the caravan leaves.
untilCamped(colony);
assert.equal(colony.market.contracts.current.status, "offered");
untilAway(colony);
assert.equal(colony.market.contracts.log.at(-1).status, "lapsed");
roundTrip(colony, "lapsed");

// A save refuses forged contracts: a bad reward, a contract in a run without contracts, a stranger's item.
const forge = (source, change) => { const save = JSON.parse(source.exportSave()); change(save); return JSON.stringify(save); };
untilCamped(colony);
assert.throws(() => Colony.fromSave(forge(colony, save => { save.market.contracts.current.reward += 1; })), /contracts/);
assert.throws(() => Colony.fromSave(forge(colony, save => { save.market.contracts.current.item = "Wood"; })), /contracts/);
assert.throws(() => Colony.fromSave(forge(colony, save => { save.market.contracts.current.status = "accepted"; })), /contracts/);
assert.throws(() => Colony.fromSave(forge(colony, save => { delete save.configuration.contracts; })), /contracts|configuration/);
assert.throws(() => Colony.fromSave(forge(plain, save => { save.market.contracts = { nextId: 1, current: null, log: [] }; })), /contracts/);
// Ticket 2: with goods on, an accepted contract is made, reserved, handed over and paid.
const goods = new Colony({ ...configuration(true), tradeGoods: undefined });
delete goods.configuration.tradeGoods;
while (goods.tick < 4000) goods.step();
const goodsPost = goods.requestTradePost();
while (goodsPost.status !== "commissioned") { goods.step(); assert.ok(goods.tick < 20000); }
untilCamped(goods);
const deal = goods.market.contracts.current;
assert.equal(goods.contractOwed(deal.item), 0, "an offer reserves nothing");
assert.equal(goods.acceptContract(), true);
assert.equal(goods.contractOwed(deal.item), deal.quantity, "an accepted contract reserves its goods");
assert.ok(goods.tradeReserve(deal.item) >= deal.quantity);
assert.match(goods.contractCard().text, /making the goods|ready/);
untilAway(goods);
untilCamped(goods);
assert.equal(goods.market.contracts.current.id, deal.id);
const cash = goods.market.treasury;
while (goods.market.contracts.current?.fill === undefined && goods.market.caravan.status === "camped") goods.step();
assert.equal(goods.market.contracts.current.fill, goods.market.fills.at(-1).id, "handed over once storage holds the goods");
assert.equal(goods.contractOwed(deal.item), 0);
assert.match(goods.contractCard().text, /handed over/i);
roundTrip(goods, "delivering");
while (goods.market.contracts.current) { goods.step(); assert.ok(goods.market.caravan.status === "camped" || goods.market.contracts.current === null, "filled before the caravan leaves"); }
const filled = goods.market.contracts.log.at(-1);
assert.equal(filled.status, "filled");
assert.equal(filled.id, deal.id);
assert.ok(goods.market.treasury >= cash + deal.reward, "the contract price was paid");
assert.ok(goods.messages.some(entry => /Contract filled/.test(entry.message)));
roundTrip(goods, "filled");
const forged = JSON.parse(goods.exportSave());
forged.market.contracts.log.at(-1).fill = "x";
assert.throws(() => Colony.fromSave(JSON.stringify(forged)), /contracts/);
console.log("frontier-contracts ok");
