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

// Survey only: the clearing job, its yields per tile and its tool wear arrive in the clear-land
// ticket. On v6 each biome gives its own item; v5 has no biome grid, so its land is scrub.
const SPACE_CLEAR_RADIUS = 20;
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
  spaceSurvey() {
    const active = this.continuity.decision?.chosen === "wait" && this.continuity.decision.why === PRESSURE_DRY;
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
  spaceClearTiles() {
    const { width, height, camp } = this.map;
    const taken = new Set();
    const mark = ([x, y]) => taken.add(x + "," + y);
    for (const node of this.nodes) mark(node.tile);
    for (const box of this.structureFootprints()) frontierFootprint(box.tile, box.width, box.depth, box.orientation).forEach(mark);
    for (const sites of Object.values(this.map.sites)) for (const [sx, sy] of sites) {
      for (let dy = -1; dy <= 4; dy++) for (let dx = -1; dx <= 4; dx++) mark([sx + dx, sy + dy]);
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mark([camp[0] + dx, camp[1] + dy]);
    const tiles = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (Math.abs(x - camp[0]) + Math.abs(y - camp[1]) > SPACE_CLEAR_RADIUS || taken.has(x + "," + y)
        || this.map.water(x, y) || this.closedTiles.has(x + "," + y)) continue;
      const biome = this.map.biomeAt ? this.map.biomeAt(x, y) : "scrub";
      if (SPACE_CLEAR_YIELD[biome]) tiles.push({ tile: [x, y], biome });
    }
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
