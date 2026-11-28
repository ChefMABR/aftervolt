"use strict";

// M6 Research ticket 9 `fog-scouts`. With `fog: true` the map beyond the start is unknown: the crew knows a disc of
// FOG_START tiles round camp and the camp plan's fixed sites, and each worker sees FOG_WALK tiles round where they
// stand. Known tiles are saved (`save.fog.known`, one bit per tile). The crew plans only on known ground: it gathers
// only from known deposits (kitchen.js `nodeOpen`), and marks buildings, clearings and plantings only on known tiles
// (colony.js `chooseFootprint`, `spaceClearTiles`, `plantSites`). The map edge's waystation and trade post sites are
// the road in, so they are always open.
// Nothing buildable today is locked: when every source of an item the map holds is out of sight, a free worker walks
// out to the nearest edge of the known ground and looks round (job stage `scout`, SCOUT_SIGHT), one at a time. Field
// survey's scout post (`industry.scout`, SCOUT_COST) sends idle hands out from it, SCOUT_CAP at once, and they see
// further (SCOUT_POST_SIGHT), until all the ground they can walk to is known.
// Art: fog-art.js (the soft fog edge in the underlay, Canvas and WebGL; the scout post; the scout's pack).
const FOG_START = 14;
const FOG_SITE_SIGHT = 2;
const FOG_WALK = 5;
const SCOUT_SIGHT = 6;
const SCOUT_POST_SIGHT = 8;
const SCOUT_WORK = 40;
const SCOUT_CAP = 2;
// A scout sets out only rested.
const SCOUT_ENERGY = 60;

// Tiles within `radius` of `[cx, cy]` on a `width` by `height` map, as indices (a round disc).
function fogDisc([cx, cy], radius, width, height) {
  const tiles = [];
  for (let y = Math.max(0, cy - radius); y <= Math.min(height - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(width - 1, cx + radius); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius + radius) tiles.push(y * width + x);
    }
  }
  return tiles;
}

// One bit per tile, packed eight to a byte and written as base64 (the save's `fog.known`).
function fogEncode(known) {
  let text = "";
  for (let i = 0; i < known.length; i += 8) {
    let byte = 0;
    for (let bit = 0; bit < 8 && i + bit < known.length; bit++) if (known[i + bit]) byte |= 1 << bit;
    text += String.fromCharCode(byte);
  }
  return btoa(text);
}

// The tiles a saved `fog.known` string marks, or null when it is not one for this many tiles (padding bits must be 0).
function fogDecode(value, tiles) {
  if (typeof value !== "string") return null;
  let text;
  try { text = atob(value); } catch { return null; }
  if (text.length !== Math.ceil(tiles / 8) || btoa(text) !== value) return null;
  const known = new Uint8Array(tiles);
  for (let i = 0; i < text.length; i++) {
    const byte = text.charCodeAt(i);
    for (let bit = 0; bit < 8; bit++) {
      if (!(byte & 1 << bit)) continue;
      if (i * 8 + bit >= tiles) return null;
      known[i * 8 + bit] = 1;
    }
  }
  return known;
}

frontierMixin(FrontierColony, class {
  fogOn() { return this.configuration.fog === true; }

  // What the crew knows at the start: the disc round camp and a little round each of the camp plan's fixed sites.
  fogStart() {
    const { width, height } = this.map;
    const known = new Uint8Array(width * height);
    for (const index of fogDisc(this.map.camp, FOG_START, width, height)) known[index] = 1;
    for (const sites of Object.values(this.map.sites)) for (const [x, y] of sites) {
      for (const index of fogDisc([x + 1, y + 1], FOG_SITE_SIGHT, width, height)) known[index] = 1;
    }
    return known;
  }

  // The known tiles, made on first use. `revision` (never saved) counts reveals, for caches and the art.
  fogKnown() {
    if (!this.fog) this.setFog(this.fogStart());
    return this.fog.known;
  }

  // Kept off the colony's own keys, like the other derived caches; the save writes it as `fog`.
  setFog(known) {
    Object.defineProperty(this, "fog", { value: { known, revision: 1 }, writable: true, configurable: true, enumerable: false });
  }

  tileKnown([x, y]) {
    if (!this.fogOn()) return true;
    const { width, height } = this.map;
    return x >= 0 && y >= 0 && x < width && y < height && this.fogKnown()[y * width + x] === 1;
  }

  // Changes only with fog on and a reveal; caches of planning scans add it to their keys.
  fogKey() { return this.fogOn() ? (this.fogKnown(), this.fog.revision) : 0; }

  // Mark the disc round a tile known. Returns the deposits it brought into sight; a find in sight is called in by `who`.
  reveal(tile, radius, who = "Camp") {
    const known = this.fogKnown();
    const { width, height } = this.map;
    const fresh = new Set();
    for (const index of fogDisc(tile, radius, width, height)) if (!known[index]) { known[index] = 1; fresh.add(index); }
    if (!fresh.size) return [];
    this.fog.revision++;
    this.spotFinds(fresh, who);
    return this.nodes.filter(node => !node.district && !node.cache && fresh.has(node.tile[1] * width + node.tile[0]));
  }

  // End of every step: each worker on the map sees the ground round them. A scout whose look-out tile was closed or
  // built on has given up the trip just before (crew.js; a save may hold one bound for a closed tile until then).
  advanceFog() {
    if (!this.fogOn()) return;
    for (const worker of this.workers) if (!this.workerAway(worker)) this.reveal(worker.tile, FOG_WALK, worker.name);
    // M6 Research ticket 10: survey charts from the camped caravan (frontier/finds.js).
    this.advanceFinds();
  }

  scoutLive() { return this.industry.scout?.status === "commissioned"; }

  // Items the map holds that the crew has no known source of: every deposit of them is still out of sight.
  scoutNeeds() {
    if (!this.fogOn()) return [];
    const items = new Map();
    for (const node of this.nodes) {
      // Fish count once the kitchen cooks (the jetty that opens them comes next).
      // A cache (frontier/finds.js) is a one-off find, not a source to look for.
      if (node.district || node.cache || node.item === "Fish" && this.industry.kitchen?.status !== "commissioned") continue;
      const known = this.tileKnown(node.tile);
      const source = node.remaining > 0 || node.recoveryTick !== null;
      if (!items.has(node.item)) items.set(node.item, { known: false, hidden: false });
      const entry = items.get(node.item);
      if (known && source) entry.known = true;
      if (!known && node.remaining > 0) entry.hidden = true;
    }
    return [...items].filter(([, entry]) => entry.hidden && !entry.known).map(([item]) => item);
  }

  // Known walkable tiles at the edge of the unknown, nearest the origin first by walking distance (one flood fill).
  // Not saved: a cache keyed on the fog and the routes.
  scoutFrontier(origin) {
    const key = `${this.fogKey()}|${this.navigationRevision}|${this.closedTiles.size}|${frontierKey(origin)}`;
    if (this.scoutCache?.key === key) return this.scoutCache.tiles;
    const { width, height } = this.map;
    const known = this.fogKnown();
    const blocked = this.blockedTiles();
    const edge = (x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && !known[ny * width + nx]) return true;
      }
      return false;
    };
    const tiles = [];
    const seen = new Uint8Array(width * height);
    const queue = this.walkable(origin, undefined, blocked) ? [origin] : [];
    if (queue.length) seen[origin[1] * width + origin[0]] = 1;
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      if (edge(x, y)) tiles.push([x, y]);
      for (const [dx, dy] of frontierSteps) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[ny * width + nx] || !known[ny * width + nx]
          || !this.walkable([nx, ny], undefined, blocked)) continue;
        seen[ny * width + nx] = 1;
        queue.push([nx, ny]);
      }
    }
    Object.defineProperty(this, "scoutCache", { value: { key, tiles }, writable: true, configurable: true, enumerable: false });
    return tiles;
  }

  // Scouts out looking; a ruin search (frontier/finds.js) shares the job stage but not the cap.
  scouts() { return this.workers.filter(worker => worker.job?.stage === "scout" && worker.job.purpose !== "ruin"); }

  // A free worker with nothing else to do walks out and looks round: from the scout post while it stands (SCOUT_CAP at
  // once), else only while an item has no known source (one at a time). Returns true when a trip starts.
  // A cache or ruin in sight comes first (frontier/finds.js).
  chooseScouting(worker) {
    if (this.chooseFind(worker)) return true;
    if (!this.fogOn() || worker.energy < SCOUT_ENERGY) return false;
    const post = this.scoutLive();
    const out = this.scouts();
    if (out.length >= (post ? SCOUT_CAP : 1) || !post && !this.scoutNeeds().length) return false;
    const origin = post ? this.industry.scout.entrance : this.map.camp;
    const sight = post ? SCOUT_POST_SIGHT : SCOUT_SIGHT;
    const target = this.scoutFrontier(origin).find(tile => !out.some(other => Math.hypot(other.job.tile[0] - tile[0], other.job.tile[1] - tile[1]) <= sight)
      && this.route(worker.tile, tile) !== null);
    if (!target) return false;
    worker.job = { stage: "scout", purpose: post ? "scout-post" : "scout", tile: [...target], work: 0 };
    return true;
  }

  // At the edge: a look round reveals the ground, further from the post. A find is called in on the radio.
  finishScouting(worker) {
    const { job } = worker;
    if (job.purpose === "ruin") return this.searchRuin(worker);
    const found = this.reveal(job.tile, job.purpose === "scout-post" ? SCOUT_POST_SIGHT : SCOUT_SIGHT, worker.name);
    const items = [...new Set(found.map(node => node.item))];
    this.note("scouted", worker, { tile: [...job.tile], found: items });
    if (items.length) this.say(worker.name, `Scouted the ground near ${job.tile.join(",")}: ${items.join(", ").toLowerCase()} in sight.`);
    worker.job = null;
  }

  // What the Crew pane says a scout is doing.
  scoutLabel(job) {
    if (job.purpose === "ruin") return `Searching the ruin at (${job.tile.join(", ")}) for field notes`;
    return job.purpose === "scout-post" ? `Scouting from the post toward (${job.tile.join(", ")})` : `Walking out to look for new ground near (${job.tile.join(", ")})`;
  }

  // The scout post: once Field survey is known (or research is off) and the furnace stands, while unknown ground is left.
  scoutWanted() {
    return this.fogOn() && !this.industry.scout && this.available("scout-post") && this.industry.furnace?.status === "commissioned"
      && this.scoutFrontier(this.map.camp).length > 0;
  }

  scoutSite() { return this.landSite("scout", null); }

  scoutReason() { return "Field survey is known. Idle hands can walk out from a scout post and reveal the map."; }

  scoutWaiting() {
    if (!this.fogOn()) return "The whole map is known in this run.";
    if (!this.available("scout-post")) return "Needs Field survey.";
    return "Waiting for the furnace, then a site near camp.";
  }

  scoutStatus() {
    const out = this.scouts().length;
    if (out) return `${out} scout${out === 1 ? "" : "s"} out.`;
    return this.scoutFrontier(this.industry.scout.entrance).length ? "Idle hands set out from here when they have nothing else to do."
      : "All the ground the crew can walk to is known.";
  }
});

// Load `save.fog` early (before any site check asks what is known). Fog runs only; the start is always known.
function saveFogBlock(ctx) {
  const { record, run, save, valid } = ctx;
  if (!run.fogOn()) {
    valid(save.fog === undefined, "fog");
    return;
  }
  const { width, height } = run.map;
  const known = save.schemaVersion >= 19 && record(save.fog) && Object.keys(save.fog).join() === "known" ? fogDecode(save.fog.known, width * height) : null;
  valid(known && run.fogStart().every((bit, index) => !bit || known[index]), "fog");
  run.setFog(known);
}

// After the workers: everyone on the map stands on known ground (end of step reveals it), and scouts head for known
// tiles, within the cap.
function saveFogChecks(ctx) {
  const { between, paced, pair, run, valid } = ctx;
  const scouts = run.scouts();
  valid(run.fogOn() || !scouts.length, "scouting");
  if (!run.fogOn()) return;
  valid(run.workers.every(worker => run.workerAway(worker) || run.tileKnown(worker.tile)), "fog round the crew");
  valid(scouts.length <= SCOUT_CAP && scouts.every(({ job }) => ["scout", "scout-post"].includes(job.purpose) && pair(job.tile) && run.tileKnown(job.tile)
    && run.surface(...job.tile) === "land" && between(job.work, 0, paced(SCOUT_WORK)) && job.work < paced(SCOUT_WORK) && Object.keys(job).length === 4
    && (job.purpose === "scout" || run.scoutLive())), "scout job");
}

// Save check for the scout post (saveIndustry): fog runs that know Field survey; it takes no batch.
function validScout(run, site, save) {
  return run.fogOn() && (!run.researchOn() || Boolean(save.research?.known?.includes?.("field-survey")))
    && site.batches === 0 && site.input === 0 && site.output === 0 && site.fuel === 0
    && run.tileKnown(site.tile);
}
