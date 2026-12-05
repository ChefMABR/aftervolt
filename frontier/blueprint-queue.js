"use strict";

// P1 ticket 4 `blueprint-queue`: the build queue the Build pane shows (display in build-queue.js). One list
// of what is going up: the operator's waiting blueprints in order, then every marked site under way, the
// operator's own and the crew's proposals (field, shelter, cabin, stockpile, M5.6 stations). The operator can
// cancel any of them: staged materials (and what a worker was carrying to it) go back to storage, the
// workers drop the job, and a crew proposal is not made again for a day (`buildVetoes`, saved only while one
// is active, so a run that never cancels saves as before). Plan: docs/context/player-tools.md.
const VETO_KINDS = Object.freeze(["stockpile", "field", "shelter", "cabin", "bunkhouse", ...STATION_KINDS]);
// Kinds a hold can name in a save: the cancellable ones, and the process stations a failed site search holds off (industry.js).
const HOLD_KINDS = Object.freeze([...VETO_KINDS, ...PROCESS_KINDS, "rack", "transmitter"]);
const ORDERED_PREFIX = "You ordered";

frontierMixin(FrontierColony, class {
  // Is a crew proposal of this kind on hold because the operator cancelled one, or because research
  // has not unlocked it yet (M6 research-locks)?
  buildVetoed(kind) {
    return (this.buildVetoes[kind] ?? 0) > this.tick || !this.available(kind);
  }

  // The vetoes that still hold, for the save.
  activeVetoes() {
    return Object.fromEntries(Object.entries(this.buildVetoes).filter(([, until]) => until > this.tick));
  }

  // Save check for `save.buildVetoes`.
  validVetoes(block, tick) {
    return Boolean(block) && typeof block === "object" && !Array.isArray(block) && Object.keys(block).length > 0
      && Object.entries(block).every(([kind, until]) => HOLD_KINDS.includes(kind) && Number.isSafeInteger(until) && until > tick
        && until <= tick + this.dayTicks() * 60);
  }

  // Did the operator order this site (it carries the order's words as its reason)?
  buildOrdered(site) {
    return site.operator === true || String(site.reason).startsWith(ORDERED_PREFIX);
  }

  // Every marked site the operator can cancel: under way, not yet commissioned. The camp's stockpile only
  // when the camp goal asked for it (the logistics goal's stockpile is tied to its goal).
  buildSites() {
    const sites = this.campSites().filter(site => site.status !== "commissioned").map(site => ({ id: site.id, kind: site.kind, site, cost: this.campCost(site.kind) }));
    for (const pile of this.extraPiles) if (!pile.inventory && pile.camp) sites.push({ id: pile.id, kind: "stockpile", site: pile, cost: EXTRA_COST });
    for (const kind of STATION_KINDS) {
      const site = this.industry[kind];
      if (site && site.status !== "commissioned") sites.push({ id: kind, kind, site, cost: INDUSTRY[kind].cost });
    }
    return sites;
  }

  // The Build pane's list. Each row: { id, source: "operator" | "crew", kind, label, tile, state, text, progress, order, cancellable, movable }.
  // `state` is waiting, skipped, staging or building; `progress` is 0 to 1 or null; `order` is the line number of a waiting blueprint.
  buildQueue() {
    const rows = [];
    const buildTicks = this.workTicks(180);
    for (const { id, kind, site, cost } of this.buildSites()) {
      const total = Object.values(cost).reduce((sum, count) => sum + count, 0);
      const have = Object.keys(cost).reduce((sum, item) => sum + (site.staged[item] ?? 0), 0);
      const needs = Object.entries(cost).map(([item, count]) => [item, count - (site.staged[item] ?? 0)]).filter(([, lack]) => lack > 0);
      const building = site.status === "building";
      rows.push({ id, source: this.buildOrdered(site) ? "operator" : "crew", kind, label: BLUEPRINT_LABEL[kind], tile: [...site.tile],
        state: building ? "building" : "staging",
        text: building ? `Building ${Math.round(site.work / buildTicks * 100)}%.`
          : `Staging ${have} of ${total} items${needs.length ? `, still needs ${needs.map(([item, lack]) => `${lack} ${item.toLowerCase()}`).join(" and ")}` : ""}.`,
        progress: building ? site.work / buildTicks : have / total, order: null, cancellable: true, movable: false });
    }
    const food = this.blueprints.length ? this.foodReserve() : null;
    for (const entry of this.blueprintList()) {
      const why = this.blueprintWhy(entry, food);
      rows.push({ id: entry.id, source: "operator", kind: entry.kind, label: BLUEPRINT_LABEL[entry.kind], tile: [...entry.tile],
        state: why?.startsWith("Skipped") ? "skipped" : "waiting", text: why ?? "Next: the crew builds it when it has a free pair of hands.",
        progress: null, order: entry.order, cancellable: true, movable: true });
    }
    return rows;
  }

  // The workers whose job belongs to this site (supplying it, carrying to it or building it).
  buildJobs({ id, kind }) {
    return this.workers.filter(({ job }) => job && (job.targetSite === id || job.targetPile === id
      || STATION_KINDS.includes(kind) && job.machine === kind && ["industry-supply", "industry"].includes(job.purpose)));
  }

  // Operator command: cancel what is under way. `{ ok, refunded }` or `{ ok: false, reason }`. Nothing changes
  // unless storage has room for everything that goes back.
  cancelBuild(id) {
    const found = this.buildSites().find(entry => entry.id === id);
    if (!found) return { ok: false, reason: "That is not under way any more." };
    const { kind, site } = found;
    const jobs = this.buildJobs(found);
    const refund = {};
    const give = (item, count) => { if (count > 0) refund[item] = (refund[item] ?? 0) + count; };
    for (const [item, count] of Object.entries(site.staged)) give(item, count);
    for (const worker of jobs) if (worker.job.stage === "deliver" && worker.cargo[worker.job.item] >= worker.job.count) give(worker.job.item, worker.job.count);
    const piles = this.piles().filter(pile => pile.inventory);
    const total = Object.values(refund).reduce((sum, count) => sum + count, 0);
    if (total > piles.reduce((sum, pile) => sum + Math.max(0, this.stockpileFree(pile.id)), 0)) {
      return { ok: false, reason: "Storage is full: the staged materials would have nowhere to go. Clear some space first." };
    }
    for (const worker of jobs) {
      if (worker.job.stage === "deliver" && worker.cargo[worker.job.item] >= worker.job.count) worker.cargo[worker.job.item] -= worker.job.count;
      worker.job = null;
    }
    for (const [item, count] of Object.entries(refund)) {
      let left = count;
      for (const pile of piles) {
        const put = Math.min(left, Math.max(0, this.stockpileFree(pile.id)));
        pile.inventory[item] += put;
        left -= put;
      }
    }
    if (kind === "stockpile") this.extraPiles.splice(this.extraPiles.indexOf(site), 1);
    else if (STATION_KINDS.includes(kind)) this.industry[kind] = null;
    else {
      const list = kind === "field" ? this.fields : kind === "cabin" ? this.cabins : kind === "bunkhouse" ? this.bunkhouses : this.shelters;
      list.splice(list.indexOf(site), 1);
    }
    const goal = this.continuity.active;
    if (goal?.kind === "camp" && goal.site === id) {
      this.finishFollowOn(`The operator cancelled ${id}; its materials went back to storage.`);
      this.continuity.campCooldown = this.tick + Math.round(this.dayTicks() * 60 * CAMP_REST_DAYS);
    }
    const ordered = this.buildOrdered(site);
    if (!ordered) this.buildVetoes[kind] = this.tick + this.dayTicks() * 60;
    this.cache.clear();
    this.navigationRevision++;
    this.say("Operator", `Cancelled: ${BLUEPRINT_LABEL[kind].toLowerCase()} at ${site.tile.join(",")}.`);
    this.say(this.workers.find(worker => worker.name === site.sponsor)?.name ?? this.workers[0].name,
      `Understood. ${total ? `The ${total} staged item${total === 1 ? "" : "s"} went back to storage. ` : ""}${ordered ? "" : "We will not propose another for a day."}`.trim());
    this.continuity.dirty = "operator cancelled a build";
    return { ok: true, refunded: total };
  }
});
