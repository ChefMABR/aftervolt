"use strict";

// M6 Research ticket 4 `field-lab`. With `research: true`, once a project is picked (`pickResearch`, frontier/research.js)
// and the workshop, kiln and glassworks stand, the crew marks a field lab on open land near camp and builds it from
// LAB_COST: boards, bricks, glass and two instruments. It is an industry station (`industry.lab`, saved with the
// others) that never takes a batch: the project's stages (ticket 5) are its work. Until it is marked nothing changes,
// so a run with no pick plays and saves as before.
// - The lab asks for the instruments its bill still lacks (`labAsks`), so the workshop makes them then and only then.
// - Its boards, bricks and glass are made by the bench, kiln and glassworks on top of their own lines (`labBillBatches`
//   and `labShort`), and kept back from the caravan (`tradeReserve`).
// Everything here reads saved state, so a load decides the same.
frontierMixin(FrontierColony, class {
  // Everything the lab's bill takes is made in camp: a picked project, and the stations behind each item.
  labBilled() {
    return this.labPicked() && this.available("lab") && this.workshop?.status === "commissioned"
      && ["kiln", "glassworks"].every(kind => this.industry[kind]?.status === "commissioned");
  }

  labWanted() { return !this.industry.lab && this.labBilled(); }

  // I1 ticket 1: in a camp that cannot grow (campStalled: no shelter, no field ground, short of crops), a picked
  // project with no lab yet calls the kiln and glassworks for the lab's bricks and glass (v8 5150 at 4 people).
  labCallsStations() {
    return this.labPicked() && !this.industry.lab && this.workshop?.status === "commissioned"
      && this.available("lab") && this.campStalled();
  }

  // A picked lab project: a camp trial is worked at the stockpile and needs no lab.
  labPicked() { const pick = this.researchPick(); return Boolean(pick) && !this.researchTrial(pick); }

  labSite() { return this.landSite("lab", null); }

  labReason() {
    const pick = this.labPicked() ? this.researchPick() : null;
    return pick ? `${pick.label} is picked. A field lab is where the crew studies its samples.` : "A field lab is where the crew studies samples.";
  }

  // What the lab's bill still needs of an item while it is supplied: neither staged nor on the way.
  labBillOwed(item) {
    const site = this.industry.lab;
    const need = LAB_COST[item];
    if (!need || site?.status !== "supplying") return 0;
    return Math.max(0, need - site.staged[item] - this.industryClaims("lab", "industry-supply", item));
  }

  // Extra bench and kiln batches for the lab's boards and bricks (its glass is in labShort, with the instruments'), and
  // for the relay footing's (M6.5 Relay ticket 3, frontier/relay.js).
  labBillBatches(kind) {
    const item = kind === "bench" ? "Boards" : kind === "kiln" ? "Bricks" : null;
    const site = kind === "bench" ? this.bench : this.industry[kind];
    const owed = item ? this.labBillOwed(item) + this.relayBillOwed(item) : 0;
    if (!owed || site?.status !== "commissioned") return 0;
    const short = owed - this.freeStock(item) - (site.output ?? 0);
    return short > 0 ? Math.ceil(short / (kind === "bench" ? BOARDS_PER_BATCH : industryBatchOut(kind))) : 0;
  }

  // What the Sites pane says about the lab.
  labWaiting() {
    if (!this.researchOn()) return "Research is off in this run.";
    if (!this.researchPick()) return "Waiting for a research project to be picked.";
    return "Waiting for the workshop, brick kiln and glassworks, then a site near camp.";
  }
});

// Save check for the lab (saveIndustry): only in a research run, and never a batch, input or output. A lab outlives
// its pick: a learned project leaves it standing for the next one.
function validLab(run, site) {
  return run.researchOn() && site.batches === 0 && site.input === 0 && site.output === 0;
}
