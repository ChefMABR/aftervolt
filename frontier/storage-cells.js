"use strict";

// I1 Process ticket 9 `storage-cells` (with `process: true`; plan in docs/context/process.md). Once Storage cells is
// known:
// - The cell bench: once the leach stands, the crew builds it beside the generator (door within BANK_REACH of its door).
//   A batch takes CELL_ALLOY alloy (hauled from storage like any input) and CELL_LYE lye from the leach's vat (taken as
//   the batch goes on) and makes one cell, hauled to storage. BANK_CELLS cells are made in all (more for the relay, `cellsTotal`); the furnace's alloy
//   target covers the plates not yet in hand (`cellAlloyShort`), and the glassworks' the bank's glass (`bankGlass`).
// - The battery bank: built beside the generator once the bench stands, from BANK_CELLS cells, glass and stone. It stores
//   spare watts (`colony.cellBank.charge`, at most BANK_WT watt-ticks): while the generator holds BANK_CHARGE_FUEL
//   charcoal and the load leaves room it charges at BANK_CHARGE_WATTS; when the load outruns the generator (a brownout
//   or no fuel) it gives up to BANK_WATTS, so the workshop and pump keep running. A full bank asks nothing of the
//   generator, which then burns only for the load. The load's priority is unchanged (power.js `describePower`).
// State `colony.cellBank`, saved as `save.cellBank` only with process on: `charge` (watt-ticks held), with `charged`
// and `drawn` (the totals in and out, so charge is their difference).
const frontierCellBank = () => ({ charge: 0, charged: 0, drawn: 0 });

frontierMixin(FrontierColony, class {
  cellsOn() { return this.processOn() && this.researchOn() && this.available("cell-bench"); }

  generatorLive() { return this.power.generator?.status === "commissioned"; }

  cellBenchLive() { return this.industry.cell?.status === "commissioned"; }

  bankLive() { return this.industry.bank?.status === "commissioned"; }

  cellBenchWanted() { return !this.industry.cell && this.cellsOn() && this.leachLive() && this.generatorLive(); }

  bankWanted() { return !this.industry.bank && this.cellsOn() && this.cellBenchLive() && this.generatorLive() && this.available("battery-bank"); }

  // 2 x 2 land beside the generator (door within BANK_REACH of its door). I1 gate: when the ash pan and the bench have
  // taken that ground (v8 4242's bank never found a site), within twice that.
  cellSite(kind) {
    const generator = this.power.generator;
    for (const reach of [BANK_REACH, 2 * BANK_REACH]) {
      const candidates = this.processCandidates(generator.tile, reach, () => true);
      const site = candidates.length ? this.chooseFootprint(kind, [generator.entrance], candidates) : null;
      if (site && this.kingDistance(site.entrance, generator.entrance) <= reach) return site;
    }
    return null;
  }

  cellBenchReason() { return "Storage cells is known and the leach fills its vat. A bench steeps alloy plates in lye into cells for a battery bank."; }

  bankReason() { return "The cell bench stands. A battery bank beside the generator stores spare watts for a brownout."; }

  cellRunning() { return this.industryOperator("cell")?.job.started === true; }

  // Cells ever made: the bank's, and the relay's cell rack's once it is marked (frontier/relay-grid.js).
  cellsTotal() { return BANK_CELLS + this.relayCells(); }

  // Cells are still owed: the bench stands and has not made them all.
  cellsOwed() {
    const cell = this.industry.cell;
    return cell ? Math.max(0, this.cellsTotal() - cell.batches - Number(this.cellRunning())) : 0;
  }

  // Plates the bench still needs that no alloy in hand covers (stored, carried, in the furnace's bin or loaded on the bench).
  cellAlloyShort() {
    const cell = this.industry.cell;
    if (!this.processOn() || !cell) return 0;
    const owed = this.cellsOwed() * CELL_ALLOY - cell.input;
    return Math.max(0, owed - this.stored("Alloy") - this.carriedItem("Alloy") - (this.industry.furnace?.output ?? 0));
  }

  // Glass the bank's bill takes, once it is proposed (the glassworks' target counts it, glass.js).
  bankGlass() { return this.processOn() && this.industry.bank ? BATTERY_BANK_COST.Glass : 0; }

  cellBatchTarget() {
    const cell = this.industry.cell;
    if (!cell) return 0;
    return this.cellCarries() ? this.cellsTotal() : cell.batches + Number(this.cellRunning());
  }

  // The bench can run: it stands, is not down and the vat holds the lye for a batch.
  cellCarries() { return this.cellsOn() && this.cellBenchLive() && !this.stationDown("cell") && this.fluidHeld("Lye") >= CELL_LYE; }

  cellReady() { return this.cellCarries() && !this.cellRunning(); }

  // The batch goes on (crew.js): the lye is taken from the vat, or the job is dropped before any alloy is spent.
  startCell() { return this.cellReady() && this.fluidUse("Lye", CELL_LYE, "cell"); }

  // What the bank can give a shortfall this tick, in watts (describePower).
  bankGiveW(deficitW) {
    return this.bankLive() ? Math.min(Math.max(0, deficitW), BANK_WATTS, this.cellBank.charge) : 0;
  }

  // What the bank asks of spare watts this tick: only while it has room and the generator holds fuel to spare.
  bankChargeW(fuel) {
    return this.bankLive() && this.cellBank.charge < BANK_WT && fuel >= BANK_CHARGE_FUEL ? Math.min(BANK_CHARGE_WATTS, BANK_WT - this.cellBank.charge) : 0;
  }

  // describePower, once it has settled: `drawnW` watts came out of the bank and `chargedW` went in.
  settleBank(drawnW, chargedW) {
    this.cellBank.charge += chargedW - drawnW;
    this.cellBank.charged += chargedW;
    this.cellBank.drawn += drawnW;
  }

  bankPercent() { return Math.floor(this.cellBank.charge * 100 / BANK_WT); }

  cellBenchStatus() {
    const cell = this.industry.cell;
    const made = `Cells ${cell.batches} of ${this.cellsTotal()} made.`;
    if (this.cellRunning()) return `${made} Steeping a plate in lye.`;
    if (cell.batches >= this.cellsTotal()) return `${made} All are made.`;
    if (cell.output + 1 > industryOutputCap("cell")) return `${made} Waiting for a hauler.`;
    if (this.fluidHeld("Lye") < CELL_LYE) return `${made} Waiting for lye from the leach.`;
    if (cell.input < CELL_ALLOY) return `${made} Waiting for alloy.`;
    return `${made} Waiting for an available operator.`;
  }

  bankStatus() {
    const reading = this.power.reading;
    const state = reading?.bankW ? `giving ${reading.bankW} W` : reading?.chargeW ? `charging at ${reading.chargeW} W` : this.cellBank.charge >= BANK_WT ? "full" : "resting";
    return `Charge ${this.bankPercent()}% (${state}).`;
  }

  cellsWaiting(kind) {
    if (!this.processOn()) return "Process is off in this run.";
    if (!this.cellsOn()) return "Needs Storage cells.";
    return kind === "cell" ? "Waiting for the leach and the generator, then a site beside it." : "Waiting for the cell bench, then a site beside the generator.";
  }

  // Save check, after the wash house: the bench and bank stand only once Storage cells is known (and the bank after the
  // bench); every cell made is on the bench, in a stockpile, a cart or the bank's bill; the vat's lye matches the batches;
  // the bank's charge is what went in less what came out and fits the bank.
  loadCells(ctx) {
    const { harvested, record, save, valid, whole } = ctx;
    if (!this.processOn()) {
      valid(save.cellBank === undefined, "cell bank record");
      return;
    }
    // A save from before ticket 9 has no record.
    const saved = save.cellBank ?? frontierCellBank();
    valid(record(saved) && Object.keys(saved).join() === "charge,charged,drawn" && whole(saved.charge) && whole(saved.charged) && whole(saved.drawn)
      && saved.charged - saved.drawn === saved.charge && saved.charge <= BANK_WT && (this.bankLive() || !saved.charged), "cell bank record");
    this.cellBank = { charge: saved.charge, charged: saved.charged, drawn: saved.drawn };
    const { cell, bank } = this.industry;
    const known = Boolean(save.research?.known?.includes?.("storage-cells"));
    valid((!cell && !bank || known && this.industry.leach) && (!bank || cell?.status === "commissioned"), "cell sites");
    const started = (cell?.batches ?? 0) + Number(this.cellRunning());
    valid(!harvested.Cells && (cell?.batches ?? 0) === (cell?.output ?? 0) + this.stored("Cells") + this.carriedItem("Cells") + (bank?.staged.Cells ?? 0) + (this.industry.rack?.staged.Cells ?? 0)
      && started <= this.cellsTotal() && (this.fluids.used.cell ?? 0) === started * CELL_LYE, "cell accounting");
  }
});

// Save check (saveIndustry): the cell bench and the battery bank stand only in a process research run that knows Storage cells.
function validCellSite(run, site, save) {
  return run.processOn() && run.researchOn() && Boolean(save.research?.known?.includes?.("storage-cells")) && site.fuel === 0;
}

function saveCells(ctx) {
  ctx.run.loadCells(ctx);
}
