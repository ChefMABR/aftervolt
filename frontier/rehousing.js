"use strict";

// M5.8 Households ticket 7 `rehousing` (with `households: true` and `upkeep: true`). Homes join upkeep: a
// shelter, cabin or bunkhouse roof wears ROOF_WEAR_DAYS after it was built (or turned into a cabin, or last
// mended). A worn roof leaks: the people who sleep there sleep at the campfire (a morale reason), growth
// pauses (no settler walks in and no birth is forecast, frontier/households.js householdShelterWait), the
// Crew pane shows "Rehousing" with Locate (alerts.js), and the crew fixes it. Like a station repair
// (frontier/upkeep.js), the boards (repairCost()) come out of a stockpile at once and count in
// `upkeep.boards` and `upkeep.repairs`; the bench makes the boards owed. Then one worker walks to the home's
// door and mends the roof (job stage `roof`, ROOF_MEND_WORK ticks of work).
//
// State `colony.rehousing`, saved as `save.rehousing` only with rehousing on: `roofs` (home id to the tick its
// roof was last mended) and `mending` (home ids whose boards are paid and wait for a worker). Everything here
// reads saved state, so a load decides the same.
const ROOF_WEAR_DAYS = 8;
const ROOF_MEND_WORK = 180;

frontierMixin(FrontierColony, class {
  rehousingOn() { return this.householdsOn() && this.upkeepOn(); }

  // The tick a home's roof was last sound from: built, turned into a cabin, mended or (I1 Process ticket 5) felted,
  // whichever is latest.
  roofSoundTick(site) {
    const cabin = site.kind === "shelter" ? this.cabins[this.shelters.indexOf(site)] : null;
    const built = cabin?.status === "commissioned" ? Math.max(site.commissionedTick, cabin.commissionedTick) : site.commissionedTick;
    return Math.max(built, this.rehousing.roofs[site.id] ?? 0, this.tarGoods.felted[site.id] ?? 0);
  }

  // A felt roof lasts FELT_WEAR_DAYS (frontier/tar-goods.js).
  roofWearTicks(site) { return Math.round((this.feltRoof(site) ? FELT_WEAR_DAYS : ROOF_WEAR_DAYS) * this.dayTicks() * 60); }

  // A worn roof leaks until it is mended.
  roofLeaks(site) {
    return this.rehousingOn() && site?.status === "commissioned" && this.tick - this.roofSoundTick(site) >= this.roofWearTicks(site);
  }

  // Mended with boards, or felt paid for it (frontier/tar-goods.js): the roof waits for a worker.
  roofPaid(site) { return this.rehousing.mending.includes(site.id) || this.tarGoods.felting.includes(site.id); }

  leakingHomes() {
    return this.rehousingOn() ? this.homeSites().filter(site => this.roofLeaks(site)) : [];
  }

  homeLabel(site) {
    if (site.kind === "bunkhouse") return `bunkhouse ${this.bunkhouses.indexOf(site) + 1}`;
    return this.bedLabel(this.shelters.indexOf(site));
  }

  // Who sleeps in a home now, in bed order.
  homeSleepers(site) {
    const names = [];
    for (let slot = 0; slot < this.bedSlots(); slot++) {
      if (this.bedSite(slot) !== site) continue;
      const name = this.bedSettler(slot);
      if (name !== null && this.workers.some(worker => worker.name === name)) names.push(name);
    }
    return names;
  }

  // A worker whose home leaks sleeps at the campfire: the leaking home, or null.
  campfireSleeper(worker) {
    if (!this.rehousingOn()) return null;
    const slot = this.bedOf(worker);
    const site = slot >= 0 ? this.bedSite(slot) : null;
    return site && this.roofLeaks(site) ? site : null;
  }

  // Boards the bench still owes for worn roofs whose mend is not yet paid (upkeepBoardsNeeded adds these).
  roofBoardsOwed() {
    return this.leakingHomes().filter(site => !this.roofPaid(site)).length * this.repairCost().Boards;
  }

  // Why growth waits on rehousing, or null.
  rehousingWait() {
    const site = this.leakingHomes()[0];
    if (!site) return null;
    const paid = this.roofPaid(site);
    return `Rehousing: the roof of ${this.homeLabel(site)} leaks, so growth waits until it is mended`
      + (paid ? "." : ` (${this.repairCost().Boards} board${this.repairCost().Boards === 1 ? "" : "s"} needed).`);
  }

  // The Crew pane and alert line: the first leaking home, who sleeps at the campfire and what the crew is doing.
  rehousingCard() {
    const site = this.leakingHomes()[0];
    if (!site) return null;
    const people = this.homeSleepers(site);
    const mender = this.workers.find(worker => worker.job?.stage === "roof" && worker.job.site === site.id);
    const label = this.homeLabel(site);
    const who = people.length ? `${people.join(" and ")} sleep${people.length === 1 ? "s" : ""} at the campfire` : "Nobody sleeps there for now";
    const fix = mender ? `${mender.name} is mending it.` : this.roofPaid(site) ? "The boards or felt are ready; the next free hand mends it."
      : `The crew needs ${this.repairCost().Boards} board${this.repairCost().Boards === 1 ? "" : "s"} to mend it.`;
    const more = this.leakingHomes().length - 1;
    return { site: site.id, tile: [...site.entrance], people,
      text: `Rehousing: the roof of ${label} leaks. ${who}. ${fix}${more > 0 ? ` ${more} more home${more === 1 ? "" : "s"} leak${more === 1 ? "s" : ""} too.` : ""} Growth waits until it is mended.` };
  }

  // Every half minute: pay the boards for each worn roof the stock stretches to.
  advanceRehousing() {
    if (!this.rehousingOn() || this.tick % 30 !== 0) return;
    for (const site of this.leakingHomes()) {
      if (this.roofPaid(site) || !this.spendBoards(this.repairCost().Boards)) continue;
      this.rehousing.mending.push(site.id);
      this.upkeep.repairs++;
      this.say("Camp", `The roof of ${this.homeLabel(site)} leaks. The boards are set aside to mend it.`);
    }
  }

  // One worker walks to a home whose boards are paid and mends its roof.
  chooseRoofWork(worker) {
    if (!this.rehousingOn() || !this.rehousing.mending.length) return false;
    const site = this.homeSites().find(entry => this.rehousing.mending.includes(entry.id)
      && !this.workers.some(other => other.job?.stage === "roof" && other.job.site === entry.id));
    if (!site || this.route(worker.tile, site.entrance) === null) return false;
    worker.job = { stage: "roof", purpose: "roof", tile: [...site.entrance], site: site.id, work: 0 };
    return true;
  }

  finishRoof(worker) {
    if (worker.job.purpose === "felt") return this.finishFelt(worker);
    const id = worker.job.site;
    worker.job = null;
    const index = this.rehousing.mending.indexOf(id);
    if (index < 0) return;
    this.rehousing.mending.splice(index, 1);
    this.rehousing.roofs[id] = this.tick;
    const site = this.homeSites().find(entry => entry.id === id);
    this.note("roof-mended", worker, { site: id });
    this.say(worker.name, `The roof of ${this.homeLabel(site)} is mended. ${this.homeSleepers(site).length ? "Everyone can sleep at home again." : "It is dry for the next settler."}`);
  }

  roofLabel(job) {
    const site = this.homeSites().find(entry => entry.id === job.site);
    return `${job.purpose === "felt" ? "Laying felt on" : "Mending"} the roof of ${site ? this.homeLabel(site) : "a home"}`;
  }

  // Save check, after the bunkhouses: roofs and mends name built homes, and each roof job a home whose boards are paid.
  loadRehousing(ctx) {
    const { record, save, tick, valid, whole } = ctx;
    if (!this.rehousingOn()) {
      valid(save.rehousing === undefined, "rehousing record");
      return;
    }
    // A save from before ticket 7 has no record: no roof has been mended yet.
    const saved = save.rehousing ?? { roofs: {}, mending: [] };
    const homes = new Map(this.homeSites().filter(site => site.status === "commissioned").map(site => [site.id, site]));
    valid(record(saved) && Object.keys(saved).length === 2 && record(saved.roofs) && Array.isArray(saved.mending)
      && Object.entries(saved.roofs).every(([id, at]) => homes.has(id) && whole(at) && at >= homes.get(id).commissionedTick && at <= tick)
      && saved.mending.every(id => homes.has(id)) && new Set(saved.mending).size === saved.mending.length
      && saved.mending.length <= (save.upkeep?.repairs ?? 0), "rehousing");
    this.rehousing = { roofs: { ...saved.roofs }, mending: [...saved.mending] };
    const jobs = (Array.isArray(ctx.workers) ? ctx.workers : []).map(worker => worker?.job).filter(job => job?.stage === "roof" && job.purpose === "roof");
    valid(jobs.every(job => typeof job.site === "string" && this.rehousing.mending.includes(job.site) && Array.isArray(job.tile)
      && frontierSameTile(homes.get(job.site).entrance, job.tile)) && new Set(jobs.map(job => job.site)).size === jobs.length, "roof job");
  }
});

function saveRehousing(ctx) {
  ctx.run.loadRehousing(ctx);
}
