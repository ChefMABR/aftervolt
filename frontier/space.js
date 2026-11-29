"use strict";

// Space survey (pitch step 3, ticket 1). Read-only: nothing here changes ticks, state or saves.
// When the pressure goal waits on PRESSURE_DRY ("The crew needs new land"), the survey compares
// the responses to running out of land and says which one the crew would take:
//   compact   take down a structure that does nothing now and get part of its cost back
//   clear     clear untouched land near camp; each biome gives a little of one item
//   trade     buy what is short from the caravan at the trade post (M5 ticket 3, spaceTrade)
//   district  propose a new district past the map edge, which needs the operator's approval
// The crew tries the cheapest local response first. A district is the answer only when clearing
// the land in reach cannot cover the item that ran dry and the caravan cannot be paid for it.
const SPACE_VERDICTS = Object.freeze({
  recommended: "recommended", possible: "possible", declined: "declined", waiting: "not needed yet",
});

// Clearing (space ticket 2): a worker with Tools clears one untouched tile, which becomes a
// small deposit of its biome's item and wears Tools by one use. On v6 each biome gives its own
// item; v5 has no biome grid, so its land is scrub.
const SPACE_CLEAR_RADIUS = 20;
const SPACE_CLEAR_WORK = 240;
const SPACE_CLEAR_YIELD = Object.freeze({
  timber: Object.freeze({ Wood: 3 }), foundry: Object.freeze({ Ore: 2 }), brine: Object.freeze({ Stone: 2 }),
  silt: Object.freeze({ Clay: 1 }), scrub: Object.freeze({ Wood: 1 }),
});
const SPACE_CLEAR_LABEL = Object.freeze({ ...FRONTIER_BIOMES, scrub: "Scrub" });
const SPACE_ITEMS = Object.freeze(["Wood", "Ore", "Stone", "Clay"]);

function spaceOption(id, label, verdict, fields, reason) {
  return { id, label, verdict, verdictLabel: SPACE_VERDICTS[verdict], ...fields, reason };
}

function spaceAmounts(amounts) {
  const text = SPACE_ITEMS.filter(item => amounts[item] > 0).map(item => `${amounts[item]} ${item.toLowerCase()}`);
  return text.length ? text.join(", ") : "nothing";
}

frontierMixin(FrontierColony, class {
  // active: whether the crew needs new land. By default it is read from the last decision; the
  // goal check passes its own fresh answer, and the space goal counts as needing land.
  spaceSurvey(active = this.spaceNeeded()) {
    const kits = Math.max(1, this.kitDemand(true));
    const need = this.kitRawNeed(kits) ?? { wood: 0, ore: 0 };
    const short = [["Wood", need.wood], ["Ore", need.ore]].map(([item, count]) => {
      const have = this.pressureOnHand(item) + this.pressureDeposits(item);
      return { item, need: count, have, missing: Math.max(0, count - have) };
    }).filter(entry => entry.missing > 0);
    const compact = this.spaceCompact(short);
    const clear = this.spaceClear(short);
    const trade = this.spaceTrade(short);
    const local = [compact, clear, trade].find(option => option.covers) ?? null;
    const district = spaceOption("district", "Propose a new district", "possible", { covers: true, needsOperator: true },
      local ? `Not needed while ${local.label.toLowerCase()} covers the shortfall.`
        : `Fresh deposits past the map edge. Needs your approval before the crew opens it.`);
    const recommended = !active || !short.length ? null : local?.id ?? "district";
    for (const option of [compact, clear, trade, district]) {
      if (!active || !short.length) option.verdict = option.id === "district" || option.covers ? "waiting" : "declined";
      else if (option.id === recommended) option.verdict = "recommended";
      else if (option.id === "district") option.verdict = "declined";
      option.verdictLabel = SPACE_VERDICTS[option.verdict];
    }
    const missing = short.map(entry => `${entry.missing} ${entry.item.toLowerCase()}`).join(" and ");
    const summary = !active ? "Land is not short. The survey runs when the crew needs new land."
      : !short.length ? "The crew is waiting on new land, but stock and deposits cover the kits owed."
      : `${kits} tool kit${kits === 1 ? "" : "s"} owed and ${missing} short. ${[compact, clear, trade, district].find(option => option.id === recommended).label}.`;
    return { active, kits, short, options: [compact, clear, trade, district], recommended, summary };
  }

  spaceNeeded() {
    const decision = this.continuity.decision;
    return ["space", "district"].includes(this.continuity.active?.kind)
      || decision?.chosen === "wait" && (decision.why === PRESSURE_DRY || decision.why === TRADE_WAITING || DISTRICT_WAITS.includes(decision.why));
  }

  // The space goal's reason: "1 wood short for 2 tool kits. Clearing timber verge near camp."
  spaceWhy(survey) {
    const missing = survey.short.map(entry => `${entry.missing} ${entry.item.toLowerCase()}`).join(" and ");
    const items = survey.short.map(entry => entry.item);
    const biomes = Object.keys(SPACE_CLEAR_YIELD).filter(biome => items.some(item => SPACE_CLEAR_YIELD[biome][item]))
      .filter(biome => survey.options[1].biomes[biome]).map(biome => SPACE_CLEAR_LABEL[biome].toLowerCase());
    return `${missing} short for ${survey.kits} tool kit${survey.kits === 1 ? "" : "s"}. Clearing ${biomes.join(" and ") || "land"} near camp.`;
  }

  // An idle worker with Tools clears the nearest tile whose biome gives a short item, while the
  // clears already under way do not yet cover the shortfall. Households ticket 12: outside the space goal, the stone or
  // clay the next shelter lacks (housingShort, frontier/households.js) is cleared for the same way.
  chooseClearing(worker) {
    if (!worker.cargo.Tools || worker.energy < 48) return false;
    const short = this.continuity.active?.kind === "space" ? this.spaceSurvey(true).short : this.housingShort();
    if (!short.length) return false;
    const clearing = this.workers.filter(member => member.job?.stage === "clear");
    const wanted = short.filter(entry => clearing.reduce((sum, member) =>
      sum + (member.job.item === entry.item ? member.job.count : 0), 0) < entry.missing).map(entry => entry.item);
    if (!wanted.length) return false;
    const taken = new Set(clearing.map(member => frontierKey(member.job.tile)));
    const [x, y] = worker.tile;
    const options = this.spaceClearTiles().flatMap(({ tile, biome }) => {
      const [item, count] = Object.entries(SPACE_CLEAR_YIELD[biome])[0];
      return wanted.includes(item) && !taken.has(frontierKey(tile))
        ? [{ tile, biome, item, count, minimum: Math.abs(x - tile[0]) + Math.abs(y - tile[1]) }] : [];
    }).sort((a, b) => a.minimum - b.minimum || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
    let best = null;
    let nearest = Infinity;
    for (const option of options) {
      if (option.minimum >= nearest) break;
      const path = this.route(worker.tile, option.tile);
      if (!path) continue;
      best = option;
      nearest = path.length;
    }
    if (!best) return false;
    worker.job = { stage: "clear", purpose: "clear-land", tile: [...best.tile], biome: best.biome, item: best.item, count: best.count, work: 0 };
    return true;
  }

  // A finished clear: the tile becomes a deposit the crew gathers like any other.
  finishClearing(worker) {
    const { tile, biome, item, count } = worker.job;
    const node = { id: `cleared-${tile[0]}-${tile[1]}`, item, tile: [...tile], capacity: count, remaining: count,
      recovery: 0, recoveryTick: null, gathered: 0, biome, cleared: this.tick };
    this.nodes.push(node);
    this.note("land-cleared", worker, { node: node.id, item, count, biome, tile: [...tile] });
    this.say(worker.name, `Cleared ${SPACE_CLEAR_LABEL[biome].toLowerCase()} at ${tile.join(",")}. ${count} ${item.toLowerCase()} to gather.`);
    worker.job = null;
    this.wearTools(worker);
    this.continuity.dirty = "land cleared";
  }

  // A structure that does nothing now: an extra stockpile that holds nothing and is owed nothing,
  // while the other piles have room for everything it could hold. Taking one down returns half
  // its cost.
  spaceCompact(short) {
    const piles = this.piles();
    const idle = this.extraPiles.filter(pile => pile.status === "commissioned" && pile.inventory
      && countSlots(pile.inventory) === 0 && this.stockpileFree(pile.id) === STOCKPILE_CAPACITY
      && piles.reduce((sum, other) => sum + (other !== pile && other.inventory ? this.stockpileFree(other.id) : 0), 0) >= STOCKPILE_CAPACITY);
    const salvage = Object.fromEntries(SPACE_ITEMS.map(item => [item, idle.length * Math.floor((EXTRA_COST[item] ?? 0) / 2)]));
    const covers = short.length > 0 && short.every(entry => salvage[entry.item] >= entry.missing);
    const reason = !idle.length ? "Every built structure is still in use."
      : `Taking down ${idle.length} empty storage yard${idle.length === 1 ? "" : "s"} returns ${spaceAmounts(salvage)}`
        + (covers ? ", which covers the shortfall." : ", not what is short.");
    return spaceOption("compact", "Compact the layout", covers ? "possible" : "declined",
      { covers, needsOperator: false, structures: idle.map(pile => pile.id), yield: salvage }, reason);
  }

  // Untouched land within SPACE_CLEAR_RADIUS of camp: not water, a deposit, a structure, a
  // building site (with a one-tile margin, since its turn is not chosen yet) or the camp itself.
  // The fixed part of the clearing rules: map land within SPACE_CLEAR_RADIUS of camp, not water,
  // not one of the map's deposits, a building site (with a one-tile margin, since its turn is not
  // chosen yet) or the camp itself. Returns the tile's biome, or null. Saves check cleared land
  // with this alone, so a tile closed or built round after it was cleared still loads.
  spaceClearBiome([x, y]) {
    const { width, height, camp } = this.map;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height
      || Math.abs(x - camp[0]) + Math.abs(y - camp[1]) > SPACE_CLEAR_RADIUS || this.map.water(x, y) || this.map.cliff?.(x, y)
      || Math.abs(x - camp[0]) <= 1 && Math.abs(y - camp[1]) <= 1
      || this.map.nodes.some(([, , nx, ny]) => nx === x && ny === y)
      || Object.values(this.map.sites).some(sites => sites.some(([sx, sy]) => x >= sx - 1 && x <= sx + 4 && y >= sy - 1 && y <= sy + 4))) return null;
    const biome = this.map.biomeAt ? this.map.biomeAt(x, y) : "scrub";
    return SPACE_CLEAR_YIELD[biome] ? biome : null;
  }

  spaceClearTiles() {
    const key = `${this.navigationRevision}|${this.nodes.length}|${[...this.closedTiles].join(";")}|${this.structureFootprints().length}|${this.fogKey()}`;
    if (this.spaceTileCache?.key === key) return this.spaceTileCache.tiles;
    const { width, height, camp } = this.map;
    const taken = new Set();
    const mark = ([x, y]) => taken.add(x + "," + y);
    for (const node of this.nodes) mark(node.tile);
    for (const box of this.structureFootprints()) frontierFootprint(box.tile, box.width, box.depth, box.orientation).forEach(mark);
    for (const sites of Object.values(this.map.sites)) for (const [sx, sy] of sites) {
      for (let dy = -1; dy <= 4; dy++) for (let dx = -1; dx <= 4; dx++) mark([sx + dx, sy + dy]);
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mark([camp[0] + dx, camp[1] + dy]);
    // Like the pressure ledger, v5 and v6 maps with no closed tiles are one open region. Anywhere
    // else, only land a worker can walk to counts: one flood fill from the crew's tiles.
    let reachable = null;
    if (this.configuration.generatorVersion < 5 || this.closedTiles.size) {
      reachable = new Set();
      const queue = this.workers.map(worker => worker.nextTile || worker.tile).filter(tile => this.walkable(tile));
      for (const tile of queue) reachable.add(frontierKey(tile));
      while (queue.length) {
        const [qx, qy] = queue.shift();
        for (const next of [[qx + 1, qy], [qx - 1, qy], [qx, qy + 1], [qx, qy - 1]]) {
          if (reachable.has(frontierKey(next)) || !this.walkable(next)) continue;
          reachable.add(frontierKey(next));
          queue.push(next);
        }
      }
    }
    const tiles = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (Math.abs(x - camp[0]) + Math.abs(y - camp[1]) > SPACE_CLEAR_RADIUS || taken.has(x + "," + y)
        || this.map.water(x, y) || this.map.cliff?.(x, y) || this.closedTiles.has(x + "," + y) || reachable && !reachable.has(x + "," + y) || !this.tileKnown([x, y])) continue;
      const biome = this.map.biomeAt ? this.map.biomeAt(x, y) : "scrub";
      if (SPACE_CLEAR_YIELD[biome]) tiles.push({ tile: [x, y], biome });
    }
    // Not saved: a cache of the scan, rebuilt whenever structures, routes or deposits change.
    Object.defineProperty(this, "spaceTileCache", { value: { key, tiles }, writable: true, configurable: true, enumerable: false });
    return tiles;
  }

  spaceClear(short) {
    const tiles = this.spaceClearTiles();
    const biomes = {};
    const yields = Object.fromEntries(SPACE_ITEMS.map(item => [item, 0]));
    for (const { biome } of tiles) {
      biomes[biome] = (biomes[biome] ?? 0) + 1;
      for (const [item, count] of Object.entries(SPACE_CLEAR_YIELD[biome])) yields[item] += count;
    }
    const covers = short.length > 0 && short.every(entry => yields[entry.item] >= entry.missing);
    const tilesNeeded = short.reduce((sum, entry) => {
      const per = Math.max(0, ...Object.keys(biomes).map(biome => SPACE_CLEAR_YIELD[biome][entry.item] ?? 0));
      return sum + (per ? Math.ceil(entry.missing / per) : 0);
    }, 0);
    const land = Object.entries(biomes).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([biome, count]) => `${count} ${SPACE_CLEAR_LABEL[biome].toLowerCase()}`).join(", ");
    const lacking = short.filter(entry => yields[entry.item] < entry.missing).map(entry => entry.item.toLowerCase());
    const reason = !tiles.length ? `No untouched land within ${SPACE_CLEAR_RADIUS} tiles of camp.`
      : `${tiles.length} tiles within ${SPACE_CLEAR_RADIUS} of camp (${land}) would give ${spaceAmounts(yields)}`
        + (!short.length ? "." : covers ? `. About ${tilesNeeded} cleared tile${tilesNeeded === 1 ? " covers" : "s cover"} the shortfall.`
          : `, not enough ${lacking.join(" or ")}.`);
    return spaceOption("clear", "Clear land", covers ? "possible" : "declined",
      { covers, needsOperator: false, tiles: tiles.length, biomes, yield: yields, tilesNeeded }, reason);
  }
});

// District proposal (space ticket 3). When clearing cannot cover the item that ran dry, the crew
// marks a waystation site on the map edge nearest camp, stages its kit there, and asks the
// operator to open a new district past that edge. Nothing opens without the operator's Approve.
//   staging   the crew is carrying the waystation kit to the edge
//   awaiting  the kit is staged and food is ready; waiting for Approve or Decline
//   declined  the operator said no; the proposal rests SPACE_DISTRICT_REST sim days
//   approved  the operator said yes; the crew builds the waystation (ticket 4)
//   open      the waystation is built and the district's deposits can be gathered
const WAYSTATION_COST = Object.freeze({ Wood: 4, Stone: 6 });
const SPACE_DISTRICT_REST = 3;
const SPACE_EDGES = Object.freeze(["north", "east", "south", "west"]);
const SPACE_DISTRICT_STATES = Object.freeze({
  staging: "staging the kit", awaiting: "awaiting your approval", declined: "declined", approved: "approved",
  open: "open",
});
const DISTRICT_WAITING = "The waystation kit is staged. Waiting for your approval to open a new district.";
const DISTRICT_RESTING = "You declined the district. The crew waits before asking again.";
const DISTRICT_APPROVED = "District approved. The crew opens it from the waystation.";
const DISTRICT_OPEN_DRY = "The new district is worked out too. The crew needs more land.";
const DISTRICT_WAITS = Object.freeze([DISTRICT_WAITING, DISTRICT_RESTING, DISTRICT_APPROVED, DISTRICT_OPEN_DRY]);

frontierMixin(FrontierColony, class {
  // Candidate waystation tiles: land one tile in from each map edge, the six nearest camp on each
  // edge. Fixed by the map alone, so a save can check its site against the same list.
  spaceEdgeSites() {
    if (this.spaceEdgeCache) return this.spaceEdgeCache;
    const { width, height, camp } = this.map;
    const mapNodes = new Set(this.map.nodes.map(([, , x, y]) => x + "," + y));
    const land = (x, y) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].every(([px, py]) =>
      px >= 0 && py >= 0 && px < width && py < height && !this.map.water(px, py) && !this.map.cliff?.(px, py) && !mapNodes.has(px + "," + py));
    const lines = {
      north: Array.from({ length: width - 2 }, (_, i) => [i, 1]), south: Array.from({ length: width - 2 }, (_, i) => [i, height - 3]),
      west: Array.from({ length: height - 2 }, (_, i) => [1, i]), east: Array.from({ length: height - 2 }, (_, i) => [width - 3, i]),
    };
    const distance = ([x, y]) => Math.abs(x - camp[0]) + Math.abs(y - camp[1]);
    const sites = SPACE_EDGES.flatMap(edge => lines[edge].filter(([x, y]) => land(x, y))
      .sort((a, b) => distance(a) - distance(b) || a[0] - b[0] || a[1] - b[1]).slice(0, 6));
    Object.defineProperty(this, "spaceEdgeCache", { value: sites, writable: true, configurable: true, enumerable: false });
    return sites;
  }

  spaceEdgeOf([x, y]) {
    const { width, height } = this.map;
    return y === 1 ? "north" : y === height - 3 ? "south" : x === 1 ? "west" : x === width - 3 ? "east" : null;
  }

  districtSponsor() {
    return this.workers.find(worker => worker.name === this.district?.site.sponsor) ?? null;
  }

  districtStaged() {
    const site = this.district?.site;
    return Boolean(site) && Object.entries(WAYSTATION_COST).every(([item, count]) => site.staged[item] === count);
  }

  districtClaims(item) {
    return this.workers.reduce((sum, { job }) => sum + (job?.purpose === "district-supply" && job.item === item ? job.count : 0), 0);
  }

  // A new proposal: the best waystation site the crew can reach. Returns false when none fits.
  proposeDistrict(item, reason) {
    if (!this.available("waystation")) return false;
    const sponsor = this.workers.find(worker => !worker.job && !worker.nextTile) ?? this.workers[0];
    const choice = this.chooseFootprint("waystation", [], this.spaceEdgeSites());
    if (!choice) return false;
    const edge = this.spaceEdgeOf(choice.tile);
    this.district = { status: "staging", edge, item, reason, proposedTick: this.tick, decidedTick: null, restUntil: null,
      site: { tile: choice.tile, entrance: choice.entrance, orientation: choice.orientation, sponsor: sponsor.name, reason,
        proposedTick: this.tick, status: "supplying", staged: { Wood: 0, Stone: 0 }, work: 0, trips: 0 } };
    this.cache.clear();
    this.navigationRevision++;
    this.note("district-proposed", sponsor, { edge, item, tile: [...choice.tile] });
    this.say(sponsor.name, `${reason} I marked a waystation site on the ${edge} edge. We will stage its kit there and ask you to open a new district.`);
    return true;
  }

  // Staging work: carry the waystation kit to the edge, from storage first, else from deposits.
  chooseDistrictWork(worker) {
    const district = this.district;
    if (this.continuity.active?.kind !== "district" || district?.status !== "staging") return false;
    const site = district.site;
    if (this.route(worker.tile, site.entrance) === null) return false;
    for (const [item, cost] of Object.entries(WAYSTATION_COST)) {
      const missing = cost - site.staged[item] - this.districtClaims(item);
      if (missing <= 0) continue;
      const count = Math.min(missing, 3, FRONTIER_CAPACITY - countSlots(worker.cargo));
      if (count <= 0) return false;
      const options = this.piles().flatMap(pile => {
        if (!pile.inventory) return [];
        const quantity = Math.min(count, this.freeStock(item, pile.id));
        if (quantity <= 0) return [];
        const approach = this.route(worker.tile, pile.entrance);
        const delivery = this.route(pile.entrance, site.entrance);
        return approach && delivery ? [{ pile, quantity, distance: approach.length + delivery.length }] : [];
      }).sort((a, b) => a.distance - b.distance);
      if (options.length) {
        const { pile, quantity } = options[0];
        worker.job = { stage: "pickup", purpose: "district-supply", item, count: quantity, work: 0, ...this.pileRef(pile) };
        return true;
      }
      if (this.chooseGather(worker, item, count, "district-supply")) return true;
    }
    return false;
  }

  deliverDistrict(worker) {
    const { item, count } = worker.job;
    const site = this.district.site;
    site.staged[item] += count;
    site.trips++;
    this.note("district-staged", worker, { item, count });
    if (this.districtStaged()) this.continuity.dirty = "waystation kit staged";
  }

  // Operator commands, like requestSpareTool: each is taken only while the crew is waiting on it.
  approveDistrict() {
    if (this.district?.status !== "awaiting") return false;
    Object.assign(this.district, { status: "approved", decidedTick: this.tick });
    this.note("district-approved", this.districtSponsor(), { edge: this.district.edge });
    this.say("Operator", `Approved: open a new district past the ${this.district.edge} edge.`);
    this.continuity.dirty = "district approved";
    return true;
  }

  declineDistrict() {
    if (this.district?.status !== "awaiting") return false;
    Object.assign(this.district, { status: "declined", decidedTick: this.tick,
      restUntil: this.tick + this.dayTicks() * 60 * SPACE_DISTRICT_REST });
    this.note("district-declined", this.districtSponsor(), { edge: this.district.edge });
    this.say("Operator", "Declined the new district for now.");
    this.continuity.dirty = "district declined";
    return true;
  }

  // The readiness card: what the crew proposes, why, and what is still missing.
  districtCard() {
    const district = this.district;
    if (!district) return null;
    const site = district.site;
    const kit = Object.entries(WAYSTATION_COST).map(([item, count]) => `${item} ${site.staged[item]}/${count}`).join(", ");
    const food = this.foodReserve();
    const missing = [
      !this.districtStaged() && `stage the kit (${kit})`,
      !food.ready && "build up food for the trip",
    ].filter(Boolean);
    return { status: district.status, statusLabel: SPACE_DISTRICT_STATES[district.status], edge: district.edge, item: district.item,
      reason: district.reason, tile: [...site.tile], kit, ready: !missing.length, missing,
      canDecide: district.status === "awaiting",
      restDays: district.status === "declined" ? Math.max(0, Math.ceil((district.restUntil - this.tick) / (this.dayTicks() * 60))) : 0 };
  }
});

// Opening the district (space ticket 4). After Approve, the crew builds the waystation from its
// staged kit. Past it lies a neighbouring district: a fixed set of deposits made from the seed
// and the edge, gathered at the waystation's entrance. A gather there takes SPACE_DISTRICT_TRIP
// more work ticks, the walk there and back out of sight, and then hauls home like any other.
const SPACE_DISTRICT_TRIP = 1200;
const SPACE_DISTRICT_ITEMS = Object.freeze([["Ore", 28], ["Wood", 28], ["Stone", 16]]);

frontierMixin(FrontierColony, class {
  // The district's deposits: fixed by the seed and the edge, so a save can check them.
  districtDeposits(edge = this.district?.edge) {
    const random = frontierRandom((this.configuration.seed ^ Math.imul(SPACE_EDGES.indexOf(edge) + 1, 0x2545f491)) >>> 0);
    return SPACE_DISTRICT_ITEMS.map(([item, base]) => ({ id: `district-${edge}-${item.toLowerCase()}`, item, capacity: base + random(9) }));
  }

  // A worker gathering in the district is away past the edge, and is not drawn on the map.
  workerAway(worker) {
    const job = worker.job;
    return job?.stage === "gather" && job.work > 0 && !worker.nextTile && String(job.node).startsWith("district-");
  }

  gatherWork(node) {
    return this.workTicks(105) + (node?.district ? SPACE_DISTRICT_TRIP : 0);
  }

  // Building the waystation once the operator approves. It takes priority over other work, since
  // the operator asked for it.
  chooseWaystationWork(worker) {
    const district = this.district;
    if (district?.status !== "approved") return false;
    const site = district.site;
    if (!["supplying", "building"].includes(site.status) || this.route(worker.tile, site.entrance) === null) return false;
    if (this.workers.some(member => member.job?.purpose === "waystation-build")) return false;
    site.status = "building";
    worker.job = { stage: "build", purpose: "waystation-build", work: 0 };
    return true;
  }

  openDistrict(worker) {
    const district = this.district;
    district.site.status = "commissioned";
    district.site.commissionedTick = this.tick;
    district.status = "open";
    for (const { id, item, capacity } of this.districtDeposits()) {
      this.nodes.push({ id, item, tile: [...district.site.entrance], capacity, remaining: capacity, recovery: 0,
        recoveryTick: null, gathered: 0, district: district.edge });
    }
    this.note("district-opened", worker, { edge: district.edge });
    const found = this.districtDeposits().map(({ item, capacity }) => `${capacity} ${item.toLowerCase()}`).join(", ");
    this.say(worker.name, `The ${district.edge} waystation is up. Past the edge we found ${found}. Trips take a while.`);
    this.continuity.dirty = "district opened";
  }
});
