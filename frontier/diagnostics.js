"use strict";

// Fuel-line diagnostics (M4.1). Read-only: nothing here changes ticks, state or saves.
// fuelLineStages() names each automated stage on the fuel line with one state:
//   running, waiting (for input), blocked (output full), unpowered, idle, full (buffer full),
//   room (buffer has room), building (under construction), absent (not built).
// FuelLineLedger counts charcoal moved per day from outside the colony, so it is never saved.
const FUEL_LINE_STATES = Object.freeze({
  running: "running", waiting: "waiting for input", blocked: "output full", unpowered: "unpowered",
  idle: "idle", full: "buffer full", room: "has room", building: "under construction", absent: "not built",
});

function fuelLineStage(id, label, state, detail) {
  return { id, label, state, stateLabel: FUEL_LINE_STATES[state], detail };
}

frontierMixin(FrontierColony, class {
  fuelLineStages() {
    return [this.fuelPitStage(), this.fuelBeltStage(), this.fuelSplitterStage(),
      this.fuelGeneratorStage(), this.fuelFurnaceStage()];
  }

  fuelPitStage() {
    const pit = this.industry.charcoal;
    const stage = (state, detail) => fuelLineStage("pit", "Charcoal pit", state, detail);
    if (!pit) return stage("absent", "No charcoal pit yet.");
    if (pit.status !== "commissioned") return stage("building", "The crew is building the pit.");
    const held = `${pit.output}/${INDUSTRY_OUTPUT} charcoal ready`;
    const operator = this.industryOperator("charcoal");
    if (operator) return stage("running", `${operator.name} is working it by hand · ${held}.`);
    if (this.logistics.leg?.status !== "commissioned" || !this.pitCovered()) {
      return stage("idle", `Not on the automated line yet; worked by hand · ${held}.`);
    }
    const powered = (this.power.reading?.pitAllocatedW ?? 0) >= PIT_MIN_WATTS;
    if (pit.autoFed) {
      const share = Math.min(99, Math.floor(100 * pit.autoWork / INDUSTRY.charcoal.work));
      return powered ? stage("running", `Cooking a batch, ${share}% done · ${held}.`)
        : stage("unpowered", `Batch paused under ${PIT_MIN_WATTS} W · ${held}.`);
    }
    if (pit.output + 2 > INDUSTRY_OUTPUT) return stage("blocked", `${held}; nothing is pulling it off.`);
    if (pit.batches >= PIT_BATCH_CAP) return stage("idle", `Batch cap reached · ${held}.`);
    if (pit.input < 3) return stage("waiting", `Needs 3 wood for a batch, has ${pit.input} · ${held}.`);
    if (!powered) return stage("unpowered", `Wood loaded, power under ${PIT_MIN_WATTS} W · ${held}.`);
    return stage("running", `Starting a batch · ${held}.`);
  }

  fuelBeltStage() {
    const leg = this.logistics.leg;
    const stage = (state, detail) => fuelLineStage("belt", "Fuel belt", state, detail);
    if (!leg) return stage("absent", "No fuel belt yet.");
    if (leg.status !== "commissioned") return stage("building", "The crew is laying the belt.");
    const count = this.legCharcoal();
    const carrying = `${count} charcoal on the belt or inserter`;
    const powered = this.legInsideSupply() && (this.power.reading?.legAllocatedW ?? 0) >= LEG_MIN_WATTS;
    const canPull = this.legCanPull();
    const generatorFull = (this.power.generator?.fuel ?? 0) >= GENERATOR_FUEL;
    if (leg.inserter.state === "unpowered" || (!powered && (count > 0 || canPull))) {
      return stage("unpowered", `${carrying}, power under ${LEG_MIN_WATTS} W.`);
    }
    if (leg.inserter.state === "blocked" || (count > 0 && generatorFull && leg.belt[leg.belt.length - 1])) {
      return stage("blocked", `${carrying}; the generator buffer is full.`);
    }
    if (count > 0 || leg.inserter.state === "picking") return stage("running", `${carrying}.`);
    if (canPull) return stage("running", "Reaching for the next charcoal.");
    const furnace = this.industry.furnace;
    const furnaceWants = this.logistics.splitter?.status === "commissioned" && furnace?.status === "commissioned"
      && furnace.fuel < FURNACE_FUEL;
    if (generatorFull && !furnaceWants) return stage("idle", "Both fuel buffers are full; nothing to carry.");
    return stage("waiting", "The pit has no spare charcoal to load.");
  }

  fuelSplitterStage() {
    const splitter = this.logistics.splitter;
    const stage = (state, detail) => fuelLineStage("splitter", "Splitter", state, detail);
    if (!splitter) return stage("absent", "No splitter yet.");
    if (splitter.status !== "commissioned") return stage("building", "The crew is fitting the diverter.");
    const furnace = this.industry.furnace;
    const total = `${splitter.diverted || 0} diverted so far`;
    if (furnace?.status !== "commissioned" || this.logistics.leg?.status !== "commissioned") return stage("idle", `${total}.`);
    const room = FURNACE_FUEL - furnace.fuel - this.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup");
    if (room <= 0) return stage("blocked", `The furnace buffer is full · ${total}.`);
    if (!this.logistics.leg.belt.some(Boolean)) return stage("waiting", `No charcoal on the belt to divert · ${total}.`);
    // advanceSplitter rounds divertWork after adding allocated / SPLITTER_WATTS, so an allocation
    // too small to change the rounded value never moves anything, even above the 0 W floor.
    const allocated = this.power.reading?.splitterAllocatedW ?? 0;
    const work = splitter.divertWork || 0;
    if (allocated < SPLITTER_MIN_WATTS || Math.round(work + allocated / SPLITTER_WATTS) <= work) {
      return stage("unpowered", `Charcoal waiting, but only ${allocated} W reaches the splitter · ${total}.`);
    }
    return stage("running", `Diverting charcoal to the furnace · ${total}.`);
  }

  fuelGeneratorStage() {
    const generator = this.power.generator;
    const stage = (state, detail) => fuelLineStage("generator", "Generator buffer", state, detail);
    if (!generator) return stage("absent", "No generator yet.");
    if (generator.status !== "commissioned") return stage("building", "The crew is building the generator.");
    const reading = this.power.reading;
    const fuel = `${generator.fuel}/${GENERATOR_FUEL} charcoal`;
    if (generator.fuel >= GENERATOR_FUEL) return stage("full", `${fuel}.`);
    if (reading?.connection === "fuel-starved") return stage("waiting", `${fuel}; the load is waiting for fuel.`);
    if (!generator.fuel) return stage("waiting", `${fuel}.`);
    return stage("room", `${fuel}.`);
  }

  fuelFurnaceStage() {
    const furnace = this.industry.furnace;
    const stage = (state, detail) => fuelLineStage("furnace", "Furnace buffer", state, detail);
    if (!furnace) return stage("absent", "No furnace yet.");
    if (furnace.status !== "commissioned") return stage("building", "The crew is building the furnace.");
    const fuel = `${furnace.fuel}/${FURNACE_FUEL} charcoal`;
    if (furnace.fuel >= FURNACE_FUEL) return stage("full", `${fuel}.`);
    if (!furnace.fuel) return stage("waiting", `${fuel}.`);
    return stage("room", `${fuel}.`);
  }
});

// Counts charcoal moved on the fuel line, bucketed by colony day. Call observe(colony) after
// every tick (ColonyFrameClock.onStep does this in the page). It only reads the colony.
//   pulled:    charcoal the inserter lifted off the pit onto the belt
//   generator: charcoal the belt delivered into the generator buffer
//   furnace:   charcoal the splitter diverted into the furnace buffer
// A gap in ticks (load, new colony, skipped observe) or a day-length change starts a fresh
// baseline without counting.
class FuelLineLedger {
  constructor() {
    this.reset();
  }

  reset() {
    this.colony = null;
    this.last = null;
    this.sinceTick = null;
    this.days = new Map();
    this.total = { pulled: 0, generator: 0, furnace: 0 };
  }

  static day(colony, tick = colony.tick) {
    return Math.floor(tick / 60 / colony.dayTicks()) + 1;
  }

  static sample(colony) {
    const leg = colony.logistics.leg;
    return {
      tick: colony.tick,
      cargo: leg?.status === "commissioned" && Boolean(leg.inserter.cargo),
      onLine: colony.legCharcoal(),
      diverted: colony.logistics.splitter?.diverted || 0,
      dayTicks: colony.dayTicks(),
    };
  }

  observe(colony) {
    const now = FuelLineLedger.sample(colony);
    const last = this.last;
    // A changed day length renumbers every day, so old buckets would land on the wrong day.
    if (this.colony !== colony || !last || now.tick !== last.tick + 1 || now.dayTicks !== last.dayTicks) {
      if (this.colony !== colony || !last || now.tick < last.tick || now.dayTicks !== last.dayTicks) {
        this.days.clear();
        this.total = { pulled: 0, generator: 0, furnace: 0 };
      }
      this.colony = colony;
      this.last = now;
      this.sinceTick = now.tick;
      return;
    }
    const pulled = !last.cargo && now.cargo ? 1 : 0;
    const furnace = Math.max(0, now.diverted - last.diverted);
    const generator = Math.max(0, last.onLine + pulled - furnace - now.onLine);
    this.last = now;
    if (!pulled && !furnace && !generator) return;
    const day = FuelLineLedger.day(colony);
    const bucket = this.days.get(day) ?? { day, pulled: 0, generator: 0, furnace: 0 };
    bucket.pulled += pulled;
    bucket.generator += generator;
    bucket.furnace += furnace;
    this.total.pulled += pulled;
    this.total.generator += generator;
    this.total.furnace += furnace;
    this.days.set(day, bucket);
    for (const key of this.days.keys()) if (key < day - 2) this.days.delete(key);
  }

  report(colony = this.colony) {
    const empty = day => ({ day, pulled: 0, generator: 0, furnace: 0 });
    if (!colony || colony !== this.colony) {
      const day = colony ? FuelLineLedger.day(colony) : 1;
      return { today: empty(day), yesterday: null, sinceDay: null, total: { pulled: 0, generator: 0, furnace: 0 } };
    }
    const day = FuelLineLedger.day(colony);
    const sinceDay = this.sinceTick === null ? null : FuelLineLedger.day(colony, this.sinceTick);
    const counted = sinceDay !== null && sinceDay < day;
    return {
      today: { ...(this.days.get(day) ?? empty(day)) },
      yesterday: counted ? { ...(this.days.get(day - 1) ?? empty(day - 1)) } : null,
      sinceDay, total: { ...this.total },
    };
  }
}
