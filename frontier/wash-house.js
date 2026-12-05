"use strict";

// I1 Process ticket 8 `wash-house` (with `process: true`; plan in docs/context/process.md). Once Wash house is known
// and the leach stands (lye to use) the crew builds a wash house near the water tank, where a spur of the pipe reaches
// it (water-works.js waterUsers).
// - Soap: its operator boils SOAP_OIL lamp oil (hauled from storage like any input) with SOAP_LYE lye from the leach's
//   vat (taken as the batch goes on; lye is never carried) into SOAP_BATCH soap, kept on its shelf (`site.output`, up to
//   WASH_SOAP). Soap is never hauled to storage: it is used where it is made. The press presses the oil it takes.
// - Washing: a worker who starts a rest break (their turn by the fire, or a Lift spirits break, frontier/morale.js)
//   washes first when a bar of soap and WASH_WATER water wait: the soap and water are used, morale lifts WASH_LIFT at
//   once, and for WASH_FRESH_DAYS the morale ledger counts "washed at the wash house" (MORALE_PULL.washed).
// - Evenings: after dark the idle crew meets by the wash house instead of the campfire (view only, campfire-art.js).
// State `colony.washHouse`, saved as `save.washHouse` only with process on: `washes` (washes taken) and `fresh` (name to
// the tick each person in the crew last washed).
const frontierWashHouse = () => ({ washes: 0, fresh: {} });

frontierMixin(FrontierColony, class {
  washOn() { return this.processOn() && this.researchOn() && this.available("wash-house"); }

  washLive() { return this.industry.wash?.status === "commissioned"; }

  washHouseWanted() { return !this.industry.wash && this.washOn() && this.leachLive() && this.pipeLaid(); }

  // 2 x 2 land near the water tank that a spur of the pipe can reach, nearest the campfire and the tank.
  washHouseSite() {
    const tank = this.industry.tank;
    const pipes = this.fluids.pipes.map(pipe => pipe.tile);
    const candidates = this.processCandidates(tank.tile, RETORT_REACH, tile => pipes.some(pipe => this.kingDistance(pipe, tile) <= SPUR_RUN));
    return candidates.length ? this.chooseFootprint("wash", [this.map.camp, tank.entrance], candidates) : null;
  }

  washHouseReason() { return "The leach fills its vat. A wash house boils lye and lamp oil into soap, so the crew can wash after a shift."; }

  soapRunning() { return this.industryOperator("wash")?.job.started === true; }

  // Soap can be boiled: the wash house stands and is not down, and the vat holds the lye for the next batch.
  // I1 gate: while the shelf holds soap, the lye the cell bench still owes the battery bank is left for it (on v8 4242
  // soap took every lye and the bank waited past day 40); an empty shelf comes first.
  soapCarries() {
    const kept = this.industry.wash?.output > 0 && this.cellBenchLive() ? this.cellsOwed() * CELL_LYE : 0;
    return this.washOn() && this.washLive() && !this.stationDown("wash") && this.fluidHeld("Lye") >= SOAP_LYE + kept;
  }

  // Batches done (and running), plus enough to fill the shelf while lye waits in the vat.
  soapBatchTarget() {
    const wash = this.industry.wash;
    if (!wash) return 0;
    const done = wash.batches + Number(this.soapRunning());
    if (!this.soapCarries()) return done;
    const room = WASH_SOAP - wash.output - Number(this.soapRunning()) * SOAP_BATCH;
    return done + Math.max(0, Math.ceil(room / SOAP_BATCH));
  }

  soapReady() { return this.soapCarries() && !this.soapRunning(); }

  // The batch goes on (crew.js): the lye is taken from the vat, or the job is dropped before any oil is spent.
  startSoap() { return this.soapReady() && this.fluidUse("Lye", SOAP_LYE, "soap"); }

  // Lamp oil the wash house has taken (loaded, boiling or boiled) and still wants, for the press's target (comforts.js).
  washOil() {
    const wash = this.industry.wash;
    if (!wash) return 0;
    const used = wash.input + (wash.batches + Number(this.soapRunning())) * SOAP_OIL;
    return used + Math.max(0, this.soapBatchTarget() - wash.batches - Number(this.soapRunning())) * SOAP_OIL;
  }

  // A worker starting a rest break (morale.js) washes first when soap and water wait and the way is open.
  washAfterShift(worker, record) {
    const wash = this.industry.wash;
    if (!this.washOn() || !this.washLive() || this.stationDown("wash") || wash.output < 1 || this.fluidHeld("Water") < WASH_WATER
      || !this.waterReach(wash) || this.route(worker.nextTile || worker.tile, wash.entrance) === null) return false;
    if (!this.fluidUse("Water", WASH_WATER, "wash")) return false;
    wash.output--;
    this.washHouse.washes++;
    this.washHouse.fresh[worker.name] = this.tick;
    record.score = Math.min(100, record.score + WASH_LIFT);
    if (this.washHouse.washes === 1) {
      this.note("first-wash", worker, {});
      this.say(worker.name, "Warm water and soap after a shift. I feel like a person again.");
    }
    return true;
  }

  // The morale ledger's line for someone who washed lately (stakes pulls it up while it holds).
  moraleWash(worker) {
    const at = this.washHouse.fresh[worker.name];
    if (at === undefined || this.tick - at >= WASH_FRESH_DAYS * this.dayTicks() * 60) return null;
    return { id: "wash", delta: 5, pull: MORALE_PULL.washed, text: "washed at the wash house" };
  }

  // A settler leaves (morale.js): their wash goes with them.
  washerLeaves(worker) { delete this.washHouse.fresh[worker.name]; }

  // After dark the crew meets at the wash house (campfire-art.js): its door, once it stands.
  eveningSpot() { return this.washLive() ? this.industry.wash.entrance : null; }

  washStatus() {
    const wash = this.industry.wash;
    const shelf = `Soap ${wash.output} of ${WASH_SOAP}; ${this.washHouse.washes} washes taken.`;
    if (!this.waterReach(wash)) return `${shelf} Waiting for a spur of the water pipe.`;
    if (this.soapRunning()) return `${shelf} Boiling ${SOAP_BATCH} soap from lamp oil and lye.`;
    if (wash.output + SOAP_BATCH > WASH_SOAP) return `${shelf} The shelf is full.`;
    if (this.fluidHeld("Lye") < SOAP_LYE) return `${shelf} Waiting for lye from the leach.`;
    if (wash.input < SOAP_OIL) return `${shelf} Waiting for lamp oil.`;
    return `${shelf} Waiting for an available operator.`;
  }

  washWaiting() {
    if (!this.processOn()) return "Process is off in this run.";
    if (!this.washOn()) return "Needs Wash house.";
    return "Waiting for the leach and the water pipe, then a site near the tank.";
  }

  // Save check, after leaching: washes name people in the crew; every soap boiled is on the shelf or used in a wash;
  // the vat's soap lye and the tank's wash water match the batches and washes.
  loadWashHouse(ctx) {
    const { harvested, record, save, tick, valid, whole } = ctx;
    if (!this.processOn()) {
      valid(save.washHouse === undefined, "wash house record");
      return;
    }
    // A save from before ticket 8 has no record.
    const saved = save.washHouse ?? frontierWashHouse();
    const names = new Set(this.workers.map(worker => worker.name));
    valid(record(saved) && Object.keys(saved).join() === "washes,fresh" && whole(saved.washes) && record(saved.fresh)
      && Object.entries(saved.fresh).every(([name, at]) => names.has(name) && whole(at) && at <= tick)
      && Object.keys(saved.fresh).length <= saved.washes, "wash house record");
    this.washHouse = { washes: saved.washes, fresh: { ...saved.fresh } };
    const wash = this.industry.wash;
    const started = (wash?.batches ?? 0) + Number(this.soapRunning());
    valid((!wash || Boolean(save.research?.known?.includes?.("wash-house")) && this.industry.leach) && (wash || !saved.washes), "wash house site");
    valid(!harvested.Soap && !this.stored("Soap") && !this.carriedItem("Soap")
      && (wash?.batches ?? 0) * SOAP_BATCH === (wash?.output ?? 0) + saved.washes
      && (this.fluids.used.soap ?? 0) === started * SOAP_LYE && (this.fluids.used.wash ?? 0) === saved.washes * WASH_WATER, "wash house accounting");
  }
});

// Save check (saveIndustry): the wash house stands only in a process research run that knows Wash house.
function validWashSite(run, site, save) {
  return run.processOn() && run.researchOn() && Boolean(save.research?.known?.includes?.("wash-house")) && site.fuel === 0;
}

function saveWashHouse(ctx) {
  ctx.run.loadWashHouse(ctx);
}
