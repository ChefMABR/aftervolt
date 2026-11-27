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

// Ticket 5: three more events, each on its own seeded schedule (a day for the storm and the fire, a harvest number
// for the blight): first, then a gap of `gap` to `gap + spread - 1`. They are saved under `stakes.more`.
const EVENT_SCHEDULES = Object.freeze({
  storm: { first: 4, gap: 3, spread: 3, salt: 0x51a3d7e1 },
  fire: { first: 5, gap: 3, spread: 3, salt: 0x7be1c935 },
  blight: { first: 3, gap: 2, spread: 3, salt: 0x3c9d2f6b },
});
const EVENT_WARNING_DAYS = 0.5; // the storm and the blight are forecast this long ahead
const STORM_START = 0.3; // a storm closes the far trips from 0.3 of the day, for STORM_LENGTH of a day
const STORM_LENGTH = 0.25;
const FIRE_FROM = 0.15; // the pit catches fire only while a batch burns, and only between these parts of the day
const FIRE_UNTIL = 0.9;
const FIRE_OUT_WORK = 60; // work ticks for one worker to put the pit fire out

frontierMixin(FrontierColony, class {
  // Saved only with stakes on: the last event day handled, the charcoal the huts have burned in all (the save's
  // charcoal accounting counts it), and the event now forecast or under way.
  // current: { day, start, end, need, warm } where warm is null until the night begins.
  stakesState() {
    this.stakes ??= { handled: 0, current: null, burned: 0 };
    return this.stakes;
  }

  // Ticket 5: the other three events' saved state, made on first use. Nothing is forecast before day 3, so a save
  // without it is the same as one with every event idle.
  stakesMore() {
    const state = this.stakesState();
    state.more ??= { storm: { handled: 0, current: null }, fire: { handled: 0, current: null, lost: 0 }, blight: { handled: 0, current: null, lost: 0 } };
    return state.more;
  }

  // Days (storm, fire) or harvest numbers (blight) on which an event is due, extended as far as `upto` needs.
  eventDays(kind, upto) {
    const spec = EVENT_SCHEDULES[kind];
    this.eventLists ??= {};
    let entry = this.eventLists[kind];
    if (!entry || entry.seed !== this.configuration.seed) {
      entry = this.eventLists[kind] = { seed: this.configuration.seed, list: [spec.first], random: frontierRandom((this.configuration.seed ^ spec.salt) >>> 0) };
    }
    while (entry.list.at(-1) <= upto) entry.list.push(entry.list.at(-1) + spec.gap + entry.random(spec.spread));
    return entry.list;
  }

  // True while a dust storm has closed the far trips and the caravan route.
  stormOn() {
    const current = this.stakes?.more?.storm.current;
    return Boolean(current) && this.tick >= current.start;
  }

  pitOnFire() { return Boolean(this.stakes?.more?.fire.current); }

  // Crops a blight has taken: the save's crop accounting counts them.
  blightLost() { return this.stakes?.more?.blight.lost ?? 0; }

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
  moraleEvent(worker) {
    const current = this.stakesOn() ? this.stakes?.current : null;
    if (!current || current.warm !== false) return null;
    // Households ticket 8: a Hardy worker shrugs it off (frontier/people.js).
    const hardy = worker && this.hardyColdNight(worker);
    if (hardy) return hardy;
    return { id: "event", delta: -15, pull: COLD_PULL, text: "a cold night with no charcoal for the huts" };
  }

  // What the radio and Goals pane say about the three newer events: storm and blight are forecast, a fire is not.
  moreForecasts() {
    const more = this.stakes?.more;
    if (!this.stakesOn() || !more) return [];
    const list = [];
    const storm = more.storm.current;
    if (storm) list.push({ kind: "dust-storm", phase: this.tick >= storm.start ? "active" : "forecast", startTick: storm.start, endTick: storm.end,
      why: this.tick >= storm.start ? "A dust storm has closed the far trips and the caravan route. Near work goes on."
        : "A dust storm is coming. Far trips and the caravan route will close for a quarter day; the crew keeps to near work." });
    if (more.fire.current) list.push({ kind: "pit-fire", phase: "active", startTick: more.fire.current.start, endTick: null,
      why: "The charcoal pit is on fire and has stopped. One worker has to put it out." });
    const blight = more.blight.current;
    if (blight) list.push({ kind: "blight", phase: "forecast", startTick: this.farm?.readyTick ?? null, endTick: null,
      why: "Blight is in the fields. The next harvest will come in at half. Keep food in store, or buy some from the caravan." });
    return list;
  }

  advanceStakes() {
    if (!this.stakesOn()) return;
    const state = this.stakesState();
    const day = this.dayTicks() * 60;
    this.advanceMoreEvents(this.stakesMore(), day);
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

  advanceMoreEvents(more, day) {
    this.advanceStorm(more.storm, day);
    this.advanceFire(more.fire, day);
    this.advanceBlight(more.blight, day);
  }

  // Dust storm: forecast half a day ahead when there is anything far to close (a caravan post or a district).
  advanceStorm(storm, day) {
    if (!storm.current) {
      const next = this.eventDays("storm", storm.handled).find(entry => entry > storm.handled);
      const start = next * day + Math.round(day * STORM_START);
      if (this.tick < start - Math.round(EVENT_WARNING_DAYS * day)) return;
      storm.handled = next;
      const far = this.market.post?.status === "commissioned" || this.nodes.some(node => node.district);
      if (this.tick >= start || !far) return;
      storm.current = { day: next, start, end: start + Math.round(day * STORM_LENGTH) };
      this.say("Camp", "Forecast: a dust storm in half a day. Far trips and the caravan route will close for a quarter day.");
      this.continuity.dirty = "dust storm forecast";
    } else if (this.tick >= storm.current.end) {
      this.note("dust-storm", null, { day: storm.current.day });
      this.say("Camp", "The dust storm has passed. Far trips and the caravan route are open again.");
      storm.current = null;
    } else if (this.tick === storm.current.start) {
      this.say("Camp", "The dust storm is here. Far trips and the caravan route are closed.");
    }
  }

  // Pit fire: no forecast. It starts while a batch is burning, the batch is lost, and the pit stays out until a worker puts it out.
  advanceFire(fire, day) {
    if (fire.current) return;
    const next = this.eventDays("fire", fire.handled).find(entry => entry > fire.handled);
    if (this.tick < next * day + Math.round(day * FIRE_FROM)) return;
    if (this.tick >= next * day + Math.round(day * FIRE_UNTIL)) { fire.handled = next; return; }
    const pit = this.industry.charcoal;
    const operator = this.industryOperator("charcoal");
    if (pit?.status !== "commissioned" || !(operator?.job.started === true || pit.autoFed === true)) return;
    fire.handled = next;
    fire.lost++;
    fire.current = { day: next, start: this.tick };
    if (operator) operator.job = null;
    else { pit.autoFed = false; pit.autoWork = 0; }
    this.note("pit-fire", operator ?? null, { day: next });
    this.say("Camp", "Fire at the charcoal pit! The batch is lost and the pit has stopped until someone puts it out.");
    this.continuity.dirty = "pit fire";
  }

  // One worker, one trip: the first free worker with a route to the pit goes to put the fire out.
  chooseFireWork(worker) {
    const pit = this.industry.charcoal;
    if (!this.pitOnFire() || !pit || this.workers.some(other => other.job?.stage === "extinguish")
      || this.route(worker.tile, pit.entrance) === null) return false;
    worker.job = { stage: "extinguish", purpose: "pit-fire", tile: [...pit.entrance], work: 0 };
    return true;
  }

  finishFire(worker) {
    const fire = this.stakes.more.fire;
    this.note("pit-fire-out", worker, { day: fire.current.day });
    this.say(worker.name, "The pit fire is out. The pit can burn again.");
    fire.current = null;
    worker.job = null;
    this.continuity.dirty = "pit fire out";
  }

  // Blight: forecast half a day before the harvest it hits (that harvest comes in at half). Harvest numbers come from the seed.
  advanceBlight(blight, day) {
    const farm = this.farm;
    if (blight.current) {
      if (!(["growing", "ready"].includes(farm?.crop) && farm.harvests + 1 === blight.current.harvest)) blight.current = null;
      return;
    }
    if (farm?.crop !== "growing" || farm.readyTick === null) return;
    const number = farm.harvests + 1;
    if (number <= blight.handled || farm.readyTick - this.tick > Math.round(EVENT_WARNING_DAYS * day)) return;
    if (!this.eventDays("blight", number).includes(number)) return;
    blight.handled = number;
    blight.current = { harvest: number };
    this.say("Camp", "Forecast: blight in the fields. The next harvest will come in at half.");
    this.continuity.dirty = "blight forecast";
  }

  // Called as a harvest comes in: how many crops the blight takes from it (half), and the blight is over.
  blightHit(total) {
    const blight = this.stakes?.more?.blight;
    if (!blight?.current || blight.current.harvest !== this.farm.harvests + 1) return 0;
    const lost = Math.floor(total / 2);
    blight.lost += lost;
    blight.current = null;
    this.note("blight", null, { lost });
    this.say("Camp", `Blight: the harvest came in ${lost} crop${lost === 1 ? "" : "s"} short.`);
    return lost;
  }
});
