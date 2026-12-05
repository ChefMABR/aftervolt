"use strict";

// M5.7 Contracts, ticket 1: the caravan offers a contract. With `contracts: true`, each time the
// caravan camps it posts one deal, such as "8 alloy by my next visit for 72 credits" (the
// standing price plus half again). The operator accepts or declines on a card in the Goals pane;
// an offer nobody answers lapses when the caravan leaves, so a run nobody touches plays as before.
// An accepted contract is due when the caravan next camps: it must be handed over before that
// visit ends.
//
// Ticket 2 delivers it. While a contract is accepted its goods count as reserved (`contractOwed`:
// they stay out of ordinary sales and the bench and furnace make them on top of the usual goods,
// under the same spare-hands rules). On the due visit, once storage holds the quantity, the caravan
// posts a bid at the contract price (the standing bid plus half again, always a whole number) and the
// crew sells into it at once, so the usual crate, shipments and carriers move the goods. The contract
// is `filled` when the last load is handed over, `failed` if a load fails or the caravan leaves first.
//
// State lives in `market.contracts`, created the first time it is needed, so a run without
// contracts saves exactly as before: { nextId, current, log }. `current` is the offered or
// accepted contract; closed contracts go to `log` (last CONTRACT_LOG).

const CONTRACT_ITEMS = Object.freeze(["Boards", "Alloy"]);
// Quantity is base + random(spread) from the seed and the visit number.
const CONTRACT_SIZE = Object.freeze({ Boards: { base: 6, spread: 4 }, Alloy: { base: 4, spread: 4 } });
// reward = quantity x ceil(standing price x 3/2), and a quarter more on that price for a contract the answering relay
// brought (`bonus`, frontier/relay-ending.js): the delivery is an order at reward / quantity, so whole credits a unit.
const CONTRACT_PREMIUM = Object.freeze([3, 2]);
const CONTRACT_LOG = 12;
const CONTRACT_OPEN = Object.freeze(["offered", "accepted"]);
const CONTRACT_CLOSED = Object.freeze(["filled", "failed", "declined", "lapsed"]);

function contractReward(quantity, unit, bonus = false) {
  const [up, down] = bonus ? RELAY_ENDING.bonus : [1, 1];
  return quantity * Math.ceil(unit * CONTRACT_PREMIUM[0] * up / (CONTRACT_PREMIUM[1] * down));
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
    && entry.reward === contractReward(entry.quantity, entry.unit, entry.bonus === true) && validContractBonus(run, entry)
    && whole(entry.offeredTick) && entry.offeredTick <= tick && whole(entry.visit) && entry.visit >= 1 && entry.visit <= caravan.visits
    && (open ? CONTRACT_OPEN.includes(entry.status) && live
        && (entry.status === "offered" ? caravan.status === "camped" && entry.visit === caravan.visits
          : whole(entry.acceptedTick) && entry.acceptedTick <= tick && entry.dueVisit === entry.visit + 1 && caravan.visits <= entry.dueVisit
            && (entry.fill === undefined || caravan.status === "camped" && caravan.visits === entry.dueVisit
              && market.fills.some(fill => fill.id === entry.fill && fill.item === entry.item && fill.quantity === entry.quantity
                && fill.price * fill.quantity === entry.reward)))
      : CONTRACT_CLOSED.includes(entry.status) && (entry.fill === undefined || whole(entry.fill)) && (entry.status !== "filled" || whole(entry.fill))
        && whole(entry.closedTick) && entry.closedTick <= tick && typeof entry.outcome === "string" && entry.outcome.length <= 300);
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

  // The caravan has just camped: post this visit's contract, unless one is still open. `extra` is 1 for the second offer
  // the radio mast hears on the same visit (frontier/radio-mast.js), so it is not the same deal again.
  offerContract(extra = 0) {
    if (this.configuration.contracts !== true) return null;
    const state = this.contractState();
    if (state.current) return null;
    const visit = this.market.caravan.visits;
    const random = frontierRandom((this.configuration.seed ^ Math.imul(visit, 0x9e3779b1) ^ 0x51ed270b ^ Math.imul(extra, 0x2545f491)) >>> 0);
    const item = CONTRACT_ITEMS[random(CONTRACT_ITEMS.length)];
    const size = CONTRACT_SIZE[item];
    const quantity = size.base + random(size.spread);
    const unit = CARAVAN_OFFERS.find(offer => offer.side === "buy" && offer.item === item).price;
    const bonus = this.relayAnswering();
    const contract = { id: state.nextId++, item, quantity, unit, reward: contractReward(quantity, unit, bonus), offeredTick: this.tick, visit, status: "offered",
      ...(bonus ? { bonus } : {}) };
    state.current = contract;
    this.note("contract-offered", null, { contract: contract.id, item, quantity, reward: contract.reward });
    this.say("Camp", `The caravan offers a contract: ${this.tradeUnits(quantity, item)} by its next visit for ${contract.reward} credits (${this.contractPrice(contract)} each${bonus ? ", a quarter more for the relay's call" : ""}). Accept or decline it in the Goals pane.`);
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
    if (status === "filled") { this.relayContractFilled(); this.scenarioContractFilled(); }
    state.log.push(contract);
    if (state.log.length > CONTRACT_LOG) state.log.shift();
    state.current = null;
    this.note(`contract-${status}`, null, { contract: contract.id, item: contract.item, quantity: contract.quantity });
    return contract;
  }

  // Goods an accepted contract still needs from storage: reserved from ordinary sales.
  contractOwed(item) {
    const contract = this.market.contracts?.current;
    return contract?.status === "accepted" && contract.item === item && contract.fill === undefined ? contract.quantity : 0;
  }

  // Every tick while the caravan is camped. On the due visit, hand the goods over as soon as
  // storage holds them; then watch the loads until the last one is delivered or one fails.
  advanceContract() {
    const contract = this.market.contracts?.current;
    const caravan = this.market.caravan;
    if (contract?.status !== "accepted" || caravan.status !== "camped" || caravan.visits !== contract.dueVisit) return;
    if (contract.fill === undefined) {
      // Orders must expire after now: past the caravan's time (its grace for open loads) it is too late to start.
      if (this.tick >= caravan.leaveTick || this.freeStock(contract.item) < contract.quantity) return;
      const price = contract.reward / contract.quantity;
      const why = `Caravan contract ${contract.id}: ${this.tradeUnits(contract.quantity, contract.item)} at ${price} credits each.`;
      this.placeOrder({ owner: "caravan", side: "buy", item: contract.item, quantity: contract.quantity, price, expires: caravan.leaveTick, why });
      this.placeOrder({ owner: "colony", side: "sell", item: contract.item, quantity: contract.quantity, price, expires: caravan.leaveTick, why });
      contract.fill = this.market.fills.at(-1).id;
      this.note("contract-delivering", null, { contract: contract.id, item: contract.item, quantity: contract.quantity });
      this.say("Camp", `Handing over the contract's ${this.tradeUnits(contract.quantity, contract.item)} to the caravan.`);
    }
    this.checkContractFill();
  }

  // Close the contract when its fill has settled or failed.
  checkContractFill() {
    const contract = this.market.contracts?.current;
    const fill = contract?.fill === undefined ? null : this.market.fills.find(entry => entry.id === contract.fill);
    if (fill?.status === "settled") {
      this.closeContract("filled", `Handed over, ${contract.reward} credits paid.`);
      this.say("Camp", `Contract filled: ${this.tradeUnits(contract.quantity, contract.item)} delivered, ${contract.reward} credits paid.`);
      if (this.continuity.startedTick !== null) this.continuity.dirty = "contract filled";
      this.mastContract();
    } else if (fill?.status === "failed") {
      this.closeContract("failed", "A load failed on the way to the caravan.");
      this.say("Camp", "The contract failed: a load failed on the way to the caravan.");
    }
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
  // fails unless its loads were all handed over (the departing caravan has already failed any
  // load still with it, so a fill here is settled or failed).
  settleContracts() {
    const contract = this.market.contracts?.current;
    if (!contract) return;
    if (contract.status === "offered") {
      this.closeContract("lapsed", "Nobody answered before the caravan left.");
    } else if (this.market.caravan.visits >= contract.dueVisit) {
      this.checkContractFill();
      if (this.market.contracts.current !== contract) return;
      this.closeContract("failed", "The goods did not come before the caravan left.");
      this.say("Camp", "The contract failed: the goods did not come before the caravan left.");
    }
  }

  // The Goals pane card, or null with no contract to show.
  // Counts of closed contracts for the HUD: "Past contracts: 2 filled, 1 failed." Null before the first closes.
  contractHistory() {
    const counts = {};
    for (const entry of this.market.contracts?.log ?? []) counts[entry.status] = (counts[entry.status] ?? 0) + 1;
    const parts = ["filled", "failed", "declined", "lapsed"].filter(status => counts[status]).map(status => `${counts[status]} ${status}`);
    return parts.length ? `Past contracts: ${parts.join(", ")}.` : null;
  }

  contractCard() {
    const state = this.market.contracts;
    if (!state) return null;
    const contract = state.current ?? state.log.at(-1) ?? null;
    if (!contract) return null;
    const terms = `${this.tradeUnits(contract.quantity, contract.item)} for ${contract.reward} credits (${this.contractPrice(contract)} each)`;
    const status = { offered: "Offered. Waiting for your answer.", accepted: contract.fill !== undefined ? "Accepted. Being handed over." : this.freeStock(contract.item) >= contract.quantity
        ? "Accepted. The goods are ready for the caravan's next visit." : "Accepted. The crew is making the goods for the caravan's next visit.",
      filled: "Filled.", failed: "Failed.", declined: "Declined.", lapsed: "Lapsed." }[contract.status];
    return { id: contract.id, status: contract.status, item: contract.item, quantity: contract.quantity, reward: contract.reward,
      text: `Caravan contract: ${terms}. ${status}${contract.outcome ? ` ${contract.outcome}` : ""}`,
      history: this.contractHistory(),
      canDecide: contract.status === "offered" && this.market.caravan.status === "camped" };
  }
});
