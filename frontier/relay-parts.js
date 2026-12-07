"use strict";

// M6.5 Relay ticket 5 `relay-parts` (docs/context/relay.md). Stage 3 Parts, in a relay run once the relay is powered
// (stage 2) and Signal work is known (`relayPartsOn`):
// - The transmitter (`industry.transmitter`, a 2 x 2 station beside the footing's door like the cell rack): stage 3's
//   bill (radio parts, instruments, glass, fittings and Signal valves). Built, stage 3 is done.
// - Its bill asks the camp's makers for more: the salvage bench strips the radio parts (`relaySalvageBatches`), the
//   glassworks fires the glass (`relayTransmitterGlass`), the workshop makes the instruments (`relayAsks`, through the
//   lab's asks) and the bench the fittings (`relayFittingsShort`).
// - Signal valves come only from the caravan: once Signal work is known it offers RELAY_VALVE_OFFER on every visit, and
//   the trade goal buys what the marked transmitter still lacks (`relayTradeShort`), within its usual budget.
// Saved: `industry.transmitter` and "Signal valves" in every inventory (schema 30); stage 3's tick in `save.relay.done`.
// Art: finds-art.js (`drawTransmitter`).
const RELAY_PARTS_BILL = RELAY_STAGES[2].bill;
const SIGNAL_VALVES = "Signal valves";
const RELAY_VALVE_OFFER = Object.freeze({ side: "sell", item: SIGNAL_VALVES, quantity: RELAY_PARTS_BILL[SIGNAL_VALVES], price: SIGNAL_VALVE_PRICE });

frontierMixin(FrontierColony, class {
  // Stage 3 is under way: the relay is powered and Signal work is known.
  relayPartsOn() { return this.relayStage() === 2 && RELAY_STAGES[2].needs.every(id => this.knows(id)); }

  transmitterWanted() { return !this.industry.transmitter && this.relayPartsOn(); }

  transmitterSite() { return this.relayBesideSite("transmitter"); }

  transmitterLive() { return this.industry.transmitter?.status === "commissioned"; }

  // What the transmitter's bill still asks of an item while it is supplied (staged and on its way count as given).
  relayAsks(item) {
    const site = this.industry.transmitter;
    return site?.status !== "supplying" ? 0 : Math.max(0, RELAY_PARTS_BILL[item] - site.staged[item] - this.industryClaims("transmitter", "industry-supply", item));
  }

  // Salvage batches for the transmitter's radio parts, once it is wanted (salvageBatchTarget adds them).
  relaySalvageBatches() {
    return this.industry.transmitter || this.transmitterWanted() ? Math.ceil(RELAY_PARTS_BILL["Radio parts"] / industryBatchOut("salvage")) : 0;
  }

  // Panes the glassworks fires for the transmitter once it is marked (its instruments' glass is in labShort).
  relayTransmitterGlass() { return this.industry.transmitter ? RELAY_PARTS_BILL.Glass : 0; }

  // Fittings the bill still lacks after what is free, in the bench's buffer or being made (fittingsShort).
  relayFittingsShort() {
    const owed = this.relayAsks("Fittings");
    if (!owed) return 0;
    const made = this.fabrication.output.Fittings + this.fabricationRunning("fittings") * FABRICATION.fittings.count;
    return Math.max(0, owed - this.freeStock("Fittings") - made);
  }

  // Glass the cell rack's and transmitter's bills still ask for (ticket 10: labShort adds it, so the glassworks fires it
  // even after its running total went on samples and wash houses; v8 197's rack waited 38 days for two panes).
  relayGlassOwed() {
    return ["rack", "transmitter"].reduce((sum, kind) => {
      const site = this.industry[kind];
      return sum + (site?.status === "supplying" ? Math.max(0, INDUSTRY[kind].cost.Glass - site.staged.Glass - this.industryClaims(kind, "industry-supply", "Glass")) : 0);
    }, 0);
  }

  // The save's bound on those fittings batches (fittingsCap).
  relayFittingsCap() { return this.relayOn() ? Math.ceil(RELAY_PARTS_BILL.Fittings / FABRICATION.fittings.count) : 0; }

  // The caravan's extra offer on a visit: Signal valves, once Signal work is known.
  relayValveOffers() { return this.relayOn() && this.knows("signal-work") ? [RELAY_VALVE_OFFER] : []; }

  // What the relay's climb lacks that only the caravan can supply (tradePlan, within its usual budget), after what is in
  // hand or on its way from the post: the marked transmitter's Signal valves and (ticket 10, once none is left in reach)
  // the footing's stone and the ore for the fittings and cells still owed (v7 197 runs out of stone, v8 4242 of ore).
  relayTradeShort() {
    if (!this.relayHeard()) return [];
    const footing = this.industry.relay;
    const stone = footing?.status === "supplying"
      ? Math.max(0, RELAY_STAGES[0].bill.Stone - footing.staged.Stone - this.industryClaims("relay", "industry-supply", "Stone")) : 0;
    // Alloy the fittings and cells still take, less what is stored, carried or in the furnace's bin; then ore for the rest,
    // less what is loaded in the furnace (stored ore comes off below, with every item).
    const cell = this.processOn() && this.industry.cell ? Math.max(0, this.cellsOwed() * CELL_ALLOY - this.industry.cell.input) : 0;
    const furnace = this.industry.furnace;
    const alloy = Math.ceil(this.fittingsShort() / FABRICATION.fittings.count) * FABRICATION.fittings.inputs.Alloy + cell
      - this.stored("Alloy") - this.carriedItem("Alloy") - (furnace?.output ?? 0);
    const ore = Math.max(0, Math.ceil(Math.max(0, alloy) / industryBatchOut("furnace")) * industryBatchIn("furnace") - (furnace?.input ?? 0));
    const wants = [[SIGNAL_VALVES, this.relayAsks(SIGNAL_VALVES), "the relay's transmitter"],
      ["Stone", stone && this.relayOutOfReach("Stone") ? stone : 0, "the relay's footing"],
      ["Ore", ore && this.relayOutOfReach("Ore") ? ore : 0, "the relay's fittings and cells"]];
    const market = this.market;
    return wants.flatMap(([item, owed, why]) => {
      if (!owed) return [];
      const coming = (market.received[item] ?? 0) + market.shipments.reduce((sum, entry) =>
        sum + (entry.direction === "in" && entry.item === item && entry.status === "accepted" ? entry.quantity : 0), 0);
      const missing = owed - this.stored(item) - this.carriedItem(item) - coming;
      return missing > 0 ? [{ item, missing, why }] : [];
    });
  }

  // No known deposit of the item with anything left is in reach of camp.
  relayKeepsStone() {
    const footing = this.industry.relay;
    return footing?.status === "supplying" && footing.staged.Stone + this.industryClaims("relay", "industry-supply", "Stone") < RELAY_STAGES[0].bill.Stone
      && this.relayOutOfReach("Stone");
  }

  relayOutOfReach(item) {
    return !this.nodes.some(node => node.item === item && node.remaining > 0 && this.tileKnown(node.tile) && this.route(this.map.camp, node.tile) !== null);
  }

  // From advanceRelay, every step: the transmitter built finishes stage 3.
  advanceRelayParts() {
    if (this.relayStage() !== 2 || !this.transmitterLive()) return;
    this.relayState().done.push(this.tick);
    this.note("relay-parts", null, { tile: [...this.industry.transmitter.tile] });
    this.say("Camp", "The relay's transmitter is built and wired to the rack. Next it needs keepers to light it and hold the signal.");
  }

  transmitterReason() { return "The relay is powered and Signal work is known. The old tower needs a transmitter: radio parts, instruments and two Signal valves from the caravan."; }

  // The footing's words once stage 2 is done (relayPowerStatus).
  relayPartsStatus() {
    if (this.relayStage() >= 3) return this.relaySignalStatus();
    if (!this.relayPartsOn()) return "Powered: the cell rack is charged. Next the transmitter needs Signal work.";
    return !this.industry.transmitter ? "Parts: the transmitter is not marked yet." : `Parts: ${this.transmitterStatus()}`;
  }

  transmitterStatus() {
    const site = this.industry.transmitter;
    if (site.status !== "supplying") return site.status === "commissioned" ? this.relaySignalStatus() : "The crew is assembling the transmitter.";
    const lacking = Object.keys(RELAY_PARTS_BILL).filter(item => site.staged[item] < RELAY_PARTS_BILL[item]);
    return lacking.includes(SIGNAL_VALVES) && !this.stored(SIGNAL_VALVES) ? "Waiting for Signal valves from the caravan." : `Waiting for ${lacking.map(item => item.toLowerCase()).join(", ")}.`;
  }

  transmitterWaiting() {
    if (!this.relayOn()) return "The relay is off in this run.";
    if (this.relayStage() < 2) return "Waiting for the relay's power.";
    if (!this.knows("signal-work")) return "Needs Signal work.";
    return "Waiting for a site beside the relay.";
  }
});

// Save check for the transmitter (saveIndustry): a relay run past stage 2 that knows Signal work; its batches are the
// keepers' shifts, from stage 4 on (saveRelaySignal).
function validTransmitterSite(run, site, save) {
  return run.relayOn() && run.relayStage() >= 2 && RELAY_STAGES[2].needs.every(id => Boolean(save.research?.known?.includes?.(id)))
    && site.fuel === 0 && site.input === 0 && site.output === 0 && (site.batches === 0 || run.relayStage() >= 3) && site.proposedTick >= run.relayState().done[1];
}

// After the industry: stage 3 is done exactly when the transmitter stands; every Signal valve bought is in storage, a
// cart, the post's received pile or the transmitter's bill.
function saveRelayParts(ctx) {
  const { harvested, run, valid } = ctx;
  const site = run.industry.transmitter;
  const { done } = run.relayState();
  valid(!run.relayOn() ? !site : (done.length >= 3) === (site?.status === "commissioned") && (done.length < 3 || done[2] >= site.commissionedTick), "relay parts");
  valid(!harvested[SIGNAL_VALVES] && run.stored(SIGNAL_VALVES) + run.carriedItem(SIGNAL_VALVES) + (site?.staged[SIGNAL_VALVES] ?? 0) + run.marketHeld(SIGNAL_VALVES) === 0, "signal valve accounting");
}
