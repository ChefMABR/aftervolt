"use strict";

// Map generator v8 ticket 2: climate. Three fields (elevation, moisture, temperature) choose each
// tile's biome, and the water coverage and lake size sliders shape the lakes. Everything else
// (starting pockets, camp, building sites, patch placement) is v7's layout code in terrain.js, so
// v8 keeps its guarantees; later tickets change resources, add cliffs and rivers.
// The same no-trig rule as v7 applies: only + - * / and Math.floor/sqrt on the noise path.
const FRONTIER_BIOMES_V8 = Object.freeze({
  ...FRONTIER_BIOMES, sand: "Dry sands", marsh: "Marsh",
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
    climateBiomes(settings), { start: settings.start, trees: settings.trees });
  return { ...map, biomeLegend: Object.values(FRONTIER_BIOMES_V8) };
}
