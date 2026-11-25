"use strict";

// Space survey (pitch step 3, ticket 1). Read-only: nothing here changes ticks, state or saves.
// When the pressure goal waits on PRESSURE_DRY ("The crew needs new land"), the survey compares
// the three responses to running out of land and says which one the crew would take:
//   compact   take down a structure that does nothing now and get part of its cost back
//   clear     clear untouched land near camp; each biome gives a little of one item
//   district  propose a new district past the map edge, which needs the operator's approval
// The crew tries the cheapest local response first. A district is the answer only when clearing
// the land in reach cannot cover the item that ran dry.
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
    const local = [compact, clear].find(option => option.covers) ?? null;
    const district = spaceOption("district", "Propose a new district", "possible", { covers: true, needsOperator: true },
      local ? `Not needed while ${local.label.toLowerCase()} covers the shortfall.`
        : `Fresh deposits past the map edge. Needs your approval before the crew opens it.`);
    const recommended = !active || !short.length ? null : local?.id ?? "district";
    for (const option of [compact, clear, district]) {
      if (!active || !short.length) option.verdict = option.id === "district" || option.covers ? "waiting" : "declined";
      else if (option.id === recommended) option.verdict = "recommended";
      else if (option.id === "district") option.verdict = "declined";
      option.verdictLabel = SPACE_VERDICTS[option.verdict];
    }
    const missing = short.map(entry => `${entry.missing} ${entry.item.toLowerCase()}`).join(" and ");
    const summary = !active ? "Land is not short. The survey runs when the crew needs new land."
      : !short.length ? "The crew is waiting on new land, but stock and deposits cover the kits owed."
      : `${kits} tool kit${kits === 1 ? "" : "s"} owed and ${missing} short. ${[compact, clear, district].find(option => option.id === recommended).label}.`;
    return { active, kits, short, options: [compact, clear, district], recommended, summary };
  }

  spaceNeeded() {
    const decision = this.continuity.decision;
    return this.continuity.active?.kind === "space"
      || decision?.chosen === "wait" && decision.why === PRESSURE_DRY;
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
  // clears already under way do not yet cover the shortfall.
  chooseClearing(worker) {
    if (this.continuity.active?.kind !== "space" || !worker.cargo.Tools || worker.energy < 48) return false;
    const survey = this.spaceSurvey(true);
    const clearing = this.workers.filter(member => member.job?.stage === "clear");
    const wanted = survey.short.filter(entry => clearing.reduce((sum, member) =>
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
      || Math.abs(x - camp[0]) + Math.abs(y - camp[1]) > SPACE_CLEAR_RADIUS || this.map.water(x, y)
      || Math.abs(x - camp[0]) <= 1 && Math.abs(y - camp[1]) <= 1
      || this.map.nodes.some(([, , nx, ny]) => nx === x && ny === y)
      || Object.values(this.map.sites).some(sites => sites.some(([sx, sy]) => x >= sx - 1 && x <= sx + 4 && y >= sy - 1 && y <= sy + 4))) return null;
    const biome = this.map.biomeAt ? this.map.biomeAt(x, y) : "scrub";
    return SPACE_CLEAR_YIELD[biome] ? biome : null;
  }

  spaceClearTiles() {
    const key = `${this.navigationRevision}|${this.nodes.length}|${[...this.closedTiles].join(";")}|${this.structureFootprints().length}`;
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
        || this.map.water(x, y) || this.closedTiles.has(x + "," + y) || reachable && !reachable.has(x + "," + y)) continue;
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
