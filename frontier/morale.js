"use strict";

// M5.5 Stakes, ticket 1: the read-only morale ledger. Each worker gets a morale score from facts
// the sim already has, with a named reason per fact. Nothing here changes ticks, state or saves
// (like the pressure ledger), so a run with it is identical to one without. Ticket 2 makes morale
// real (saved, with effects). Until then this is a preview of what would count.
//   Content 60+   Low 30 to 59   Miserable under 30
const MORALE_START = 70;
const MORALE_STATES = Object.freeze({ content: "Content", low: "Low", miserable: "Miserable" });

frontierMixin(FrontierColony, class {
  moraleState(score) {
    return score >= 60 ? "content" : score >= 30 ? "low" : "miserable";
  }

  // Food: a worker running on empty is miserable, an empty store makes everyone uneasy.
  moraleFood(worker) {
    const carried = FOOD_ITEMS.reduce((sum, item) => sum + worker.cargo[item], 0);
    const storeEmpty = carried === 0 && FOOD_ITEMS.every(item => this.stored(item) === 0);
    if (worker.energy < 24) return { id: "food", delta: -25, text: `exhausted (${Math.round(worker.energy)}% energy)` };
    if (worker.energy < 48) return { id: "food", delta: -15, text: `running low (${Math.round(worker.energy)}% energy)` };
    if (storeEmpty) return { id: "food", delta: -10, text: "no food in the store or in hand" };
    if (worker.energy >= 60) return { id: "food", delta: 10, text: "well fed" };
    return { id: "food", delta: 0, text: "fed enough" };
  }

  // Rest: an idle worker is resting. How long the day has run without a break needs history,
  // which waits for ticket 2.
  moraleRest(worker) {
    return worker.job ? { id: "rest", delta: 0, text: "working" } : { id: "rest", delta: 5, text: "resting" };
  }

  // Shelter: founders count as housed (their huts are only drawn). A settler needs a
  // commissioned shelter, which is how they arrive today.
  moraleShelter(worker) {
    const settler = FRONTIER_SETTLERS.findIndex(([name]) => name === worker.name);
    if (settler < 0) return { id: "shelter", delta: 0, text: "housed in the camp huts" };
    return this.shelters[settler]?.status === "commissioned"
      ? { id: "shelter", delta: 0, text: `housed in shelter ${settler + 1}` }
      : { id: "shelter", delta: -10, text: "no shelter yet" };
  }

  moraleLedger() {
    return this.workers.map(worker => {
      const reasons = [this.moraleFood(worker), this.moraleRest(worker), this.moraleShelter(worker)];
      const score = Math.max(0, Math.min(100, MORALE_START + reasons.reduce((sum, reason) => sum + reason.delta, 0)));
      const state = this.moraleState(score);
      return { name: worker.name, score, state, stateLabel: MORALE_STATES[state], reasons };
    });
  }
});
