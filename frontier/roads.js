"use strict";

// I2 Freight ticket 2: gravel roads (docs/context/freight.md). With roads on (freight, research, Roads known) the crew
// pays for gravel on the most walked tiles (traffic, frontier/freight.js) and a free hand lays it (job stage `road`).
// - One hand at a time (ranked before lab work in crew.js decide) lays a paid tile, or fetches 3 stone into storage when
//   none is paid, a tile is worth paving and the deposits hold ROAD_STONE_LEFT stone.
// - Paying: every half minute, while fewer than ROAD_PAID_MAX tiles wait, the busiest walkable known tile with at least
//   ROAD_MIN_STEPS steps on it gets Grit 2 (the leach's co-product) or, past a stone reserve, Stone 1, taken from storage.
// - Walking: a worker on a road tile walks ROAD_SPEED times as fast (half as much again with one foot on it).
// - Roads never block anything: a site may be built over one (the tile stays laid, under the building), and a paid tile
//   built over is laid at once (its gravel is under the floor).
// State `colony.roads`, saved as `save.roads` only with freight on: `tiles` laid, `paid` (tiles waiting for a worker),
// `stone` and `grit` spent (stone + grit / 2 is every tile laid or paid), and `traffic` (the count roads plan from).
const ROAD_SPEED = 1.5;
const ROAD_MIN_STEPS = 12;
const ROAD_CAP = 80;
const ROAD_PAID_MAX = 4;
const ROAD_STONE = 1;
const ROAD_GRIT = 2;
const ROAD_STONE_RESERVE = 4;
// Stone is gathered for roads only while this much is left in deposits (a stone-poor map keeps it for buildings).
const ROAD_STONE_LEFT = 30;
const ROAD_WORK = 60;

const frontierRoads = () => ({ tiles: [], paid: [], stone: 0, grit: 0 });

frontierMixin(FrontierColony, class {
  roadsOn() { return this.freightOn() && this.researchOn() && this.available("road"); }

  // The laid tiles as a Set of keys, rebuilt only when a tile is laid.
  roadSet() {
    const roads = this.roads;
    if (this.roadCache?.count !== roads.tiles.length) {
      Object.defineProperty(this, "roadCache", { value: { count: roads.tiles.length, keys: new Set(roads.tiles.map(frontierKey)) },
        writable: true, configurable: true, enumerable: false });
    }
    return this.roadCache.keys;
  }

  roadAt(tile) { return this.roads.tiles.length > 0 && this.roadSet().has(frontierKey(tile)); }

  // How much faster a worker walks this step: full speed on a road, half the gain with one foot on it.
  roadPace(worker) {
    if (!this.roads.tiles.length) return 1;
    const on = [worker.tile, worker.nextTile].filter(Boolean).filter(tile => this.roadAt(tile)).length;
    return on === 2 || on === 1 && !worker.nextTile ? ROAD_SPEED : on === 1 ? (1 + ROAD_SPEED) / 2 : 1;
  }

  // The next tile worth paving, or null: busiest first, walkable, known, not laid or paid, outside blueprints.
  roadCandidate() {
    const taken = new Set([...this.roadSet(), ...this.roads.paid.map(frontierKey)]);
    const reserved = this.blueprints.length ? this.blueprintTiles() : null;
    // Every tile walked enough, so paved and reserved tiles never hide the next one.
    for (const { tile } of this.busiestTiles(Infinity, ROAD_MIN_STEPS)) {
      const key = frontierKey(tile);
      if (taken.has(key) || reserved?.has?.(key) || !this.walkable(tile) || this.bridgeAt(tile) || !this.tileKnown(tile)) continue;
      return tile;
    }
    return null;
  }

  // Grit first (it is waste to the leach), stone only past the reserve. Returns the item paid, or null.
  payRoad() {
    if (this.freeStock("Grit") >= ROAD_GRIT) {
      for (let count = 0; count < ROAD_GRIT; count++) this.takeStored("Grit");
      this.roads.grit += ROAD_GRIT;
      return "Grit";
    }
    if (this.freeStock("Stone") >= ROAD_STONE + ROAD_STONE_RESERVE) {
      this.takeStored("Stone");
      this.roads.stone += ROAD_STONE;
      return "Stone";
    }
    return null;
  }

  advanceRoads() {
    if (this.tick % 30 !== 0 || !this.freightOn()) return;
    const roads = this.roads;
    // A paid tile a site now covers is laid under it (its worker, if any, gave up in step).
    for (const tile of [...roads.paid]) if (!this.walkable(tile) && !this.workers.some(({ job }) => job?.stage === "road" && frontierSameTile(job.tile, tile))) this.layRoad(tile);
    if (!this.roadsOn() || roads.paid.length >= ROAD_PAID_MAX || roads.tiles.length + roads.paid.length >= ROAD_CAP) return;
    const tile = this.roadCandidate();
    if (!tile || !this.payRoad()) return;
    roads.paid.push([...tile]);
    if (!roads.tiles.length && roads.paid.length === 1 && roads.stone + roads.grit <= ROAD_GRIT) {
      this.note("roads-begun", null, { tile: [...tile] });
      this.say("Camp", "The crew starts laying gravel on the paths it walks most.");
    }
  }

  // A free hand lays the paid tile nearest them, or, with none paid and a tile worth paving, fetches stone into storage.
  chooseRoadWork(worker) {
    if (this.workers.some(({ job }) => job?.stage === "road")) return false;
    if (!this.roads.paid.length) return this.chooseRoadStone(worker);
    const options = this.roads.paid.map(tile => ({ tile, path: this.route(worker.tile, tile) })).filter(option => option.path)
      .sort((a, b) => a.path.length - b.path.length);
    if (!options.length) return false;
    worker.job = { stage: "road", purpose: "road", tile: [...options[0].tile], work: 0 };
    return true;
  }

  chooseRoadStone(worker) {
    if (!this.roadsOn() || this.freeStock("Grit") >= ROAD_GRIT || this.freeStock("Stone") >= ROAD_STONE + ROAD_STONE_RESERVE
      || this.claimed("storage", "Stone") > 0 || this.roads.tiles.length >= ROAD_CAP) return false;
    if (this.nodes.reduce((sum, node) => sum + (node.item === "Stone" && !node.district ? node.remaining : 0), 0) < ROAD_STONE_LEFT) return false;
    if (!this.roadCandidate()) return false;
    const pile = this.piles().find(entry => entry.inventory && this.stockpileFree(entry.id) >= 3 && this.route(worker.tile, entry.entrance) !== null);
    return Boolean(pile) && this.chooseGather(worker, "Stone", 3, "storage", pile);
  }

  layRoad(tile) {
    const roads = this.roads;
    roads.paid = roads.paid.filter(other => !frontierSameTile(other, tile));
    if (!this.roadAt(tile)) roads.tiles.push([...tile]);
  }

  finishRoad(worker) {
    this.layRoad(worker.job.tile);
    worker.job = null;
  }

  roadLabel(job) { return `Laying gravel at (${job.tile.join(", ")})`; }

  // The save block: traffic as [index, count] pairs of the tiles walked.
  roadsState() {
    const counts = this.freightTrafficGrid();
    const traffic = [];
    for (let index = 0; index < counts.length; index++) if (counts[index]) traffic.push(index, counts[index]);
    return { ...this.roads, tiles: this.roads.tiles.map(tile => [...tile]), paid: this.roads.paid.map(tile => [...tile]),
      traffic: { day: this.freightTraffic.day, counts: traffic } };
  }
});

// Load section, early (road jobs and the stone and grit accounting read it): the block only with freight on; tiles on
// the map, on land and unique; every tile laid or paid was paid for; the traffic grid as saved.
function saveRoadsBlock(ctx) {
  const { pair, record, run, save, valid, whole } = ctx;
  if (!run.freightOn()) {
    valid(save.roads === undefined, "roads record");
    return;
  }
  const saved = save.roads ?? { ...frontierRoads(), traffic: { day: 0, counts: [] } };
  const { width, height } = run.map;
  const onLand = tile => pair(tile) && tile[0] >= 0 && tile[1] >= 0 && tile[0] < width && tile[1] < height && run.surface(tile[0], tile[1]) === "land";
  valid(record(saved) && Object.keys(saved).join() === "tiles,paid,stone,grit,traffic" && Array.isArray(saved.tiles) && Array.isArray(saved.paid)
    && whole(saved.stone) && whole(saved.grit) && saved.grit % ROAD_GRIT === 0 && [...saved.tiles, ...saved.paid].every(onLand)
    && new Set([...saved.tiles, ...saved.paid].map(frontierKey)).size === saved.tiles.length + saved.paid.length
    && saved.paid.length <= ROAD_PAID_MAX && saved.tiles.length + saved.paid.length <= ROAD_CAP
    && saved.stone / ROAD_STONE + saved.grit / ROAD_GRIT === saved.tiles.length + saved.paid.length, "roads record");
  const traffic = saved.traffic;
  valid(record(traffic) && Object.keys(traffic).join() === "day,counts" && whole(traffic.day) && Array.isArray(traffic.counts)
    && traffic.counts.length % 2 === 0 && traffic.counts.every(whole)
    && traffic.counts.every((value, index) => index % 2 ? value > 0 && value <= FREIGHT_TRAFFIC_CAP : value < width * height), "road traffic");
  run.roads = { tiles: saved.tiles.map(tile => [...tile]), paid: saved.paid.map(tile => [...tile]), stone: saved.stone, grit: saved.grit };
  const counts = new Uint16Array(width * height);
  for (let index = 0; index < traffic.counts.length; index += 2) counts[traffic.counts[index]] = traffic.counts[index + 1];
  Object.defineProperty(run, "freightTraffic", { value: { day: traffic.day, counts }, writable: true, configurable: true, enumerable: false });
}

// Load check for one road job (saveJob): roads on and its tile paid.
function validRoadJob(run, job, ctx) {
  const { between, pair } = ctx;
  const paced = work => run.workTicks(work);
  return run.freightOn() && job.purpose === "road" && pair(job.tile) && run.roads.paid.some(tile => frontierSameTile(tile, job.tile))
    && between(job.work, 0, paced(ROAD_WORK)) && job.work < paced(ROAD_WORK) && Object.keys(job).length === 4;
}
