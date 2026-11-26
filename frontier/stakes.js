"use strict";

// M5.5 Stakes, ticket 4: seeded events with a forecast and a way back. Only with `stakes: true`.
// The first event is the cold night. Its days come from the seed alone (COLD_FIRST_DAY, then a gap of
// COLD_GAP_MIN to COLD_GAP_MIN + 2 days), so the same seed always gets the same nights. Half a day before
// dusk the radio forecasts it; the huts burn COLD_PER_PEOPLE charcoal a worker pair at the start of the
// night, drawn from what the pit holds spare. The crew prepares by getting the pit to burn extra batches
// (coldNightBatches), and charcoal held for the night is not hauled away to the generator or furnace while
// they have fuel. No charcoal means a cold night: a morale pull on everyone until dawn. A colony with no
// commissioned pit has no way back yet, so a night that finds it without one passes unmarked.
// Clock: the day starts at 06:00, so dusk is 14/24 of a day in and dawn 22/24 (the night layer's 20:00 to 04:00).
const COLD_FIRST_DAY = 2;
const COLD_GAP_MIN = 2;
const COLD_START = 14 / 24;
const COLD_END = 22 / 24;
const COLD_WARNING_DAYS = 0.5;
const COLD_PER_PEOPLE = 2;
const COLD_PULL = -36; // morale per sim day while the night is cold (about -12 over the night)
const COLD_WARM_LIFT = 2; // morale each worker gains from a night spent warm

frontierMixin(FrontierColony, class {
  // Saved only with stakes on: the last event day handled, the charcoal the huts have burned in all (the save's
  // charcoal accounting counts it), and the event now forecast or under way.
  // current: { day, start, end, need, warm } where warm is null until the night begins.
  stakesState() {
    this.stakes ??= { handled: 0, current: null, burned: 0 };
    return this.stakes;
  }

  // Days (from the seed) on which a cold night is due, extended as far as `day` needs.
  coldNightDays(day) {
    if (!this.coldDays || this.coldDays.seed !== this.configuration.seed) {
      this.coldDays = { seed: this.configuration.seed, list: [COLD_FIRST_DAY], random: frontierRandom((this.configuration.seed ^ 0x2c1b3a5d) >>> 0) };
    }
    const { list, random } = this.coldDays;
    while (list.at(-1) <= day) list.push(list.at(-1) + COLD_GAP_MIN + random(3));
    return list;
  }

  // Charcoal the pit holds that no hauler or furnace has claimed.
  pitSpare() {
    const pit = this.industry.charcoal;
    if (pit?.status !== "commissioned") return 0;
    const powerHeld = this.workers.reduce((sum, { job }) => sum + (job?.purpose === "power-fuel" && job.stage === "pickup" ? job.count : 0), 0);
    return Math.max(0, pit.output - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup") - powerHeld - this.furnaceCharcoalReserve());
  }

  // While a cold night is forecast and not yet begun, the charcoal it needs stays at the pit.
  coldReserve() {
    const current = this.stakesOn() ? this.stakes?.current : null;
    return current && current.warm === null ? current.need : 0;
  }

  // The prepare step: extra pit batches while the forecast night is short of charcoal and wood is in reach.
  coldNightBatches() {
    const current = this.stakesOn() ? this.stakes?.current : null;
    const pit = this.industry.charcoal;
    if (!current || current.warm !== null || pit?.status !== "commissioned") return 0;
    const burning = Number(this.industryOperator("charcoal")?.job.started === true || Boolean(pit.autoFed));
    const short = current.need - this.pitSpare() - burning * 2;
    if (short <= 0) return 0;
    const wood = this.freeStock("Wood") + pit.input + this.pressureDeposits("Wood");
    return wood >= PIT_BATCH_WOOD ? Math.min(2, Math.ceil(short / 2)) : 0;
  }

  // The state of the event the radio and Goals pane report, or null.
  stakesForecast() {
    const current = this.stakesOn() ? this.stakes?.current : null;
    if (!current) return null;
    const spare = this.pitSpare();
    const phase = current.warm === null ? "forecast" : current.warm ? "warm" : "cold";
    return { kind: "cold-night", phase, need: current.need, spare, startTick: current.start, endTick: current.end,
      why: phase === "forecast" ? `A cold night is coming. The huts will burn ${current.need} charcoal at dusk; the pit holds ${spare}.`
        : phase === "warm" ? "The huts are warm tonight." : "The huts are cold tonight: no charcoal to burn." };
  }

  // The morale pull of a cold night with no fire, for moraleReasons.
  moraleEvent() {
    const current = this.stakesOn() ? this.stakes?.current : null;
    if (!current || current.warm !== false) return null;
    return { id: "event", delta: -15, pull: COLD_PULL, text: "a cold night with no charcoal for the huts" };
  }

  advanceStakes() {
    if (!this.stakesOn()) return;
    const state = this.stakesState();
    const day = this.dayTicks() * 60;
    if (!state.current) {
      const next = this.coldNightDays(state.handled).find(entry => entry > state.handled);
      const start = next * day + Math.round(day * COLD_START);
      if (this.tick < start - Math.round(COLD_WARNING_DAYS * day)) return;
      state.handled = next;
      // Too late to warn, or no pit to burn charcoal in: the night passes unmarked.
      if (this.tick >= start || this.industry.charcoal?.status !== "commissioned") return;
      state.current = { day: next, start, end: next * day + Math.round(day * COLD_END), need: Math.ceil(this.workers.length / COLD_PER_PEOPLE), warm: null };
      this.say("Camp", `Forecast: a cold night at dusk. The huts will burn ${state.current.need} charcoal. Have it at the pit.`);
      this.continuity.dirty = "cold night forecast";
      return;
    }
    const current = state.current;
    if (current.warm === null && this.tick >= current.start) {
      const pit = this.industry.charcoal;
      const spare = this.pitSpare();
      const burned = Math.min(spare, current.need);
      pit.output -= burned;
      state.burned += burned;
      current.warm = burned >= current.need;
      this.note("cold-night", null, { warm: current.warm, burned });
      this.say("Camp", current.warm ? `Dusk: the huts burned ${burned} charcoal and are warm.`
        : `Dusk: only ${burned} of ${current.need} charcoal for the huts. It will be a cold night.`);
      this.continuity.dirty = "cold night";
    } else if (current.warm !== null && this.tick >= current.end) {
      if (current.warm) this.moraleRecords().forEach(record => { record.score = Math.min(100, record.score + COLD_WARM_LIFT); });
      this.say("Camp", current.warm ? "Dawn. The crew slept warm." : "Dawn. The crew is stiff and short on sleep.");
      state.current = null;
    }
  }
});
