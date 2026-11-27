"use strict";

// Frontier map generator version 7: warped gradient noise, organic biomes and scattered patches.
// Versions 1-6 in map.js stay frozen, because a save rebuilds its map from the seed.
// Only + - * / and Math.floor/sqrt are used on the noise path, so every engine builds the same map.

// Sixteen unit gradients (cos/sin of k * 22.5 degrees), written out so no trig runs at build time.
const TERRAIN_GRADIENTS = Object.freeze([
  [1, 0], [0.9238795325, 0.3826834324], [0.7071067812, 0.7071067812], [0.3826834324, 0.9238795325],
  [0, 1], [-0.3826834324, 0.9238795325], [-0.7071067812, 0.7071067812], [-0.9238795325, 0.3826834324],
  [-1, 0], [-0.9238795325, -0.3826834324], [-0.7071067812, -0.7071067812], [-0.3826834324, -0.9238795325],
  [0, -1], [0.3826834324, -0.9238795325], [0.7071067812, -0.7071067812], [0.9238795325, -0.3826834324],
]);
// Each octave turns by about 37 degrees, so no octave's lattice lines up with the tile grid or the one below.
const TERRAIN_TURN = Object.freeze([0.7986355100, 0.6018150232]);

function terrainHash(seed, x, y) {
  let n = Math.imul(x ^ seed, 0x27d4eb2d) ^ Math.imul(y ^ Math.imul(seed, 0x165667b1), 0x85ebca6b);
  n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d);
  n = Math.imul(n ^ n >>> 13, 0x297a2d39);
  return (n ^ n >>> 16) >>> 0;
}

function terrainGradientNoise(seed, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const corner = (ix, iy) => {
    const [gx, gy] = TERRAIN_GRADIENTS[terrainHash(seed, ix, iy) & 15];
    return gx * (x - ix) + gy * (y - iy);
  };
  const u = fade(fx), v = fade(fy);
  const top = corner(x0, y0) + (corner(x0 + 1, y0) - corner(x0, y0)) * u;
  const bottom = corner(x0, y0 + 1) + (corner(x0 + 1, y0 + 1) - corner(x0, y0 + 1)) * u;
  return top + (bottom - top) * v;
}

// Fractal sum of turned octaves, roughly in -1..1.
function terrainFbm(seed, x, y, scale, octaves = 4) {
  let sum = 0, amplitude = 1, total = 0;
  let px = x / scale, py = y / scale;
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * terrainGradientNoise(seed + Math.imul(octave + 1, 0x3c6ef372), px + octave * 17.31, py - octave * 9.71);
    total += amplitude;
    amplitude *= 0.5;
    const [c, s] = TERRAIN_TURN;
    [px, py] = [(px * c - py * s) * 2, (px * s + py * c) * 2];
  }
  return sum / total * 1.6;
}

// Domain warp: sample the field at a point pushed around by two other fields, which bends
// straight ridges and round blobs into coastlines and lobes.
function terrainWarped(seed, x, y, scale, strength) {
  const wx = terrainFbm(seed ^ 0x68e31da4, x, y, scale * 1.3, 3);
  const wy = terrainFbm(seed ^ 0x1b56c4e9, x, y, scale * 1.3, 3);
  return terrainFbm(seed, x + wx * strength, y + wy * strength, scale, 5);
}

// Ranks a field into 0..1 so biome shares hold steady from seed to seed.
function terrainEqualize(values) {
  const order = values.map((value, index) => index).sort((a, b) => values[a] - values[b] || a - b);
  const ranked = new Array(values.length);
  order.forEach((index, rank) => { ranked[index] = rank / Math.max(1, values.length - 1); });
  return ranked;
}

function terrainFloat(random) {
  return random(1 << 30) / (1 << 30);
}

// Bridson's Poisson-disk sampling: points no closer than `radius`, spread evenly without a grid.
function terrainPoissonDisk(random, width, height, radius) {
  const cell = radius / Math.SQRT2;
  const columns = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const grid = new Array(columns * rows).fill(-1);
  const points = [];
  const active = [];
  const add = point => {
    grid[Math.floor(point[1] / cell) * columns + Math.floor(point[0] / cell)] = points.length;
    points.push(point);
    active.push(point);
  };
  add([terrainFloat(random) * width, terrainFloat(random) * height]);
  while (active.length) {
    const pick = random(active.length);
    const [ax, ay] = active[pick];
    let placed = false;
    for (let attempt = 0; attempt < 24 && !placed; attempt++) {
      // A point in the ring radius..2*radius, chosen by rejection so no trig is needed.
      let dx, dy, far;
      do {
        dx = (terrainFloat(random) * 2 - 1) * 2 * radius;
        dy = (terrainFloat(random) * 2 - 1) * 2 * radius;
        far = dx * dx + dy * dy;
      } while (far < radius * radius || far > 4 * radius * radius);
      const point = [ax + dx, ay + dy];
      if (point[0] < 0 || point[1] < 0 || point[0] >= width || point[1] >= height) continue;
      const gx = Math.floor(point[0] / cell), gy = Math.floor(point[1] / cell);
      let clear = true;
      for (let y = Math.max(0, gy - 2); y <= Math.min(rows - 1, gy + 2) && clear; y++) {
        for (let x = Math.max(0, gx - 2); x <= Math.min(columns - 1, gx + 2); x++) {
          const other = grid[y * columns + x];
          if (other < 0) continue;
          const ox = points[other][0] - point[0], oy = points[other][1] - point[1];
          if (ox * ox + oy * oy < radius * radius) { clear = false; break; }
        }
      }
      if (clear) { add(point); placed = true; }
    }
    if (!placed) active.splice(pick, 1);
  }
  return points.map(([x, y]) => [Math.floor(x), Math.floor(y)]);
}

// Grows a blob from `start` by adding a random edge tile each step (Eden growth), so no two
// patches share a shape. `allow(tile)` says which tiles it may take.
function terrainGrow(random, start, count, allow) {
  const taken = [start];
  const seen = new Set([frontierKey(start)]);
  const edge = [];
  const push = ([x, y]) => {
    for (const [dx, dy] of frontierSteps) {
      const tile = [x + dx, y + dy];
      const key = frontierKey(tile);
      if (seen.has(key)) continue;
      seen.add(key);
      if (allow(tile)) edge.push(tile);
    }
  };
  push(start);
  while (taken.length < count && edge.length) {
    const [tile] = edge.splice(random(edge.length), 1);
    taken.push(tile);
    push(tile);
  }
  return taken;
}

// Generator v8 patch shape: a noise mask picks which tiles join, best score first, so patches are
// ragged but never a flood. The score is the mask minus a pull towards the centre. No random calls.
function terrainMaskGrow(seed, start, count, allow) {
  const score = ([x, y]) => terrainFbm(seed ^ 0x2d1f9a77, x, y, 3.2, 2)
    - 0.22 * Math.sqrt((x - start[0]) * (x - start[0]) + (y - start[1]) * (y - start[1]));
  const taken = [start];
  const seen = new Set([frontierKey(start)]);
  const edge = [];
  const push = ([x, y]) => {
    for (const [dx, dy] of frontierSteps) {
      const tile = [x + dx, y + dy];
      const key = frontierKey(tile);
      if (seen.has(key)) continue;
      seen.add(key);
      if (allow(tile)) edge.push([score(tile), tile]);
    }
  };
  push(start);
  while (taken.length < count && edge.length) {
    let best = 0;
    for (let i = 1; i < edge.length; i++) {
      if (edge[i][0] > edge[best][0] || (edge[i][0] === edge[best][0] && (edge[i][1][1] < edge[best][1][1]
        || (edge[i][1][1] === edge[best][1][1] && edge[i][1][0] < edge[best][1][0])))) best = i;
    }
    const [, tile] = edge.splice(best, 1)[0];
    taken.push(tile);
    push(tile);
  }
  return taken;
}

// One majority pass clears lone specks but keeps ragged edges.
function terrainSmooth(grid, width, height) {
  const smooth = grid.slice();
  for (let index = 0; index < grid.length; index++) {
    const x = index % width, y = Math.floor(index / width);
    const tally = {};
    let best = grid[index], bestCount = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const biome = grid[ny * width + nx];
      tally[biome] = (tally[biome] || 0) + 1;
      if (tally[biome] > bestCount || (tally[biome] === bestCount && biome < best)) { best = biome; bestCount = tally[biome]; }
    }
    if (bestCount >= 6 && best !== grid[index]) smooth[index] = best;
  }
  return smooth;
}

function terrainBiomes(seed, width, height) {
  const count = width * height;
  const elevationRaw = [], moistureRaw = [], ruinRaw = [];
  for (let index = 0; index < count; index++) {
    const x = index % width, y = Math.floor(index / width);
    elevationRaw.push(terrainWarped(seed ^ 0x51ed1777, x, y, 26, 9));
    moistureRaw.push(terrainWarped(seed ^ 0x0a91c3b5, x, y, 20, 7));
    ruinRaw.push(terrainWarped(seed ^ 0x7a11d9e3, x, y, 11, 5));
  }
  const elevation = terrainEqualize(elevationRaw);
  const moisture = terrainEqualize(moistureRaw);
  const ruin = terrainEqualize(ruinRaw);
  const grid = new Array(count);
  const jitter = (salt, index) => ((terrainHash(seed ^ salt, index % width, Math.floor(index / width)) & 1023) / 1023 - 0.5) * 0.08;
  for (let index = 0; index < count; index++) {
    const e = elevation[index];
    const wet = moisture[index] * 0.75 + (1 - e) * 0.25 + jitter(0x2f6b, index);
    const scrap = ruin[index] + jitter(0x5d1c, index);
    if (e < 0.085) grid[index] = "water";
    else if (scrap > 0.84 && e > 0.25) grid[index] = "foundry";
    else if (wet < 0.36) grid[index] = "brine";
    else if (wet > 0.74 && e < 0.55) grid[index] = "silt";
    else grid[index] = "timber";
  }
  // Silt gardens line the shore where the ground is damp enough.
  for (let index = 0; index < count; index++) {
    if (grid[index] !== "timber" && grid[index] !== "brine") continue;
    const x = index % width, y = Math.floor(index / width);
    const shore = frontierSteps.some(([dx, dy]) => grid[(y + dy) * width + x + dx] === "water"
      && x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height);
    if (shore && moisture[index] > 0.3) grid[index] = "silt";
  }
  const smooth = terrainSmooth(grid, width, height);
  return { grid: smooth, elevation, moisture, ruin };
}

// `climate` lets generator v8 (climate.js) swap in its own biome fields; v7 passes nothing.
// `rules` (v8 only: { start, trees }) turns on the starting-area guarantee, distance-scaled patches and
// mask-shaped patches; without it every v7 map is unchanged.
function generateTerrainFrontier(configuration, climate, rules) {
  const settings = normalizePatchSettings(configuration.patchSettings);
  const { size, seed } = configuration;
  if (!Object.hasOwn(FRONTIER_SIZES, size)) throw new Error("Choose a valid map size.");
  const [width, height] = FRONTIER_SIZES[size];
  const plans = Object.fromEntries(Object.entries(FRONTIER_STARTER_FLOORS).map(([item, floor]) => {
    const { frequency, size: patchSize, richness } = settings[item];
    const perSite = Math.max(1, Math.round(FRONTIER_PATCH_RESOURCES[item] * richness / 100));
    const siteTarget = Math.max(1, Math.round(4 * patchSize / 100));
    return [item, {
      floor, perSite, siteTarget,
      starterSites: Math.max(siteTarget, Math.ceil(floor / perSite)),
      requested: Math.max(rules ? 2 : 1, Math.round(width * height / (rules ? 700 : 1300) * frequency / 100
        * (rules && item === "Wood" ? rules.trees / 100 : 1))),
      type: item === "Forage" ? "Berries" : item,
      biome: FRONTIER_BIOME_OF[item === "Forage" ? "Berries" : item],
    }];
  }));
  for (let attempt = 0; attempt < 8; attempt++) {
    const laid = layTerrainFrontier((seed ^ Math.imul(attempt, 0x45d9f3b)) >>> 0, attempt, width, height, plans, climate ?? terrainBiomes, rules);
    if (laid) return laid;
  }
  throw new Error("This seed could not place an accessible camp and building sites. Reroll the seed.");
}

function layTerrainFrontier(seed, attempt, width, height, plans, biomesFor, rules) {
  const kinds = [
    ["farm", 2, 2, 2], ["stockpile", 2, 2, 2], ["bench", 2, 2, 1],
    ["charcoal", 1, 2, 2], ["furnace", 1, 2, 2], ["workshop", 1, 3, 2], ["expansion", 3, 2, 2],
  ];
  const { grid: natural, elevation, ruin } = biomesFor(seed, width, height);
  const grid = natural.slice();
  const at = (x, y) => grid[y * width + x];
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const land = ([x, y]) => inside(x, y) && at(x, y) !== "water";
  const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const tiles = Array.from({ length: width * height }, (_, index) => [index % width, Math.floor(index / width)]);
  const random = frontierRandom(seed ^ Math.imul(attempt + 1, 0x6c8e9cf5));
  const centre = [width / 2, height / 2];
  const inset = tiles.filter(([x, y]) => x > 7 && y > 7 && x < width - 8 && y < height - 8 && land([x, y])
    && distance([x, y], centre) <= Math.max(8, Math.floor(Math.min(width, height) / 4))
    && FRONTIER_CREW.every(([, , fx, fy]) => land([x + fx - FRONTIER_CAMP[0], y + fy - FRONTIER_CAMP[1]])));
  if (!inset.length) return null;
  // v8 starting area: prefer camps with open water and every pocket biome inside the start radius.
  // Only tiles within the start radius count, so scan that diamond, not the whole map (huge maps).
  const startHas = (x, y, test) => {
    for (let dy = -rules.start; dy <= rules.start; dy++) {
      const span = rules.start - Math.abs(dy);
      for (let dx = -span; dx <= span; dx++) if (inside(x + dx, y + dy) && test(x + dx, y + dy, Math.abs(dx) + Math.abs(dy))) return true;
    }
    return false;
  };
  const nearWater = rules ? inset.filter(([x, y]) => startHas(x, y, (tx, ty) => at(tx, ty) === "water")
    && ["timber", "brine", "foundry"].every(biome => startHas(x, y, (tx, ty, d) => d >= 4 && at(tx, ty) === biome))) : [];
  // A camp on a small island cannot reach its ports or pockets (Islands preset, big lakes). From the third
  // attempt on, v8 only camps where at least 55% of the 18-tile ring around it is connected land; earlier
  // attempts are unchanged.
  const preferred = nearWater.length ? nearWater : inset;
  const connectedRing = ([cx, cy]) => {
    const seen = new Set([frontierKey([cx, cy])]);
    const queue = [[cx, cy]];
    for (let head = 0; head < queue.length; head++) {
      for (const [dx, dy] of frontierSteps) {
        const next = [queue[head][0] + dx, queue[head][1] + dy];
        if (distance(next, [cx, cy]) > 18 || !land(next) || seen.has(frontierKey(next))) continue;
        seen.add(frontierKey(next));
        queue.push(next);
      }
    }
    return queue.length;
  };
  const roomy = rules && attempt >= 2 ? preferred.filter(tile => connectedRing(tile) >= 380) : [];
  const camps = roomy.length ? roomy : preferred;

  for (let pick = 0; pick < Math.min(6, camps.length); pick++) {
    for (let index = 0; index < natural.length; index++) grid[index] = natural[index];
    const camp = camps[random(camps.length)];
    const reserved = new Set([frontierKey(camp), ...FRONTIER_CREW.map(([, , fx, fy]) =>
      frontierKey([camp[0] + fx - FRONTIER_CAMP[0], camp[1] + fy - FRONTIER_CAMP[1]]))]);
    const inRing = tile => distance(tile, camp) <= 18 && inside(tile[0], tile[1]);
    const ring = tiles.filter(inRing);
    const height01 = ([x, y]) => elevation[y * width + x];
    if (!ring.some(([x, y]) => at(x, y) === "water")) {
      // No water in reach: flood the lowest ground nearby, lowest tile first, like a real pond filling.
      const basin = ring.filter(tile => land(tile) && !reserved.has(frontierKey(tile)) && distance(tile, camp) >= 5);
      basin.sort((a, b) => height01(a) - height01(b) || a[0] - b[0] || a[1] - b[1]);
      if (!basin.length) continue;
      const lake = [];
      const seen = new Set([frontierKey(basin[0])]);
      const edge = [basin[0]];
      const target = 8 + random(7);
      while (edge.length && lake.length < target) {
        edge.sort((a, b) => height01(a) - height01(b) || a[0] - b[0] || a[1] - b[1]);
        const tile = edge.shift();
        lake.push(tile);
        for (const [dx, dy] of frontierSteps) {
          const next = [tile[0] + dx, tile[1] + dy];
          const key = frontierKey(next);
          if (seen.has(key) || !inRing(next) || !land(next) || reserved.has(key) || distance(next, camp) < 4) continue;
          seen.add(key);
          edge.push(next);
        }
      }
      if (lake.length < 6) continue;
      for (const [x, y] of lake) grid[y * width + x] = "water";
    }

    const occupied = new Set();
    const aisles = new Set();
    const sites = {};
    const ports = [];
    const nearby = tiles.filter(tile => land(tile) && distance(tile, camp) <= 18)
      .sort((a, b) => distance(a, camp) - distance(b, camp) || a[0] - b[0] || a[1] - b[1]);
    let farmBank = null;
    for (const [kind, count, span, depth] of kinds) {
      sites[kind] = [];
      for (const [x, y] of nearby) {
        const entrance = [x + 1, y + depth];
        const footprint = Array.from({ length: span * depth }, (_, i) => [x + i % span, y + Math.floor(i / span)]);
        if (![...footprint, entrance].every(tile => land(tile) && inRing(tile) && !reserved.has(frontierKey(tile)))
          || footprint.some(tile => aisles.has(frontierKey(tile)))) continue;
        if (kind === "farm" && !frontierSteps.some(([dx, dy]) => inside(entrance[0] + dx, entrance[1] + dy) && at(entrance[0] + dx, entrance[1] + dy) === "water")) continue;
        if (kind === "farm" && !farmBank) {
          for (const tile of footprint) grid[tile[1] * width + tile[0]] = "silt";
          if (land(entrance)) grid[entrance[1] * width + entrance[0]] = "silt";
          farmBank = footprint;
        }
        sites[kind].push([x, y]);
        ports.push(entrance);
        for (const tile of footprint) {
          occupied.add(frontierKey(tile));
          reserved.add(frontierKey(tile));
          for (const [dx, dy] of frontierSteps) aisles.add(frontierKey([tile[0] + dx, tile[1] + dy]));
        }
        reserved.add(frontierKey(entrance));
        if (sites[kind].length === count) break;
      }
    }
    if (Object.values(sites).some(list => !list.length) || !farmBank) continue;

    const reachable = new Set([frontierKey(camp)]);
    const pending = [camp];
    for (let index = 0; index < pending.length; index++) {
      const [x, y] = pending[index];
      for (const [dx, dy] of frontierSteps) {
        const tile = [x + dx, y + dy];
        const id = frontierKey(tile);
        if (!land(tile) || occupied.has(id) || reachable.has(id)) continue;
        reachable.add(id);
        pending.push(tile);
      }
    }
    if (ports.some(tile => !reachable.has(frontierKey(tile)))) continue;
    const open = tile => inRing(tile) && reachable.has(frontierKey(tile)) && !reserved.has(frontierKey(tile)) && land(tile);

    // Starter pockets grow as irregular blobs and paint their biome where the land disagreed.
    const claim = (biome, count, start) => {
      if (!open(start)) return null;
      const blob = terrainGrow(random, start, count, tile => open(tile) && (at(tile[0], tile[1]) === biome || distance(tile, start) <= 2));
      if (blob.length < count) return null;
      for (const tile of blob) {
        grid[tile[1] * width + tile[0]] = biome;
        reserved.add(frontierKey(tile));
      }
      return blob;
    };
    const siltStarts = farmBank.flatMap(tile => frontierSteps.map(([dx, dy]) => [tile[0] + dx, tile[1] + dy])).filter(open);
    const siltNeed = plans.Clay.starterSites + plans.Forage.starterSites + 1;
    let siltTiles = null;
    for (const start of siltStarts) if ((siltTiles = claim("silt", siltNeed, start))) break;
    if (!siltTiles) continue;
    const claimBiome = biome => {
      const need = plans[biome === "timber" ? "Wood" : biome === "brine" ? "Stone" : "Ore"].starterSites;
      // Start inside the nearest stretch of this biome at least 4 tiles from camp, picked loosely so
      // starter pockets do not always hug the same side.
      const have = ring.filter(tile => at(tile[0], tile[1]) === biome && open(tile) && distance(tile, camp) >= 4
        && (!rules || distance(tile, camp) <= rules.start));
      have.sort((a, b) => distance(a, camp) - distance(b, camp) || a[0] - b[0] || a[1] - b[1]);
      const pool = have.length ? have.slice(0, Math.max(1, Math.min(have.length, 12)))
        : nearby.filter(tile => open(tile) && (!rules || distance(tile, camp) <= rules.start));
      const first = random(pool.length);
      for (let i = 0; i < pool.length; i++) {
        const claimed = claim(biome, need, pool[(first + i) % pool.length]);
        if (claimed) return claimed;
      }
      return null;
    };
    if (rules && siltTiles.some(tile => distance(tile, camp) > rules.start + 3)) continue;
    const timberTiles = claimBiome("timber");
    if (!timberTiles) continue;
    const brineTiles = claimBiome("brine");
    if (!brineTiles) continue;
    const foundryTiles = claimBiome("foundry");
    if (!foundryTiles) continue;

    const nodes = [];
    const patches = [];
    const pocket = { Wood: timberTiles, Stone: brineTiles, Clay: siltTiles.slice(0, plans.Clay.starterSites),
      Ore: foundryTiles, Forage: siltTiles.slice(plans.Clay.starterSites, plans.Clay.starterSites + plans.Forage.starterSites) };
    const seedTile = siltTiles[siltTiles.length - 1];
    for (const [item, plan] of Object.entries(plans)) {
      const home = pocket[item];
      home.forEach((point, site) => nodes.push([`${plan.type.toLowerCase()}-patch-1-${site + 1}`, plan.type, ...point, plan.perSite, item === "Forage" ? 900 : 0]));
      patches.push({ id: `${item.toLowerCase()}-patch-1`, item, center: home[0], sites: home });
    }

    // Field patches: Poisson-disk centres (no grid), each taken by the resource whose biome it
    // lands in, grown as its own blob. Richer ground (deep in a biome, high ruin density) yields more.
    const spacing = Math.max(4, Math.round(Math.sqrt(width * height / 60)));
    const centres = terrainPoissonDisk(random, width, height, spacing);
    for (let i = centres.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [centres[i], centres[j]] = [centres[j], centres[i]];
    }
    const placed = Object.fromEntries(Object.keys(plans).map(item => [item, 1]));
    const free = tile => inside(tile[0], tile[1]) && reachable.has(frontierKey(tile)) && !reserved.has(frontierKey(tile));
    const forageTurn = {};
    const nearPlaced = Object.fromEntries(Object.keys(plans).map(item => [item, 0]));
    // First pass wants centres well inside their biome; the second takes any that fit.
    for (const strict of [true, false]) for (const center of centres) {
      const [cx, cy] = center;
      if (!free(center) || distance(center, camp) <= 5) continue;
      const biome = at(cx, cy);
      // Silt holds both clay and berries: alternate which one a silt centre becomes.
      let item = Object.keys(plans).find(name => plans[name].biome === biome && name !== "Forage");
      if (biome === "silt") {
        forageTurn.silt = !forageTurn.silt;
        item = forageTurn.silt ? "Clay" : "Forage";
        if (placed[item] >= plans[item].requested) item = item === "Clay" ? "Forage" : "Clay";
      }
      if (!item || placed[item] >= plans[item].requested) continue;
      const plan = plans[item];
      const away = distance(center, camp);
      // v8: only a few patches lie in the near zone, so most wait further out.
      const near = rules && away <= rules.start * 2;
      if (near && nearPlaced[item] >= Math.max(1, Math.ceil(plan.requested * 0.3))) continue;
      if (nodes.some(([, , nx, ny]) => Math.abs(nx - cx) + Math.abs(ny - cy) <= 3)) continue;
      const deep = frontierSteps.every(([dx, dy]) => inside(cx + dx, cy + dy) && at(cx + dx, cy + dy) === biome);
      if (strict && !deep) continue;
      // v8 patches are wider the further out they lie, and Wood follows the tree cover slider.
      const reach = rules ? (1 + Math.min(away, 60) / 40) * (item === "Wood" ? Math.sqrt(rules.trees / 100) : 1) : 1;
      const spread = plan.siteTarget <= 1 && !rules ? 1 : Math.max(1, Math.round((plan.siteTarget - 1 + random(3)) * reach));
      const allowTile = tile => free(tile) && at(tile[0], tile[1]) === biome
        && !nodes.some(node => frontierSameTile([node[2], node[3]], tile));
      const room = rules ? terrainMaskGrow(seed, center, spread, allowTile) : terrainGrow(random, center, spread, allowTile);
      // v7 adds 1% a tile beyond 18; v8 starts lean at the edge of the start area and climbs to about 5x.
      const far = rules ? 0.7 + Math.min(5, Math.max(0, away - rules.start) / 10) : 1 + Math.max(0, away - 18) / 100;
      const rich = item === "Ore" ? 0.85 + ruin[cy * width + cx] * 0.45 : 0.85 + random(31) / 100;
      const amount = Math.max(rules ? 1 : plan.perSite, Math.round(plan.perSite * far * rich));
      placed[item]++;
      if (near) nearPlaced[item]++;
      room.forEach((point, site) => {
        reserved.add(frontierKey(point));
        nodes.push([`${plan.type.toLowerCase()}-patch-${placed[item]}-${site + 1}`, plan.type, ...point, amount, item === "Forage" ? 1080 : 0]);
      });
      patches.push({ id: `${item.toLowerCase()}-patch-${placed[item]}`, item, center, sites: room });
    }
    if (!land(seedTile) || at(seedTile[0], seedTile[1]) !== "silt") continue;
    nodes.push(["wild-seed", "Seed", ...seedTile, 1, 0]);
    if (nodes.some(([, item, x, y]) => at(x, y) !== FRONTIER_BIOME_OF[item])) continue;
    const totals = Object.fromEntries(Object.keys(plans).map(item => [item, nodes.reduce((sum, [, type, , , amount]) =>
      sum + (type === (item === "Forage" ? "Berries" : item) ? amount : 0), 0)]));
    if (Object.entries(FRONTIER_STARTER_FLOORS).some(([item, floor]) => totals[item] < floor)) continue;
    // v8 relief (cliffs and rivers, climate.js): laid last, so nothing above moves.
    if (rules?.relief) {
      rules.relief({ seed, width, height, grid, elevation, camp, protectedTiles: [...reserved, ...aisles],
        required: { occupied, tiles: [...ports, ...nodes.map(([, , x, y]) => [x, y])] } });
    }
    const patchStats = {};
    for (const [item, plan] of Object.entries(plans)) {
      const actual = patches.filter(patch => patch.item === item);
      const unfilled = actual.filter(patch => patch.sites.length < plan.siteTarget).length;
      patchStats[item] = {
        patches: actual.length, sites: nodes.filter(([, type]) => type === plan.type).length, yield: totals[item],
        requestedPatches: plan.requested, limitedPatches: plan.requested - actual.length, clippedFootprints: unfilled,
      };
    }
    return {
      width, height, camp, nodes, sites, patches, totals, patchStats, error: "",
      water: (x, y) => inside(x, y) && at(x, y) === "water",
      biomeAt: (x, y) => inside(x, y) ? at(x, y) : "",
      ...(rules?.relief ? { cliff: (x, y) => inside(x, y) && at(x, y) === "cliff" } : {}),
      biomeLegend: Object.values(FRONTIER_BIOMES),
    };
  }
  return null;
}
