"use strict";

// M6.5 Relay ticket 6 `relay-signal` (docs/context/relay.md). Stage 4 Signal, in a relay run once the transmitter stands
// (stage 3) and the camp has RELAY_SIGNAL.people or more people (`relaySignalOn`):
// - The draw: the relay asks the grid for RELAY_SIGNAL.watts while its line is live (`relayDrawW`, describePower serves it
//   whole, after the pump). Served, the relay is lit (`relayLit`).
// - The keepers: a keeper's shift is a batch at the transmitter (its work, a hand with tools). A finished shift keeps the
//   relay for a quarter day (`relayKeepTicks`); the next keeper is sent once half of that is left, and a keeper on shift
//   keeps it too (`relayKept`).
// - The hold: every tick lit and kept counts (`relay.held`); a dark or unkept relay pauses, it never loses what it held.
//   RELAY_SIGNAL.hold days held finishes stage 4.
// Saved in `save.relay`: `held` (ticks) and `kept` (the tick the last shift ended, or null), schema 31. Art: finds-art.js
// (`drawTransmitter`: the valves glow while the relay is lit).
const RELAY_SIGNAL = RELAY_STAGES[3];

frontierMixin(FrontierColony, class {
  // Stage 4 is under way: the transmitter stands and the camp is big enough to keep it.
  relaySignalOn() { return this.relayStage() === 3 && this.peopleCount() >= RELAY_SIGNAL.people; }

  // A finished shift keeps the relay this long: a quarter day.
  relayKeepTicks() { return this.dayTicks() * 15; }

  relayHoldTicks() { return RELAY_SIGNAL.hold * this.dayTicks() * 60; }

  // What the relay asks of the grid this tick: its whole draw while stage 4 runs and its line is live.
  relayDrawW() { return this.relaySignalOn() && this.transmitterLive() && this.relayPowered() ? RELAY_SIGNAL.watts : 0; }

  relayLit() { return (this.power.reading?.relayW ?? 0) > 0; }

  relayKeeper() {
    const keeper = this.industryOperator("transmitter");
    return keeper?.job.started ? keeper : null;
  }

  relayKept() {
    const { kept } = this.relayState();
    return this.relayKeeper() !== null || kept !== null && this.tick - kept < this.relayKeepTicks();
  }

  // The transmitter's batch target: one more shift once the last one's keeping is half spent (industryBatchTarget).
  keeperBatchTarget() {
    const site = this.industry.transmitter;
    if (!this.relaySignalOn() || site?.status !== "commissioned") return 0;
    return site.batches + Number(this.keeperWanted());
  }

  keeperWanted() {
    const { kept } = this.relayState();
    return this.relaySignalOn() && (kept === null || this.tick - kept >= this.relayKeepTicks() / 2);
  }

  // A keeper's shift is done (crew.js).
  keeperShift(worker) {
    const state = this.relayState();
    if (state.kept === null) this.say(worker.name, `First watch at the relay done. It needs a keeper every quarter day and its ${RELAY_SIGNAL.watts} W to hold the signal.`);
    state.kept = this.tick;
  }

  // From advanceRelay, every step: lit and kept, the relay holds; held long enough, stage 4 is done.
  advanceRelaySignal() {
    if (!this.relaySignalOn() || !this.relayLit() || !this.relayKept()) return;
    const state = this.relayState();
    state.held++;
    if (state.held < this.relayHoldTicks()) return;
    state.done.push(this.tick);
    this.note("relay-signal", null, { tile: [...this.industry.relay.tile] });
    this.say("Camp", `The relay has held its signal for ${RELAY_SIGNAL.hold} days. Something far off is answering.`);
  }

  relayHeldDays() { return this.relayOn() ? this.relayState().held / (this.dayTicks() * 60) : 0; }

  // The footing's and the transmitter's words once stage 3 is done.
  relaySignalStatus() {
    if (this.relayStage() >= 4) return `The relay held its signal for ${RELAY_SIGNAL.hold} days.`;
    const held = `held ${this.relayHeldDays().toFixed(1)} of ${RELAY_SIGNAL.hold} days`;
    if (this.peopleCount() < RELAY_SIGNAL.people) return `Signal: ${held}. Keepers need a camp of ${RELAY_SIGNAL.people} people.`;
    const lit = this.relayLit() ? "lit" : this.relayPowered() ? `dark, waiting for ${RELAY_SIGNAL.watts} W` : "dark, the line is down";
    const keeper = this.relayKeeper();
    const kept = keeper ? `${keeper.name} keeping watch` : this.relayKept() ? "kept" : "waiting for a keeper";
    return `Signal: ${lit}, ${kept}; ${held}.`;
  }
});

// After the relay parts: the hold and the keepers' shifts agree with stage 4 and the transmitter's batches.
function saveRelaySignal(ctx) {
  const { run, tick, valid, whole } = ctx;
  if (!run.relayOn()) return;
  const { done, held, kept } = run.relayState();
  const site = run.industry.transmitter;
  valid(whole(held) && held <= run.relayHoldTicks() && (held === 0 || done.length >= 3 && held <= tick - done[2])
    && (done.length >= 4) === (held === run.relayHoldTicks())
    && (kept === null ? (site?.batches ?? 0) === 0 : whole(kept) && kept <= tick && done.length >= 3 && kept >= done[2] && site?.batches > 0), "relay signal");
}
