"use strict";

// Map generator v8 ticket 2: climate. Three fields (elevation, moisture, temperature) choose each
// tile's biome, and the water coverage and lake size sliders shape the lakes. Everything else
// (starting pockets, camp, building sites, patch placement) is v7's layout code in terrain.js, so
// v8 keeps its guarantees; later tickets change resources, add cliffs and rivers.
// The same no-trig rule as v7 applies: only + - * / and Math.floor/sqrt on the noise path.
const FRONTIER_BIOMES_V8 = Object.freeze({
  ...FRONTIER_BIOMES, sand: "Dry sands", marsh: "Marsh", cliff: "Cliffs",
});
// How far moisture spreads inland from open water, in tiles.
const CLIMATE_COAST = 6;

// The four fields, each ranked into 0..1 so shares hold from seed to seed: `water` is
// exactly the share of tiles below the coverage slider.
function climateFields(seed, width, height, settings) {
  const count = width * height;
  const rough = settings.roughness / 100, lake = settings.lakeSize / 100;
  // Broad basins set where lakes lie (lake size stretches them); a finer field roughens the shores.
  const rugged = Math.min(0.6, 0.1 + 0.12 * rough);
  const elevationRaw = [], temperatureRaw = [], moistureRaw = [], ruinRaw = [];
  for (let index = 0; index < count; index++) {
    const x = index % width, y = Math.floor(index / width);
    elevationRaw.push(terrainWarped(seed ^ 0x51ed1777, x, y, 30 * lake, 9) * (1 - rugged)
      + terrainWarped(seed ^ 0x3b9f2a61, x, y, 12 / rough, 4) * rugged);
    moistureRaw.push(terrainWarped(seed ^ 0x0a91c3b5, x, y, 20, 7));
    temperatureRaw.push(terrainWarped(seed ^ 0x6d2b79f5, x, y, 34, 6));
    ruinRaw.push(terrainWarped(seed ^ 0x7a11d9e3, x, y, 11, 5));
  }
  const elevation = terrainEqualize(elevationRaw);
  const shore = settings.water / 100;
  // Distance to open water (capped), by a multi-source sweep, so the ground near lakes is damper.
  const reach = new Array(count).fill(CLIMATE_COAST);
  const queue = [];
  for (let index = 0; index < count; index++) if (elevation[index] < shore) { reach[index] = 0; queue.push(index); }
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head], x = index % width, y = Math.floor(index / width);
    for (const [dx, dy] of frontierSteps) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const next = ny * width + nx;
      if (reach[next] > reach[index] + 1) { reach[next] = reach[index] + 1; queue.push(next); }
    }
  }
  const moisture = terrainEqualize(moistureRaw.map((value, index) => value + (1 - reach[index] / CLIMATE_COAST) * 0.45));
  // Cooler to the north and up high; hot lowland is where the sands collect.
  const temperature = terrainEqualize(temperatureRaw.map((value, index) =>
    value + (Math.floor(index / width) / height - 0.5) * 0.5 - elevation[index] * 0.35));
  return { elevation, moisture, temperature, ruin: terrainEqualize(ruinRaw) };
}

// Returns the biome function layTerrainFrontier calls: (seed, width, height) -> { grid, elevation, ruin }.
function climateBiomes(settings) {
  const shore = settings.water / 100;
  return (seed, width, height) => {
    const { elevation, moisture, temperature, ruin } = climateFields(seed, width, height, settings);
    const count = width * height;
    const grid = new Array(count);
    const jitter = (salt, index) => ((terrainHash(seed ^ salt, index % width, Math.floor(index / width)) & 1023) / 1023 - 0.5) * 0.08;
    for (let index = 0; index < count; index++) {
      const e = elevation[index];
      const wet = moisture[index] * 0.8 + (1 - e) * 0.2 + jitter(0x2f6b, index);
      const scrap = ruin[index] + jitter(0x5d1c, index);
      if (e < shore) grid[index] = "water";
      else if (scrap > 0.84 && e > shore + 0.17) grid[index] = "foundry";
      else if (wet < 0.36) grid[index] = temperature[index] > 0.55 ? "sand" : "brine";
      else if (wet > 0.78 && e < shore + 0.2 && temperature[index] < 0.9) grid[index] = "marsh";
      else if (wet > 0.74 && e < 0.55) grid[index] = "silt";
      else grid[index] = "timber";
    }
    // Silt gardens line the shore where the ground is damp enough.
    for (let index = 0; index < count; index++) {
      if (!["timber", "brine", "sand"].includes(grid[index])) continue;
      const x = index % width, y = Math.floor(index / width);
      const touches = frontierSteps.some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height
        && grid[(y + dy) * width + x + dx] === "water");
      if (touches && moisture[index] > 0.3) grid[index] = "silt";
    }
    return { grid: terrainSmooth(grid, width, height), elevation, moisture, temperature, ruin };
  };
}

// Generator version 8. The settings live in configuration.mapSettings (frontier/mapsettings.js);
// the seed and size in the configuration are the ones that count, like every other version.
function generateClimateFrontier(configuration) {
  const given = configuration.mapSettings ?? {};
  const settings = mapgenSettings({ ...given, seed: configuration.seed, size: configuration.size ?? given.size,
    patchSettings: given.patchSettings ?? configuration.patchSettings });
  const map = generateTerrainFrontier({ ...configuration, size: settings.size, patchSettings: settings.patchSettings },
    climateBiomes(settings), { start: settings.start, trees: settings.trees, relief: reliefFor(settings) });
  return { ...map, biomeLegend: Object.values(FRONTIER_BIOMES_V8) };
}

// Map generator v8 ticket 4: cliffs and rivers, laid after everything else so the camp, sites and
// patches are exactly where ticket 3 put them (no random calls here, only hashed noise).
// Cliffs follow elevation contours and are broken by gaps; rivers run downhill from high ground to
// open water. Both are impassable, and both are checked against the camp: every port and deposit
// stays reachable on foot (crossings come with vehicles in I2), so a river that would cut the camp
// off is dropped and a cliff that would is opened with a gap where the walk is shortest.
const RELIEF_BANDS = 7;
const RELIEF_CAMP_CLEAR = 6;

function reliefFor(settings) {
  return context => reliefApply(context, settings);
}

function reliefApply({ seed, width, height, grid, elevation, camp, protectedTiles, required }, settings) {
  const count = width * height;
  const index = ([x, y]) => y * width + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const shore = settings.water / 100;
  const guard = new Set(protectedTiles);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (Math.abs(x - camp[0]) + Math.abs(y - camp[1]) <= RELIEF_CAMP_CLEAR) guard.add(frontierKey([x, y]));
  const open = tile => grid[index(tile)] !== "water" && grid[index(tile)] !== "cliff";
  // Every required tile (ports, deposits) must stay walkable from camp.
  const reach = () => {
    const seen = new Uint8Array(count);
    const queue = [camp];
    seen[index(camp)] = 1;
    for (let head = 0; head < queue.length; head++) {
      const [x, y] = queue[head];
      for (const [dx, dy] of frontierSteps) {
        const next = [x + dx, y + dy];
        if (!inside(next[0], next[1]) || seen[index(next)] || !open(next) || required.occupied.has(frontierKey(next))) continue;
        seen[index(next)] = 1;
        queue.push(next);
      }
    }
    return seen;
  };
  const unreachable = () => { const seen = reach(); return required.tiles.filter(tile => !seen[index(tile)]); };

  // Rivers: every land tile drains along a lowest-first flood from open water, so a walk down the
  // drain tree always ends in a lake (no pits, no stuck rivers).
  const lakes = [];
  for (let i = 0; i < count; i++) if (grid[i] === "water") lakes.push(i);
  const rivers = lakes.length ? Math.round(count / 600 * settings.water / 18) : 0;
  if (rivers > 0) {
    const down = new Int32Array(count).fill(-1);
    const done = new Uint8Array(count);
    const heap = lakes.map(i => [elevation[i], i]);
    const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    heap.sort((a, b) => less(a, b) ? -1 : 1);
    const push = item => {
      let at = heap.length;
      heap.push(item);
      while (at > 0) {
        const parent = (at - 1) >> 1;
        if (!less(heap[at], heap[parent])) break;
        [heap[at], heap[parent]] = [heap[parent], heap[at]];
        at = parent;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let at = 0;
        for (;;) {
          const l = at * 2 + 1, r = l + 1;
          let small = at;
          if (l < heap.length && less(heap[l], heap[small])) small = l;
          if (r < heap.length && less(heap[r], heap[small])) small = r;
          if (small === at) break;
          [heap[at], heap[small]] = [heap[small], heap[at]];
          at = small;
        }
      }
      return top;
    };
    for (const i of lakes) done[i] = 1;
    while (heap.length) {
      const [, here] = pop();
      const x = here % width, y = Math.floor(here / width);
      for (const [dx, dy] of frontierSteps) {
        if (!inside(x + dx, y + dy)) continue;
        const next = (y + dy) * width + x + dx;
        if (done[next]) continue;
        done[next] = 1;
        down[next] = here;
        push([elevation[next], next]);
      }
    }
    // Sources: high ground, picked by hash, kept apart.
    const high = [];
    for (let i = 0; i < count; i++) if (grid[i] !== "water" && elevation[i] > 0.7) high.push(i);
    high.sort((a, b) => terrainHash(seed ^ 0x71e3, a % width, Math.floor(a / width)) - terrainHash(seed ^ 0x71e3, b % width, Math.floor(b / width)) || a - b);
    const spring = Math.max(8, Math.round(Math.sqrt(count) / 4));
    const sources = [];
    let made = 0;
    for (const start of high) {
      if (made >= rivers) break;
      const sx = start % width, sy = Math.floor(start / width);
      if (sources.some(other => Math.abs(other[0] - sx) + Math.abs(other[1] - sy) < spring)) continue;
      const path = [];
      let ok = true;
      for (let at = start; at >= 0 && grid[at] !== "water"; at = down[at]) {
        const tile = [at % width, Math.floor(at / width)];
        if (guard.has(frontierKey(tile))) { ok = false; break; }
        path.push(at);
      }
      if (!ok || path.length < 6) continue;
      const before = path.map(at => grid[at]);
      for (const at of path) grid[at] = "water";
      if (unreachable().length) { path.forEach((at, i) => { grid[at] = before[i]; }); continue; }
      sources.push([sx, sy]);
      made++;
    }
  }

  // Cliffs: the high side of every elevation step, kept only where a slow noise lets it stand, so
  // each ridge breaks into runs with gaps between them. The slider sets how much of the noise stands.
  const stand = Math.min(0.95, 0.17 * settings.cliffs / 100);
  if (stand > 0) {
    const gate = [];
    for (let i = 0; i < count; i++) gate.push(terrainWarped(seed ^ 0x2c7d, i % width, Math.floor(i / width), 10, 3));
    const ranked = terrainEqualize(gate);
    const band = i => Math.floor((elevation[i] - shore) / (1 - shore) * RELIEF_BANDS);
    const placed = [];
    for (let i = 0; i < count; i++) {
      const x = i % width, y = Math.floor(i / width);
      if (grid[i] === "water" || guard.has(frontierKey([x, y])) || ranked[i] >= stand || band(i) < 1) continue;
      if (frontierSteps.some(([dx, dy]) => inside(x + dx, y + dy) && grid[(y + dy) * width + x + dx] !== "water"
        && band((y + dy) * width + x + dx) < band(i))) placed.push(i);
    }
    const under = new Map(placed.map(i => [i, grid[i]]));
    for (const i of placed) grid[i] = "cliff";
    // Open a gap wherever the walk from camp is cut: the shortest way through cliff tiles only.
    for (let rounds = 0; rounds < 400; rounds++) {
      const seen = reach();
      const cut = required.tiles.find(tile => !seen[index(tile)]);
      if (!cut) break;
      const parents = new Map([[frontierKey(cut), null]]);
      const queue = [cut];
      let found = null;
      for (let head = 0; head < queue.length && !found; head++) {
        const [x, y] = queue[head];
        for (const [dx, dy] of frontierSteps) {
          const next = [x + dx, y + dy], key = frontierKey(next);
          if (!inside(next[0], next[1]) || parents.has(key) || grid[index(next)] === "water" || required.occupied.has(key)) continue;
          parents.set(key, queue[head]);
          if (seen[index(next)]) { found = next; break; }
          queue.push(next);
        }
      }
      if (!found) break;
      for (let step = found; step; step = parents.get(frontierKey(step))) {
        if (grid[index(step)] === "cliff") grid[index(step)] = under.get(index(step));
      }
    }
  }
}
