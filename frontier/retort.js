"use strict";

// I1 Process ticket 4 `retort` (with `process: true`; plan in docs/context/process.md). Once Wood distilling is known and
// the water pipe is laid, the crew builds a retort beside the charcoal pit, then a tar tank beside the retort. A spur of
// the water pipe reaches the retort (water-works.js counts it as a water user). A retort batch takes RETORT_WOOD wood
// and RETORT_WATER water and gives RETORT_CHARCOAL charcoal into the pit's bin (every charcoal haul already starts there)
// and RETORT_TAR tar into the tar tank (the pit makes 2 from 3 wood: the retort stretches wood on wood-limited maps).
// While the retort can run (tar tank has room, water in the tank, pipe in reach) it carries the pit's work: the pit's
// batch target drops by what the retort made, and the pit takes no batch of its own. A full tar tank stops the retort
// and the pit burns again (ticket 5, frontier/tar-goods.js, dips the tar into felt and wire and asks about a full tank).
// The retort holds no output of its own: the charcoal is in the pit's bin, the tar in `colony.fluids` (frontier/fluids.js).
// The retort's batch and the pit's never run together, so the bin (INDUSTRY_OUTPUT) always has room for the one running.
// I1 gate: how far the tar tank may stand from the retort when no ground touches it.
const TAR_DRAIN = 3;

frontierMixin(FrontierColony, class {
  retortOn() { return this.processOn() && this.researchOn() && this.available("retort"); }

  retortLive() { return this.industry.retort?.status === "commissioned"; }

  tarTankLive() { return this.industry.tar?.status === "commissioned"; }

  // The retort once the water pipe is laid and the pit stands; the tar tank once the retort stands.
  retortWanted() { return !this.industry.retort && this.retortOn() && this.pipeLaid() && this.industry.charcoal?.status === "commissioned"; }

  tarTankWanted() { return !this.industry.tar && this.retortLive() && this.available("tar-tank"); }

  // I1 ticket 11 `process-gate`: the fuel belt's tiles, or those a belt not yet laid would take (belts.js chooseFuelLeg),
  // count as blocked for process sites, so a retort or ash pan raised first leaves the belt its site (it was skipped for
  // good otherwise) and none stands on a belt.
  processBlocked() {
    const blocked = this.blockedTiles();
    const plan = this.logistics.leg ?? (this.logistics.skipped || !this.available("fuel-belt") ? null : this.chooseFuelLeg());
    if (!plan) return blocked;
    const reserved = new Set(blocked);
    for (const tile of [plan.tile, ...plan.tiles]) reserved.add(frontierKey(tile));
    return reserved;
  }

  // 2 x 2 land near camp beside the pit (door within RETORT_REACH of the pit's) that a spur of the pipe can reach.
  retortSite() {
    const pit = this.industry.charcoal;
    const pipes = this.fluids.pipes.map(pipe => pipe.tile);
    const blocked = this.processBlocked();
    const candidates = [];
    for (let y = pit.tile[1] - RETORT_REACH; y <= pit.tile[1] + RETORT_REACH; y++) {
      for (let x = pit.tile[0] - RETORT_REACH; x <= pit.tile[0] + RETORT_REACH; x++) {
        const footprint = frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0);
        if (footprint.every(point => this.walkable(point, undefined, blocked))
          && pipes.some(tile => this.kingDistance(tile, [x, y]) <= SPUR_RUN)) candidates.push([x, y]);
      }
    }
    const site = candidates.length ? this.chooseFootprint("retort", [pit.entrance, this.industry.tank.entrance], candidates) : null;
    return site && this.kingDistance(site.entrance, pit.entrance) <= RETORT_REACH ? site : null;
  }

  // 2 x 2 land touching the retort, so it drains straight in. I1 gate: where deposits and doors crowd the retort (v8 197
  // never found one), within TAR_DRAIN tiles of it, down a short clay trough.
  tarTankSite() {
    const retort = this.industry.retort;
    const tiles = this.siteTiles(retort);
    const blocked = this.processBlocked();
    for (const gap of [1, TAR_DRAIN]) {
      const candidates = [];
      for (let y = retort.tile[1] - 2 - gap; y <= retort.tile[1] + 2 + gap; y++) {
        for (let x = retort.tile[0] - 2 - gap; x <= retort.tile[0] + 2 + gap; x++) {
          const footprint = frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0);
          if (footprint.every(point => this.walkable(point, undefined, blocked))
            && footprint.some(point => tiles.some(tile => this.kingDistance(tile, point) <= gap))) candidates.push([x, y]);
        }
      }
      const site = candidates.length ? this.chooseFootprint("tar", [retort.entrance], candidates) : null;
      if (site) return site;
    }
    return null;
  }

  retortReason() { return "Wood distilling is known. A retort beside the pit gets 3 charcoal from 4 wood, with tar on the side."; }

  tarTankReason() { return "The retort stands. A tar tank beside it holds the tar it drains."; }

  retortRunning() { return this.industryOperator("retort")?.job.started === true; }

  // The tar tank has room for the next batch, water waits in the tank and the pipe reaches the retort.
  retortCarries() {
    return this.processOn() && this.retortLive() && this.tarTankLive() && !this.stationDown("retort")
      && this.fluidHeld("Tar") + Number(this.retortRunning()) * RETORT_TAR < TAR_CAPACITY
      && (this.retortRunning() || this.fluidHeld("Water") >= RETORT_WATER) && this.waterReach(this.industry.retort);
  }

  // Pit batches the retort's charcoal stands in for (2 charcoal each), counting a running batch.
  retortCover() {
    const made = ((this.industry.retort?.batches ?? 0) + Number(this.retortRunning())) * RETORT_CHARCOAL;
    return Math.floor(made / industryBatchOut("charcoal"));
  }

  // While it carries, the retort works off what the pit still owes, in retort batches.
  retortBatchTarget() {
    const retort = this.industry.retort;
    if (!retort) return 0;
    const done = retort.batches + Number(this.retortRunning());
    const pit = this.industry.charcoal;
    if (!this.retortCarries() || !pit) return done;
    const pitRunning = Number(this.industryOperator("charcoal")?.job.started === true || Boolean(pit.autoFed));
    const owed = this.industryBatchTarget("charcoal") - pit.batches - pitRunning;
    return done + Math.max(0, Math.ceil(owed * industryBatchOut("charcoal") / RETORT_CHARCOAL));
  }

  // A pit batch (by hand or on its own) waits while the retort runs, or carries with room in the bin for its charcoal
  // (charcoal kept in the bin as a reserve must not stop both).
  pitHeld() {
    return this.processOn() && (this.retortRunning() || this.retortCarries() && this.industry.charcoal.output + RETORT_CHARCOAL <= INDUSTRY_OUTPUT);
  }

  // The retort may start: it carries, no pit batch runs or has an operator on the way (that job starts without asking),
  // and the pit's bin has room for its charcoal.
  retortReady() {
    const pit = this.industry.charcoal;
    return this.retortCarries() && !this.retortRunning() && pit?.status === "commissioned" && !pit.autoFed
      && !this.industryOperator("charcoal") && pit.output + RETORT_CHARCOAL <= INDUSTRY_OUTPUT;
  }

  // The batch goes on (crew.js): the water is taken, or the job is dropped before any wood is spent.
  startRetort() {
    if (!this.retortReady() || !this.fluidUse("Water", RETORT_WATER, "retort")) return false;
    // Ticket 10: a charcoal in the fire box from the belt manifold burns and makes the batch short.
    this.lightRetort();
    return true;
  }

  // The batch comes off (crew.js): charcoal into the pit's bin, tar into the tank.
  pourRetort(worker) {
    this.douseRetort();
    this.industry.charcoal.output += RETORT_CHARCOAL;
    this.fluidMake("Tar", RETORT_TAR);
    if (this.fluidHeld("Tar") < TAR_CAPACITY) return;
    this.note("tar-full", worker, { tar: this.fluidHeld("Tar") });
    this.say(worker?.name ?? "Camp", this.tarFullLine());
  }

  retortStatus() {
    const pit = this.industry.charcoal;
    if (!this.tarTankLive()) return "Waiting for a tar tank.";
    if (this.fluidHeld("Tar") >= TAR_CAPACITY) return "The tar tank is full. Stopped; the pit burns instead.";
    if (!this.waterReach(this.industry.retort)) return "Waiting for a spur of the water pipe.";
    if (!this.retortRunning() && this.fluidHeld("Water") < RETORT_WATER) return "Waiting for water in the tank. The pit burns meanwhile.";
    if (this.retortRunning()) return `Distilling: ${RETORT_CHARCOAL} charcoal and ${RETORT_TAR} tar from ${RETORT_WOOD} wood.${this.manifoldStatus()}`;
    if (pit && pit.output + RETORT_CHARCOAL > INDUSTRY_OUTPUT) return "No room in the pit's bin yet. The pit burns meanwhile.";
    if (this.industry.retort.batches >= this.retortBatchTarget()) return "Enough charcoal for now.";
    return this.industry.retort.input < RETORT_WOOD ? "Waiting for wood." : "Waiting for an available operator.";
  }

  retortWaiting(kind) {
    if (!this.processOn()) return "Process is off in this run.";
    if (!this.retortOn()) return "Needs Wood distilling.";
    return kind === "retort" ? "Waiting for the water pipe, then a site beside the charcoal pit." : "Waiting for the retort, then a site beside it.";
  }
});

// Save checks (saveIndustry): the retort and the tar tank stand only in a process research run that knows Wood
// distilling, the tar tank only beside a commissioned retort. The retort holds wood but no output or fuel; the tar tank
// dips (frontier/tar-goods.js) only once Tar works is known.
function validRetortSite(run, site, save) {
  const known = tech => run.processOn() && run.researchOn() && Boolean(save.research?.known?.includes?.(tech));
  if (!known("wood-distilling") || site.fuel !== 0) return false;
  if (site.kind === "retort") return site.output === 0;
  return save.industry?.retort?.status === "commissioned" && run.validTarDip(site)
    && (known("tar-works") || site.input === 0 && site.output === 0 && site.batches === 0);
}

// After saveFluids: each retort batch took its water as it went on and made its tar as it came off; the tank holds at
// most TAR_CAPACITY, and tar only once the tar tank stands.
function saveRetort(ctx) {
  const { run, valid } = ctx;
  if (!run.processOn()) return;
  const retort = run.industry.retort;
  const batches = retort?.batches ?? 0;
  valid((run.fluids.used.retort ?? 0) === (batches + Number(run.retortRunning())) * RETORT_WATER
    && (run.fluids.made.Tar ?? 0) === batches * RETORT_TAR && run.fluidHeld("Tar") <= TAR_CAPACITY
    && (!run.fluidHeld("Tar") || run.industry.tar !== null) && !(run.retortRunning() && run.industryOperator("charcoal")?.job.started === true)
    && !(run.retortRunning() && run.industry.charcoal?.autoFed), "retort");
}
