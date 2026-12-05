"use strict";

// Resource pressure ledger (pitch step 2, ticket 1). Read-only: nothing here changes ticks,
// state or saves. For wood, ore and power it reports what the colony still owes to its
// known targets, what covers it right now, and what is left in reach.
//   none      nothing is owed
//   covered   stock and carried cargo cover what is owed
//   gathering what is owed is more than stock, but reachable deposits can cover it
//   dry       stock plus reachable deposits cannot cover what is owed
//   no-load   (power) the generator has nothing drawing on it
//   short     (power) less than one sim day of runway at the current load
//   absent    (power) no commissioned generator
const PRESSURE_STATES = Object.freeze({
  none: "nothing owed", covered: "covered", gathering: "needs gathering", dry: "runs dry",
  "no-load": "no load", short: "under a day", absent: "no generator",
});

function pressureRow(id, label, state, fields, detail) {
  return { id, label, state, stateLabel: PRESSURE_STATES[state], ...fields, detail };
}

frontierMixin(FrontierColony, class {
  pressureLedger() {
    return [this.woodPressure(), this.orePressure(), this.powerPressure()];
  }

  // A batch that is running has already taken its input, but is not counted in batches until
  // it finishes: a started operator job, or the automated pit's loaded batch.
  pressureRunning(kind) {
    const site = this.industry[kind];
    return Number(this.industryOperator(kind)?.job.started === true || kind === "charcoal" && Boolean(site?.autoFed));
  }

  // M6.5 Relay ticket 10: on open maps (v5 on, no closed tiles) a deposit counts once the camp reaches it (a cached
  // route); counting every deposit kept v8 197's ore goal "gathering" from a patch its buildings had walled off.
  pressureReachable(tile) {
    if (!tile) return false;
    if (this.configuration.generatorVersion >= 5 && !this.closedTiles.size) return this.route(this.map.camp, tile) !== null;
    return this.workers.some(worker => this.route(worker.nextTile || worker.tile, tile) !== null);
  }

  pressureDeposits(item) {
    return this.nodes.reduce((sum, node) => sum + (node.item === item && node.remaining > 0
      && this.pressureReachable(node.tile) ? node.remaining : 0), 0);
  }

  pressureOnHand(item) {
    return this.freeStock(item) + this.workers.reduce((sum, worker) => sum + worker.cargo[item], 0);
  }

  pressureStock(id, label, item, owed) {
    const demand = owed.reduce((sum, entry) => sum + entry.count, 0);
    const onHand = this.pressureOnHand(item);
    const inReach = this.pressureDeposits(item);
    const state = demand <= 0 ? "none" : onHand >= demand ? "covered" : onHand + inReach >= demand ? "gathering" : "dry";
    const owedText = owed.filter(entry => entry.count > 0).map(entry => `${entry.count} for ${entry.use}`).join(", ");
    const unit = item.toLowerCase();
    const detail = demand <= 0 ? `No ${unit} owed · ${onHand} on hand, ${inReach} in reach.`
      : `${demand} ${unit} owed (${owedText}) · ${onHand} on hand, ${inReach} in reach.`;
    return pressureRow(id, label, state, { demand, onHand, inReach, owed }, detail);
  }

  woodPressure() {
    const owed = [];
    const bench = this.bench;
    if (bench?.status === "commissioned") {
      // A started craft has already taken its wood out of the input buffer.
      const craft = this.benchOperator()?.job;
      const running = Number(craft?.stage === "craft" && craft.started === true);
      const batches = Math.max(0, this.boardBatchTarget() - bench.batches - running);
      owed.push({ use: "boards", count: Math.max(0, batches * WOOD_PER_BATCH - bench.input) });
    }
    const pit = this.industry.charcoal;
    if (pit?.status === "commissioned") {
      const batches = Math.max(0, this.industryBatchTarget("charcoal") - pit.batches - this.pressureRunning("charcoal"));
      owed.push({ use: "charcoal", count: Math.max(0, batches * 3 - pit.input) });
    }
    if (this.farm?.status === "supplying") {
      owed.push({ use: "the farm plot", count: Math.max(0, FARM_COST.Wood - this.farm.staged.Wood) });
    }
    return this.pressureStock("wood", "Wood", "Wood", owed);
  }

  orePressure() {
    const owed = [];
    const furnace = this.industry.furnace;
    if (furnace?.status === "commissioned") {
      const batches = Math.max(0, this.industryBatchTarget("furnace") - furnace.batches - this.pressureRunning("furnace"));
      owed.push({ use: "alloy", count: Math.max(0, batches * 3 - furnace.input) });
    }
    return this.pressureStock("ore", "Ore", "Ore", owed);
  }

  powerPressure() {
    const generator = this.power.generator;
    const daySeconds = this.dayTicks();
    if (generator?.status !== "commissioned") {
      return pressureRow("power", "Power", "absent", { loadW: 0, joules: 0, spareCharcoal: 0, coverDays: null },
        "No commissioned generator.");
    }
    const reading = this.power.reading ?? this.previewPower();
    const loadW = reading.demandW;
    const pit = this.industry.charcoal;
    // Charcoal already made but not yet in the generator: in the pit's output and on the belt.
    const spareCharcoal = (pit?.status === "commissioned" ? pit.output : 0) + this.legCharcoal();
    const joules = reading.joules + spareCharcoal * CHARCOAL_USABLE_JOULES;
    const fields = { loadW, joules, spareCharcoal, coverDays: null };
    const fuel = `${generator.fuel}/${GENERATOR_FUEL} charcoal in the generator, ${spareCharcoal} more made`;
    if (loadW <= 0) return pressureRow("power", "Power", "no-load", fields, `Nothing is drawing power · ${fuel}.`);
    const coverDays = joules / (loadW * daySeconds);
    fields.coverDays = coverDays;
    const text = `${loadW} W load, ${coverDays.toFixed(1)} days of fuel · ${fuel}.`;
    return pressureRow("power", "Power", coverDays < 1 ? "short" : "covered", fields, text);
  }
});
