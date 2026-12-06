"use strict";

// M6 Research ticket 3 `paper-instruments`: research supplies. Paper is the loom's second weave (3 reeds make
// 2 sheets, like clothing) and Instruments are made at the workshop (1 glass and 1 fitting each, FABRICATION).
// Both are made only when the field lab asks: `labAsks()` is what the lab wants in hand, and it asks for nothing
// until ticket 4 (`field-lab`) builds the lab and ticket 5 (`projects`) spends what it holds. With research off
// none of this runs: the loom has no weave and every older run plays and saves as before.
// - The loom's weave (`site.weave`, research runs only) is what its next batch makes, and `site.woven` counts
//   finished batches by weave, so clothing and paper each add up in the save. The weave changes only while the
//   loom is empty (no output, no batch running): paper while the lab is owed it, clothing otherwise.
// - Instruments wait on glass and fittings, so while the lab is short of them the glassworks and the bench
//   (fittings) make one more batch, and the furnace and pit make the alloy and charcoal those fittings take.
// Everything here reads saved state, so a load decides the same.
const LAB_SUPPLIES = Object.freeze(["Paper", "Instruments"]);
const LOOM_WEAVES = Object.freeze(["Clothing", "Paper"]);
// Fittings batches the lab may add beyond the drive's line before an instrument is made (a save bound only).
const LAB_FITTINGS_SLACK = 2;

frontierMixin(FrontierColony, class {
  // What the field lab wants in hand, by item: the instruments its bill (and M6.5 Relay ticket 5: the transmitter's) still lacks (frontier/field-lab.js) and the
  // paper its project's write-up still lacks (frontier/projects.js). Tests patch this.
  labAsks() {
    const lab = this.industry.lab;
    const project = this.labProject();
    const paper = project ? this.projectNeed(this.projectRow(project), "Paper") : 0;
    return { Paper: paper && project.stage !== "review" ? paper - project.held.Paper : 0,
      Instruments: (lab?.status === "supplying" ? LAB_COST.Instruments - lab.staged.Instruments : 0) + this.relayAsks("Instruments") };
  }

  // A batch running at a station: 1 while its operator has taken the inputs, else 0.
  instrumentsRunning() {
    return Number(this.workers.some(({ job }) => job?.stage === "fabricate" && job.recipe === "instruments" && job.started === true));
  }

  weaving(weave) {
    const loom = this.industry.loom;
    return Number(loom?.weave === weave && this.industryOperator("loom")?.job.started === true);
  }

  // Supplies in hand: stored, carried, waiting in the station's output or being made.
  labHeld(item) {
    const out = item === "Paper"
      ? (this.industry.loom?.weave === "Paper" ? this.industry.loom.output : 0) + this.weaving("Paper") * industryBatchOut("loom")
      : (this.workshop?.output.Instruments ?? 0) + this.instrumentsRunning() * FABRICATION.instruments.count;
    return this.stored(item) + this.carriedItem(item) + out;
  }

  // What the lab still wants made. Zero with research off, or when its recipe is locked.
  labOwed(item) {
    if (!this.researchOn() || !this.available(item.toLowerCase(), "recipe")) return 0;
    return Math.max(0, (this.labAsks()[item] ?? 0) - this.labHeld(item));
  }

  // The item an industry station makes: the loom's weave or the tar tank's dip (frontier/tar-goods.js), or the station's one output.
  industryOutput(kind) {
    return this.industry[kind]?.weave ?? INDUSTRY[kind].output;
  }

  // Batches a weave is owed: clothing up to the comforts target (frontier/comforts.js), paper for the lab.
  loomOwes(weave) {
    const loom = this.industry.loom;
    if (weave === "Paper") return Math.ceil(this.labOwed("Paper") / industryBatchOut("loom"));
    return Math.max(0, this.comfortBatchTarget("loom") - (loom.woven.Clothing + this.weaving("Clothing")));
  }

  // Cumulative loom batches: every clothing batch the comforts want, plus paper made, running and owed.
  loomBatchTarget() {
    const loom = this.industry.loom;
    const clothing = this.comfortBatchTarget("loom");
    if (!loom?.woven) return clothing;
    return clothing + loom.woven.Paper + this.weaving("Paper") + this.loomOwes("Paper");
  }

  // Before a loom batch: switch the weave while the loom is empty, and say whether the weave is owed a batch.
  loomReady() {
    const loom = this.industry.loom;
    if (!loom?.woven) return true;
    const running = this.industryOperator("loom")?.job.started === true;
    if (!running && !loom.output && !this.industryClaims("loom", "industry-store")) {
      const weave = this.loomOwes("Paper") ? "Paper" : "Clothing";
      if (weave !== loom.weave) {
        loom.weave = weave;
        if (weave === "Paper" && !loom.woven.Paper) this.say("Camp", "The loom is set for paper. The field lab writes up its work on it.");
      }
    }
    return this.loomOwes(loom.weave) > 0;
  }

  // Instruments the lab is owed, and what they still lack in glass and fittings after what is in hand, with a project's
  // samples (frontier/projects.js). Glass adds the panes the lab's own bill (frontier/field-lab.js) and the relay's rack
  // and transmitter (frontier/relay-parts.js) still lack.
  labShort(item) {
    const owed = this.labOwed("Instruments") * FABRICATION.instruments.inputs[item] + (item === "Glass" ? this.labBillOwed("Glass") + this.relayGlassOwed() : 0)
      + this.projectOwed(item);
    if (!owed) return 0;
    const shop = (this.workshop?.input[item] ?? 0) + this.fabricationClaims("workshop", "fabrication-input", item);
    const made = item === "Glass" ? this.industry.glassworks?.output ?? 0
      : this.fabrication.output.Fittings + this.fabricationRunning("fittings") * FABRICATION.fittings.count;
    return Math.max(0, owed - shop - this.freeStock(item) - made);
  }

  fabricationRunning(recipe) {
    return Number(this.workers.some(({ job }) => job?.stage === "fabricate" && job.recipe === recipe && job.started === true));
  }

  // Fittings still short: the lab's, (M6.5 Relay ticket 4) the wire dips owed (frontier/pole-tiers.js) and (ticket 5) the transmitter's.
  fittingsShort() { return this.labShort("Fittings") + this.wireFittingsShort() + this.relayFittingsShort() + this.freightFittingsShort(); }

  // Fittings batches the bench makes: the drive's line, plus enough for the lab's instruments and owed wire.
  fittingsBatchTarget() {
    const short = this.fittingsShort();
    if (!short) return FITTINGS_BATCH_TARGET;
    return Math.max(FITTINGS_BATCH_TARGET, this.fabrication.batches.fittings + this.fabricationRunning("fittings")
      + Math.ceil(short / FABRICATION.fittings.count));
  }

  // The save's bound on fittings batches (frontier/save-sites.js, save-crew.js), with the batches research projects'
  // fittings samples take (saveProjects loads them first).
  fittingsCap(batches) {
    return FITTINGS_BATCH_TARGET + (this.researchOn() ? batches.instruments + LAB_FITTINGS_SLACK
      + Math.ceil(this.labSampleTotal("Fittings") / FABRICATION.fittings.count) : 0) + this.wireFittingsCap() + this.relayFittingsCap() + this.freightFittingsCap();
  }

  // Extra station batches the lab's instruments need (industryBatchTarget adds them, like housingBatches).
  labBatches(kind) {
    if (!this.researchOn() || !["glassworks", "furnace", "charcoal", "salvage"].includes(kind) || this.industry[kind]?.status !== "commissioned") return 0;
    if (kind === "glassworks") return Math.ceil(this.labShort("Glass") / industryBatchOut(kind));
    // M6.5 Relay ticket 10: radio parts samples (Storage cells, Signal work) and the transmitter's parts still owed call
    // the salvage bench too (its running target leaves out what samples spent).
    if (kind === "salvage") return Math.ceil(Math.max(0, this.projectOwed("Radio parts") + this.relayAsks("Radio parts") - this.freeStock("Radio parts")
      - this.industry.salvage.output) / industryBatchOut(kind));
    const fittings = Math.ceil(this.fittingsShort() / FABRICATION.fittings.count);
    const smelter = this.industry.furnace;
    if (!fittings || smelter?.status !== "commissioned") return 0;
    const alloy = fittings * FABRICATION.fittings.inputs.Alloy - this.freeStock("Alloy") - this.fabrication.input.Alloy
      - smelter.output - Number(this.industryOperator("furnace")?.job.started === true) * industryBatchOut("furnace");
    const furnace = Math.ceil(Math.max(0, alloy) / industryBatchOut("furnace"));
    if (kind === "furnace") return furnace;
    return Math.ceil(Math.max(0, furnace * INDUSTRY.furnace.fuel - smelter.fuel - this.industry.charcoal.output) / industryBatchOut(kind));
  }

  // At the workshop, after the drive and kits: one instrument at a time while the lab is owed one.
  chooseInstruments(worker) {
    return this.labOwed("Instruments") > 0 && this.chooseFabrication(worker, "instruments");
  }

  // A new loom weaves clothing first; only research runs keep a weave.
  loomRecord() {
    return this.researchOn() ? { weave: "Clothing", woven: { Clothing: 0, Paper: 0 } } : {};
  }

  // Save check for a loom record: a weave and its batch counts with research on, neither without.
  validLoomWeave(site) {
    if (!this.researchOn() || site.kind !== "loom") return site.weave === undefined && site.woven === undefined;
    const { woven } = site;
    return LOOM_WEAVES.includes(site.weave) && woven && typeof woven === "object" && Object.keys(woven).join() === LOOM_WEAVES.join()
      && LOOM_WEAVES.every(weave => Number.isSafeInteger(woven[weave]) && woven[weave] >= 0) && woven.Clothing + woven.Paper === site.batches;
  }
});

// Paper and instruments accounting (after saveMaterials): every sheet woven is in the loom, a stockpile, a cart or used
// by a research project (frontier/projects.js), and every instrument made is in the workshop, a stockpile, a cart or staged for the field lab.
function saveLabSupplies(ctx) {
  const { harvested, run, valid } = ctx;
  const loom = run.industry.loom;
  const paper = loom?.weave === "Paper" ? loom.output : 0;
  valid(LAB_SUPPLIES.every(item => !harvested[item])
    && (loom?.woven?.Paper ?? 0) * industryBatchOut("loom") === paper + run.stored("Paper") + run.carriedItem("Paper") + run.labSamples("Paper")
    && run.fabrication.batches.instruments * FABRICATION.instruments.count
      === (run.workshop?.output.Instruments ?? 0) + run.stored("Instruments") + run.carriedItem("Instruments") + (run.industry.lab?.staged.Instruments ?? 0)
        + (run.industry.transmitter?.staged.Instruments ?? 0)
    && (run.researchOn() || !run.fabrication.batches.instruments), "lab supplies accounting");
}
