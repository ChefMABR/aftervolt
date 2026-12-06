"use strict";

// I1 Process ticket 7 `leaching` (with `process: true`; plan in docs/context/process.md). Once Leaching is known:
// - The ash pan: the crew builds it beside the generator (door within ASH_REACH of the generator's, twice that if crowded). Then each
//   charcoal the generator burns leaves ASH_PER_CHARCOAL ash in the pan (`site.output`; `site.batches` counts the ash
//   caught), up to ASH_PAN; a full pan catches nothing more (the ash falls under the grate) until a worker empties it
//   into storage. The generator burns slowly (about 1 charcoal in 2 or 3 days on v8 197), so a charcoal leaves a panful.
// - The leach: once the pan stands and the water pipe is laid, near the water tank (a spur reaches it, water-works.js).
//   A batch takes LEACH_ASH ash (hauled from storage like any input) and LEACH_WATER water, and gives LEACH_GRIT grit
//   into its bin and LEACH_LYE lye into its vat (`colony.fluids`, LYE_CAPACITY). It stops when either backs up: a full
//   vat (nothing uses lye until the wash house and storage cells), or a full grit bin with the store's grit at its cap.
// - Grit bricks: the crew carries grit into the kiln (KILN_GRIT at most) while it owes bricks; a kiln batch with grit
//   loaded takes GRIT_BRICK_CLAY clay and 1 grit, not 3 clay, for the same 2 bricks.
// Ash and grit are kept in the stockpiles only up to PROCESS_STOCK (processStoreCount), so they never fill them.
// - The spoil heap (I1 ticket 11 `process-gate`): grit is the leach's co-product. When its bin is full, the store holds
//   its grit and the kiln owes no bricks, the leach is stopped and lye with it; every GRIT_TIP_DAYS the crew tips the
//   bin's grit on a spoil heap beside the leach and says so, and the leach runs again.
// State `colony.leaching`, saved as `save.leaching` only with process on: `kilnGrit` (grit loaded in the kiln),
// `gritFired` (kiln batches that took grit, counted as they go on) and `gritTipped` (grit tipped on the spoil heap; a save
// from before the gate has none).
const frontierLeaching = () => ({ kilnGrit: 0, gritFired: 0, gritTipped: 0 });
const GRIT_TIP_DAYS = 0.5;

frontierMixin(FrontierColony, class {
  leachingOn() { return this.processOn() && this.researchOn() && this.available("ash-pan"); }

  gritBricksOn() { return this.processOn() && this.researchOn() && this.available("grit-bricks", "recipe"); }

  ashPanLive() { return this.industry.ash?.status === "commissioned"; }

  leachLive() { return this.industry.leach?.status === "commissioned"; }

  ashPanWanted() { return !this.industry.ash && this.leachingOn() && this.power.generator?.status === "commissioned"; }

  leachWanted() { return !this.industry.leach && this.ashPanLive() && this.pipeLaid() && this.available("leach"); }

  // 2 x 2 land beside the generator (door within ASH_REACH of its door), or (M6.5 Relay ticket 10: v8 4242 had built
  // all round its generator by day 55, so its leach and cells never came) within twice that.
  ashPanSite() {
    const generator = this.power.generator;
    for (const reach of [ASH_REACH, ASH_REACH * 2]) {
      const candidates = this.processCandidates(generator.tile, reach, () => true);
      const site = candidates.length ? this.chooseFootprint("ash", [generator.entrance], candidates) : null;
      if (site && this.kingDistance(site.entrance, generator.entrance) <= reach) return site;
    }
    return null;
  }

  // 2 x 2 land near the water tank that a spur of the pipe can reach, nearest the ash pan.
  leachSite() {
    const tank = this.industry.tank;
    const pipes = this.fluids.pipes.map(pipe => pipe.tile);
    const candidates = this.processCandidates(tank.tile, RETORT_REACH, tile => pipes.some(pipe => this.kingDistance(pipe, tile) <= SPUR_RUN));
    return candidates.length ? this.chooseFootprint("leach", [this.industry.ash.entrance, tank.entrance], candidates) : null;
  }

  // Corner tiles within `reach` of a tile whose 2 x 2 footprint is open land and that pass `keep`.
  processCandidates(center, reach, keep) {
    const blocked = this.processBlocked();
    const candidates = [];
    for (let y = center[1] - reach; y <= center[1] + reach; y++) {
      for (let x = center[0] - reach; x <= center[0] + reach; x++) {
        const footprint = frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0);
        if (footprint.every(point => this.walkable(point, undefined, blocked)) && keep([x, y])) candidates.push([x, y]);
      }
    }
    return candidates;
  }

  ashPanReason() { return "Leaching is known. A pan under the generator's grate catches its ash for the leach."; }

  leachReason() { return "The ash pan stands. A leach washes the ash with piped water into grit for bricks, and lye."; }

  // From updatePower, as the generator burns charcoal: ash into the pan while it has room.
  catchAsh(burned) {
    const pan = this.industry.ash;
    if (burned <= 0 || !this.processOn() || pan?.status !== "commissioned") return;
    const caught = Math.min(burned * ASH_PER_CHARCOAL, ASH_PAN - pan.output);
    pan.output += caught;
    pan.batches += caught;
  }

  // What a station's bin may send to storage now: all of the tar tank's goods; ash and grit only up to PROCESS_STOCK
  // in the stockpiles (counting what is on its way there).
  processStoreCount(kind) {
    const site = this.industry[kind];
    const item = this.industryOutput(kind);
    const output = site?.output ?? 0;
    if (!Object.hasOwn(PROCESS_STOCK, item)) return output;
    return Math.max(0, Math.min(output, PROCESS_STOCK[item] - this.stored(item) - this.claimed("industry-store", item, "deliver")));
  }

  leachRunning() { return this.industryOperator("leach")?.job.started === true; }

  // The leach is stopped by its grit alone: the bin is full, the store has its grit and the kiln owes no bricks to take it.
  gritBlocked() {
    const leach = this.industry.leach;
    if (!this.leachLive() || leach.output + LEACH_GRIT <= industryOutputCap("leach") || this.processStoreCount("leach") > 0) return false;
    const kiln = this.industry.kiln;
    const owed = kiln?.status === "commissioned" && this.gritBricksOn()
      ? this.industryBatchTarget("kiln") - kiln.batches - Number(this.industryOperator("kiln")?.job.started ?? false) : 0;
    return owed <= 0;
  }

  // Each tick (advanceFluids): every GRIT_TIP_DAYS, a grit-blocked leach has its bin tipped on the spoil heap.
  tipGrit() {
    if (this.tick % Math.round(GRIT_TIP_DAYS * this.dayTicks() * 60) !== 0 || !this.gritBlocked()) return;
    const leach = this.industry.leach;
    const tipped = leach.output;
    leach.output = 0;
    this.leaching.gritTipped += tipped;
    const worker = this.workers.slice().sort((a, b) => this.kingDistance(a.tile, leach.entrance) - this.kingDistance(b.tile, leach.entrance))[0];
    this.note("grit-tipped", worker, { grit: tipped });
    this.say(worker?.name ?? "Camp", `The leach stopped: its grit bin was full and nothing takes grit. I tipped ${tipped} grit on the spoil heap so it can make lye again.`);
  }

  // The leach can run: it stands, the pipe reaches it and the vat has room for the next batch (and a running one).
  leachCarries() {
    return this.processOn() && this.leachLive() && !this.stationDown("leach") && this.waterReach(this.industry.leach)
      && this.fluidHeld("Lye") + (Number(this.leachRunning()) + 1) * LEACH_LYE <= LYE_CAPACITY;
  }

  // While it carries, the leach works off the ash the camp has: in the pan, in storage, carried or loaded.
  leachBatchTarget() {
    const leach = this.industry.leach;
    if (!leach) return 0;
    const done = leach.batches + Number(this.leachRunning());
    if (!this.leachCarries()) return done;
    const ash = leach.input + this.stored("Ash") + this.carriedItem("Ash") + (this.industry.ash?.output ?? 0);
    return done + Math.floor(ash / LEACH_ASH);
  }

  // A batch may go on: it carries and water waits in the tank.
  leachReady() { return this.leachCarries() && !this.leachRunning() && this.fluidHeld("Water") >= LEACH_WATER; }

  // The batch goes on (crew.js): the water is taken, or the job is dropped before any ash is spent.
  startLeach() { return this.leachReady() && this.fluidUse("Water", LEACH_WATER, "leach"); }

  // The batch comes off (crew.js, after its grit went into the bin): lye into the vat.
  pourLeach(worker) {
    this.fluidMake("Lye", LEACH_LYE);
    if (this.fluidHeld("Lye") < LYE_CAPACITY) return;
    this.note("lye-full", worker, { lye: this.fluidHeld("Lye") });
    this.say(worker?.name ?? "Camp", `The lye vat is full (${LYE_CAPACITY}). The leach stops until something uses lye.`);
  }

  // Clay a kiln batch needs: less once grit is loaded (grit bricks).
  industryBatchNeed(kind) { return kind === "kiln" && this.leaching.kilnGrit > 0 ? GRIT_BRICK_CLAY : industryBatchIn(kind); }

  // A batch goes on (crew.js): the clay it takes, and the grit with it.
  takeBatchInput(kind) {
    const clay = this.industryBatchNeed(kind);
    if (clay !== industryBatchIn(kind)) {
      this.leaching.kilnGrit--;
      this.leaching.gritFired++;
    }
    return clay;
  }

  // Grit into the kiln from storage while it owes bricks (chooseIndustryWork).
  chooseGritHaul(worker, kiln) {
    if (!this.gritBricksOn() || kiln.status !== "commissioned") return false;
    const owed = this.industryBatchTarget("kiln") - kiln.batches - Number(this.industryOperator("kiln")?.job.started ?? false);
    const missing = Math.min(KILN_GRIT, owed) - this.leaching.kilnGrit - this.industryClaims("kiln", "industry-input", "Grit");
    return missing > 0 && this.assignHaul(worker, "industry-input", "Grit", missing, kiln);
  }

  ashPanStatus() {
    const pan = this.industry.ash;
    if (pan.output >= ASH_PAN) return `Full: ${ASH_PAN} ash. The generator's ash falls under the grate until the pan is emptied.`;
    return `Holds ${pan.output} of ${ASH_PAN} ash: ${ASH_PER_CHARCOAL} for each charcoal the generator burns.`;
  }

  leachStatus() {
    const leach = this.industry.leach;
    if (!this.waterReach(leach)) return "Waiting for a spur of the water pipe.";
    if (this.leachRunning()) return `Leaching: ${LEACH_GRIT} grit and ${LEACH_LYE} lye from ${LEACH_ASH} ash.`;
    if (this.fluidHeld("Lye") + LEACH_LYE > LYE_CAPACITY) return `The lye vat is full (${this.fluidHeld("Lye")} of ${LYE_CAPACITY}). Stopped: nothing uses lye yet.`;
    if (leach.output + LEACH_GRIT > industryOutputCap("leach")) {
      return this.processStoreCount("leach") ? "The grit bin is full. Waiting for a hauler."
        : this.gritBlocked() ? "The grit bin is full and nothing takes grit. Stopped until the crew tips it on the spoil heap."
        : "The grit bin is full and the store has its grit. Stopped until the kiln takes some.";
    }
    if (this.fluidHeld("Water") < LEACH_WATER) return "Waiting for water in the tank.";
    if (leach.input < LEACH_ASH) return "Waiting for ash.";
    return `Lye ${this.fluidHeld("Lye")} of ${LYE_CAPACITY}. Waiting for an available operator.`;
  }

  leachingWaiting(kind) {
    if (!this.processOn()) return "Process is off in this run.";
    if (!this.leachingOn()) return "Needs Leaching.";
    return kind === "ash" ? "Waiting for the generator, then a site beside it." : "Waiting for the ash pan and the water pipe, then a site near the tank.";
  }

  // Save check, after the tar goods: ash came only from the generator's burn after the pan stood; every ash is in the
  // pan, a stockpile, a cart, the leach's input or a batch; every grit made is in the leach's bin, a stockpile, a cart,
  // the kiln or a grit batch; the vat's lye and the leach's water match its batches.
  loadLeaching(ctx) {
    const { harvested, record, save, valid, whole } = ctx;
    if (!this.processOn()) {
      valid(save.leaching === undefined, "leaching record");
      return;
    }
    // A save from before ticket 7 has no record.
    const saved = save.leaching ?? frontierLeaching();
    const keys = Object.keys(saved).join();
    const tipped = saved.gritTipped ?? 0;
    valid(record(saved) && (keys === "kilnGrit,gritFired" || keys === "kilnGrit,gritFired,gritTipped")
      && whole(saved.kilnGrit) && saved.kilnGrit <= KILN_GRIT && whole(saved.gritFired) && whole(tipped), "leaching record");
    this.leaching = { kilnGrit: saved.kilnGrit, gritFired: saved.gritFired, gritTipped: tipped };
    const { ash: pan, leach, kiln } = this.industry;
    const known = id => Boolean(save.research?.known?.includes?.(id));
    const started = kind => (this.industry[kind]?.batches ?? 0) + Number(this.industryOperator(kind)?.job.started === true);
    valid((!pan || known("leaching")) && (!leach || pan) && (pan?.input ?? 0) === 0
      && (pan?.batches ?? 0) <= this.power.burned * ASH_PER_CHARCOAL
      && (known("leaching") || !saved.kilnGrit && !saved.gritFired && !this.carriedItem("Grit")), "leaching sites");
    valid(!harvested.Ash && !harvested.Grit
      && (pan?.batches ?? 0) === (pan?.output ?? 0) + this.stored("Ash") + this.carriedItem("Ash") + (leach?.input ?? 0) + started("leach") * LEACH_ASH
      && (leach?.batches ?? 0) * LEACH_GRIT === (leach?.output ?? 0) + this.stored("Grit") + this.carriedItem("Grit") + saved.kilnGrit + saved.gritFired + tipped + this.roads.grit
      && saved.gritFired <= started("kiln") && (kiln || !saved.kilnGrit && !saved.gritFired)
      && (this.fluids.made.Lye ?? 0) === (leach?.batches ?? 0) * LEACH_LYE && this.fluidHeld("Lye") <= LYE_CAPACITY
      && (this.fluids.used.leach ?? 0) === started("leach") * LEACH_WATER, "leaching accounting");
    valid(saved.kilnGrit + this.industryClaims("kiln", "industry-input", "Grit") <= KILN_GRIT, "kiln grit overclaimed");
  }
});

// Save check (saveIndustry): the ash pan and the leach stand only in a process research run that knows Leaching.
function validLeachingSite(run, site, save) {
  return run.processOn() && run.researchOn() && Boolean(save.research?.known?.includes?.("leaching")) && site.fuel === 0;
}

function saveLeaching(ctx) {
  ctx.run.loadLeaching(ctx);
}
