"use strict";

// Frontier map generators (fixed, v5 patches, v6 biomes) and seeded noise.
function normalizePatchSettings(settings) {
  return Object.freeze(Object.fromEntries(Object.keys(FRONTIER_PATCH_RESOURCES).map(item => {
    const values = Object.fromEntries(Object.keys(FRONTIER_PATCH_AXES).map(axis => {
      const percent = settings?.[item]?.[axis];
      if (!Number.isInteger(percent) || percent < 25 || percent > 600)
        throw new Error(`Set ${item.toLowerCase()} ${FRONTIER_PATCH_AXES[axis].toLowerCase()} from 25% to 600%.`);
      return [axis, percent];
    }));
    return [item, Object.freeze(values)];
  })));
}

const ABUNDANCE = Object.freeze({ low: [12, 18], standard: [42, 56], high: [72, 96] });

function frontierRandom(seed) {
  let state = seed >>> 0;
  return limit => {
    state = (state + 0x9e3779b9) >>> 0;
    let bits = Math.imul(state ^ state >>> 16, 0x21f0aaad);
    bits = Math.imul(bits ^ bits >>> 15, 0x735a2d97);
    return ((bits ^ bits >>> 15) >>> 0) % limit;
  };
}

function frontierMap(configuration) {
  if (configuration.terrain === "frontier-fixed" && configuration.generatorVersion === 1) {
    return { width: 24, height: 19, camp: FRONTIER_CAMP, nodes: FRONTIER_NODES,
      sites: { stockpile: FRONTIER_SITES, expansion: EXTRA_SITES, bench: BENCH_SITES, farm: FARM_SITES },
      water: (x, y) => x >= 19 && y >= 8 };
  }
  if (configuration.terrain === "frontier-generated" && [3, 4].includes(configuration.generatorVersion))
    return generateFrontier(configuration);
  if (configuration.terrain === "frontier-generated" && configuration.generatorVersion === 5)
    return generatePatchFrontier(configuration);
  if (configuration.terrain === "frontier-generated" && configuration.generatorVersion === 6)
    return generateBiomeFrontier(configuration);
  if (configuration.terrain === "frontier-generated" && configuration.generatorVersion === 7)
    return generateTerrainFrontier(configuration);
  if (configuration.terrain === "frontier-generated" && configuration.generatorVersion === 8)
    return generateClimateFrontier(configuration);
  const { size, woodAbundance, stoneAbundance, seed } = configuration;
  if (configuration.terrain !== "frontier-generated" || configuration.generatorVersion !== 2
    || !Object.hasOwn(FRONTIER_SIZES, size) || !Object.hasOwn(ABUNDANCE, woodAbundance)
    || !Object.hasOwn(ABUNDANCE, stoneAbundance)) throw new Error("Invalid Frontier map settings.");
  const [width, height] = FRONTIER_SIZES[size];
  const layout = frontierRandom(seed ^ 0xe89b77a3);
  const deposits = frontierRandom(seed ^ 0x4fc1bd27);
  const camp = [8 + layout(5), 8 + layout(5)];
  const [cx, cy] = camp;
  const shoreX = cx + 10;
  const shoreY = cy - 1;
  const coast = Array.from({ length: height }, (_, y) =>
    y >= shoreY && y < shoreY + 12 ? shoreX : shoreX + layout(5) - 2);
  const lakeEnd = Math.min(height - 4, shoreY + Math.floor(height * 0.55));
  const water = (x, y) => y >= shoreY && y < lakeEnd && x >= coast[y] && x < Math.floor(width * 0.72);
  const near = (x, y) => [cx + x, cy + y];
  const sites = {
    stockpile: [near(1, 0)], bench: [near(1, 4)],
    farm: [near(8, 0), near(8, 4), near(8, 8)],
    expansion: [near(5, 0), near(5, 5), near(-4, 5), [Math.floor(width * 0.82), 7]],
    charcoal: [near(-4, -3)], furnace: [near(1, -4)], workshop: [near(5, -5)],
  };
  const reserved = new Set([frontierKey(camp), ...FRONTIER_CREW.map(([, , x, y]) => frontierKey(near(x - 8, y - 8)))]);
  const occupied = new Set();
  const ports = [];
  for (const [kind, locations] of Object.entries(sites)) {
    const depth = kind === "bench" ? 1 : 2;
    const span = kind === "workshop" ? 3 : 2;
    for (const [x, y] of locations) {
      for (let dy = 0; dy < depth; dy++) for (let dx = 0; dx < span; dx++) occupied.add(frontierKey([x + dx, y + dy]));
      ports.push([x + 1, y + depth]);
    }
  }
  for (const key of occupied) reserved.add(key);
  for (const port of ports) reserved.add(frontierKey(port));
  const land = ([x, y]) => x >= 0 && y >= 0 && x < width && y < height && !water(x, y);
  const nodes = [];
  function deposit(id, item, tile, capacity, recovery = 0) {
    const [x, y] = tile;
    const options = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const point = [x + dx, y + dy];
      if (land(point) && !reserved.has(frontierKey(point))) options.push(point);
    }
    if (!options.length) throw new Error("This seed could not place the Frontier deposits. Reroll the seed.");
    const point = options[deposits(options.length)];
    reserved.add(frontierKey(point));
    nodes.push([id, item, ...point, capacity, recovery]);
  }
  for (const [item, total, offsets] of [
    ["Wood", ABUNDANCE[woodAbundance][0], [near(-3, 0), near(-4, 3), [width - 7, height - 6]]],
    ["Stone", ABUNDANCE[stoneAbundance][1], [near(-1, -3), near(3, -5), [width - 8, 5]]],
  ]) {
    const first = Math.floor(total * 0.42);
    const second = Math.floor(total * 0.28);
    offsets.forEach((tile, index) => deposit(`${item.toLowerCase()}-${index + 1}`, item, tile, [first, second, total - first - second][index]));
  }
  deposit("clay-bank", "Clay", near(7, 7), 14);
  deposit("ore-face", "Ore", near(6, -5), 18);
  deposit("berries-near", "Berries", near(-3, 3), 3, 900);
  deposit("berries-bank", "Berries", near(5, 4), 5, 1080);
  deposit("wild-seed", "Seed", near(7, 0), 1);

  // Check access with every reserved building footprint occupied, including the future manual tier.
  const pending = [camp];
  const reached = new Set([frontierKey(camp)]);
  for (let index = 0; index < pending.length; index++) {
    const [x, y] = pending[index];
    for (const [dx, dy] of frontierSteps) {
      const next = [x + dx, y + dy];
      const key = frontierKey(next);
      if (!land(next) || occupied.has(key) || reached.has(key)) continue;
      reached.add(key);
      pending.push(next);
    }
  }
  if ([...occupied].some(key => !land(key.split(",").map(Number)))
    || [...ports, ...nodes.map(([, , x, y]) => [x, y])].some(tile => !reached.has(frontierKey(tile)))
    || !sites.farm.every(([x, y]) => water(x + 2, y + 2))) {
    throw new Error("The camp needs reachable deposits, loading space and a farm bank. Reroll this seed.");
  }
  const totals = Object.fromEntries(Object.keys(FRONTIER_WORKSHOP_BUDGET).map(item =>
    [item, nodes.reduce((sum, [, type, , , amount]) => sum + (type === item ? amount : 0), 0)]));
  const shortages = Object.entries(FRONTIER_WORKSHOP_BUDGET).filter(([item, amount]) => totals[item] < amount)
    .map(([item, amount]) => `Raise ${item.toLowerCase()} abundance (${totals[item]} reachable, ${amount} needed)`);
  return { width, height, camp, nodes, sites, water, totals,
    error: shortages.length ? shortages.join(". ") + " for the first workshop." : "" };
}

function generateFrontier(configuration) {
  const { size, seed } = configuration;
  if (!Object.hasOwn(FRONTIER_SIZES, size)) throw new Error("Choose a valid map size.");
  const [width, height] = FRONTIER_SIZES[size];
  const supply = Object.fromEntries(Object.entries(FRONTIER_SLIDERS).map(([key, [item, min, max]]) => {
    const level = configuration[key];
    if (!Number.isInteger(level) || level < 0 || level > 100) throw new Error(`Set ${item.toLowerCase()} abundance from 0 to 100.`);
    return [item, Math.round(min + (max - min) * level / 100)];
  }));
  const dense = configuration.generatorVersion === 4;
  const base = Object.fromEntries(Object.entries(FRONTIER_SLIDERS).map(([, [item, min, max]]) =>
    [item, dense ? Math.min(supply[item], Math.round((min + max) / 2)) : supply[item]]));
  for (let attempt = 0; attempt < 12; attempt++) {
    const random = frontierRandom(seed ^ Math.imul(attempt + 1, 0x2b83ca61));
    const resources = frontierRandom(seed ^ Math.imul(attempt + 1, 0x152a83b7));
    const orientation = random(4);
    const lakeX = Math.floor(width * (orientation === 0 ? 0.69 : orientation === 2 ? 0.31 : 0.40 + random(21) / 100));
    const lakeY = Math.floor(height * (orientation === 1 ? 0.69 : orientation === 3 ? 0.31 : 0.39 + random(23) / 100));
    const rx = Math.floor(width * (orientation % 2 ? 0.24 : 0.12)) + random(3);
    const ry = Math.floor(height * (orientation % 2 ? 0.12 : 0.24)) + random(3);
    const phase = random(31);
    const water = (x, y) => {
      const dx = (x - lakeX) / rx, dy = (y - lakeY) / ry;
      const shore = 1 + 0.26 * Math.sin(dx * 4 + phase) + 0.15 * Math.cos(dy * 6 - phase);
      return dx * dx + dy * dy < shore;
    };
    const land = ([x, y]) => x >= 0 && y >= 0 && x < width && y < height && !water(x, y);
    const tiles = Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)]);
    const distance = ([x, y], [a, b]) => Math.abs(x - a) + Math.abs(y - b);
    const heading = [[-1, 0], [0, -1], [1, 0], [0, 1]][orientation];
    const target = [lakeX + heading[0] * (rx + 6), lakeY + heading[1] * (ry + 6)];
    const camps = tiles.filter(([x, y]) => x > 4 && x < width - 5 && y > 4 && y < height - 5
      && [[x,y], [x-1,y], [x,y-1], [x,y+1], [x-1,y+1]].every(land))
      .sort((a, b) => distance(a, target) - distance(b, target));
    if (!camps.length) continue;
    const camp = camps[random(Math.min(camps.length, 18))];
    const occupied = new Set();
    const aisles = new Set();
    const reserved = new Set([frontierKey(camp), ...FRONTIER_CREW.map(([, , x, y]) =>
      frontierKey([camp[0] + x - FRONTIER_CAMP[0], camp[1] + y - FRONTIER_CAMP[1]]))]);
    const sites = {};
    const ports = [];
    const nearby = tiles.filter(tile => land(tile) && distance(tile, camp) <= 18)
      .sort((a, b) => distance(a, camp) - distance(b, camp));
    for (const [kind, count, span, depth] of [
      ["farm", 2, 2, 2], ["stockpile", 2, 2, 2], ["bench", 2, 2, 1],
      ["charcoal", 1, 2, 2], ["furnace", 1, 2, 2], ["workshop", 1, 3, 2], ["expansion", 3, 2, 2],
    ]) {
      sites[kind] = [];
      for (const [x, y] of nearby) {
        const entrance = [x + 1, y + depth];
        if (kind === "farm" && !frontierSteps.some(([dx, dy]) => water(entrance[0] + dx, entrance[1] + dy))) continue;
        const footprint = Array.from({ length: span * depth }, (_, i) => [x + i % span, y + Math.floor(i / span)]);
        if (![...footprint, entrance].every(tile => land(tile) && !reserved.has(frontierKey(tile)))
          || footprint.some(tile => aisles.has(frontierKey(tile)))) continue;
        sites[kind].push([x, y]);
        ports.push(entrance);
        for (const tile of footprint) {
          occupied.add(frontierKey(tile));
          for (const [dx, dy] of frontierSteps) aisles.add(frontierKey([tile[0] + dx, tile[1] + dy]));
        }
        for (const tile of [...footprint, entrance]) reserved.add(frontierKey(tile));
        if (sites[kind].length === count) break;
      }
    }
    if (Object.values(sites).some(list => !list.length)) continue;
    const nodes = [];
    function deposit(id, item, amount, minimum, maximum, recovery = 0) {
      const options = tiles.filter(tile => land(tile) && !reserved.has(frontierKey(tile))
        && distance(tile, camp) >= minimum && distance(tile, camp) <= maximum);
      if (!options.length) return;
      const point = options[resources(options.length)];
      reserved.add(frontierKey(point));
      nodes.push([id, item, ...point, amount, recovery]);
    }
    for (const item of ["Wood", "Stone", "Clay", "Ore"]) {
      const total = base[item];
      const near = Math.min(total - 2, Math.ceil(total * 0.5));
      const middle = Math.max(1, Math.floor(total * 0.25));
      deposit(`${item.toLowerCase()}-near`, item, near, 2, 8);
      deposit(`${item.toLowerCase()}-middle`, item, middle, 7, 14);
      deposit(`${item.toLowerCase()}-reserve`, item, total - near - middle, 19, 34);
    }
    const berries = Math.floor(base.Forage / 2);
    deposit("berries-near", "Berries", berries, 1, 5, 900);
    deposit("berries-reserve", "Berries", base.Forage - berries, 4, 9, 1080);
    deposit("wild-seed", "Seed", 1, 3, 9);

    // Keep the starter clusters in place and put extra supply on distinct tiles around them.
    for (const [item, total] of Object.entries(supply)) {
      const surplus = total - base[item];
      if (!surplus) continue;
      const type = item === "Forage" ? "Berries" : item;
      const anchors = nodes.filter(([, material]) => material === type);
      if (!anchors.length) continue;
      const batchSize = item === "Forage" ? 2 : 6;
      for (let i = 0; i < Math.ceil(surplus / batchSize); i++) {
        const [, , x, y, , recovery] = anchors[i % anchors.length];
        let point;
        let closest = Infinity;
        for (const tile of tiles) {
          const steps = distance(tile, [x, y]);
          if (steps >= closest || reserved.has(frontierKey(tile)) || !land(tile)) continue;
          point = tile;
          closest = steps;
        }
        if (!point) break;
        reserved.add(frontierKey(point));
        nodes.push([`${type.toLowerCase()}-extra-${i + 1}`, type, ...point, Math.min(batchSize, surplus - i * batchSize), recovery]);
      }
    }

    const pending = [camp];
    const reached = new Set([frontierKey(camp)]);
    for (let index = 0; index < pending.length; index++) {
      const [x, y] = pending[index];
      for (const [dx, dy] of frontierSteps) {
        const tile = [x + dx, y + dy];
        const key = frontierKey(tile);
        if (!land(tile) || occupied.has(key) || reached.has(key)) continue;
        reached.add(key);
        pending.push(tile);
      }
    }
    if ([...ports, ...nodes.map(([, , x, y]) => [x, y])].some(tile => !reached.has(frontierKey(tile)))
      || !nodes.some(([, item]) => item === "Seed")) continue;
    const totals = Object.fromEntries(Object.keys(supply).map(item => [item,
      nodes.reduce((sum, [, type, , , amount]) => sum + (type === (item === "Forage" ? "Berries" : item) ? amount : 0), 0)]));
    if (Object.keys(supply).some(item => totals[item] !== supply[item])) continue;
    const floors = { ...FRONTIER_WORKSHOP_BUDGET, Forage: 4 };
    const shortages = Object.entries(floors).filter(([item, amount]) => totals[item] < amount)
      .map(([item, amount]) => `Raise ${item.toLowerCase()} abundance (${totals[item]} reachable, ${amount} needed)`);
    return { width, height, camp, nodes, sites, water, totals,
      error: shortages.length ? shortages.join(". ") + " for a viable start." : "" };
  }
  throw new Error("This seed could not place an accessible camp and building sites. Reroll the seed.");
}

function generatePatchFrontier(configuration) {
  const settings = normalizePatchSettings(configuration.patchSettings);
  const map = generateFrontier({ ...FRONTIER_MAP_DEFAULTS, size: configuration.size, seed: configuration.seed, generatorVersion: 3 });
  const { width, height, sites, camp, water } = map;
  const reserve = new Set(map.nodes.map(([, , x, y]) => frontierKey([x, y])));
  reserve.add(frontierKey(camp));
  for (const [, , x, y] of FRONTIER_CREW) reserve.add(frontierKey([camp[0] + x - FRONTIER_CAMP[0], camp[1] + y - FRONTIER_CAMP[1]]));
  const solid = new Set();
  for (const [kind, locations] of Object.entries(sites)) {
    const depth = kind === "bench" ? 1 : 2;
    const span = kind === "workshop" ? 3 : 2;
    for (const [x, y] of locations) {
      for (let dy = 0; dy < depth; dy++) for (let dx = 0; dx < span; dx++) {
        solid.add(frontierKey([x + dx, y + dy]));
      }
      reserve.add(frontierKey([x + 1, y + depth]));
    }
  }
  // Match the starter layout's access test with every planned footprint occupied.
  const reachable = new Set([frontierKey(camp)]);
  const queue = [camp];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of frontierSteps) {
      const point = [x + dx, y + dy], key = frontierKey(point);
      if (point[0] < 0 || point[1] < 0 || point[0] >= width || point[1] >= height
        || reachable.has(key) || solid.has(key) || water(...point)) continue;
      reachable.add(key);
      queue.push(point);
    }
  }

  const random = frontierRandom(configuration.seed ^ 0x7f4a7c15);
  const candidates = [];
  const offsetX = 3 + random(4), offsetY = 3 + random(4);
  for (let y = offsetY; y < height; y += 8) for (let x = offsetX; x < width; x += 8) {
    const key = frontierKey([x, y]);
    if (reachable.has(key) && !reserve.has(key) && Math.abs(x - camp[0]) + Math.abs(y - camp[1]) >= 9
      && !map.nodes.some(([, , nx, ny]) => Math.abs(nx - x) + Math.abs(ny - y) <= 4)) candidates.push([x, y]);
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const starter = [...map.nodes];
  const patches = [];
  const resources = Object.keys(FRONTIER_PATCH_RESOURCES);
  for (const [index, item] of resources.entries()) {
    const { frequency, size, richness } = settings[item];
    const type = item === "Forage" ? "Berries" : item;
    const requested = Math.max(1, Math.round(width * height / 1300 * frequency / 100));
    const siteTarget = Math.max(1, Math.round(4 * size / 100));
    const centers = candidates.filter((_, i) => i % resources.length === index).slice(0, requested);
    for (const [i, center] of centers.entries()) {
      const id = `${item.toLowerCase()}-patch-${i + 1}`;
      const positions = [center];
      const found = new Set([frontierKey(center)]);
      for (let at = 0; at < positions.length && positions.length < siteTarget; at++) {
        const [x, y] = positions[at];
        for (const [dx, dy] of frontierSteps) {
          const point = [x + dx, y + dy], key = frontierKey(point);
          if (found.has(key) || !reachable.has(key) || reserve.has(key)
            || Math.abs(point[0] - center[0]) + Math.abs(point[1] - center[1]) > 3) continue;
          found.add(key);
          positions.push(point);
          if (positions.length === siteTarget) break;
        }
      }
      const perSite = Math.max(1, Math.round(FRONTIER_PATCH_RESOURCES[item] * richness / 100));
      for (const [site, point] of positions.entries()) {
        map.nodes.push([`${id}-${site + 1}`, type, ...point, perSite, 0]);
      }
      patches.push({ id, item, center, sites: positions });
    }
    const nodes = map.nodes.filter(([, material]) => material === type);
    const starterTiles = starter.filter(([, material]) => material === type).map(([, , x, y]) => [x, y]);
    const uncounted = new Set(starterTiles.map(frontierKey));
    let fixed = 0;
    for (const point of starterTiles) {
      if (!uncounted.delete(frontierKey(point))) continue;
      fixed++;
      const cluster = [point];
      for (let at = 0; at < cluster.length; at++) {
        const [x, y] = cluster[at];
        for (const [dx, dy] of frontierSteps) {
          const neighbor = [x + dx, y + dy];
          if (uncounted.delete(frontierKey(neighbor))) cluster.push(neighbor);
        }
      }
    }
    const actual = patches.filter(patch => patch.item === item);
    map.totals[item] = nodes.reduce((sum, node) => sum + node[4], 0);
    map.patchStats ??= {};
    const unfilled = actual.filter(patch => patch.sites.length < siteTarget).length;
    map.patchStats[item] = { patches: fixed + actual.length, sites: nodes.length, yield: map.totals[item],
      requestedPatches: requested + fixed, limitedPatches: requested - actual.length, clippedFootprints: unfilled };
  }
  return { ...map, patches };
}

function frontierValue(seed, x, y) {
  let n = Math.imul(x ^ seed, 0x27d4eb2d) ^ Math.imul(y ^ Math.imul(seed, 0x165667b1), 0x85ebca6b);
  n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

// One sample every 16 tiles, so a region on the 64×44 map is about one Minecraft chunk across.
function frontierField(seed, x, y) {
  const scale = 16;
  const gx = Math.floor(x / scale);
  const gy = Math.floor(y / scale);
  const fx = x / scale - gx;
  const fy = y / scale - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const blend = (ix, iy, weight) => frontierValue(seed, ix, iy) * weight;
  return blend(gx, gy, (1 - sx) * (1 - sy)) + blend(gx + 1, gy, sx * (1 - sy))
    + blend(gx, gy + 1, (1 - sx) * sy) + blend(gx + 1, gy + 1, sx * sy);
}

function frontierWinningBiome(elevation, moisture, disturbance) {
  if (elevation < 0.24) return "water";
  if (moisture < 0.40) return "brine";
  if (disturbance >= 0.60 && elevation >= 0.34 && elevation <= 0.72) return "foundry";
  if (elevation < 0.42 && moisture >= 0.55) return "silt";
  if (elevation >= 0.36 && elevation <= 0.72 && moisture >= 0.48) return "timber";
  const distance = [
    ["silt", (elevation > 0.42 ? elevation - 0.42 : 0) + (moisture < 0.55 ? 0.55 - moisture : 0)],
    ["timber", Math.abs(elevation - 0.54) + (moisture < 0.48 ? 0.48 - moisture : 0)],
    ["brine", Math.max(0, moisture - 0.40)],
    ["foundry", Math.abs(elevation - 0.53) + (disturbance < 0.60 ? 0.60 - disturbance : 0)],
  ];
  distance.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  return distance[0][0];
}

function generateBiomeFrontier(configuration) {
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
      requested: Math.max(1, Math.round(width * height / 1300 * frequency / 100)),
      type: item === "Forage" ? "Berries" : item,
      biome: FRONTIER_BIOME_OF[item === "Forage" ? "Berries" : item],
    }];
  }));
  const kinds = [
    ["farm", 2, 2, 2], ["stockpile", 2, 2, 2], ["bench", 2, 2, 1],
    ["charcoal", 1, 2, 2], ["furnace", 1, 2, 2], ["workshop", 1, 3, 2], ["expansion", 3, 2, 2],
  ];

  for (let attempt = 0; attempt < 8; attempt++) {
    const laid = layBiomeFrontier(seed, attempt, width, height, plans, kinds);
    if (laid) return laid;
  }
  throw new Error("This seed could not place an accessible camp and building sites. Reroll the seed.");
}

function layBiomeFrontier(seed, attempt, width, height, plans, kinds) {
  const shiftX = attempt * 16;
  const shiftY = attempt * 9;
  const elevation = frontierField.bind(null, seed ^ 0x51ed17);
  const moisture = frontierField.bind(null, seed ^ 0x0a91c3);
  const disturbance = frontierField.bind(null, seed ^ 0x7a11d9);
  const grid = Array.from({ length: width * height }, (_, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    return frontierWinningBiome(elevation(x + shiftX, y + shiftY), moisture(x + shiftX, y + shiftY), disturbance(x + shiftX, y + shiftY));
  });
  const at = (x, y) => grid[y * width + x];
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const land = ([x, y]) => inside(x, y) && at(x, y) !== "water";
  const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const tiles = Array.from({ length: width * height }, (_, index) => [index % width, Math.floor(index / width)]);
  const random = frontierRandom(seed ^ Math.imul(attempt + 1, 0x6c8e9cf5));
  const inset = tiles.filter(([x, y]) => x > 7 && y > 7 && x < width - 8 && y < height - 8 && land([x, y])
    && FRONTIER_CREW.every(([, , fx, fy]) => land([x + fx - FRONTIER_CAMP[0], y + fy - FRONTIER_CAMP[1]])));
  if (!inset.length) return null;
  inset.sort((a, b) => distance(a, [width / 2, height / 2]) - distance(b, [width / 2, height / 2]) || a[0] - b[0] || a[1] - b[1]);
  const camps = inset.slice(0, 24);
  const start = random(camps.length);
  const natural = grid.slice();

  for (let pick = 0; pick < Math.min(8, camps.length); pick++) {
    for (let index = 0; index < natural.length; index++) grid[index] = natural[index];
    const camp = camps[(start + pick) % camps.length];
    const reserved = new Set([frontierKey(camp), ...FRONTIER_CREW.map(([, , fx, fy]) =>
      frontierKey([camp[0] + fx - FRONTIER_CAMP[0], camp[1] + fy - FRONTIER_CAMP[1]]))]);
    const inRing = tile => distance(tile, camp) <= 18 && inside(tile[0], tile[1]);
    const ring = tiles.filter(inRing);
    if (!ring.some(([x, y]) => at(x, y) === "water")) {
      const basin = ring.filter(tile => land(tile) && !reserved.has(frontierKey(tile)) && distance(tile, camp) >= 5);
      basin.sort((a, b) => elevation(a[0] + shiftX, a[1] + shiftY) - elevation(b[0] + shiftX, b[1] + shiftY)
        || a[0] - b[0] || a[1] - b[1]);
      if (!basin.length) continue;
      const lake = [];
      const seen = new Set();
      const queue = [basin[0]];
      while (queue.length && lake.length < 10) {
        const tile = queue.shift();
        const id = frontierKey(tile);
        if (seen.has(id) || !inRing(tile) || !land(tile) || reserved.has(id)) continue;
        seen.add(id);
        lake.push(tile);
        const next = frontierSteps.map(([dx, dy]) => [tile[0] + dx, tile[1] + dy])
          .filter(point => inRing(point) && land(point) && !reserved.has(frontierKey(point)));
        next.sort((a, b) => elevation(a[0] + shiftX, a[1] + shiftY) - elevation(b[0] + shiftX, b[1] + shiftY)
          || a[0] - b[0] || a[1] - b[1]);
        queue.push(...next);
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

    function claim(biome, count, seeds) {
      const seen = new Set();
      const queue = [...seeds];
      const claimed = [];
      while (queue.length && claimed.length < count) {
        const tile = queue.shift();
        const id = frontierKey(tile);
        if (seen.has(id)) continue;
        seen.add(id);
        if (!inRing(tile) || !reachable.has(id) || reserved.has(id) || !land(tile)) continue;
        claimed.push(tile);
        for (const [dx, dy] of frontierSteps) queue.push([tile[0] + dx, tile[1] + dy]);
      }
      if (claimed.length < count) return null;
      for (const tile of claimed) {
        grid[tile[1] * width + tile[0]] = biome;
        reserved.add(frontierKey(tile));
      }
      return claimed;
    }

    const siltSeeds = farmBank.flatMap(tile => frontierSteps.map(([dx, dy]) => [tile[0] + dx, tile[1] + dy]));
    const siltNeed = plans.Clay.starterSites + plans.Forage.starterSites + 1;
    const siltTiles = claim("silt", siltNeed, siltSeeds);
    if (!siltTiles) continue;
    const claimBiome = biome => {
      const need = plans[biome === "timber" ? "Wood" : biome === "brine" ? "Stone" : "Ore"].starterSites;
      const have = ring.filter(tile => at(tile[0], tile[1]) === biome && reachable.has(frontierKey(tile)) && !reserved.has(frontierKey(tile)));
      have.sort((a, b) => distance(a, camp) - distance(b, camp) || a[0] - b[0] || a[1] - b[1]);
      const seeds = have.length ? have : nearby.filter(tile => reachable.has(frontierKey(tile)) && !reserved.has(frontierKey(tile)));
      for (const seedTile of seeds) {
        const claimed = claim(biome, need, [seedTile]);
        if (claimed) return claimed;
      }
      return null;
    };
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
    let legal = true;
    for (const [item, plan] of Object.entries(plans)) {
      const home = pocket[item];
      if (home.length < plan.starterSites || home.some(([x, y]) => at(x, y) !== plan.biome)) {
        legal = false;
        break;
      }
      const starterAmounts = Array(home.length).fill(plan.perSite);
      home.forEach((point, site) => nodes.push([`${plan.type.toLowerCase()}-patch-1-${site + 1}`, plan.type, ...point, starterAmounts[site], item === "Forage" ? 900 : 0]));
      patches.push({ id: `${item.toLowerCase()}-patch-1`, item, center: home[0], sites: home });
      const step = 8;
      const offsetX = 3 + (seed + attempt) % 4;
      const offsetY = 3 + (seed + attempt * 3) % 4;
      let placed = 1;
      for (let y = offsetY; y < height && placed < plan.requested; y += step) {
        for (let x = offsetX; x < width && placed < plan.requested; x += step) {
          const center = [x, y];
          const id = frontierKey(center);
          if (at(x, y) !== plan.biome || !reachable.has(id) || reserved.has(id) || distance(center, camp) <= 4) continue;
          if (nodes.some(([, , nx, ny]) => Math.abs(nx - x) + Math.abs(ny - y) <= 4)) continue;
          const room = [];
          const seen = new Set();
          const queue = [center];
          while (queue.length && room.length < plan.siteTarget) {
            const tile = queue.shift();
            const key = frontierKey(tile);
            if (seen.has(key) || !inside(tile[0], tile[1])) continue;
            seen.add(key);
            if (at(tile[0], tile[1]) !== plan.biome || !reachable.has(key) || reserved.has(key)) continue;
            if (nodes.some(node => frontierSameTile([node[2], node[3]], tile))) continue;
            room.push(tile);
            for (const [dx, dy] of frontierSteps) queue.push([tile[0] + dx, tile[1] + dy]);
          }
          if (!room.length) continue;
          const amount = Math.max(plan.perSite, Math.round(plan.perSite * (1 + Math.max(0, distance(center, camp) - 18) / 100)));
          room.forEach((point, site) => {
            reserved.add(frontierKey(point));
            nodes.push([`${plan.type.toLowerCase()}-patch-${placed + 1}-${site + 1}`, plan.type, ...point, amount, 0]);
          });
          patches.push({ id: `${item.toLowerCase()}-patch-${placed + 1}`, item, center, sites: room });
          placed++;
        }
      }
    }
    if (!legal || !land(seedTile) || at(seedTile[0], seedTile[1]) !== "silt") continue;
    nodes.push(["wild-seed", "Seed", ...seedTile, 1, 0]);
    if (nodes.some(([, item, x, y]) => at(x, y) !== FRONTIER_BIOME_OF[item])) continue;
    if (ports.some(tile => !reachable.has(frontierKey(tile))) || pocket.Wood.concat(pocket.Stone, pocket.Clay, pocket.Ore, pocket.Forage, [seedTile])
      .some(tile => !reachable.has(frontierKey(tile)) || distance(tile, camp) > 18)) continue;
    const totals = Object.fromEntries(Object.keys(plans).map(item => [item, nodes.reduce((sum, [, type, , , amount]) =>
      sum + (type === (item === "Forage" ? "Berries" : item) ? amount : 0), 0)]));
    if (Object.entries(FRONTIER_STARTER_FLOORS).some(([item, floor]) => totals[item] < floor)) continue;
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
      biomeLegend: Object.values(FRONTIER_BIOMES),
    };
  }
  return null;
}
