"use strict";

// I1 Process ticket 3 `water-works`: the fluids core (docs/context/process.md). Fluids (CONTENT_FLUIDS: Water now, Tar
// and Lye in later tickets) are whole units that are never carried by hand. They live in `colony.fluids` (saved as
// `save.fluids`, only with `process: true`):
// - `pipes`: buried clay pipe tiles, each { tile, fluid }. The crew walks and builds over them. Pipe tiles that touch
//   side by side are one network, and a network carries one fluid: laying a pipe that would join two fluids is refused.
// - `held`: what the tanks hold, by fluid; `made` and `used` count every unit, so a save can check that what was made
//   is held or used (`used` by use: water's `field`, `stew`, `retort`; tar's `felt`, `wire`).
// - `pond`: the level of a small water body a pump draws from (a lake never runs dry); `pumpWork` is the pump's work
//   toward its next unit.
// The shore pump, the water tank and what uses the water are in frontier/water-works.js.
// Flow is capacity based, not pressure: a network moves at most PIPE_FLOW units a tick, more than any pump makes.
const PIPE_FLOW = 4;
// A body of water with fewer tiles than this is a pond: it holds POND_DEPTH units a tile and refills POND_REFILL_DAYS
// after it is drawn down (a share a sim minute). A bigger one is a lake and never runs dry.
const POND_TILES = 60;
const POND_DEPTH = 2;
const POND_REFILL_DAYS = 4;

const frontierFluids = () => ({ pipes: [], held: {}, made: {}, used: {}, pond: null, pumpWork: 0 });

frontierMixin(FrontierColony, class {
  // Pipe tiles by key, for the network and the drawing.
  pipeTiles() {
    return new Map(this.fluids.pipes.map(pipe => [frontierKey(pipe.tile), pipe]));
  }

  // The pipe networks: each a list of pipe tiles side by side, with the one fluid it carries.
  fluidNetworks() {
    const byKey = this.pipeTiles();
    const seen = new Set();
    const networks = [];
    for (const pipe of this.fluids.pipes) {
      const start = frontierKey(pipe.tile);
      if (seen.has(start)) continue;
      seen.add(start);
      const tiles = [pipe.tile];
      for (let index = 0; index < tiles.length; index++) {
        for (const [dx, dy] of frontierSteps) {
          const key = frontierKey([tiles[index][0] + dx, tiles[index][1] + dy]);
          if (!byKey.has(key) || seen.has(key)) continue;
          seen.add(key);
          tiles.push(byKey.get(key).tile);
        }
      }
      networks.push({ fluid: pipe.fluid, tiles });
    }
    return networks;
  }

  // The network that runs through or beside a tile (king step 1), or null.
  fluidNetworkAt(tile, reach = 0) {
    return this.fluidNetworks().find(network => network.tiles.some(pipe => this.kingDistance(pipe, tile) <= reach)) ?? null;
  }

  // Why a run of pipe for this fluid may not be laid, or null: a tile under it or beside it already carries another fluid.
  pipeRefusal(tiles, fluid) {
    const byKey = this.pipeTiles();
    for (const [x, y] of tiles) {
      for (const [dx, dy] of [[0, 0], ...frontierSteps]) {
        const other = byKey.get(frontierKey([x + dx, y + dy]));
        if (other && other.fluid !== fluid) return `That pipe would join ${fluid.toLowerCase()} to ${other.fluid.toLowerCase()}.`;
      }
    }
    return null;
  }

  // Lay a run of pipe (tiles already piped for the same fluid are skipped). Returns null, or why it was refused.
  layPipe(tiles, fluid) {
    const refusal = this.pipeRefusal(tiles, fluid);
    if (refusal) return refusal;
    const byKey = this.pipeTiles();
    for (const tile of tiles) if (!byKey.has(frontierKey(tile))) this.fluids.pipes.push({ tile: [...tile], fluid });
    return null;
  }

  // The shortest run of pipe from any source tile to a goal tile, over land (a buried pipe runs under buildings and
  // paths, never through water or cliff), at most `limit` tiles; the run leaves out the source. Null when none.
  pipePath(sources, goal, limit) {
    const parents = new Map(sources.map(tile => [frontierKey(tile), null]));
    let frontier = sources;
    for (let depth = 0; depth < limit && frontier.length; depth++) {
      const next = [];
      for (const tile of frontier) {
        for (const [dx, dy] of frontierSteps) {
          const step = [tile[0] + dx, tile[1] + dy];
          const key = frontierKey(step);
          if (parents.has(key) || step[0] < 0 || step[1] < 0 || step[0] >= this.map.width || step[1] >= this.map.height
            || this.surface(...step) !== "land") continue;
          parents.set(key, tile);
          if (goal(step)) {
            const run = [];
            for (let at = step; parents.get(frontierKey(at)); at = parents.get(frontierKey(at))) run.unshift(at);
            return run;
          }
          next.push(step);
        }
      }
      frontier = next;
    }
    return null;
  }

  fluidHeld(fluid) { return this.fluids.held[fluid] ?? 0; }

  // Count units in and out: `make` into the tanks, `use` out of them for a named use.
  fluidMake(fluid, count) {
    this.fluids.made[fluid] = (this.fluids.made[fluid] ?? 0) + count;
    this.fluids.held[fluid] = this.fluidHeld(fluid) + count;
  }

  // Take `count` units for `use` if the tanks hold them; false (nothing taken) otherwise.
  fluidUse(fluid, count, use) {
    if (this.fluidHeld(fluid) < count) return false;
    this.fluids.held[fluid] -= count;
    this.fluids.used[use] = (this.fluids.used[use] ?? 0) + count;
    return true;
  }

  // The body of water beside a site's footprint: { tiles (counted up to POND_TILES), pond }. Bigger bodies stop counting
  // at POND_TILES, so a lake costs no more than a pond. Kept per tile (the map never changes).
  waterBody(footprint) {
    this.waterBodyCache ??= new Map();
    const starts = [];
    for (const [x, y] of footprint) for (const [dx, dy] of frontierSteps) if (this.surface(x + dx, y + dy) === "water") starts.push([x + dx, y + dy]);
    if (!starts.length) return null;
    const bodies = starts.map(start => {
      const key = frontierKey(start);
      if (this.waterBodyCache.has(key)) return this.waterBodyCache.get(key);
      const seen = new Set([key]);
      const queue = [start];
      for (let index = 0; index < queue.length && seen.size < POND_TILES; index++) {
        for (const [dx, dy] of frontierSteps) {
          const next = [queue[index][0] + dx, queue[index][1] + dy];
          const id = frontierKey(next);
          if (seen.has(id) || next[0] < 0 || next[1] < 0 || next[0] >= this.map.width || next[1] >= this.map.height
            || this.surface(...next) !== "water") continue;
          seen.add(id);
          queue.push(next);
        }
      }
      const body = Object.freeze({ tiles: seen.size, pond: seen.size < POND_TILES });
      this.waterBodyCache.set(key, body);
      return body;
    });
    // A pump between a lake and a pond draws from the lake.
    return bodies.find(body => !body.pond) ?? bodies.sort((a, b) => b.tiles - a.tiles)[0];
  }

  pondCapacity(body) { return body.tiles * POND_DEPTH; }

  // A pond refills one unit every few sim minutes, so it is full again about POND_REFILL_DAYS after it ran dry.
  refillPond(body) {
    const pond = this.fluids.pond;
    const capacity = this.pondCapacity(body);
    const every = 60 * Math.max(1, Math.round(POND_REFILL_DAYS * this.dayTicks() / capacity));
    if (pond && this.tick % every === 0) pond.level = Math.min(capacity, pond.level + 1);
  }
});

// Save check for `save.fluids` (schema 21; only with process on). Pipes are land tiles on the map, once each, with a
// known fluid; every unit made is held or used; the pond level is within the pond. water-works.js checks the layout.
function validFluidBlock(run, block) {
  const record = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const whole = value => Number.isSafeInteger(value) && value >= 0;
  const fluids = new Set(CONTENT_FLUIDS.map(row => row.id));
  const counts = (value, keys) => record(value) && Object.entries(value).every(([key, count]) => keys(key) && whole(count));
  if (!record(block) || Object.keys(block).join() !== "pipes,held,made,used,pond,pumpWork" || !Array.isArray(block.pipes)) return false;
  const seen = new Set();
  for (const pipe of block.pipes) {
    if (!record(pipe) || Object.keys(pipe).join() !== "tile,fluid" || !fluids.has(pipe.fluid) || !Array.isArray(pipe.tile) || pipe.tile.length !== 2
      || !pipe.tile.every(Number.isInteger) || run.surface(...pipe.tile) !== "land" || pipe.tile.some(value => value < 0)
      || pipe.tile[0] >= run.map.width || pipe.tile[1] >= run.map.height || seen.has(frontierKey(pipe.tile))) return false;
    seen.add(frontierKey(pipe.tile));
  }
  // Water's uses (water-works.js), tar's (tar-goods.js, spirit.js), lye's (wash-house.js, storage-cells.js) and spirit's.
  const uses = { Water: WATER_USES, Tar: TAR_USES, Lye: LYE_USES, Spirit: SPIRIT_USES };
  const used = fluid => (uses[fluid] ?? []).reduce((sum, use) => sum + (record(block.used) ? block.used[use] ?? 0 : 0), 0);
  return counts(block.held, key => fluids.has(key)) && counts(block.made, key => fluids.has(key))
    && counts(block.used, key => Object.values(uses).some(list => list.includes(key)))
    && [...fluids].every(fluid => (block.made[fluid] ?? 0) === (block.held[fluid] ?? 0) + used(fluid))
    && (block.pond === null || record(block.pond) && Object.keys(block.pond).join() === "level" && whole(block.pond.level))
    && whole(block.pumpWork);
}
