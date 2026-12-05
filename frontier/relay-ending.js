"use strict";

// M6.5 Relay ticket 8 `relay-ending` (docs/context/relay.md). Once stage 4 holds, the relay has answered:
// - The finish screen (relay-ending-pane.js) shows once, until Keep playing (`keepPlaying`) stamps `relay.ended`.
//   Its numbers come from `relayFinish`: the day stage 4 held, people, techs known, contracts filled (`relay.filled`,
//   counted as each contract is filled, since the contract log keeps only the last few) and the colony charts.
// - Endless play: the relay still draws its watts and one keeper shift a day keeps it (relay-signal.js). Answering
//   (lit and kept), it calls the caravan RELAY_ENDING.sooner days sooner when the caravan leaves (market.js) and a
//   contract offered then pays a quarter more (contracts.js, marked `bonus`).
// Saved in `save.relay`: `filled` (count) and `ended` (tick or null), schema 32.
const RELAY_ENDING = Object.freeze({ sooner: 2, bonus: Object.freeze([5, 4]) });

frontierMixin(FrontierColony, class {
  // The relay has answered and is lit and kept now.
  relayAnswering() { return this.relayStage() >= 4 && this.relayLit() && this.relayKept(); }

  // The finish screen is due: the relay answered and nobody has pressed Keep playing.
  relayFinishDue() { return this.relayStage() >= 4 && this.relayState().ended === null; }

  // Keep playing (a player command): the finish screen is done with for good.
  keepPlaying() {
    if (!this.relayFinishDue()) return false;
    this.relayState().ended = this.tick;
    return true;
  }

  // The finish screen's numbers.
  relayFinish() {
    if (this.relayStage() < 4) return null;
    const { done, filled } = this.relayState();
    return {
      tick: done[3], people: this.peopleCount(), techs: this.researchOn() ? this.research.known.length : 0,
      contracts: filled, chronicle: this.chronicleDays(),
    };
  }

  // Days between caravan visits from the one leaving now (market.js departCaravan).
  caravanEvery() { return CARAVAN_EVERY - (this.relayAnswering() ? RELAY_ENDING.sooner : 0); }

  // A contract is filled (contracts.js).
  relayContractFilled() {
    if (this.relayOn()) this.relayState().filled++;
  }
});

// A bonus contract was offered after the relay answered (validContracts).
function validContractBonus(run, entry) {
  return entry.bonus === undefined || entry.bonus === true && run.relayStage() >= 4 && entry.offeredTick >= run.relayState().done[3];
}

// After the relay signal and the market: the contract count and the ending agree with the contracts and stage 4.
function saveRelayEnding(ctx) {
  const { run, tick, valid, whole } = ctx;
  if (!run.relayOn()) return;
  const { done, filled, ended } = run.relayState();
  const contracts = run.market.contracts;
  valid(whole(filled) && filled >= (contracts?.log ?? []).filter(entry => entry.status === "filled").length
    && filled < (contracts?.nextId ?? 1)
    && (ended === null || done.length >= 4 && whole(ended) && ended >= done[3] && ended <= tick), "relay ending");
}
