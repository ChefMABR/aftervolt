"use strict";

// M5.7 Contracts, ticket 1: the caravan offers a contract. With `contracts: true`, each time the
// caravan camps it posts one deal, such as "8 alloy by my next visit for 72 credits" (the
// standing price plus half again). The operator accepts or declines on a card in the Goals pane;
// an offer nobody answers lapses when the caravan leaves, so a run nobody touches plays as before.
// An accepted contract is due when the caravan next camps: it must be handed over before that
// visit ends. Ticket 1 only records the outcome (the goods come in ticket 2, so for now an
// accepted contract fails at the next departure); the state machine and its save check are here.
//
// State lives in `market.contracts`, created the first time it is needed, so a run without
// contracts saves exactly as before: { nextId, current, log }. `current` is the offered or
// accepted contract; closed contracts go to `log` (last CONTRACT_LOG).

const CONTRACT_ITEMS = Object.freeze(["Boards", "Alloy"]);
// Quantity is base + random(spread) from the seed and the visit number.
const CONTRACT_SIZE = Object.freeze({ Boards: { base: 6, spread: 4 }, Alloy: { base: 4, spread: 4 } });
// reward = ceil(quantity x standing price x 3/2)
const CONTRACT_PREMIUM = Object.freeze([3, 2]);
const CONTRACT_LOG = 12;
const CONTRACT_OPEN = Object.freeze(["offered", "accepted"]);
const CONTRACT_CLOSED = Object.freeze(["filled", "failed", "declined", "lapsed"]);

function contractReward(quantity, unit) {
  return Math.ceil(quantity * unit * CONTRACT_PREMIUM[0] / CONTRACT_PREMIUM[1]);
}

// Save check for market.contracts (called from save.js with the colony being rebuilt).
function validContracts(run, market, tick) {
  const state = market.contracts;
  const whole = value => Number.isSafeInteger(value) && value >= 0;
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!record(state) || run.configuration.contracts !== true) return false;
  const live = market.post?.status === "commissioned";
  const caravan = market.caravan;
  const contract = (entry, open) => record(entry) && whole(entry.id) && entry.id > 0 && entry.id < state.nextId
    && CONTRACT_ITEMS.includes(entry.item)
    && whole(entry.quantity) && entry.quantity >= CONTRACT_SIZE[entry.item]?.base
    && entry.quantity < CONTRACT_SIZE[entry.item].base + CONTRACT_SIZE[entry.item].spread
    && CARAVAN_OFFERS.some(offer => offer.side === "buy" && offer.item === entry.item && offer.price === entry.unit)
    && entry.reward === contractReward(entry.quantity, entry.unit)
    && whole(entry.offeredTick) && entry.offeredTick <= tick && whole(entry.visit) && entry.visit >= 1 && entry.visit <= caravan.visits
    && (open ? CONTRACT_OPEN.includes(entry.status) && live
        && (entry.status === "offered" ? caravan.status === "camped" && entry.visit === caravan.visits
          : whole(entry.acceptedTick) && entry.acceptedTick <= tick && entry.dueVisit === entry.visit + 1 && caravan.visits <= entry.dueVisit)
      : CONTRACT_CLOSED.includes(entry.status) && whole(entry.closedTick) && entry.closedTick <= tick && typeof entry.outcome === "string" && entry.outcome.length <= 300);
  return whole(state.nextId) && state.nextId >= 1 && Object.keys(state).length === 3
    && (state.current === null || contract(state.current, true))
    && Array.isArray(state.log) && state.log.length <= CONTRACT_LOG && state.log.every(entry => contract(entry, false))
    && state.log.every((entry, index) => entry.id > (state.log[index - 1]?.id ?? 0));
}

frontierMixin(FrontierColony, class {
  contractState() {
    const market = this.market;
    market.contracts ??= { nextId: 1, current: null, log: [] };
    return market.contracts;
  }

  // The caravan has just camped: post this visit's contract, unless one is still open.
  offerContract() {
    if (this.configuration.contracts !== true) return null;
    const state = this.contractState();
    if (state.current) return null;
    const visit = this.market.caravan.visits;
    const random = frontierRandom((this.configuration.seed ^ Math.imul(visit, 0x9e3779b1) ^ 0x51ed270b) >>> 0);
    const item = CONTRACT_ITEMS[random(CONTRACT_ITEMS.length)];
    const size = CONTRACT_SIZE[item];
    const quantity = size.base + random(size.spread);
    const unit = CARAVAN_OFFERS.find(offer => offer.side === "buy" && offer.item === item).price;
    const contract = { id: state.nextId++, item, quantity, unit, reward: contractReward(quantity, unit), offeredTick: this.tick, visit, status: "offered" };
    state.current = contract;
    this.note("contract-offered", null, { contract: contract.id, item, quantity, reward: contract.reward });
    this.say("Camp", `The caravan offers a contract: ${this.tradeUnits(quantity, item)} by its next visit for ${contract.reward} credits (${this.contractPrice(contract)} each). Accept or decline it in the Goals pane.`);
    return contract;
  }

  contractPrice(contract) {
    return Math.round(contract.reward / contract.quantity * 10) / 10;
  }

  closeContract(status, outcome) {
    const state = this.contractState();
    const contract = state.current;
    Object.assign(contract, { status, closedTick: this.tick, outcome });
    delete contract.dueVisit;
    state.log.push(contract);
    if (state.log.length > CONTRACT_LOG) state.log.shift();
    state.current = null;
    this.note(`contract-${status}`, null, { contract: contract.id, item: contract.item, quantity: contract.quantity });
    return contract;
  }

  // Operator commands. Only a fresh offer, while the caravan is camped.
  acceptContract() {
    const contract = this.market.contracts?.current;
    if (contract?.status !== "offered" || this.market.caravan.status !== "camped") return false;
    Object.assign(contract, { status: "accepted", acceptedTick: this.tick, dueVisit: contract.visit + 1 });
    this.note("contract-accepted", null, { contract: contract.id, item: contract.item, quantity: contract.quantity });
    this.say("Operator", `Accepted: ${this.tradeUnits(contract.quantity, contract.item)} for ${contract.reward} credits, due when the caravan next camps.`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "contract accepted";
    return true;
  }

  declineContract() {
    const contract = this.market.contracts?.current;
    if (contract?.status !== "offered" || this.market.caravan.status !== "camped") return false;
    this.closeContract("declined", "The operator declined it.");
    this.say("Operator", "Declined the caravan's contract.");
    if (this.continuity.startedTick !== null) this.continuity.dirty = "contract declined";
    return true;
  }

  // The caravan is leaving: an unanswered offer lapses; an accepted contract on its due visit
  // fails (ticket 2 delivers before this point).
  settleContracts() {
    const contract = this.market.contracts?.current;
    if (!contract) return;
    if (contract.status === "offered") {
      this.closeContract("lapsed", "Nobody answered before the caravan left.");
    } else if (this.market.caravan.visits >= contract.dueVisit) {
      this.closeContract("failed", "The goods did not come before the caravan left.");
      this.say("Camp", "The contract failed: the goods did not come before the caravan left.");
    }
  }

  // The Goals pane card, or null with no contract to show.
  contractCard() {
    const state = this.market.contracts;
    if (!state) return null;
    const contract = state.current ?? state.log.at(-1) ?? null;
    if (!contract) return null;
    const terms = `${this.tradeUnits(contract.quantity, contract.item)} for ${contract.reward} credits (${this.contractPrice(contract)} each)`;
    const status = { offered: "Offered. Waiting for your answer.", accepted: "Accepted. Due when the caravan next camps.",
      filled: "Filled.", failed: "Failed.", declined: "Declined.", lapsed: "Lapsed." }[contract.status];
    return { id: contract.id, status: contract.status, item: contract.item, quantity: contract.quantity, reward: contract.reward,
      text: `Caravan contract: ${terms}. ${status}${contract.outcome ? ` ${contract.outcome}` : ""}`,
      canDecide: contract.status === "offered" && this.market.caravan.status === "camped" };
  }
});
