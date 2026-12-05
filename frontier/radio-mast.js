"use strict";

// M6 Research ticket 8 `first-techs`: Radio repair's radio mast. Once Radio repair is known and the trade post and
// salvage bench stand, the crew raises a mast near camp from MAST_COST (stone, clay and radio parts). It is an
// industry station (`industry.mast`, saved with the others) whose batch is a call: while the caravan is away and has
// not been called since it left, a hauler brings one radio part and a crew member works the mast. The call brings the
// caravan MAST_EARLY_DAYS sooner (`heard` keeps the visit the last call was for). On a visit, once the caravan's
// contract is filled, the mast hears a second offer before the caravan leaves (contracts.js `checkContractFill`).
// The salvage bench strips more scrap for the mast's parts (`mastSalvageBatches`), so the parts get spent.
const MAST_EARLY_DAYS = 1;
const MAST_CALL_PARTS = 1;

frontierMixin(FrontierColony, class {
  mastBilled() {
    return this.researchOn() && this.available("radio-mast") && this.market.post?.status === "commissioned"
      && this.industry.salvage?.status === "commissioned";
  }

  mastWanted() { return !this.industry.mast && this.mastBilled(); }

  mastSite() { return this.landSite("mast", null); }

  mastLive() { return this.industry.mast?.status === "commissioned"; }

  // Cumulative calls: one more while a call is wanted, or while the next call's part is not loaded yet (so a hauler loads
  // it while the caravan is still camped). A loaded mast with no call to make owes no work, so growth goals can close.
  mastBatchTarget() {
    const site = this.industry.mast;
    if (site?.status !== "commissioned") return 0;
    return site.batches + Number(this.mastCallWanted() || site.input < MAST_CALL_PARTS);
  }

  // A call is worth making (chooseIndustryWork starts one only then): the caravan is away, not yet called since it
  // left, and more than a quarter day off.
  mastCallWanted() {
    const site = this.industry.mast;
    const caravan = this.market.caravan;
    return site?.status === "commissioned" && caravan.status === "away" && caravan.nextTick !== null && site.heard !== caravan.visits
      && caravan.nextTick - this.tick > Math.round(this.dayTicks() * 60 * MAST_EARLY_DAYS / 4)
      // M6.5 Relay ticket 10: once the relay's beacon is heard, the scrap's radio parts go to the relay until its
      // transmitter stands (scrap is finite, and calls had spent it by day 90 on v8 197).
      && !(this.relayHeard() && this.relayStage() < 3);
  }

  // Extra salvage batches for the mast: its bill's parts and one call ahead, on top of what it has spent.
  mastSalvageBatches() {
    const site = this.industry.mast;
    if (!site && !this.mastWanted()) return 0;
    const parts = MAST_COST["Radio parts"] + (site ? site.batches * MAST_CALL_PARTS + MAST_CALL_PARTS : 0);
    return Math.ceil(parts / industryBatchOut("salvage"));
  }

  // A call is made (the mast's batch is done, crew.js): the caravan comes a day sooner.
  mastCalled(worker) {
    const site = this.industry.mast;
    const caravan = this.market.caravan;
    site.heard = caravan.visits;
    if (caravan.status !== "away" || caravan.nextTick === null) {
      this.say(worker.name, "The caravan is camped already; the mast's call was not needed this time.");
      return;
    }
    caravan.nextTick = Math.max(this.tick + 1, caravan.nextTick - Math.round(this.dayTicks() * 60 * MAST_EARLY_DAYS));
    this.note("mast-called", worker, { visit: caravan.visits + 1 });
    this.say(worker.name, `I raised the caravan on the mast. It will camp at the trade post about a day sooner.`);
  }

  // After a contract is filled on a camped visit, the mast hears one more offer before the caravan leaves.
  mastContract() {
    const caravan = this.market.caravan;
    if (!this.mastLive() || caravan.status !== "camped" || this.tick >= caravan.leaveTick || this.market.contracts?.current) return;
    if (this.offerContract(1)) this.say("Camp", "The mast picked up a second offer from the caravan before it leaves.");
  }

  mastReason() { return "Radio repair is known. A mast can call the caravan in a day sooner, spending radio parts."; }

  mastWaiting() {
    if (!this.researchOn()) return "Research is off in this run.";
    if (!this.available("radio-mast")) return "Needs Radio repair.";
    return "Waiting for the trade post and the salvage bench, then a site near camp.";
  }

  mastStatus() {
    const caravan = this.market.caravan;
    if (caravan.status === "camped") return "The caravan is camped. The mast calls it once it leaves.";
    if (this.industry.mast.heard === caravan.visits) return "Called. The caravan is on its way, a day sooner.";
    if (!this.mastCallWanted()) return "The caravan is nearly here; no call is needed.";
    return this.industry.mast.input < MAST_CALL_PARTS ? "Waiting for a radio part for the next call." : "Waiting for someone to work the mast.";
  }
});

// Save check for the mast (saveIndustry): only in a research run that knows Radio repair, no output, and `heard` is
// null or a caravan visit.
function validMast(run, site, save) {
  const visits = save.market?.caravan?.visits;
  return run.researchOn() && Boolean(save.research?.known?.includes?.("radio-repair")) && site.output === 0 && site.fuel === 0
    && (site.heard === null || Number.isSafeInteger(site.heard) && site.heard >= 0 && site.heard <= visits);
}
