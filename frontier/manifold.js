"use strict";

// I1 Process ticket 10 `fuel-manifold` (with `process: true`; plan in docs/context/process.md). Once the fuel belt, its
// splitter and the retort all stand, the crew fits a manifold: a second tap on the same belt, one tile before the
// furnace's, with a MANIFOLD_ARM_TICKS inserter that lays belt charcoal in the retort's fire box (RETORT_FIRE_CAP at most).
// Reading the belt from the pit, the charcoal meets the taps in a row and each takes only what it needs, nearest first:
//   - the retort's tap takes a charcoal only while the generator holds MANIFOLD_GENERATOR_FLOOR and the furnace its
//     reserve, so the generator and the furnace are never starved for the retort (they were fed first before the
//     manifold, and still are);
//   - a retort batch that starts with a charcoal in the fire box burns it and runs RETORT_FIRED_WORK ticks, not 240;
//   - the arm shares the belt's 20 W (no extra draw) and moves only while the belt does.
// State `colony.manifold`, saved as `save.manifold` only with process on: `status` ("none", "building" or "commissioned"),
// `work` (build ticks), `tileIndex` (the tap's belt tile), `fire` (charcoal in the box), `burning` (the batch running is
// fired), `burned` and `fed` (totals: fed = burned + fire), `armWork` (ticks the arm has swung).
const frontierManifold = () => ({ status: "none", work: 0, commissionedTick: null, tileIndex: null, fire: 0, burning: false, burned: 0, fed: 0, armWork: 0 });

frontierMixin(FrontierColony, class {
  manifoldOn() { return this.processOn() && this.researchOn() && this.available("fuel-belt"); }

  manifoldLive() { return this.manifold.status === "commissioned"; }

  manifoldWanted() {
    return this.manifold.status === "none" && this.manifoldOn() && this.retortLive() && this.logistics.leg?.status === "commissioned"
      && this.logistics.splitter?.status === "commissioned";
  }

  // The crew proposes the manifold and then builds it, like the splitter (no materials: the tap is a plate and an arm from the spare kit).
  chooseManifoldWork(worker) {
    const manifold = this.manifold;
    if (manifold.status === "none") {
      if (!this.manifoldWanted()) return false;
      Object.assign(manifold, { status: "building", tileIndex: Math.max(0, this.logistics.splitter.tileIndex - 1) });
      this.say(worker.name, "I marked a second tap on the fuel belt, before the furnace's. It will keep the retort's fire box lit.");
    }
    const tile = this.logistics.leg.tiles[manifold.tileIndex];
    if (manifold.status !== "building" || this.route(worker.tile, tile) === null) return false;
    if (this.workers.some(({ job }) => job?.purpose === "manifold-build")) return false;
    worker.job = { stage: "build", purpose: "manifold-build", work: 0 };
    return true;
  }

  // crew.js: the build job's work.
  workManifold(worker, effort) {
    const manifold = this.manifold;
    const buildTicks = this.workTicks(MANIFOLD_BUILD_WORK);
    manifold.work = Math.min(buildTicks, manifold.work + effort);
    if (manifold.work < buildTicks) return;
    manifold.status = "commissioned";
    manifold.commissionedTick = this.tick;
    this.note("manifold-commissioned", worker, { site: "manifold" });
    this.say(worker.name, "The manifold is in. The belt now feeds the furnace, then the retort's fire box, then the generator, and the retort runs faster when it is lit.");
    worker.job = null;
  }

  // The retort's tap may take the charcoal on its belt tile: the box has room and the furnace and generator have theirs.
  manifoldTapReady() {
    const { fire, tileIndex } = this.manifold;
    const generator = this.power.generator;
    const furnace = this.industry.furnace;
    return fire < RETORT_FIRE_CAP && Boolean(this.logistics.leg.belt[tileIndex]) && this.retortLive() && generator?.status === "commissioned"
      && generator.fuel >= MANIFOLD_GENERATOR_FLOOR && (furnace?.status !== "commissioned" || furnace.fuel >= FURNACE_CHARCOAL_RESERVE);
  }

  // Every tick (crew.js step), after the belt and the splitter.
  advanceManifold() {
    const manifold = this.manifold;
    if (manifold.burning && !this.retortRunning()) manifold.burning = false;
    const leg = this.logistics.leg;
    if (manifold.status !== "commissioned" || leg?.status !== "commissioned") return;
    const allocated = this.power.reading?.legAllocatedW ?? 0;
    if (!this.legInsideSupply() || allocated < LEG_MIN_WATTS || !this.manifoldTapReady()) {
      manifold.armWork = 0;
      return;
    }
    manifold.armWork += allocated / LEG_WATTS;
    if (manifold.armWork < MANIFOLD_ARM_TICKS) return;
    manifold.armWork = 0;
    leg.belt[manifold.tileIndex] = null;
    manifold.fire++;
    manifold.fed++;
  }

  // Charcoal the manifold holds or has burned, for the charcoal books.
  manifoldCharcoal() { return this.manifold.fire + this.manifold.burned; }

  // The batch goes on (retort.js startRetort): a charcoal in the fire box is burned and the batch is fired.
  lightRetort() {
    const manifold = this.manifold;
    manifold.burning = manifold.status === "commissioned" && manifold.fire > 0;
    if (!manifold.burning) return;
    manifold.fire--;
    manifold.burned++;
  }

  // The batch comes off (retort.js pourRetort).
  douseRetort() { this.manifold.burning = false; }

  // Ticks one retort batch takes (crew.js).
  retortWork() { return this.manifold.burning ? RETORT_FIRED_WORK : INDUSTRY.retort.work; }

  manifoldStatus() {
    const { fire, status, burning } = this.manifold;
    if (status !== "commissioned") return "";
    return burning ? " Fired by the belt: a short batch." : ` Fire box ${fire} of ${RETORT_FIRE_CAP}.`;
  }

  // Early load (save.js, before the crew): the saved record, shape-checked only by saveManifold later.
  restoreManifold({ record, save }) {
    if (this.processOn() && record(save.manifold)) this.manifold = { ...frontierManifold(), ...save.manifold };
  }

  // Save check, after the fluids and the retort: the record exists only with process on; the manifold stands only beside
  // the splitter and the retort; every charcoal fed is in the box or burned, and each burned one fired one retort batch.
  loadManifold(ctx) {
    const { record, save, valid, whole } = ctx;
    if (!this.processOn()) {
      valid(save.manifold === undefined, "manifold record");
      return;
    }
    // A save from before ticket 10 has no record.
    const saved = save.manifold ?? frontierManifold();
    const keys = Object.keys(frontierManifold());
    valid(record(saved) && Object.keys(saved).join() === keys.join() && ["none", "building", "commissioned"].includes(saved.status)
      && Number.isFinite(saved.work) && saved.work >= 0 && whole(saved.fire) && whole(saved.burned) && whole(saved.fed) && typeof saved.burning === "boolean"
      && saved.fire <= RETORT_FIRE_CAP && saved.fed === saved.fire + saved.burned && saved.armWork >= 0 && saved.armWork < MANIFOLD_ARM_TICKS, "manifold record");
    const leg = this.logistics.leg;
    const placed = saved.status !== "none";
    valid(placed ? whole(saved.tileIndex) && saved.tileIndex < (leg?.tiles?.length ?? 0) && this.logistics.splitter?.status === "commissioned"
      && this.industry.retort?.status === "commissioned" && this.manifoldOn() && leg?.status === "commissioned" : saved.tileIndex === null && !saved.work,
    "manifold sites");
    valid(saved.status === "commissioned" ? saved.work > 0 && whole(saved.commissionedTick) && saved.commissionedTick <= save.tick
      : saved.commissionedTick === null && !saved.fire && !saved.burned && !saved.armWork && !saved.burning && saved.work <= MANIFOLD_BUILD_WORK * 8, "manifold progress");
    this.manifold = { ...saved };
    valid(saved.burned <= (this.industry.retort?.batches ?? 0) + Number(this.retortRunning()) && (!saved.burning || this.retortRunning() && saved.burned > 0), "manifold accounting");
  }
});

function saveManifold(ctx) {
  ctx.run.loadManifold(ctx);
}
