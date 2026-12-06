"use strict";

// I2 Freight ticket 6: spirit and the motor depot (docs/context/freight.md). With Motor works known (freight, research):
// - Site: every quarter day until it is marked, the crew marks a 2 x 2 motor depot near the camp stockpile. The depot
//   holds the still and the spirit tank, and the motor wagon (ticket 7) parks there.
// - Bill: DEPOT_BILL (Boards, Stone, Fittings), set aside a piece at a time (one of each left in the store), then one
//   hand builds it (job stage `depot`).
// - Still: once it stands, one hand at a time distils SPIRIT_TAR tar from the tar tank into 1 spirit (stage `distil`),
//   while the tank keeps SPIRIT_TAR_LEFT for felt and wire and the spirit tank has room (SPIRIT_CAPACITY). I2 Freight
//   ticket 11: with the tar short and the spirit tank under half, the still runs on SPIRIT_WOOD wood from the store
//   instead (`wood` counts those runs; v8 197's retort stops while the pit's bin keeps charcoal, so tar can stop for days).
// Spirit is a fluid (fluids.held/made; its uses SPIRIT_USES). State `colony.motorDepot`, null until marked, saved as
// `save.motorDepot` only with freight on.
const DEPOT_BILL = Object.freeze({ Boards: 6, Stone: 4, Fittings: 2 });
const DEPOT_WORK = 240;
const SPIRIT_TAR = 2;
const SPIRIT_TAR_LEFT = 2;
const SPIRIT_WORK = 90;
const SPIRIT_CAPACITY = 16;
const SPIRIT_WOOD = 4;
const SPIRIT_USES = Object.freeze(["wagon"]);
const DEPOT_PAID = Object.freeze({ Boards: "boards", Stone: "stone", Fittings: "fittings" });

frontierMixin(FrontierColony, class {
  motorOn() { return this.freightOn() && this.researchOn() && this.available("motor-depot"); }

  depotLive() { return this.motorDepot?.status === "built"; }

  // A site near the camp stockpile, nearest first.
  motorDepotSite() {
    const home = this.project?.entrance;
    if (!home) return null;
    const tiles = [];
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) if (Math.abs(dx) + Math.abs(dy) >= 3) tiles.push([home[0] + dx, home[1] + dy]);
    const near = tile => Math.abs(tile[0] - home[0]) + Math.abs(tile[1] - home[1]);
    tiles.sort((a, b) => near(a) - near(b) || a[1] - b[1] || a[0] - b[0]);
    return this.chooseFootprint("motor-depot", [], tiles.slice(0, 60));
  }

  advanceMotorDepot() {
    if (!this.motorOn()) return;
    const quarter = Math.max(1, Math.round(this.dayTicks() * 60 / 4));
    if (!this.motorDepot) {
      if (this.tick % quarter !== 0) return;
      const site = this.motorDepotSite();
      if (!site) return;
      this.motorDepot = { tile: [...site.tile], entrance: [...site.entrance], orientation: site.orientation, status: "paying", boards: 0, stone: 0, fittings: 0, batches: 0, wood: 0 };
      this.cache.clear();
      this.navigationRevision++;
      this.note("depot-proposed", null, { tile: [...site.tile] });
      this.say("Camp", "The crew marks out a motor depot by the stockpile: a still, a spirit tank and a shed for a wagon.");
      return;
    }
    const depot = this.motorDepot;
    if (depot.status !== "paying" || this.tick % 30 !== 0) return;
    for (const [item, key] of Object.entries(DEPOT_PAID)) {
      if (depot[key] < DEPOT_BILL[item] && this.freeStock(item) >= 2) { this.takeStored(item); depot[key]++; }
    }
    if (Object.entries(DEPOT_PAID).every(([item, key]) => depot[key] === DEPOT_BILL[item])) depot.status = "paid";
  }

  // The depot's boards, for the bench's cumulative board target, and the fittings it still lacks.
  depotBoardsNeeded() { return this.motorOn() ? DEPOT_BILL.Boards : 0; }

  depotFittingsOwed() { return this.motorOn() && (this.motorDepot?.status ?? "paying") === "paying" ? DEPOT_BILL.Fittings - (this.motorDepot?.fittings ?? 0) : 0; }

  spiritFromTar() { return this.fluidHeld("Tar") >= SPIRIT_TAR + SPIRIT_TAR_LEFT; }

  spiritFromWood() { return !this.spiritFromTar() && this.fluidHeld("Spirit") < SPIRIT_CAPACITY / 2 && this.freeStock("Wood") >= SPIRIT_WOOD + 1; }

  stillShortOfWood() { return this.depotLive() && !this.spiritFromTar() && this.fluidHeld("Spirit") < SPIRIT_CAPACITY / 2 && this.freeStock("Wood") < SPIRIT_WOOD + 1; }

  spiritReady() {
    return this.depotLive() && this.fluidHeld("Spirit") < SPIRIT_CAPACITY && (this.spiritFromTar() || this.spiritFromWood());
  }

  // Building the paid depot, then running its still: one hand at a time each.
  chooseMotorWork(worker) {
    const depot = this.motorDepot;
    if (!depot || this.workers.some(({ job }) => job?.stage === "depot" || job?.stage === "distil")) return false;
    const stage = depot.status === "paid" ? "depot" : this.spiritReady() ? "distil" : null;
    if (!stage || this.route(worker.tile, depot.entrance) === null) return false;
    worker.job = { stage, purpose: stage === "depot" ? "depot" : "spirit", tile: [...depot.entrance], work: 0 };
    return true;
  }

  motorWork(worker, effort) {
    const job = worker.job;
    job.work += effort;
    if (job.stage === "can") return this.canWork(worker);
    if (job.stage === "wagon") { if (job.work >= this.workTicks(WAGON_WORK)) this.finishWagon(worker); return; }
    if (job.work < this.workTicks(job.stage === "depot" ? DEPOT_WORK : SPIRIT_WORK)) return;
    worker.job = null;
    if (job.stage === "depot") {
      this.motorDepot.status = "built";
      this.note("depot-built", worker, {});
      this.say(worker.name, "The motor depot stands. The still can start.");
      return;
    }
    // The tank may have been dipped dry meanwhile: then the run ends with nothing.
    if (!this.spiritReady()) return;
    if (this.spiritFromTar()) this.fluidUse("Tar", SPIRIT_TAR, "spirit");
    else {
      for (let count = 0; count < SPIRIT_WOOD; count++) this.takeStored("Wood");
      this.motorDepot.wood++;
    }
    this.fluidMake("Spirit", 1);
    this.motorDepot.batches++;
  }

  motorLabel(job) { return job.stage === "depot" ? "Building the motor depot" : "Distilling spirit"; }
});

// Load section, early (footprints, jobs and accounting read it): the depot only with freight on, a site the map allows,
// the bill paid in order, and spirit made only by its still.
function saveMotorDepotBlock(ctx) {
  const { pair, record, run, save, valid, whole } = ctx;
  if (!run.freightOn() || save.motorDepot === undefined || save.motorDepot === null) {
    valid(save.motorDepot === undefined || run.freightOn() && save.motorDepot === null, "motor depot record");
    valid(!(save.fluids?.made?.Spirit > 0), "motor depot record");
    return;
  }
  const saved = save.motorDepot;
  const paid = record(saved) && Object.entries(DEPOT_PAID).every(([item, key]) => whole(saved[key]) && saved[key] <= DEPOT_BILL[item]);
  const full = paid && Object.entries(DEPOT_PAID).every(([item, key]) => saved[key] === DEPOT_BILL[item]);
  valid(record(saved) && ["tile,entrance,orientation,status,boards,stone,fittings,batches", "tile,entrance,orientation,status,boards,stone,fittings,batches,wood"].includes(Object.keys(saved).join()) && pair(saved.tile) && pair(saved.entrance)
    && [0, 1, 2, 3].includes(saved.orientation) && frontierSameTile(frontierEntrance(saved.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, saved.orientation), saved.entrance)
    && frontierFootprint(saved.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, saved.orientation).every(([x, y]) => x >= 0 && y >= 0 && x < run.map.width && y < run.map.height && run.surface(x, y) === "land")
    && ["paying", "paid", "built"].includes(saved.status) && paid && (saved.status === "paying" || full)
    && whole(saved.batches) && whole(saved.wood ?? 0) && saved.batches >= (saved.wood ?? 0) && (saved.status === "built" || saved.batches === 0)
    && (save.fluids?.made?.Spirit ?? 0) === saved.batches && (save.fluids?.used?.spirit ?? 0) === (saved.batches - (saved.wood ?? 0)) * SPIRIT_TAR, "motor depot record");
  run.motorDepot = { ...saved, tile: [...saved.tile], entrance: [...saved.entrance], wood: saved.wood ?? 0 };
}

// Load check for the depot's jobs (saveJobOther): building it, and a still run.
function validMotorJob(run, saved, ctx) {
  const { between, pair } = ctx;
  const { job } = saved;
  const depot = run.motorDepot;
  const work = run.workTicks(job.stage === "depot" ? DEPOT_WORK : SPIRIT_WORK);
  return Boolean(depot) && (job.stage === "depot" ? depot.status === "paid" && job.purpose === "depot" : depot.status === "built" && job.purpose === "spirit")
    && pair(job.tile) && frontierSameTile(job.tile, depot.entrance) && between(job.work, 0, work) && job.work < work && Object.keys(job).length === 4;
}
