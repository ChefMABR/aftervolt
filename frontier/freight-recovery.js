"use strict";

// I2 Freight ticket 8: freight recovery (docs/context/freight.md).
// - Spirit can: a wagon stranded mid-route without spirit (a long detour round a closed tile) keeps its cargo; one hand
//   fills a can at the depot's spirit tank (enough for the rest of the trip and the reserve, CAN_MAX at most) and walks
//   it out (job stage `can`: `tile` is the depot until `filled`, then the wagon). Short of spirit in the tank, it waits.
// - Closed road: the wagon finds another road from where it stands (wagon.js), or waits while the road crew lays the
//   haul road round the closure (wagon.js haulRoad grows from the road the depot still reaches).
// - A worked-out second camp moves: once nothing is left in reach of it, its depot is empty and nobody is on its work,
//   the crew marks the next best cluster and pays and builds it again (`outpost.moves` counts the camps left behind).
const CAN_MAX = 4;
const CAN_WORK = 30;

frontierMixin(FrontierColony, class {
  wagonStranded() { return ["out", "back"].includes(this.wagon?.leg) && this.wagon.wait === "spirit"; }

  // Spirit to finish the trip from where it stands, plus the reserve, less what is on board.
  canSpirit() {
    const wagon = this.wagon;
    const left = wagon.path.length - 1 - Math.floor(wagon.progress) + (wagon.leg === "out" ? wagon.path.length - 1 : 0);
    return Math.min(CAN_MAX, Math.max(1, Math.ceil((left + WAGON_RESERVE_TILES - this.wagonTilesLeft()) / WAGON_TILES_PER_SPIRIT)));
  }

  chooseSpiritCan(worker) {
    if (!this.wagonStranded() || this.workers.some(({ job }) => job?.stage === "can")) return false;
    const count = this.canSpirit();
    if (this.fluidHeld("Spirit") < count || this.route(worker.tile, this.motorDepot.entrance) === null
      || this.route(this.motorDepot.entrance, this.wagonTile()) === null) return false;
    worker.job = { stage: "can", purpose: "spirit-can", tile: [...this.motorDepot.entrance], count, filled: false, work: 0 };
    return true;
  }

  // Called from motorWork (spirit.js), which counts the work.
  canWork(worker) {
    const job = worker.job;
    if (job.work < this.workTicks(CAN_WORK)) return;
    if (!job.filled) {
      // The wagon may have been reached by another can, or the tank dipped meanwhile.
      if (!this.wagonStranded() || !this.fluidUse("Spirit", job.count, "wagon")) { worker.job = null; return; }
      Object.assign(job, { filled: true, tile: [...this.wagonTile()], work: 0 });
      return;
    }
    this.wagon.fuelled += job.count;
    this.wagon.wait = null;
    worker.job = null;
    this.note("wagon-refuelled", worker, { count: job.count });
    this.say(worker.name, "Spirit for the wagon. It can drive on.");
  }

  canLabel(job) { return job.filled ? "Walking a can of spirit out to the wagon" : "Filling a can of spirit at the depot"; }

  // A worked-out second camp moves to the next best cluster (called from advanceWagon's step, every quarter day).
  moveOutpost() {
    const outpost = this.outpost;
    const quarter = Math.max(1, Math.round(this.dayTicks() * 60 / 4));
    if (!this.outpostLive() || this.tick % quarter !== 0 || this.outpostNodes(outpost.entrance).length || this.depotTotal()
      || this.workers.some(({ job }) => job?.purpose === "outpost" || job?.purpose === "outpost-haul")
      || ["out", "loading"].includes(this.wagon?.leg) || ["out", "loading"].includes(this.canal?.barge?.leg)
      // A canal being paid or dug for this camp is finished first (it could not reach a new one).
      || this.canal && this.canal.status !== "built" && frontierSameTile(this.canal.outpost, outpost.tile)) return;
    const site = this.outpostSite();
    if (!site) return;
    this.outpost = { tile: [...site.tile], entrance: [...site.entrance], orientation: site.orientation, status: "paying", boards: 0, stone: 0,
      depot: Object.fromEntries(OUTPOST_ITEMS.map(item => [item, 0])), hands: [], moves: outpost.moves + 1 };
    this.cache.clear();
    this.navigationRevision++;
    this.note("outpost-moved", null, { tile: [...site.tile] });
    this.say("Camp", "The second camp's deposits are worked out. The crew marks a new one by the next far cluster.");
  }
});

// Load check for a spirit can (saveJobOther): a wagon out on the road (it may wait on a closed road meanwhile; the can
// finishes or is dropped at its next step), the depot until filled, then the wagon.
function validCanJob(run, saved, ctx) {
  const { between, pair, whole } = ctx;
  const { job } = saved;
  return Object.keys(job).join() === "stage,purpose,tile,count,filled,work" && job.purpose === "spirit-can" && ["out", "back"].includes(run.wagon?.leg)
    && whole(job.count) && job.count >= 1 && job.count <= CAN_MAX && typeof job.filled === "boolean" && pair(job.tile)
    && frontierSameTile(job.tile, job.filled ? run.wagonTile() : run.motorDepot.entrance)
    && between(job.work, 0, run.workTicks(CAN_WORK)) && job.work < run.workTicks(CAN_WORK);
}

// Spirit in filled cans, for the wagon block's spirit check (read from the saved crew).
function savedCanSpirit(save) {
  return (save.workers ?? []).reduce((sum, worker) => sum + (worker?.job?.stage === "can" && worker.job.filled === true && Number.isSafeInteger(worker.job.count) ? worker.job.count : 0), 0);
}
