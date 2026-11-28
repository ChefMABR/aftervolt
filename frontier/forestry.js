"use strict";

// Forestry: a felled wood stand sometimes leaves tree seeds, and the crew plants them on open
// timber ground near the old stands, where they grow back into stands it can cut again. This
// makes wood renewable instead of tied to clearing land or opening a district. A planted stand
// is a wood node from the moment it goes in (so no building is placed over it), with nothing to
// cut until it has grown. The "replant" goal in goals.js opens and closes the planting.
const GROVE_WOOD = 4;            // wood a grown planted stand gives
const GROVE_GROW_DAYS = 2;       // sim days from seed to a stand that can be cut
const GROVE_CAP = 8;             // planted stands at most (a felled one is replanted in place)
const GROVE_SPREAD = 2;          // tiles (king moves) from a wood stand, standing or felled
const GROVE_RADIUS = 18;         // tiles (Manhattan) from camp, the same reach as moving stands
const TREE_PLANT_WORK = 60;      // work ticks to plant one seed
const FORESTRY_REST_DAYS = 0.5;  // the replant goal rests this long after it closes
const TREE_SEED_DROPS = Object.freeze([0, 1, 1, 2]);
const GROVE_STAGES = Object.freeze(["seedling", "sapling", "young tree"]);

function frontierForestry() {
  return { seeds: 0, dropped: 0 };
}

// None of these events re-check goals on their own: the periodic check picks them up, so seeds
// and growth do not shift what the crew does mid-tick.
frontierMixin(FrontierColony, class {
  // Seeds a felled stand leaves: 0, 1 or 2, fixed by the map seed, the stand and how much wood it
  // has given, so a replay or a loaded save drops the same seeds. Scrub (1 wood) leaves none.
  treeSeedsFrom(node) {
    if (node.item !== "Wood" || node.capacity < 3) return 0;
    let hash = 2166136261;
    for (const char of `${this.configuration.seed}|${node.id}|${node.gathered}`) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return TREE_SEED_DROPS[hash % TREE_SEED_DROPS.length];
  }

  keepTreeSeeds(worker, node) {
    const count = this.treeSeedsFrom(node);
    if (!count) return;
    this.forestry.seeds += count;
    this.forestry.dropped += count;
    this.note("seeds-kept", worker, { node: node.id, count });
    this.say(worker.name, `The felled stand at ${node.tile.join(",")} left ${count} tree seed${count === 1 ? "" : "s"}. We can plant ${count === 1 ? "it" : "them"} on open ground.`);
  }

  // Land a stand can stand on: on the map, not water, not under a building. A closed route does not
  // matter (the operator can close a planted tile later), so saves check this, not walkable().
  plantGround(tile) {
    const [x, y] = tile;
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.map.width && y < this.map.height
      && !this.map.water(x, y) && !this.map.cliff?.(x, y) && !this.blockedTiles().has(frontierKey(tile));
  }

  groves() {
    return this.nodes.filter(node => node.planted !== undefined);
  }

  // "seedling", "sapling" or "young tree" while it grows, then "grown" or "felled".
  groveStage(node) {
    if (node.readyTick === null) return node.remaining ? "grown" : "felled";
    const share = (this.tick - node.planted) / Math.max(1, node.readyTick - node.planted);
    return GROVE_STAGES[Math.min(GROVE_STAGES.length - 1, Math.max(0, Math.floor(share * GROVE_STAGES.length)))];
  }

  // M6 Research ticket 8: Coppicing grows a stand in COPPICE_GROW_DAYS (frontier/first-techs.js).
  growTicks() {
    return Math.round(this.dayTicks() * 60 * (this.coppiceOn() ? COPPICE_GROW_DAYS : GROVE_GROW_DAYS));
  }

  plantingJobs() {
    return this.workers.filter(worker => worker.job?.stage === "replant");
  }

  // Ground a seed can go in: a felled planted stand (replanted in place), or, while fewer than
  // GROVE_CAP stands are planted, open land near camp within GROVE_SPREAD of a wood stand, on
  // timber or scrub where the map has biomes. It keeps clear of buildings, their reserved sites,
  // deposits and the camp itself, like clearing land does.
  plantSites() {
    const groves = this.groves();
    // With Coppicing known a felled stand regrows from its stump, so it needs no seed.
    const felled = this.coppiceOn() ? [] : groves.filter(node => node.readyTick === null && !node.remaining && !this.nodeClaims(node));
    const key = `${this.navigationRevision}|${this.nodes.length}|${[...this.closedTiles].join(";")}|${this.structureFootprints().length}|${this.fogKey()}`;
    let open = this.plantTileCache?.key === key ? this.plantTileCache.tiles : null;
    if (!open) {
      const { width, height, camp } = this.map;
      const taken = new Set();
      const mark = ([x, y]) => taken.add(x + "," + y);
      for (const node of this.nodes) mark(node.tile);
      for (const box of this.structureFootprints()) frontierFootprint(box.tile, box.width, box.depth, box.orientation).forEach(mark);
      for (const sites of Object.values(this.map.sites)) for (const [sx, sy] of sites) {
        for (let dy = -1; dy <= 4; dy++) for (let dx = -1; dx <= 4; dx++) mark([sx + dx, sy + dy]);
      }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mark([camp[0] + dx, camp[1] + dy]);
      const stands = this.nodes.filter(node => node.item === "Wood" && node.planted === undefined && !node.district);
      const blocked = this.blockedTiles();
      open = [];
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (Math.abs(x - camp[0]) + Math.abs(y - camp[1]) > GROVE_RADIUS || taken.has(x + "," + y)
          || !this.walkable([x, y], undefined, blocked) || !this.tileKnown([x, y])) continue;
        if (this.map.biomeAt && !["timber", "scrub"].includes(this.map.biomeAt(x, y))) continue;
        if (stands.some(node => Math.max(Math.abs(node.tile[0] - x), Math.abs(node.tile[1] - y)) <= GROVE_SPREAD)) open.push([x, y]);
      }
      // Not saved: a cache of the scan, rebuilt whenever structures, routes or deposits change.
      Object.defineProperty(this, "plantTileCache", { value: { key, tiles: open }, writable: true, configurable: true, enumerable: false });
    }
    const jobs = this.plantingJobs();
    const busy = new Set(this.workers.filter(worker => ["replant", "clear"].includes(worker.job?.stage))
      .map(worker => frontierKey(worker.job.tile)));
    const fresh = jobs.filter(worker => !groves.some(node => frontierSameTile(node.tile, worker.job.tile))).length;
    const room = groves.length + fresh < GROVE_CAP;
    return [...felled.map(node => node.tile), ...(room ? open : [])].filter(tile => !busy.has(frontierKey(tile)));
  }

  // Why the crew would plant now, or null: seeds kept and ground to put them in.
  forestryPlan() {
    const seeds = this.forestry.seeds;
    if (!seeds || !this.plantSites().length) return null;
    const standing = this.nodes.reduce((sum, node) => sum + (node.item === "Wood" ? node.remaining : 0), 0);
    const growing = this.groves().filter(node => node.readyTick !== null).length;
    return { why: `${seeds} tree seed${seeds === 1 ? "" : "s"} kept from felled stands, and only ${standing} wood is left standing. `
      + `Planting ${seeds === 1 ? "it" : "them"} on open timber ground grows stand${seeds === 1 ? "" : "s"} of ${this.groveWood()} wood in about ${this.coppiceOn() ? COPPICE_GROW_DAYS : GROVE_GROW_DAYS} day${this.coppiceOn() ? "" : "s"}`
      + `${growing ? ` (${growing} already growing)` : ""}.` };
  }

  // While the replant goal is open, a rested worker takes a seed from the camp's store and plants
  // it on the nearest open ground it can walk to.
  choosePlanting(worker) {
    if (this.continuity.active?.kind !== "replant" || !this.forestry.seeds || worker.energy < 48) return false;
    const [x, y] = worker.tile;
    const options = this.plantSites().map(tile => ({ tile, minimum: Math.abs(x - tile[0]) + Math.abs(y - tile[1]) }))
      .sort((a, b) => a.minimum - b.minimum || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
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
    this.forestry.seeds--;
    worker.job = { stage: "replant", purpose: "replant", tile: [...best.tile], work: 0 };
    return true;
  }

  // A seed in the ground: a new planted stand, or a felled one starting over. If a building took
  // the tile meanwhile, the seed goes back to the store.
  finishPlanting(worker) {
    const tile = worker.job.tile;
    worker.job = null;
    const grove = this.groves().find(node => frontierSameTile(node.tile, tile));
    const readyTick = this.tick + this.growTicks();
    const wood = this.groveWood();
    const coppiced = node => wood === GROVE_WOOD ? {} : { coppiced: (node?.coppiced ?? 0) + 1 };
    if (grove && grove.readyTick === null && !grove.remaining) {
      Object.assign(grove, { capacity: wood, planted: this.tick, readyTick, plantings: grove.plantings + 1, ...coppiced(grove) });
    } else if (!grove && this.walkable(tile) && !this.nodes.some(node => frontierSameTile(node.tile, tile))
      && !this.workers.some(member => member.job?.stage === "clear" && frontierSameTile(member.job.tile, tile))) {
      this.nodes.push({ id: `grove-${tile[0]}-${tile[1]}`, item: "Wood", tile: [...tile], capacity: wood, remaining: 0,
        recovery: 0, recoveryTick: null, gathered: 0, planted: this.tick, readyTick, plantings: 1, ...coppiced(null) });
    } else {
      this.forestry.seeds++;
      return;
    }
    const id = `grove-${tile[0]}-${tile[1]}`;
    this.note("tree-planted", worker, { node: id, tile: [...tile] });
    this.say(worker.name, `Planted a tree seed at ${tile.join(",")}. It should be a stand of ${wood} wood in about ${this.coppiceOn() ? COPPICE_GROW_DAYS : GROVE_GROW_DAYS} day${this.coppiceOn() ? "" : "s"}.`);
  }

  // Each tick: a planted stand whose time has come is grown and can be cut.
  advanceForestry() {
    this.advanceCoppice();
    for (const node of this.nodes) {
      if (node.planted === undefined || node.readyTick === null || node.readyTick > this.tick) continue;
      node.readyTick = null;
      node.remaining = node.capacity;
      this.note("stand-grown", null, { node: node.id });
      this.say("Camp", `The stand planted at ${node.tile.join(",")} has grown. ${node.capacity} wood to cut.`);
    }
  }

  // One line for the observer: seeds held and what is planted.
  forestryLine() {
    const groves = this.groves();
    const { seeds, dropped } = this.forestry;
    if (!dropped && !groves.length) return "";
    const count = stage => groves.filter(node => this.groveStage(node) === stage).length;
    const growing = groves.length - count("grown") - count("felled");
    return `Forestry · ${seeds} tree seed${seeds === 1 ? "" : "s"} kept (${dropped} from felled stands). `
      + `${groves.length} planted: ${growing} growing, ${count("grown")} grown, ${count("felled")} felled again.`;
  }
});
