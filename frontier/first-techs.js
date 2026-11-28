"use strict";

// M6 Research ticket 8 `first-techs`: what Drainage and Coppicing do once learned (Radio repair's mast is in
// frontier/radio-mast.js). Both are abilities (research.js `RESEARCH_ABILITIES`), so a run with research off,
// or one that has not learned them, plays exactly as before. Plan and measurements: docs/context/research.md.
//
// Drainage (`drain`): a camp field no longer needs its doorway right beside the bank. The crew cuts a ditch
// through the marsh or sand between, so a field may stand with water up to DRAIN_REACH tiles from its door.
// It answers v8 5150, where every waterside bed beside the farm is taken or cut off and growth stopped at 4.
//
// Coppicing (`coppice`): a planted stand that is cut down regrows from its stump, with no seed and no planting
// work, in COPPICE_GROW_DAYS instead of GROVE_GROW_DAYS, and every growth from then on gives COPPICE_WOOD.
// Planted stands stay out of the pit's wood feed (the wood-feed save bug), so the extra wood goes to goods.
const DRAIN_REACH = 2;
const COPPICE_GROW_DAYS = 1;
const COPPICE_WOOD = 6;

frontierMixin(FrontierColony, class {
  drainOn() { return this.researchOn() && this.available("drain", "ability"); }

  coppiceOn() { return this.researchOn() && this.available("coppice", "ability"); }

  // A field's doorway has water in reach: beside it, or within DRAIN_REACH once Drainage is known.
  fieldWaterAccess(entrance, drained = this.drainOn()) {
    if (this.farmWaterAccess(entrance)) return true;
    if (!drained) return false;
    const [x, y] = entrance;
    for (let dy = -DRAIN_REACH; dy <= DRAIN_REACH; dy++) {
      for (let dx = -DRAIN_REACH; dx <= DRAIN_REACH; dx++) if (this.surface(x + dx, y + dy) === "water") return true;
    }
    return false;
  }

  // What a planted stand gives, read when it is planted or starts to regrow (forestry.js `growTicks` reads the days).
  groveWood() { return this.coppiceOn() ? COPPICE_WOOD : GROVE_WOOD; }

  // Once a sim minute with Coppicing known (from advanceForestry): a felled planted stand nobody is cutting regrows
  // from its stump. `sprouts` counts those growths (no seed went in, so they are not plantings) and `coppiced` the seeded
  // ones planted at COPPICE_WOOD, so a save can sum what a stand has ever given and where every seed went.
  advanceCoppice() {
    if (!this.coppiceOn() || this.tick % 60 !== 0) return;
    for (const node of this.groves()) {
      if (node.readyTick !== null || node.remaining || this.nodeClaims(node)
        || this.workers.some(worker => worker.job?.stage === "replant" && frontierSameTile(worker.job.tile, node.tile))) continue;
      Object.assign(node, { capacity: COPPICE_WOOD, planted: this.tick, readyTick: this.tick + this.growTicks(),
        sprouts: (node.sprouts ?? 0) + 1 });
      this.note("stand-coppiced", null, { node: node.id });
      this.say("Camp", `The stump at ${node.tile.join(",")} is sprouting again. ${COPPICE_WOOD} wood in about ${COPPICE_GROW_DAYS} day.`);
    }
  }
});
