"use strict";

// M5.8 Households ticket 4 `beds-bunkhouse` (with `households: true`). Housing is beds: the founders' huts
// hold the 4 founders, a shelter (or the cabin it becomes) 1 bed, and a bunkhouse BUNK_BEDS, up to
// BUNKHOUSE_CAP bunkhouses once every shelter stands (HOUSEHOLD_CREW_CAP people). Building a home no longer
// brings its settler with it: a finished home is an empty bed, saved as such on its record, and a settler
// walks in from the map edge to take it once food allows (`advanceHousing`). When every bed is taken and food
// would allow one more, growth waits on housing with a named reason (`housingWait`), and the camp goal
// builds the next shelter, then a bunkhouse (frontier/growth.js `campPlan`).
//
// Bed slots: shelter i is slot i and its own record says who sleeps there (`settler`, `occupants`,
// `vacantSince`, as Stakes ticket 3 already saves for a settler who left); bunkhouse j bed b is slot
// SHELTER_CAP + j * BUNK_BEDS + b, kept in `bunkhouse.beds[b]`. The crew stays in slot order (founders,
// shelters, bunkhouse beds), so a load rebuilds it in the same order. Everything here reads saved state.

// A settler walks in from the nearest map edge, at most this many tiles out from the bed they take.
const ARRIVAL_WALK = 40;
// The station that makes each part of a bunkhouse's bill.
const HOUSING_STATION_ITEM = Object.freeze({ bench: "Boards", kiln: "Bricks", glassworks: "Glass", joinery: "Furniture" });

frontierMixin(FrontierColony, class {
  // A bunkhouse is brick, glazed and furnished, so it needs those chains as well as households.
  bunkhouseOn() {
    return this.householdsOn() && this.brickOn() && this.glassOn() && this.comfortsOn();
  }

  // Every building people sleep in: shelters, then bunkhouses.
  homeSites() {
    return [...this.shelters, ...this.bunkhouses];
  }

  bedSite(slot) {
    return slot < SHELTER_CAP ? this.shelters[slot] ?? null : this.bunkhouses[Math.floor((slot - SHELTER_CAP) / BUNK_BEDS)] ?? null;
  }

  // The record that says who sleeps in a bed: the shelter itself, or a bunkhouse's bed entry.
  bedRecord(slot) {
    if (slot < SHELTER_CAP) return this.shelters[slot] ?? null;
    return this.bedSite(slot)?.beds?.[(slot - SHELTER_CAP) % BUNK_BEDS] ?? null;
  }

  // Bed slots that can exist so far.
  bedSlots() {
    return SHELTER_CAP + this.bunkhouses.length * BUNK_BEDS;
  }

  // Who sleeps in bed `slot` now: null when it is empty or not built.
  bedSettler(slot) {
    if (slot < SHELTER_CAP) return this.shelterSettler(slot);
    return this.bedSite(slot)?.status === "commissioned" ? this.bedRecord(slot)?.settler ?? null : null;
  }

  // The bed a settler sleeps in, or -1 for a founder (the camp huts).
  bedOf(worker) {
    for (let slot = 0; slot < this.bedSlots(); slot++) if (this.bedSettler(slot) === worker.name) return slot;
    return -1;
  }

  // Beds in built homes, the founders' huts included.
  bedCount() {
    const built = sites => sites.filter(site => site.status === "commissioned").length;
    return FRONTIER_CREW.length + built(this.shelters) + built(this.bunkhouses) * BUNK_BEDS;
  }

  // The first built bed nobody sleeps in that can still take someone (a bed takes SETTLER_OCCUPANTS people over time), or -1.
  freeBed() {
    // Households ticket 5: a bed kept for a pending birth or held by a child is not free (frontier/families.js).
    const held = this.heldBeds();
    for (let slot = 0; slot < this.bedSlots(); slot++) {
      const record = this.bedRecord(slot);
      if (this.bedSite(slot)?.status === "commissioned" && record.settler === null && (record.occupants ?? 1) < SETTLER_OCCUPANTS
        && !held.has(slot)) return slot;
    }
    return -1;
  }

  bedLabel(slot) {
    if (slot >= SHELTER_CAP) return `bunkhouse ${Math.floor((slot - SHELTER_CAP) / BUNK_BEDS) + 1}`;
    return `${this.cabins[slot]?.status === "commissioned" ? "cabin" : "shelter"} ${slot + 1}`;
  }

  // A finished home is empty beds until settlers walk in.
  emptyBeds(site) {
    const bed = { occupants: 0, settler: null, vacantSince: this.tick };
    if (site.kind === "bunkhouse") site.beds = Array.from({ length: BUNK_BEDS }, () => ({ ...bed }));
    else Object.assign(site, bed);
  }

  // Why nobody can join the crew right now, or null when a settler may walk in.
  householdArrivalWait() {
    if (this.farm?.status !== "commissioned") return "Waiting for the farm.";
    if (this.peopleCount() >= HOUSEHOLD_CREW_CAP) return `The camp is full: ${HOUSEHOLD_CREW_CAP} people is the most it can house for now.`;
    if (this.freeBed() < 0) return this.housingWait();
    if (this.kitDemand()) return "A bed is free, but a tool kit is owed first.";
    return this.householdShelterWait();
  }

  // Full housing: the reason growth waits, in plain words.
  housingWait() {
    const beds = this.bedCount();
    const full = `Every bed is taken: ${this.peopleCount()} people in ${beds} bed${beds === 1 ? "" : "s"}.`;
    const going = this.homeSites().find(site => site.status !== "commissioned");
    if (going) return `${full} ${going.id} is going up.`;
    const bill = cost => Object.entries(cost).map(([item, count]) => `${count} ${item.toLowerCase()}`).join(", ");
    if (this.shelters.length < SHELTER_CAP) return `${full} The next shelter (1 bed) needs ${bill(SHELTER_COST)}.`;
    if (!this.bunkhouseOn() || this.bunkhouses.length >= BUNKHOUSE_CAP) return `${full} The camp cannot house anyone else yet.`;
    const short = Object.entries(BUNKHOUSE_COST).map(([item, count]) => [item, count - this.campStock(item)]).filter(([, lack]) => lack > 0);
    return `${full} A bunkhouse (${BUNK_BEDS} beds) needs ${bill(BUNKHOUSE_COST)}`
      + (short.length ? `; still short of ${short.map(([item, lack]) => `${lack} ${item.toLowerCase()}`).join(", ")}.` : ".");
  }

  // The next bunkhouse, once every shelter stands, every bed is taken and food allows one more person.
  bunkhousePlan(food, fed) {
    if (!this.bunkhouseOn() || this.shelters.length < SHELTER_CAP || this.bunkhouses.length >= BUNKHOUSE_CAP || this.buildVetoed("bunkhouse")
      || !food.ready || !fed || this.freeBed() >= 0 || this.kitDemand() || this.peopleCount() >= HOUSEHOLD_CREW_CAP
      || !this.campAffordable(BUNKHOUSE_COST)) return null;
    return { kind: "bunkhouse", why: `Every bed is taken: ${this.peopleCount()} people in ${this.bedCount()} beds, and food allows one more. `
      + `A bunkhouse near camp sleeps ${BUNK_BEDS} (bunkhouse ${this.bunkhouses.length + 1} of ${BUNKHOUSE_CAP}).` };
  }

  // Bunkhouses whose bill the stations should make: those built or going up, plus the next once every shelter
  // and bunkhouse so far stands.
  bunkhousesBilled() {
    if (!this.bunkhouseOn()) return 0;
    const next = this.shelters.length >= SHELTER_CAP && this.homeSites().every(site => site.status === "commissioned");
    return Math.min(BUNKHOUSE_CAP, this.bunkhouses.length + Number(next));
  }

  // What the next bunkhouse still needs of an item: all of its bill before it is marked, then what is neither staged nor
  // on the way. Kept back from the caravan (market.js tradeReserve) and made by its station (housingBatches).
  housingOwed(item) {
    const need = BUNKHOUSE_COST[item];
    if (!need || !this.bunkhouseOn()) return 0;
    const site = this.bunkhouses.find(entry => entry.status === "supplying");
    if (site) return Math.max(0, need - site.staged[item] - this.campClaims(site, item));
    return this.bunkhousesBilled() > this.bunkhouses.length ? need : 0;
  }

  // Extra batches a station makes for the next bunkhouse: what it is owed beyond free stock and the station's output.
  housingBatches(kind) {
    const item = HOUSING_STATION_ITEM[kind];
    const owed = item ? this.housingOwed(item) : 0;
    const site = kind === "bench" ? this.bench : this.industry[kind];
    if (!owed || site?.status !== "commissioned") return 0;
    const short = owed - this.freeStock(item) - (site.output ?? 0);
    return short > 0 ? Math.ceil(short / (kind === "bench" ? BOARDS_PER_BATCH : industryBatchOut(kind))) : 0;
  }

  // Households: is an expansion slot still open for another stockpile (its 2 x 2 clear of buildings, doorways, deposits and the
  // campfire)? Homes and stations near camp can cover the slots, and a stockpile wanted with nowhere to go used to hold every
  // later camp building (fields, shelters, the bunkhouse) behind it for good. Route checks are left to the placement.
  expansionSiteOpen() {
    const doors = [this.project, this.bench, this.farm, this.workshop, this.power?.generator, ...(this.power?.poles ?? []), ...this.extraPiles,
      ...Object.values(this.industry), this.district?.site, this.market.post, ...this.fields, ...this.homeSites()].filter(Boolean).map(site => site.entrance);
    const blocked = this.blockedTiles();
    return (this.map.sites.expansion ?? []).some(tile => frontierFootprint(tile, STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point =>
      this.walkable(point, undefined, blocked) && !frontierSameTile(point, this.map.camp) && !doors.some(door => frontierSameTile(door, point))
        && !this.nodes.some(node => frontierSameTile(node.tile, point))));
  }

  // Where a settler starts walking: the nearest map edge with a way to their bed, at most ARRIVAL_WALK steps out.
  arrivalStart(target) {
    const { width, height } = this.map;
    const edge = [];
    for (let x = 0; x < width; x++) edge.push([x, 0], [x, height - 1]);
    for (let y = 1; y < height - 1; y++) edge.push([0, y], [width - 1, y]);
    const blocked = this.blockedTiles();
    const near = edge.filter(tile => this.walkable(tile, undefined, blocked))
      .sort((a, b) => Math.abs(a[0] - target[0]) + Math.abs(a[1] - target[1]) - Math.abs(b[0] - target[0]) - Math.abs(b[1] - target[1]));
    for (const tile of near.slice(0, 12)) {
      const route = this.route(tile, target, undefined, false);
      if (route) return [tile, ...route][Math.max(0, route.length - ARRIVAL_WALK)];
    }
    return [...target];
  }

  // Once a sim minute: a settler walks in to the first free bed when food allows, one at a time.
  advanceHousing() {
    if (!this.householdsOn() || this.tick % 60 !== 0 || this.workers.some(worker => worker.job?.stage === "arrive")) return;
    if (this.householdArrivalWait() !== null) return;
    const slot = this.freeBed();
    const site = this.bedSite(slot);
    const record = this.bedRecord(slot);
    Object.assign(record, { occupants: record.occupants + 1, settler: this.settlerEntry(slot, record.occupants)[0], vacantSince: null });
    const settler = this.addSettler(site, slot, true);
    this.note("settler-arrived", settler, { site: site.id });
    this.say("Camp", `${settler.name} is walking in from the edge of the map with a set of hand tools, to take the free bed in ${this.bedLabel(slot)}. `
      + `The crew is ${this.workers.length}.`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "settler arrived";
  }

  // The walk in ends at the bed's door.
  finishArrival(worker) {
    worker.job = null;
    const slot = this.bedOf(worker);
    this.say(worker.name, `Made it. I have a bed in ${slot >= 0 ? this.bedLabel(slot) : "camp"}, so put me to work.`);
  }

  // Save check: bunkhouses, in order, each on its own 2 x 2, and who sleeps in each bed. Run after shelters and cabins,
  // so the crew is rebuilt in slot order before the workers are checked.
  loadBunkhouses(ctx) {
    const { bench, farm, project, record, save, tick, valid, validateSite, whole } = ctx;
    const bunkhouses = save.bunkhouses ?? [];
    valid(Array.isArray(bunkhouses) && bunkhouses.length <= BUNKHOUSE_CAP && (!bunkhouses.length || this.bunkhouseOn()
      && this.shelters.length === SHELTER_CAP && this.shelters.every(site => site.status === "commissioned")), "bunkhouses");
    for (const [index, site] of bunkhouses.entries()) {
      validateSite(site, [site?.tile ?? [-1, -1]], BUNKHOUSE_COST, STOCKPILE_SIZE, STOCKPILE_SIZE, "bunkhouse site");
      const footprint = frontierFootprint(site.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, site.orientation);
      const doors = [project, bench, farm, ...this.extraPiles, ...Object.values(this.industry), this.workshop, this.power.generator,
        ...this.power.poles, this.district?.site, ...this.fields, ...this.homeSites()].filter(Boolean).map(entry => entry.entrance);
      valid(site.id === `bunkhouse-${index + 1}` && site.kind === "bunkhouse" && site.proposedTick >= this.shelters.at(-1).commissionedTick
        && (index === 0 || bunkhouses[index - 1].status === "commissioned" && site.proposedTick >= bunkhouses[index - 1].commissionedTick)
        && footprint.every(tile => !this.blockedTiles().has(frontierKey(tile)) && this.walkable(tile)
          && !frontierSameTile(tile, this.map.camp) && !this.nodes.some(node => frontierSameTile(node.tile, tile))
          && !doors.some(door => frontierSameTile(door, tile))), "bunkhouse");
      valid(site.status === "commissioned" ? Array.isArray(site.beds) && site.beds.length === BUNK_BEDS && site.beds.every((bed, b) => record(bed)
        && Object.keys(bed).length === 3 && whole(bed.occupants) && bed.occupants <= SETTLER_OCCUPANTS
        && (bed.settler === null ? whole(bed.vacantSince) && bed.vacantSince >= site.commissionedTick && bed.vacantSince <= tick
          : bed.occupants >= 1 && bed.settler === this.settlerEntry(SHELTER_CAP + index * BUNK_BEDS + b, bed.occupants - 1)[0] && bed.vacantSince === null))
        : site.beds === undefined, "bunkhouse beds");
      this.bunkhouses.push(site);
      this.cache.clear();
      if (!this.closedTiles.size) valid(doors.every(door => this.route(door, site.entrance) !== null), "bunkhouse entrance");
      this.cache.clear();
      this.navigationRevision++;
      for (const [b, bed] of (site.beds ?? []).entries()) if (bed.settler !== null) this.addSettler(site, SHELTER_CAP + index * BUNK_BEDS + b);
    }
  }
});
