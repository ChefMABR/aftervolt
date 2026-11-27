"use strict";

const frontierItemColor = {
  Wood: ["#a7845d", "#6c553d", "#44372b"],
  Stone: ["#a1a69d", "#65736d", "#485753"],
  Clay: ["#ba856c", "#855c4e", "#65463e"],
  Ore: ["#83909b", "#536471", "#354754"],
  Charcoal: ["#544d4a", "#373335", "#222329"],
  Alloy: ["#9fbbb9", "#658581", "#3f5e5f"],
  Fittings: ["#b9bbb0", "#747d75", "#505b56"],
  "Tool kits": ["#d8a769", "#876444", "#4c3e35"],
  "Drive assemblies": ["#a7bb96", "#64806c", "#43594c"],
  Berries: ["#d27687", "#9b536d", "#68445b"],
  Boards: ["#e2bc83", "#ac8051", "#79563c"],
  Crops: ["#e0cf7b", "#a89952", "#73683d"],
  Seed: ["#e8e2a0", "#bbac72", "#786b49"],
  Bricks: ["#c98d6c", "#a3664a", "#7c4c36"],
  Sand: ["#e6d7a2", "#c2ae78", "#8f7f56"],
  Scrap: ["#a88c78", "#7d6656", "#56443a"],
  "Radio parts": ["#9fd0a8", "#5f9a6e", "#3d6a4a"],
  Glass: ["#cfeae6", "#8fbdb8", "#5d8a88"],
  Reeds: ["#b9c27a", "#8a9650", "#5e6a38"],
  Furniture: ["#c79a62", "#94693c", "#6a4a2c"],
  Clothing: ["#a6b8d8", "#6f86b0", "#4a5d84"],
  "Lamp oil": ["#f0cf7a", "#c99a3c", "#8f6a28"],
  Fish: ["#c3d2d8", "#8099a6", "#4f6672"],
  Stew: ["#d0995a", "#9a6633", "#633f20"],
};

// Ground hash with full avalanche: every output bit depends on both coordinates and the seed.
// (The old multiply-only hash left its low bits depending on x mod 4 and y mod 4 alone, which
// drew the grass marks on an exact 4×4 grid.)
function groundHash(seed, x, y, salt = 0) {
  let n = Math.imul(x + 0x632be5ab, 0x9e3779b1) ^ Math.imul(y + 0x85157af5, 0x7feb352d) ^ Math.imul((seed ^ salt) >>> 0, 0x846ca68b);
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return (n ^ n >>> 16) >>> 0;
}

const groundUnit = (seed, x, y, salt) => groundHash(seed, x, y, salt) / 4294967296;

// Smooth value noise: broad light and dark drifts that run across tile and biome edges.
function groundDrift(seed, x, y, scale) {
  const gx = Math.floor(x / scale), gy = Math.floor(y / scale);
  const fx = x / scale - gx, fy = y / scale - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const at = (ix, iy) => groundUnit(seed, ix, iy, 0x51f3);
  const top = at(gx, gy) + (at(gx + 1, gy) - at(gx, gy)) * sx;
  const bottom = at(gx, gy + 1) + (at(gx + 1, gy + 1) - at(gx, gy + 1)) * sx;
  return top + (bottom - top) * sy;
}

// Lightens (amount > 0) or darkens a #rrggbb colour.
function groundShade(hex, amount) {
  const channel = offset => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(offset, offset + 2), 16) * (1 + amount))));
  return "#" + [1, 3, 5].map(offset => channel(offset).toString(16).padStart(2, "0")).join("");
}

const GROUND_INK = LOOK.ground;
// Sunlight: ground faces the upper-left sun, so tone brightens toward -x/-y. A slow broad drift (clouds)
// and a finer one (ground cover) ride on top; no tile edge is outlined, the seam is one faint line.
const GROUND_SUN = 0.1;
const GROUND_SEAM = "#3c38320a";
// Share of free tiles in each biome that carry a small prop, drawn low so workers never hide behind one.
const GROUND_PROPS = Object.freeze({ timber: 0.24, silt: 0.2, foundry: 0.18, brine: 0.12, sand: 0.1, marsh: 0.22, scrub: 0.1 });
let groundCache = null;

// Far view (look-map-views): zoomed out past FAR_ZOOM the map shows the layout, not the detail.
// Ground props, crates, deposits' foliage and building details drop to flat blocks; cables and
// pole coverage stay drawn so the power network still reads. Display only.
const FAR_ZOOM = 0.5;
const FAR_COLORS = Object.freeze({ hut: LOOK.roof, shed: LOOK.thatch, works: LOOK.metal, industry: LOOK.rock, yard: LOOK.plank, stall: LOOK.copper });
function farView() {
  return camera.zoom < FAR_ZOOM;
}
// One flat block per building: footprint box, its own height and a roof colour.
function drawFarBlock(box, height, colors) {
  block(box.x + 0.06, box.y + 0.06, box.w - 0.12, box.d - 0.12, 1, Math.max(4, height * 0.6), colors);
}

// Per-tile ground look for the current map, worked out once per map rather than on every redraw.
function groundTiles() {
  const map = colony.map;
  if (groundCache?.map === map) return groundCache.tiles;
  const seed = colony.configuration.seed >>> 0;
  const [cx, cy] = map.camp;
  const busy = new Set();
  for (const [, , x, y] of map.nodes) busy.add(x + "," + y);
  for (const list of Object.values(map.sites ?? {})) for (const [x, y] of list) {
    for (let dy = -1; dy <= 3; dy++) for (let dx = -1; dx <= 3; dx++) busy.add((x + dx) + "," + (y + dy));
  }
  const biome = (x, y) => {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
    const named = map.biomeAt?.(x, y);
    if (named) return named;
    return colony.surface(x, y) === "water" ? "water" : "scrub";
  };
  const tiles = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    const here = biome(x, y);
    const water = here === "water";
    const nearCamp = !map.biomeAt && Math.abs(x - cx) + Math.abs(y - cy) < 4;
    const drift = (groundDrift(seed, x, y, 5) - 0.5) * 0.14 + (groundDrift(seed, x, y, 17) - 0.5) * 0.18;
    const jitter = groundUnit(seed, x, y, 0x2b1d) - 0.5;
    const sun = ((map.width - x) + (map.height - y)) / (map.width + map.height) - 0.5;
    const base = water ? LOOK.water : nearCamp ? GROUND_INK.camp : GROUND_INK[here] || GROUND_INK.scrub;
    const tile = { x, y, water, cliff: here === "cliff", color: groundShade(base, drift + jitter * 0.05 + sun * GROUND_SUN * 2), edges: [], prop: null, mark: null };
    // Soft edges: a thin band of each differing neighbour's colour along the shared side.
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const there = biome(x + dx, y + dy);
      if (!there || there === here) continue;
      // A shore: pale shallows on the water side, a sand lip on the land side.
      if (water) tile.edges.push({ dx, dy, color: LOOK.shallows + "88", width: 0.3 });
      else if (there === "water") tile.edges.push({ dx, dy, color: LOOK.sand + "cc", width: 0.18 });
      else tile.edges.push({ dx, dy, color: (GROUND_INK[there] || GROUND_INK.scrub) + "66", width: 0.16 + groundUnit(seed, x + dx, y + dy, 0x7a3) * 0.14 });
    }
    const roll = groundUnit(seed, x, y, 0x4c1f);
    if (!water && !nearCamp && !busy.has(x + "," + y) && roll < (GROUND_PROPS[here] ?? 0)) {
      tile.prop = { kind: here, u: 0.18 + groundUnit(seed, x, y, 0x11) * 0.5, v: 0.18 + groundUnit(seed, x, y, 0x22) * 0.5,
        size: groundUnit(seed, x, y, 0x33), count: 1 + (groundHash(seed, x, y, 0x44) % 3) };
    } else if (groundUnit(seed, x, y, 0x5e) < (water ? 0.12 : 0.3)) {
      tile.mark = { u: 0.1 + groundUnit(seed, x, y, 0x66) * 0.45, v: 0.15 + groundUnit(seed, x, y, 0x77) * 0.7,
        length: 0.22 + groundUnit(seed, x, y, 0x88) * 0.3 };
    }
    tiles.push(tile);
  }
  groundCache = { map, tiles };
  return tiles;
}

// A cliff tile: a low rock face, a little different in height from tile to tile so a ridge reads as stone.
function drawCliff({ x, y }) {
  const rise = 9 + groundUnit(colony.configuration.seed >>> 0, x, y, 0x9c) * 6;
  block(x, y, 1, 1, 0, rise, ["#a39c8c", "#7d776b", "#5d584f"]);
}

function drawGroundProp(x, y, { kind, u, v, size, count }) {
  const px = x + u, py = y + v;
  if (kind === "timber") {
    // A low shrub, sometimes two.
    for (let i = 0; i < Math.min(count, 2); i++) {
      const s = 0.16 + size * 0.1 - i * 0.04;
      block(px - i * 0.22, py + i * 0.16, s, s, 0, 4 + size * 5 - i * 2, ["#63904f", "#4b7541", "#395c37"]);
    }
  } else if (kind === "silt") {
    // Reeds.
    for (let i = 0; i < count + 1; i++) {
      const [bx, by] = iso(px + i * 0.1, py - i * 0.05, 0);
      line([[bx, by], [bx + (i - 1) * 1.2, by - 6 - size * 5]], "#9db36d", 1);
    }
  } else if (kind === "marsh") {
    // Reed clumps, lower and darker than silt reeds.
    for (let i = 0; i < count + 1; i++) {
      const [bx, by] = iso(px + i * 0.12, py - i * 0.06, 0);
      line([[bx, by], [bx + (i - 1) * 1.5, by - 4 - size * 4]], "#5f7f55", 1.2);
    }
  } else if (kind === "sand") {
    // A flat pale pebble or two.
    for (let i = 0; i < Math.min(count, 2); i++) block(px + i * 0.16, py + i * 0.1, 0.08 + size * 0.05, 0.08, 0, 1 + size, ["#e6d6a6", "#c6b27f", "#a89466"]);
  } else if (kind === "brine") {
    // Pale pebbles.
    for (let i = 0; i < count; i++) block(px + i * 0.14, py + (i % 2) * 0.12, 0.1 + size * 0.06, 0.1, 0, 2 + size * 2, ["#cdbf98", "#9f9271", "#7b7056"]);
  } else if (kind === "foundry") {
    // Rusted rubble and a bent rod.
    block(px, py, 0.16 + size * 0.08, 0.14, 0, 3 + size * 3, ["#9a6a52", "#6f4a3b", "#4f362c"]);
    if (count > 1) {
      const [bx, by] = iso(px + 0.2, py + 0.1, 0);
      line([[bx, by], [bx + 3, by - 7 - size * 4]], "#a07b62", 1.5);
    }
  } else {
    // Scrub tufts.
    const [bx, by] = iso(px, py, 0);
    line([[bx - 2, by], [bx - 1, by - 4]], "#7f8e70", 1);
    line([[bx + 1, by], [bx + 2, by - 5]], "#7f8e70", 1);
  }
}

// One tile's floor, shore edges and wake line (everything except props and cliffs).
function paintGroundTile(tile) {
  const z = tile.water ? -7 : 0;
  floor(tile.x, tile.y, 1, 1, z, tile.color, GROUND_SEAM);
  for (const { dx, dy, color, width } of tile.edges) {
    const u = dx > 0 ? 1 - width : 0, v = dy > 0 ? 1 - width : 0;
    floor(tile.x + (dx ? u : 0), tile.y + (dy ? v : 0), dx ? width : 1, dy ? width : 1, z, color);
  }
  if (tile.mark && !farView()) floor(tile.x + tile.mark.u, tile.y + tile.mark.v, tile.mark.length, 0.035, tile.water ? -6 : 1, tile.water ? "#d8f2ec55" : "#f3edb83d");
}

// Large maps (ticket 6, display only): the floors of a 12 by 12 block of tiles are painted once (maps of 10,000 tiles or more) into
// their own small canvas and then blitted, so panning a 192 by 132 map costs a few drawImage calls
// instead of thousands of polygons. Chunks are made when first seen, at the current zoom, and the
// oldest are dropped past GROUND_CHUNK_PIXELS. Zoomed in far enough that a chunk would be huge, the
// few visible tiles are drawn directly as before.
const GROUND_CHUNK = 12;
const GROUND_CHUNK_PIXELS = 24e6; // total canvas pixels kept (about 96 MB)
const GROUND_CHUNK_MIN_TILES = 10000;
const GROUND_CHUNK_MAX_SCALE = 2;
let groundChunks = null;

function groundChunkScale() {
  const wanted = (typeof view === "undefined" ? 1 : view.scale) * camera.zoom;
  return Math.max(0.25, Math.ceil(wanted * 4) / 4);
}

function groundChunk(cx, cy, scale, far) {
  const map = colony.map;
  if (!groundChunks || groundChunks.map !== map || groundChunks.scale !== scale || groundChunks.far !== far) {
    groundChunks = { map, scale, far, cells: new Map(), pixels: 0 };
  }
  const key = cy * 1000 + cx;
  const found = groundChunks.cells.get(key);
  if (found) {
    groundChunks.cells.delete(key);
    groundChunks.cells.set(key, found);
    return found;
  }
  const x0 = cx * GROUND_CHUNK, y0 = cy * GROUND_CHUNK;
  const x1 = Math.min(map.width, x0 + GROUND_CHUNK), y1 = Math.min(map.height, y0 + GROUND_CHUNK);
  const corners = [iso(x0, y1, -9), iso(x1, y0, 3), iso(x0, y0, 3), iso(x1, y1, -9)];
  const left = Math.floor(Math.min(...corners.map(c => c[0]))) - 2, right = Math.ceil(Math.max(...corners.map(c => c[0]))) + 2;
  const top = Math.floor(Math.min(...corners.map(c => c[1]))) - 2, bottom = Math.ceil(Math.max(...corners.map(c => c[1]))) + 2;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = Math.ceil((right - left) * scale);
  canvasEl.height = Math.ceil((bottom - top) * scale);
  const chunkCtx = canvasEl.getContext("2d");
  chunkCtx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  const outer = pen;
  pen = chunkCtx;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) paintGroundTile(groundTiles()[y * map.width + x]);
  pen = outer;
  const chunk = { canvas: canvasEl, left, top, width: right - left, height: bottom - top };
  groundChunks.cells.set(key, chunk);
  groundChunks.pixels += canvasEl.width * canvasEl.height;
  while (groundChunks.pixels > GROUND_CHUNK_PIXELS && groundChunks.cells.size > 1) {
    const [oldKey, old] = groundChunks.cells.entries().next().value;
    groundChunks.cells.delete(oldKey);
    groundChunks.pixels -= old.canvas.width * old.canvas.height;
  }
  return chunk;
}

function drawFrontierGround() {
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  const visible = [];
  const tiles = groundTiles();
  const scale = groundChunkScale();
  const chunked = tiles.length >= GROUND_CHUNK_MIN_TILES && scale <= GROUND_CHUNK_MAX_SCALE;
  if (chunked) {
    const far = farView();
    const map = colony.map;
    const across = Math.ceil(map.width / GROUND_CHUNK), down = Math.ceil(map.height / GROUND_CHUNK);
    for (let cy = 0; cy < down; cy++) for (let cx = 0; cx < across; cx++) {
      const x0 = cx * GROUND_CHUNK, y0 = cy * GROUND_CHUNK, x1 = x0 + GROUND_CHUNK, y1 = y0 + GROUND_CHUNK;
      const sx0 = iso(x0, y1)[0], sx1 = iso(x1, y0)[0], sy0 = iso(x0, y0)[1] - 12, sy1 = iso(x1, y1)[1] + 12;
      if (sx1 < left - 32 || sx0 > right + 32 || sy1 < top - 40 || sy0 > bottom + 10) continue;
      const chunk = groundChunk(cx, cy, scale, far);
      pen.drawImage(chunk.canvas, chunk.left, chunk.top, chunk.width, chunk.height);
      // Props and cliffs only matter up close, so far out no per-tile work is left.
      if (far) continue;
      for (let y = y0; y < Math.min(map.height, y1); y++) for (let x = x0; x < Math.min(map.width, x1); x++) {
        const tile = tiles[y * map.width + x];
        const [sx, sy] = iso(x, y);
        if (sx >= left - 32 && sx <= right + 32 && sy >= top - 40 && sy <= bottom + 10) visible.push(tile);
      }
    }
    visible.sort((a, b) => a.y - b.y || a.x - b.x);
  } else {
    for (const tile of tiles) {
      const [sx, sy] = iso(tile.x, tile.y);
      if (sx < left - 32 || sx > right + 32 || sy < top - 40 || sy > bottom + 10) continue;
      visible.push(tile);
      paintGroundTile(tile);
    }
  }
  // Props after every floor, back to front, so a prop never sits under the next tile's floor.
  if (farView()) return;
  for (const tile of visible) {
    if (tile.cliff) drawCliff(tile);
    else if (tile.prop) drawGroundProp(tile.x, tile.y, tile.prop);
  }
}

function drawCampMarker() {
  const [x, y] = colony.map.camp;
  floor(x + 0.18, y + 0.2, 0.66, 0.62, 1, "#a28a6460", "#dcc398");
  // A staked post with a pennant: the camp's mark.
  block(x + 0.28, y + 0.33, 0.1, 0.1, 0, 30, LOOK.plank);
  frontPanel(x + 0.37, y + 0.44, 0.42, 17, 13, LOOK.roof[0]);
}

function drawFrontierStockpile(project) {
  const frame = structureFrame(project, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const r = frame.rect(0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const built = project.status === "commissioned";
  // A trodden dirt yard with raked lines, fenced by a post at each corner.
  floor(r.x, r.y, r.w, r.d, 1, built ? "#8a7658" : "#76664d90", "#c9ad7e");
  for (let offset = 0.06; offset < STOCKPILE_SIZE - 0.09; offset += 0.23) {
    frameFloor(frame, offset, 0.04, 0.09, STOCKPILE_SIZE - 0.08, 2, "#5a4b3a40");
  }
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.66, 0.66, 1, project.id === selectedPile ? "#8ed9bd99" : "#d4bc7e66", "#ffe0a8");
  const goods = farView() ? {} : project.inventory || project.staged;
  // Look 2 A2: goods stack the way they are kept (stockpile-art.js), posts in the same depth order.
  drawStockpileGoods(frame, goods, [[0.02, 0.02], [1.84, 0.02], [0.02, 1.84], [1.84, 1.84]]);
}

// Look-trade: an open trade post is a market stall at the back of a trodden yard: a plank counter
// under a striped awning, goods on show, a pennant, and a lantern that lights at dusk. While the
// caravan camps a covered wagon stands beside the pad. A post still being staged keeps the kit yard.
const POST_HEIGHT = 26;
function tradePostLit(camped = colony.market?.caravan?.status === "camped") {
  return camped || nightDepth() > 0.5;
}
function drawFrontierTradePost(post) {
  if (post.status !== "commissioned") return drawFrontierStockpile(post);
  const frame = structureFrame(post, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const camped = colony.market?.caravan?.status === "camped";
  frameFloor(frame, 0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE, 1, "#8a7658", "#c9ad7e");
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.66, 0.66, 1, "#d4bc7e66", "#ffe0a8");
  // The stall: a plank deck, a counter with boards and alloy on show, four posts, a striped awning.
  frameFloor(frame, 0.1, 0.1, 1.8, 0.95, 2, LOOK.plank[0], LOOK.plank[2]);
  frameBlock(frame, 0.25, 0.62, 1.5, 0.28, 2, 8, LOOK.plank);
  if (!farView()) {
    frameBlock(frame, 0.4, 0.66, 0.36, 0.2, 10, 5, frontierItemColor.Boards);
    frameBlock(frame, 1.2, 0.66, 0.32, 0.2, 10, 4, frontierItemColor.Alloy);
  }
  for (const [u, v] of [[0.14, 0.14], [1.76, 0.14], [0.14, 0.9], [1.76, 0.9]]) frameBlock(frame, u, v, 0.1, 0.1, 2, 20, LOOK.plank);
  for (let i = 0; i < 4; i++) frameBlock(frame, 0.1 + i * 0.45, 0.1, 0.45, 0.95, 22, 2, i % 2 ? LOOK.thatch : LOOK.roof);
  const lantern = tradePostLit(camped) ? SHELTER_LIT : LOOK.metal;
  frameBlock(frame, 0.9, 0.5, 0.12, 0.12, 16, 5, lantern);
  // A pennant on a tall post at the yard's corner.
  frameBlock(frame, 1.82, 1.8, 0.08, 0.08, 1, 34, LOOK.plank);
  frameBlock(frame, 1.5, 1.82, 0.32, 0.04, 28, 6, LOOK.roof);
  if (camped) {
    // The caravan's wagon: a plank bed, a thatch cover and two dark wheels, clear of the pad.
    frameBlock(frame, 0.95, 1.2, 0.8, 0.55, 3, 5, LOOK.plank);
    frameBlock(frame, 1.0, 1.25, 0.7, 0.45, 8, 9, LOOK.thatch);
    for (const u of [1.0, 1.55]) frameBlock(frame, u, 1.15, 0.16, 0.06, 1, 6, [LOOK.ink, LOOK.ink, LOOK.ink]);
  }
}

function drawFrontierWorkbench(bench) {
  const frame = structureFrame(bench, BENCH_WIDTH, 1);
  const r = frame.rect(0, 0, BENCH_WIDTH, 1);
  floor(r.x, r.y, r.w, r.d, 1, "#7a6648", "#dbbd88");
  const pad = frame.pad(0.18);
  frameFloor(frame, pad.u, pad.v, 0.64, 0.64, 1, "#d7b67e55", "#ddc093");
  if (bench.status === "commissioned") {
    // An open shed: four timber posts under a flat thatch roof, a bench and its work in the shade.
    frameBlock(frame, 0.3, 0.3, 1.4, 0.4, 1, 7, LOOK.plank);
    frameBlock(frame, 0.4, 0.36, 1.2, 0.07, 8, 3, frontierItemColor.Wood);
    if (bench.input) frameBlock(frame, 0.12, 0.68, 0.37, 0.22, 1, 9, frontierItemColor.Wood);
    if (bench.output) frameBlock(frame, 1.53, 0.64, 0.35, 0.27, 1, 9, frontierItemColor.Boards);
    for (const [u, v] of [[0.08, 0.08], [1.82, 0.08], [0.08, 0.82], [1.82, 0.82]]) frameBlock(frame, u, v, 0.1, 0.1, 1, 22, LOOK.plank);
    frameBlock(frame, 0.0, 0.0, 2.0, 1.0, 23, 2, LOOK.thatch);
    frameBlock(frame, 0.1, 0.1, 1.8, 0.8, 25, 2, LOOK.thatch);
    // Upgraded to a carpentry shop (M5.6 ticket 6): a plank sign over the front and a rack of cut boards.
    if (typeof colony !== "undefined" && colony.upkeep?.shop) {
      frameBlock(frame, 0.7, 0.9, 0.6, 0.06, 17, 4, frontierItemColor.Furniture);
      frameBlock(frame, 1.55, 0.3, 0.3, 0.3, 1, 12, frontierItemColor.Boards);
    }
    const motion = benchMotion(bench);
    drawBenchWork(frame, motion, machineBeat("bench", motion));
  } else {
    if (bench.staged.Wood) frameBlock(frame, 0.21, 0.24, 0.65, 0.36, 1, 8, frontierItemColor.Wood);
    if (bench.staged.Stone) frameBlock(frame, 1.14, 0.27, 0.42, 0.42, 1, 7, frontierItemColor.Stone);
  }
}

// A deposit seen from far: one small block in its item colour (trees keep a wider canopy).
function drawFarNode(node) {
  const [nx, ny] = node.tile;
  const colors = node.remaining ? frontierItemColor[node.item] : ["#7c7758", "#55523f", "#454637"];
  // Look 2 A3: a deposit's block shrinks with what is left, so worked patches read from far too.
  const size = node.item === "Wood" ? 0.62 : 0.42 * (node.remaining && node.capacity ? 0.6 + 0.4 * Math.min(1, node.remaining / node.capacity) : 1);
  block(nx + (1 - size) / 2, ny + (1 - size) / 2, size, size, 0, node.item === "Wood" ? 14 : 6, colors);
}

function drawFrontierNode(node) {
  const [nx, ny] = node.tile;
  const colors = frontierItemColor[node.item];
  // Cleared land (space ticket 2) shows as bare, raked ground under whatever is left on it.
  if (node.cleared !== undefined) floor(nx + 0.04, ny + 0.04, 0.92, 0.92, 0, "#8a6a4a66", "#6e5238");
  // A planted stand (forestry) sits on a ring of turned soil and grows through three stages.
  if (node.planted !== undefined) floor(nx + 0.14, ny + 0.14, 0.7, 0.7, 0, "#5a432f88", "#7d5f42");
  if (node.planted !== undefined && node.readyTick !== null) {
    const stage = colony.groveStage(node);
    if (stage === "seedling") {
      block(nx + 0.38, ny + 0.38, 0.22, 0.2, 0, 2, ["#6e5238", "#58412c", "#463322"]);
      block(nx + 0.44, ny + 0.43, 0.08, 0.08, 2, 6, ["#9cc57a", "#76a058", "#5a8044"]);
      block(nx + 0.36, ny + 0.45, 0.1, 0.06, 5, 2, ["#a9d084", "#7fa860", "#62884a"]);
      block(nx + 0.5, ny + 0.4, 0.1, 0.06, 6, 2, ["#a9d084", "#7fa860", "#62884a"]);
    } else if (stage === "sapling") {
      block(nx + 0.4, ny + 0.4, 0.1, 0.1, 0, 14, frontierItemColor.Wood);
      block(nx + 0.29, ny + 0.29, 0.32, 0.3, 10, 10, ["#86ad6c", "#61884f", "#47683f"]);
    } else {
      block(nx + 0.34, ny + 0.34, 0.18, 0.16, 0, 20, frontierItemColor.Wood);
      block(nx + 0.18, ny + 0.2, 0.5, 0.46, 15, 13, ["#739a68", "#52774d", "#3a5a41"]);
      block(nx + 0.27, ny + 0.25, 0.31, 0.29, 28, 7, ["#88a77a", "#5f805b", "#45644b"]);
    }
    return;
  }
  // Look 2 A3: every other deposit has its own shape and shrinks as it is worked (deposit-art.js).
  if (node.item !== "Wood" && drawDeposit(node)) return;
  if (!node.remaining) {
    block(nx + 0.33, ny + 0.34, 0.26, 0.24, 0, 5, node.recovery ? ["#7c7758", "#55523f", "#454637"] : colors);
    floor(nx + 0.16, ny + 0.16, 0.66, 0.66, 1, "#402c223d", node.recovery ? "#c68f9c" : "#a28067");
  } else if (node.item === "Fish") {
    // A fishing ground: a dark eddy at the bank with fish turning in it, more while it is full.
    floor(nx + 0.12, ny + 0.16, 0.72, 0.64, 0, "#2f566a66", "#8fc1d2");
    for (let count = 0; count < Math.min(node.remaining, 3); count++) {
      block(nx + 0.24 + count * 0.2, ny + 0.3 + (count % 2) * 0.18, 0.18, 0.08, 1, 2, colors);
    }
  } else if (node.item === "Wood") {
    block(nx + 0.30, ny + 0.30, 0.24, 0.22, 0, 28, colors);
    block(nx + 0.11, ny + 0.13, 0.62, 0.58, 20, 17, ["#668064", "#496249", "#334b3d"]);
    block(nx + 0.22, ny + 0.19, 0.39, 0.36, 37, 9, ["#7d9272", "#567255", "#3d5949"]);
  } else {
    for (let count = 0; count < Math.min(node.remaining, 4); count++) {
      block(nx + 0.14 + count * 0.16, ny + 0.23 + (count % 2) * 0.22, 0.22, 0.22, 0,
        node.item === "Berries" ? 9 : 6 + count * 2, colors);
    }
  }
}

function drawFrontierFarm(farm) {
  const frame = structureFrame(farm, FARM_SIZE, FARM_SIZE);
  const growing = farm.crop === "growing";
  const ready = farm.crop === "ready";
  const harvested = farm.crop === "harvested";
  const soil = farm.status !== "commissioned" ? "#76664d90" : ready ? "#6b6a3c" : "#5e4a38";
  frameFloor(frame, 0, 0, FARM_SIZE, FARM_SIZE, 1, soil, ready ? "#e2d385" : "#ae996b");
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.72, 0.72, 1, "#608e9b70", "#9dd1cc");
  if (farm.status !== "commissioned") {
    if (farm.staged.Wood) frameBlock(frame, 0.26, 0.3, 0.57, 0.44, 1, 8, frontierItemColor.Wood);
    if (farm.staged.Stone) frameBlock(frame, 0.26, 0.3, 0.57, 0.44, 1, 3 + 2 * farm.staged.Stone, frontierItemColor.Stone);
    return;
  }
  // Crop rows run along the frame's width, so a turned farm still reads as rows: dark furrows,
  // bright crops (green growing, gold ripe) and a post at each corner.
  for (let row = 0; row < 4; row++) {
    const u = 0.19 + row * 0.46;
    frameFloor(frame, u, 0.16, 0.23, 1.65, 2, "#43342a");
    for (let column = 0; column < 5; column++) {
      const v = 0.23 + column * 0.32;
      if (growing || ready) frameBlock(frame, u + 0.04, v, 0.16, 0.16, 2, ready ? 11
        : 3 + 5 * (1 - Math.max(0, farm.readyTick - colony.tick) / FARM_GROW_TICKS),
      ready ? frontierItemColor.Crops : ["#a9d084", "#7fa860", "#5a8044"]);
      else frameFloor(frame, u + 0.03, v, 0.14, 0.11, 3, harvested ? "#a48e58" : "#876650");
    }
  }
  for (const [u, v] of [[0.0, 0.0], [1.9, 0.0], [0.0, 1.9], [1.9, 1.9]]) frameBlock(frame, u, v, 0.1, 0.1, 1, 6, LOOK.plank);
}

// A structure's own frame. Local u runs along its width and v along its depth, both
// measured from the corner away from the entrance. Turning the building turns this frame.
// South: u +x, v +y. West: u +y, v -x. North: u -x, v -y. East: u -y, v +x.
function structureFrame(site, width, depth) {
  const orientation = [0, 1, 2, 3].includes(site.orientation) ? site.orientation : 0;
  const [x, y] = site.tile;
  // A quarter turn swaps the footprint's width and depth in world tiles.
  const [w, d] = orientation % 2 === 1 ? [depth, width] : [width, depth];
  // Local (0,0) sits on the footprint corner the facing edge is opposite. Positive axes walk
  // away from it; negative axes walk back across the footprint's own tiles. Either way local
  // coordinates land on the footprint and the detail turns with the facing.
  const origin = orientation === 0 ? [x, y]
    : orientation === 1 ? [x, y]
      : orientation === 2 ? [x + w - 1, y + d - 1]
        : [x + w - 1, y + d - 1];
  const axes = orientation === 0 ? [[1, 0], [0, 1]]
    : orientation === 1 ? [[0, 1], [1, 0]]
      : orientation === 2 ? [[-1, 0], [0, -1]]
        : [[0, -1], [-1, 0]];
  // World tile position of a local point, in tile units. Fractions are allowed.
  const at = (u, v) => [
    origin[0] + axes[0][0] * u + axes[1][0] * v,
    origin[1] + axes[0][1] * u + axes[1][1] * v,
  ];
  // The footprint's own world rectangle, measured from the tiles the frame covers. Local u
  // runs along the structure's width and v along its depth, so the loop uses those, not the
  // swapped world size.
  const covered = [];
  for (let u = 0; u < width; u++) for (let v = 0; v < depth; v++) covered.push(at(u, v));
  const xs = covered.map(p => p[0]);
  const ys = covered.map(p => p[1]);
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) + 1 - Math.min(...xs), d: Math.max(...ys) + 1 - Math.min(...ys) };
  // A rectangle in local units maps onto world tiles. Its extent is measured in the frame's
  // own axes, then placed so it starts at the footprint's near corner. A negative axis runs
  // backwards, so its extent is taken as a positive span into the footprint.
  const span = (u, v, uw, vd) => {
    const [ax, ay] = at(u, v);
    const [bx, by] = at(u + uw, v + vd);
    return {
      x: Math.min(ax, bx),
      y: Math.min(ay, by),
      w: Math.abs(bx - ax),
      d: Math.abs(by - ay),
    };
  };
  return {
    orientation, w, d, box,
    at,
    rect: (u, v, uw, vd) => {
      const r = span(u, v, uw, vd);
      // A negative axis measures back from the corner, so its world edge sits one tile in.
      if (axes[0][0] < 0 || axes[1][0] < 0) r.x += 1;
      if (axes[0][1] < 0 || axes[1][1] < 0) r.y += 1;
      return r;
    },
    // The footprint tile next to the doorway, in local units. The entrance sits on the edge
    // the building faces, so its neighbour is found by matching the site's own entrance tile
    // against the local grid. A pad drawn here always lands on the doorway.
    pad: (inset = 0.14) => {
      const entrance = site.entrance;
      if (Array.isArray(entrance)) {
        for (let u = 0; u < width; u++) {
          for (let v = 0; v < depth; v++) {
            const [px, py] = at(u, v);
            if (Math.abs(px - entrance[0]) + Math.abs(py - entrance[1]) === 1) return { u: u + inset, v: v + inset };
          }
        }
      }
      // Without a usable entrance, fall back to the edge the facing implies.
      const v = orientation === 0 || orientation === 1 ? depth - 1 + inset : inset;
      return { u: inset, v };
    },
  };
}

// Draw a rectangle in local structure units at the given ground height.
function frameFloor(frame, u, v, uw, vd, z, color, stroke) {
  const r = frame.rect(u, v, uw, vd);
  floor(r.x, r.y, r.w, r.d, z, color, stroke);
}

// Draw a box in local structure units. The near and side faces follow the frame's axes.
function frameBlock(frame, u, v, uw, vd, z, h, colors) {
  const r = frame.rect(u, v, uw, vd);
  block(r.x, r.y, r.w, r.d, z, h, colors);
}

// An item drawn as itself (item-art.js) standing at a local point of a structure.
function frameItem(frame, u, v, item, size, z = 1) {
  const r = frame.rect(u, v, 0.001, 0.001);
  const [sx, sy] = iso(r.x, r.y, z);
  drawItemSprite(pen, item, sx, sy, size);
}

const SHELTER_GLASS = ["#6d8c99", "#4a5f6b", "#3a4b55"];

// A camp-growth shelter (part 2): a low hut with a pitched roof once it is up, staged stone before.
function drawFrontierShelter(shelter) {
  const frame = structureFrame(shelter, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const built = shelter.status === "commissioned";
  // M5.6 ticket 2: a commissioned cabin upgrades the shelter in place (brick walls, a brick chimney).
  const cabin = colony.cabins?.[colony.shelters.indexOf(shelter)] ?? null;
  const brick = cabin?.status === "commissioned";
  frameFloor(frame, 0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE, 1, built ? "#7a6a4c" : "#76664d90", "#c9ad7e");
  if (!built) {
    const staged = Object.values(shelter.staged).reduce((sum, count) => sum + count, 0);
    if (staged) frameBlock(frame, 0.5, 0.5, 0.9, 0.7, 1, 3 + 2 * staged, frontierItemColor.Stone);
    return;
  }
  // Timber walls (brick once it is a cabin), a door and two windows on the entrance side, a stepped red roof and a chimney.
  frameBlock(frame, 0.25, 0.3, 1.5, 1.35, 1, 14, brick ? LOOK.brick : LOOK.plank);
  if (brick) frameBlock(frame, 0.22, 0.27, 1.56, 1.41, 12, 3, LOOK.plank);
  else if (cabin?.staged?.Bricks) frameBlock(frame, 1.45, 1.5, 0.4, 0.34, 1, 2 + 2 * cabin.staged.Bricks, frontierItemColor.Bricks);
  const entranceFar = frame.pad().v > STOCKPILE_SIZE / 2;
  const faceV = entranceFar ? 1.65 : 0.3 - 0.04;
  frameBlock(frame, 0.8, faceV, 0.32, 0.04, 1, 9, [LOOK.ink, LOOK.ink, LOOK.ink]);
  const glass = nightDepth() > 0.5 ? SHELTER_LIT : SHELTER_GLASS;
  frameBlock(frame, 1.3, faceV, 0.26, 0.04, 6, 5, glass);
  frameBlock(frame, 0.4, faceV, 0.26, 0.04, 6, 5, glass);
  frameBlock(frame, 0.15, 0.2, 1.7, 1.55, 15, 3, LOOK.roof);
  frameBlock(frame, 0.3, 0.3, 1.4, 1.35, 18, 3, LOOK.roof);
  frameBlock(frame, 0.55, 0.45, 0.9, 1.05, 21, 3, LOOK.roof);
  frameBlock(frame, 1.35, 0.4, 0.22, 0.22, 20, brick ? 11 : 8, brick ? LOOK.brick : [LOOK.stone, "#6e695f", "#54504a"]);
  drawChimneySmoke(frame, shelter);
}

// Look-motion: from dusk to dawn a built hut's chimney lets up three slow puffs that rise, drift
// down-right with the light wind and fade. Still frame (no puffs) under prefers-reduced-motion.
const SMOKE_START = 0.3;
function chimneySmoke(shelter, clock) {
  if (reduced || nightDepth() < SMOKE_START) return [];
  const own = ((shelter.tile[0] * 7 + shelter.tile[1] * 13) % 10) / 10;
  const puffs = [];
  for (let i = 0; i < 3; i++) {
    const phase = (clock * 0.12 + own + i / 3) % 1;
    puffs.push({ phase, rise: phase * 26, drift: phase * 0.35, size: 0.16 + phase * 0.14, alpha: (1 - phase) * 0.55 });
  }
  return puffs;
}
function drawChimneySmoke(frame, shelter) {
  if (farView()) return;
  for (const puff of chimneySmoke(shelter, colony.time)) {
    pen.save();
    pen.globalAlpha = puff.alpha;
    frameBlock(frame, 1.4 + puff.drift - puff.size / 2 + 0.07, 0.45 + puff.drift - puff.size / 2 + 0.07, puff.size, puff.size, 29 + puff.rise, 3, ["#e4e1d8", "#c9c6bc", "#aeaba2"]);
    pen.restore();
  }
}

// Look-motion: pale glints wink on a share of the water tiles, each on its own beat, so a lake
// is not a flat plate. Live on the map layer (the cached ground layer stays still). Nothing is
// drawn under prefers-reduced-motion; the ground's static ripple marks remain.
const GLINT_SHARE = 0.16;
const GLINT_PERIOD = 3.4;
let glintCache = null;
function glintTiles() {
  const map = colony.map;
  if (glintCache?.map === map) return glintCache.tiles;
  const seed = colony.configuration.seed >>> 0;
  const tiles = groundTiles().filter(tile => tile.water && groundUnit(seed, tile.x, tile.y, 0x61) < GLINT_SHARE)
    .map(tile => ({ x: tile.x, y: tile.y, phase: groundUnit(seed, tile.x, tile.y, 0x62), u: 0.2 + groundUnit(seed, tile.x, tile.y, 0x63) * 0.4, v: 0.2 + groundUnit(seed, tile.x, tile.y, 0x64) * 0.6 }));
  glintCache = { map, tiles };
  return tiles;
}
// Brightness 0 to 1 of a glint at a wall-clock time in milliseconds.
function glintLevel(tile, time) {
  const beat = ((time / 1000 / GLINT_PERIOD + tile.phase) % 1);
  return beat > 0.4 ? 0 : Math.sin(beat / 0.4 * Math.PI);
}
function drawWaterGlints(time = 0) {
  if (reduced || farView()) return;
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  pen.save();
  for (const tile of glintTiles()) {
    const level = glintLevel(tile, time);
    if (level <= 0.02) continue;
    const [sx, sy] = iso(tile.x, tile.y);
    if (sx < left - 32 || sx > right + 32 || sy < top - 40 || sy > bottom + 10) continue;
    pen.globalAlpha = level * 0.7;
    floor(tile.x + tile.u, tile.y + tile.v, 0.28, 0.04, -6, "#f2fffb");
  }
  pen.restore();
}

function drawFrontierMachine(site) {
  const frame = structureFrame(site, 2, 2);
  // The ground plate and the entrance pad are drawn in the structure's own frame, so a
  // turned building puts both on its own tiles rather than on world-aligned ones.
  frameFloor(frame, 0, 0, 2, 2, 1, "#6a5f50", "#b9a982");
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.72, 0.72, 1, "#9d765b80", "#e3ab80");
  if (site.status !== "commissioned") {
    if (site.staged.Stone) frameBlock(frame, 0.24, 0.25, 0.58, 0.64, 1, 8, frontierItemColor.Stone);
    if (site.staged.Clay) frameBlock(frame, 1.05, 0.42, 0.55, 0.52, 1, 10, frontierItemColor.Clay);
    if (site.staged.Wood) frameBlock(frame, 0.3, 1.05, 0.9, 0.4, 1, 3 + 2 * Math.min(site.staged.Wood, 4), frontierItemColor.Wood);
    return;
  }
  // Look 2 B3: the motion state and frame of its working parts (machine-art.js).
  const motion = industryMotion(site);
  const mouth = machineMouthColors(motion, machineBeat(site.kind, motion));
  if (site.kind === "furnace") {
    // A stone furnace: a cobble tower with a brick hood, an arched fire mouth and a capped stack.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 10, LOOK.rock);
    frameBlock(frame, 0.32, 0.32, 1.26, 1.2, 11, 16, LOOK.rock);
    frameBlock(frame, 0.26, 0.26, 1.38, 1.32, 27, 3, LOOK.brick);
    frameBlock(frame, 0.5, 0.5, 0.5, 0.5, 30, 20, LOOK.brick);
    frameBlock(frame, 0.44, 0.44, 0.62, 0.62, 50, 2, LOOK.metal);
    frameBlock(frame, 0.62, 1.58, 0.56, 0.05, 3, 10, mouth);
    frameBlock(frame, 0.72, 1.58, 0.36, 0.05, 13, 3, mouth);
  } else if (site.kind === "kiln") {
    // A brick kiln: a squat brick dome on a stone ring with an arched fire mouth and a short stack.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 6, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 1.3, 1.25, 7, 12, LOOK.brick);
    frameBlock(frame, 0.42, 0.42, 1.06, 1, 19, 6, LOOK.brick);
    frameBlock(frame, 0.62, 0.6, 0.66, 0.62, 25, 5, LOOK.brick);
    frameBlock(frame, 0.82, 0.74, 0.28, 0.28, 30, 9, LOOK.metal);
    frameBlock(frame, 0.6, 1.5, 0.56, 0.05, 6, 9, mouth);
  } else if (site.kind === "glassworks") {
    // A glassworks: a stone-ringed hearth under a low sand-coloured hood, a glowing mouth and a tall stack.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 6, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 1.3, 1.25, 7, 10, frontierItemColor.Sand);
    frameBlock(frame, 0.42, 0.42, 1.06, 1, 17, 4, LOOK.metal);
    frameBlock(frame, 0.7, 0.62, 0.4, 0.4, 21, 14, LOOK.rock);
    frameBlock(frame, 0.54, 1.5, 0.6, 0.05, 6, 8, mouth);
    frameBlock(frame, 1.22, 1.46, 0.3, 0.05, 8, 6, frontierItemColor.Glass);
  } else if (site.kind === "joinery") {
    // A joinery: a stone-footed open shed, a plank bench with a bed frame and a stack of timber.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 6, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 1.3, 0.6, 7, 6, frontierItemColor.Boards);
    frameBlock(frame, 0.35, 0.4, 0.45, 0.4, 13, 4, frontierItemColor.Furniture);
    frameBlock(frame, 0.95, 0.4, 0.5, 0.35, 13, 8, frontierItemColor.Wood);
    frameBlock(frame, 0.3, 1.0, 1.3, 0.55, 7, 4, frontierItemColor.Furniture);
  } else if (site.kind === "loom") {
    // A loom: a tall wooden frame strung with reed-green warp over a stone footing, a bolt of cloth beside it.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 6, LOOK.rock);
    frameBlock(frame, 0.4, 0.5, 0.15, 0.9, 7, 16, frontierItemColor.Furniture);
    frameBlock(frame, 1.2, 0.5, 0.15, 0.9, 7, 16, frontierItemColor.Furniture);
    frameBlock(frame, 0.5, 0.55, 0.7, 0.8, 11, 10, frontierItemColor.Reeds);
    frameBlock(frame, 0.55, 1.45, 0.5, 0.15, 7, 5, frontierItemColor.Clothing);
  } else if (site.kind === "press") {
    // A lamp press: a squat stone-ringed vat under a timber beam (the beam is a working part).
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 6, LOOK.rock);
    frameBlock(frame, 0.45, 0.45, 0.8, 0.8, 7, 8, frontierItemColor.Wood);
    frameBlock(frame, 0.55, 0.55, 0.6, 0.6, 15, 3, frontierItemColor["Lamp oil"]);
  } else if (site.kind === "kitchen") {
    // A camp kitchen: a clay hearth under a timber lean-to, a black pot on the fire, a clay chimney and a wood stack.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 5, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 0.12, 0.12, 6, 24, LOOK.plank);
    frameBlock(frame, 1.46, 0.3, 0.12, 0.12, 6, 24, LOOK.plank);
    frameBlock(frame, 0.24, 0.22, 1.42, 0.7, 30, 3, frontierItemColor.Boards);
    frameBlock(frame, 0.45, 0.85, 0.8, 0.62, 6, 7, frontierItemColor.Clay);
    frameBlock(frame, 0.56, 1.32, 0.56, 0.05, 6, 5, mouth);
    frameBlock(frame, 0.6, 0.96, 0.5, 0.42, 13, 8, LOOK.metal);
    frameBlock(frame, 0.66, 1.02, 0.38, 0.3, 21, 1, frontierItemColor.Stew);
    frameBlock(frame, 1.35, 0.4, 0.26, 0.26, 6, 34, frontierItemColor.Clay);
    frameBlock(frame, 1.3, 1.05, 0.34, 0.45, 6, 6, frontierItemColor.Wood);
  } else if (site.kind === "jetty") {
    // A fishing jetty: a plank deck on posts at the bank, a drying rack hung with fish and a coiled net.
    for (const [u, v] of [[0.2, 0.2], [1.62, 0.2], [0.2, 1.55], [1.62, 1.55]]) frameBlock(frame, u, v, 0.12, 0.12, 1, 6, LOOK.plank);
    frameBlock(frame, 0.18, 0.18, 1.58, 1.5, 6, 2, frontierItemColor.Boards);
    for (const v of [0.5, 0.85, 1.2]) frameFloor(frame, 0.2, v, 1.54, 0.04, 8, "#79563c");
    frameBlock(frame, 0.4, 0.4, 0.08, 0.08, 8, 18, LOOK.plank);
    frameBlock(frame, 1.3, 0.4, 0.08, 0.08, 8, 18, LOOK.plank);
    frameBlock(frame, 0.4, 0.4, 0.98, 0.06, 26, 2, LOOK.plank);
    for (const u of [0.55, 0.8, 1.05]) frameBlock(frame, u, 0.42, 0.1, 0.05, 15, 10, frontierItemColor.Fish);
    frameBlock(frame, 1.1, 1.0, 0.45, 0.4, 8, 4, ["#a99a76", "#857654", "#5f553e"]);
  } else if (site.kind === "salvage") {
    // A salvage bench: a low stone-footed work table under a rust-coloured scrap heap with a small green board on top.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 6, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 1.3, 0.8, 7, 10, LOOK.earth);
    frameBlock(frame, 0.4, 0.4, 0.5, 0.5, 17, 8, frontierItemColor.Scrap);
    frameBlock(frame, 0.7, 0.55, 0.45, 0.4, 17, 4, frontierItemColor.Scrap);
    frameBlock(frame, 0.95, 0.85, 0.4, 0.3, 21, 2, frontierItemColor["Radio parts"]);
  } else {
    // A charcoal pit: a stone-ringed earth mound with a vent, embers at the door and smoke when burning.
    frameBlock(frame, 0.18, 0.18, 1.55, 1.5, 1, 5, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 1.31, 1.26, 6, 5, LOOK.earth);
    frameBlock(frame, 0.48, 0.46, 0.95, 0.9, 11, 4, LOOK.earth);
    frameBlock(frame, 0.7, 0.62, 0.5, 0.5, 15, 3, LOOK.earth);
    frameBlock(frame, 0.84, 0.76, 0.22, 0.22, 18, 6, LOOK.metal);
    frameBlock(frame, 0.68, 1.55, 0.54, 0.05, 2, 7, mouth);
  }
  drawMachineWork(frame, site.kind, motion, machineBeat(site.kind, motion));
  if (site.output) frameItem(frame, 1.65, 1.65, INDUSTRY[site.kind].output, 18, 1);
}

// Sort by the front edge each structure shares with the other's screen column, so a small
// object standing in front of a large building's corner draws after it instead of on its roof.
function frontierStructureOrder(a, b) {
  const column = (a.bounds.x + a.bounds.w / 2) - (a.bounds.y + a.bounds.d / 2);
  const other = (b.bounds.x + b.bounds.w / 2) - (b.bounds.y + b.bounds.d / 2);
  const shared = (column + other) / 2;
  return structureDepth(a.bounds, shared) - structureDepth(b.bounds, shared);
}

// Campfire (operator voice ticket 3). View only: the simulation never moves a worker here, so
// play and saves are unchanged. A worker with no job who stands still for CAMPFIRE_DELAY ticks
// is drawn walking to a ring slot round a fire near the camp, where it chats or naps. The moment
// it takes a job it is drawn walking back to where its real tile is. Selection, picking and the
// idle labels still read the real worker.
const CAMPFIRE_DELAY = 240;
const CAMPFIRE_SPEED = 0.032;
const campfireState = { colony: null, tile: null, views: new Map(), lastTick: 0 };

function campfireTile() {
  const state = campfireState;
  if (state.colony !== colony) Object.assign(state, { colony, tile: null, views: new Map(), lastTick: colony.tick });
  const usable = tile => colony.walkable(tile) && !colony.nodes.some(node => !node.district && node.tile[0] === tile[0] && node.tile[1] === tile[1]);
  if (state.tile && usable(state.tile)) return state.tile;
  const [cx, cy] = colony.map.camp;
  let best = null;
  for (let dy = -9; dy <= 9; dy++) {
    for (let dx = -9; dx <= 9; dx++) {
      const tile = [cx + dx, cy + dy];
      const distance = Math.hypot(dx, dy);
      if (distance < 2.5 || !usable(tile)) continue;
      let open = 0;
      for (let ny = -1; ny <= 1; ny++) for (let nx = -1; nx <= 1; nx++) if ((nx || ny) && usable([tile[0] + nx, tile[1] + ny])) open++;
      const score = distance + (8 - open) * 2.5;
      if (!best || score < best.score) best = { tile, score };
    }
  }
  state.tile = best ? best.tile : null;
  return state.tile;
}

function campfireSlot(index) {
  const [fx, fy] = campfireTile();
  const angle = index * Math.PI / 4 + 0.4;
  return [fx + 0.5 + Math.cos(angle) * 0.95, fy + 0.5 + Math.sin(angle) * 0.95];
}

// Drawn copy of a worker: same fields, but standing where the campfire puts it. A worker the
// fire does not touch is returned as is.
function campfireView(worker) {
  const state = campfireState;
  if (!colony.frontier || !campfireTile()) return worker;
  const index = colony.workers.indexOf(worker);
  const idle = !worker.job && !worker.nextTile && !colony.workerAway(worker);
  let view = state.views.get(worker);
  if (view && colony.tick < view.tick) view = null;
  if (idle && !view) view = { idleSince: colony.tick, x: worker.x, y: worker.y, tick: colony.tick, moving: false, settled: false };
  if (!view) { state.views.delete(worker); return worker; }
  if (idle && view.idleSince === null) view.idleSince = colony.tick;
  if (!idle) view.idleSince = null;
  const settling = idle && colony.tick - view.idleSince >= CAMPFIRE_DELAY;
  const [tx, ty] = settling ? campfireSlot(index) : [worker.x, worker.y];
  const dt = Math.min(colony.tick - view.tick, 600);
  view.tick = colony.tick;
  const gap = Math.hypot(tx - view.x, ty - view.y);
  const step = dt * CAMPFIRE_SPEED * (settling ? 1 : 2.2);
  if (gap > 0.001 && dt > 0) {
    const run = Math.min(1, step / gap);
    view.dx = tx - view.x;
    view.dy = ty - view.y;
    view.x += view.dx * run;
    view.y += view.dy * run;
  }
  view.moving = Math.hypot(tx - view.x, ty - view.y) > 0.02;
  view.settled = settling && !view.moving;
  state.views.set(worker, view);
  if (!idle && !view.moving) { state.views.delete(worker); return worker; }
  if (!settling && !view.moving) return worker;
  const drawn = Object.create(worker);
  drawn.source = worker;
  drawn.x = view.x;
  drawn.y = view.y;
  const [fx, fy] = campfireTile();
  const [ax, ay] = view.moving ? [view.dx, view.dy] : [fx + 0.5 - view.x, fy + 0.5 - view.y];
  const along = Math.abs(ax) > Math.abs(ay) ? [Math.sign(ax), 0] : [0, Math.sign(ay) || 1];
  if (view.moving) {
    drawn.tile = [0, 0];
    drawn.nextTile = along;
  } else {
    drawn.nextTile = null;
    drawn.facing = workerDirection(...along);
  }
  drawn.gathered = view.settled;
  drawn.gatherIndex = index;
  return drawn;
}

function campfireCrowd() {
  return colony.workers.map(campfireView).filter(worker => worker.gathered);
}

function campfireLit() {
  return colony.frontier && Boolean(campfireTile()) && campfireCrowd().length > 0;
}

function drawCampfire() {
  const [x, y] = campfireTile();
  const lit = campfireLit();
  const flicker = reduced ? 0 : Math.sin(colony.time * 9) * 1.5;
  floor(x + 0.12, y + 0.12, 0.76, 0.76, 0.5, "#3a342a66");
  const stone = ["#8a8d86", "#5f625d", "#42453f"];
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    block(x + 0.5 + Math.cos(angle) * 0.3 - 0.07, y + 0.5 + Math.sin(angle) * 0.3 - 0.07, 0.14, 0.14, 0, 4, stone);
  }
  const wood = ["#8a6a47", "#5d4630", "#3f2e20"];
  block(x + 0.26, y + 0.44, 0.48, 0.11, 0, 4, wood);
  block(x + 0.44, y + 0.26, 0.11, 0.48, 4, 3, wood);
  if (lit) {
    block(x + 0.38, y + 0.38, 0.24, 0.24, 6, 9 + flicker, ["#ffd98a", "#f08a3c", "#b9502a"]);
    block(x + 0.44, y + 0.44, 0.12, 0.12, 14 + flicker, 6, ["#fff1b8", "#ffc15a", "#d98a38"]);
  } else {
    block(x + 0.42, y + 0.42, 0.16, 0.16, 6, 2, ["#6b3b2a", "#4b2a20", "#33201a"]);
  }
}

// A sleeper drifts z's; a talker shows a speech bubble in turns, so a circle of idle crew does
// not look frozen. The label in the crew pane still says what the worker is waiting on.
// Who naps at the fire: a lone worker, and every third one in a crowd (the rest talk).
function campfireNaps(worker) {
  return worker.gathered && (campfireCrowd().length < 2 || (worker.gatherIndex * 5) % 3 === 0);
}

function drawCampfireBubble(worker) {
  if (!worker.gathered) return;
  // Look 2 B2: gathered workers sit, so the bubble hangs lower than over a standing head.
  const [sx, sy] = iso(worker.x, worker.y, 38);
  const nap = campfireNaps(worker);
  pen.save();
  pen.textAlign = "center";
  if (nap) {
    const phase = reduced ? 0.5 : (colony.time * 0.6 + worker.gatherIndex * 0.37) % 1;
    pen.font = "700 11px Segoe UI";
    pen.fillStyle = "#e9f2ffd0";
    pen.globalAlpha = 1 - phase * 0.7;
    pen.fillText("z", sx + 6 + phase * 4, sy - phase * 12);
    pen.font = "700 14px Segoe UI";
    pen.fillText("Z", sx + 12 + phase * 5, sy - 8 - phase * 12);
  } else if (Math.floor(colony.tick / 150 + worker.gatherIndex) % 3 === 0) {
    polygon([[sx - 12, sy - 14], [sx + 12, sy - 14], [sx + 12, sy + 2], [sx + 3, sy + 2], [sx, sy + 7],
      [sx - 3, sy + 2], [sx - 12, sy + 2]], "#f4efdce6", "#2a2a2a55");
    pen.font = "700 12px Segoe UI";
    pen.fillStyle = "#3b3a36";
    pen.fillText("...", sx, sy - 3);
  }
  pen.restore();
}

// Soft ground shadows (look-shadows). Light comes from the upper left, so a shadow falls down-right,
// which is the +x tile direction on screen. Each object gives its footprint and a height in view
// units; the shadow is that footprint stretched along +x by height * SHADOW_REACH tiles. All the
// shadows are one path filled once, before any object, so they never stack darker and never cover a neighbour.
const SHADOW_REACH = 0.018;
// How dark the night is, 0 in full day to 1 from 20:00 to 04:00, on the same clock as dayClock()
// (world.js): dusk 17:00 to 20:00, dawn 04:00 to 07:00. The night layer, the shadows and the lit
// windows all read it.
function nightDepth(tick = colony.tick) {
  const seconds = tick / 60;
  const length = colony.dayTicks();
  const hour = (6 + (seconds % length) / length * 24) % 24;
  const smooth = t => t * t * (3 - 2 * t);
  if (hour >= 7 && hour < 17) return 0;
  if (hour >= 17 && hour < 20) return smooth((hour - 17) / 3);
  if (hour >= 4 && hour < 7) return smooth(1 - (hour - 4) / 3);
  return 1;
}
// Shadows come from the sun, so they fade out as it sets and are gone by full night.
function shadowAlpha(depth = nightDepth()) { return Math.max(0, 1 - depth * 1.25); }
// Lit windows: a hut's glass turns lamp-warm once the night is more than half in.
const SHELTER_LIT = [LOOK.lamp, "#f2b84b", "#c98a30"];
const SHADOW_MIN_HEIGHT = 4;
function frontierShadowRects(objects) {
  return objects.filter(object => (object.height ?? 0) >= SHADOW_MIN_HEIGHT).map(({ bounds, height }) => ({
    x: bounds.x, y: bounds.y, w: bounds.w + height * SHADOW_REACH, d: bounds.d,
  }));
}

function drawFrontierShadows(objects) {
  const rects = frontierShadowRects(objects);
  const alpha = shadowAlpha();
  if (!rects.length || alpha <= 0.02) return;
  pen.save();
  pen.globalAlpha = alpha;
  pen.beginPath();
  for (const { x, y, w, d } of rects) {
    floorPoints(x, y, w, d, 0).forEach(([sx, sy], i) => i ? pen.lineTo(sx, sy) : pen.moveTo(sx, sy));
    pen.closePath();
  }
  pen.fillStyle = LOOK.shadow;
  pen.fill();
  pen.restore();
}

// How tall an object stands, for its shadow: a tree by stage, a ruined stump or ore pile low.
function frontierNodeHeight(node) {
  if (node.planted !== undefined && node.readyTick !== null) {
    const stage = colony.groveStage(node);
    return stage === "seedling" ? 6 : stage === "sapling" ? 24 : 36;
  }
  if (node.item !== "Wood" && typeof depositHeight === "function") return depositHeight(node);
  if (!node.remaining) return 5;
  return node.item === "Wood" ? 46 : 8;
}

// The sorted list of everything standing on the map this frame (structures only; workers are
// merged in by groundDrawOrder). Each entry has bounds, paint, an optional height, and for the
// Pixi renderer (pixi-renderer.js, which bakes every paint into a texture): `key` (stable id),
// `live` ("still" repaints when `watch` changes, "state" when a sim tick passes, "anim" also
// at a few frames a second for smoke and flicker) and `watch` (what a still entry reads).
function frontierObjectList() {
  const [x, y] = colony.map.camp;
  const objects = [{ bounds: { x: x + 0.28, y: y + 0.33, w: 0.42, d: 0.15 }, paint: drawCampMarker, height: 10, key: "camp", live: "still", watch: 0 }];
  const fire = campfireTile();
  if (fire) objects.push({ bounds: { x: fire[0] + 0.25, y: fire[1] + 0.25, w: 0.5, d: 0.5 }, paint: drawCampfire, key: "fire", live: "anim" });
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  for (const node of colony.nodes) {
    // A district's deposits lie past the map edge; the waystation stands for them.
    if (node.district) continue;
    const [nx, ny] = node.tile;
    const [sx, sy] = iso(nx, ny);
    if (sx < left - 32 || sx > right + 32 || sy < top - 32 || sy > bottom + 48) continue;
    const height = frontierNodeHeight(node);
    objects.push({ bounds: { x: nx + 0.12, y: ny + 0.13, w: 0.72, d: 0.52 }, paint: () => farView() ? drawFarNode(node) : drawFrontierNode(node), height,
      key: `node:${nx},${ny}`, live: "still", watch: [node, height] });
  }
  for (const pile of colony.piles()) {
    const box = structureFrame(pile, STOCKPILE_SIZE, STOCKPILE_SIZE).box;
    objects.push({ bounds: box, paint: () => drawFrontierStockpile(pile), height: 14, key: `pile:${pile.id}`, live: "still", watch: pile });
  }
  // The waystation site on the map edge (space ticket 3) shows its staged kit like a stockpile yard.
  if (colony.district) {
    const box = structureFrame(colony.district.site, STOCKPILE_SIZE, STOCKPILE_SIZE).box;
    objects.push({ bounds: box, paint: () => drawFrontierStockpile(colony.district.site), key: "district", live: "state" });
  }
  // The trade post (M5 ticket 2) is drawn as a yard too: its kit while building, a bare yard once open.
  if (colony.market?.post) {
    const post = colony.market.post;
    const box = structureFrame(post, STOCKPILE_SIZE, STOCKPILE_SIZE).box;
    const open = post.status === "commissioned";
    objects.push({ bounds: box, paint: () => drawFrontierTradePost(post), height: open ? POST_HEIGHT : 14,
      far: open ? { colors: FAR_COLORS.stall, height: POST_HEIGHT } : null, key: "post", live: "state" });
  }
  if (colony.bench) {
    const frame = structureFrame(colony.bench, BENCH_WIDTH, 1);
    const r = frame.rect(0, 0, BENCH_WIDTH, 1);
    objects.push({ bounds: { x: r.x, y: r.y, w: r.w, d: r.d }, paint: () => drawFrontierWorkbench(colony.bench), height: 20,
      far: colony.bench.status === "commissioned" ? { colors: FAR_COLORS.shed, height: 20 } : null, key: "bench", live: "anim", look: () => benchLook(colony.bench) });
  }
  if (colony.farm) {
    const box = structureFrame(colony.farm, FARM_SIZE, FARM_SIZE).box;
    objects.push({ bounds: box, paint: () => drawFrontierFarm(colony.farm), key: "farm", live: "state" });
  }
  for (const shelter of colony.shelters ?? []) {
    const box = structureFrame(shelter, STOCKPILE_SIZE, STOCKPILE_SIZE).box;
    objects.push({ bounds: box, paint: () => drawFrontierShelter(shelter), height: shelter.status === "commissioned" ? 30 : 8,
      far: shelter.status === "commissioned" ? { colors: FAR_COLORS.hut, height: 30 } : null, key: `shelter:${shelter.id}`, live: "anim" });
  }
  // Camp-growth fields ripen with the farm's crop, so they draw as plots in the same phase.
  for (const field of colony.fields ?? []) {
    const box = structureFrame(field, FARM_SIZE, FARM_SIZE).box;
    const crop = field.status === "commissioned" ? colony.farm.crop : "fallow";
    objects.push({ bounds: box, paint: () => drawFrontierFarm({ ...field, crop, readyTick: colony.farm.readyTick }), key: `field:${field.id}`, live: "state" });
  }
  for (const site of Object.values(colony.industry).filter(Boolean)) {
    const box = structureFrame(site, 2, 2).box;
    objects.push({ bounds: box, paint: () => drawFrontierMachine(site), height: 40,
      far: site.status === "commissioned" ? { colors: FAR_COLORS.industry, height: 40 } : null, key: `machine:${site.kind}`, live: "anim", look: () => industryLook(site) });
  }
  if (colony.power?.generator) {
    const generator = colony.power.generator;
    const box = structureFrame(generator, 2, 2).box;
    objects.push({ bounds: box, paint: () => drawFrontierGenerator(generator), height: 36,
      far: generator.status === "commissioned" ? { colors: FAR_COLORS.works, height: 36 } : null, key: "generator", live: "anim", look: () => generatorLook(generator) });
  }
  for (const pole of colony.power?.poles ?? []) {
    const [x, y] = pole.tile;
    // The stake's post stands on the far half of its tile, so it sorts by that half. A stake
    // on the near edge of a stockpile or workshop must draw in front of the building's floor,
    // not under it, or its wire and post vanish beneath the pads.
    objects.push({ bounds: { x: x + 0.42, y: y + 0.42, w: 0.16, d: 0.16 }, paint: () => drawFrontierPole(pole), height: 40, key: `pole:${pole.id}`, live: "state" });
  }
  if (colony.logistics?.leg) {
    const leg = colony.logistics.leg;
    const [x, y] = leg.tile;
    objects.push({ bounds: { x, y, w: 1, d: 1 }, paint: () => drawFrontierFuelLeg(leg), height: 12, key: "leg", live: "state", leg });
  }
  if (colony.workshop) {
    const workshop = colony.workshop;
    const frame = structureFrame(workshop, 3, 2);
    const r = frame.rect(0, 0, 3, 2);
    objects.push({ bounds: { x: r.x, y: r.y, w: r.w, d: r.d }, height: workshop.status === "commissioned" ? 38 : 8,
      far: workshop.status === "commissioned" ? { colors: FAR_COLORS.works, height: 38 } : null, key: "workshop", live: "anim", look: () => workshopLook(workshop), paint: () => {
      frameFloor(frame, 0, 0, 3, 2, 1, "#6a5f50", "#b9a982");
      const pad = frame.pad();
      frameFloor(frame, pad.u, pad.v, 0.72, 0.72, 1, "#87a07580", "#c1d6a0");
      if (workshop.status === "commissioned") {
        // A plank-walled works under a two-ridge steel roof: a stone plinth, lit windows while a batch runs, a brick chimney.
        const batch = colony.fabricationOperator("workshop")?.job.started;
        const allocated = colony.power?.reading?.allocatedW ?? 0;
        const dark = colony.workshopElectrified() && batch && allocated < WORKSHOP_MIN_WATTS;
        frameBlock(frame, 0.16, 0.16, 2.7, 1.5, 1, 4, LOOK.rock);
        frameBlock(frame, 0.22, 0.22, 2.58, 1.38, 5, 20, LOOK.plank);
        const glow = dark ? "#241f1c" : allocated && allocated < WORKSHOP_WATTS ? "#a56b32" : batch ? LOOK.lamp : "#6d8c99";
        const front = frame.pad().v > 1 ? 1.6 : 0.22 - 0.04;
        const motion = workshopMotion(workshop);
        const beat = machineBeat("workshop", motion);
        for (const u of [0.5, 1.3, 2.1]) {
          const lit = u === 1.3 ? workshopWindow(motion, beat, glow) : glow;
          frameBlock(frame, u, front, 0.4, 0.04, 12, 7, [lit, lit, lit]);
        }
        frameBlock(frame, 0.12, 0.14, 2.76, 1.54, 25, 3, LOOK.metal);
        frameBlock(frame, 0.2, 0.2, 2.6, 0.7, 28, 4, LOOK.metal);
        frameBlock(frame, 0.2, 0.9, 2.6, 0.7, 28, 4, LOOK.metal);
        frameBlock(frame, 2.35, 0.3, 0.26, 0.26, 28, 12, LOOK.brick);
        drawWorkshopWork(frame, motion, beat, front);
      } else {
        Object.entries(workshop.staged).forEach(([item, count], index) => {
          if (count) frameItem(frame, 0.58 + index * 0.8, 0.68, item, 24, 1);
        });
      }
    } });
  }
  if (farView()) for (const object of objects) {
    if (object.far) {
      const { colors, height } = object.far;
      object.paint = () => drawFarBlock(object.bounds, height, colors);
    }
  }
  objects.sort(frontierStructureOrder);
  return objects;
}

// A worker on a district trip is past the edge, out of sight.
function frontierDrawWorkers() {
  return colony.workers.filter(worker => !colony.workerAway(worker)).map(campfireView);
}

function drawFrontierObjects(selectedWorker) {
  const objects = frontierObjectList();
  drawFrontierShadows(objects);
  for (const entry of groundDrawOrder(objects, frontierDrawWorkers())) {
    if (entry.worker) {
      drawWorker(entry.worker, (entry.worker.source ?? entry.worker) === selectedWorker);
      drawCampfireBubble(entry.worker);
    } else entry.structure.paint();
  }
}

// Cables sag between posts and carry a moving pulse while the generator burns (look-power).
// A hovered pole's own cables are drawn again, brighter, by drawPowerOverlay().
function frontierCables() {
  const poles = (colony.power?.poles ?? []).filter(pole => pole.status === "commissioned");
  const live = new Set(colony.livePoles().map(pole => pole.id));
  const top = pole => iso(pole.tile[0] + 0.5, pole.tile[1] + 0.5, 36);
  const cables = [];
  for (let i = 0; i < poles.length; i++) {
    for (let j = i + 1; j < poles.length; j++) {
      const tiles = colony.kingDistance(poles[i].tile, poles[j].tile);
      if (tiles > POLE_REACH) continue;
      cables.push({ from: poles[i], to: poles[j], a: top(poles[i]), b: top(poles[j]), tiles, live: live.has(poles[i].id) && live.has(poles[j].id) });
    }
  }
  const generator = colony.power?.generator;
  if (generator?.status === "commissioned") {
    for (const pole of poles) {
      if (!colony.generatorTiles().some(tile => colony.poleCovers(pole, tile))) continue;
      cables.push({ from: generator, to: pole, a: iso(generator.tile[0] + 1, generator.tile[1] + 1, 28), b: top(pole),
        tiles: Math.min(...colony.generatorTiles().map(tile => colony.kingDistance(tile, pole.tile))), live: true });
    }
  }
  return cables;
}

function drawFrontierWires() {
  for (const { a, b, live } of frontierCables()) cable(a, b, live ? "#2a2723" : "#4a4440", 1.6);
}

function drawFrontierPole(pole) {
  const [x, y] = pole.tile;
  const live = pole.status === "commissioned" && colony.livePoles().some(other => other.id === pole.id);
  const built = pole.status === "commissioned";
  floor(x + 0.3, y + 0.3, 0.4, 0.4, 1, "#00000030");
  block(x + 0.44, y + 0.44, 0.12, 0.12, 0, 36, built ? ["#a07a52", "#6e5034", "#4c3624"] : ["#8d877c", "#5c574e", "#3c3832"]);
  block(x + 0.16, y + 0.42, 0.68, 0.1, 31, 3, ["#a07a52", "#6e5034", "#4c3624"]);
  if (!built) {
    Object.entries(pole.staged ?? {}).forEach(([item, count], index) => {
      if (count) { const [sx, sy] = iso(x + 0.27 + index * 0.4, y + 0.74, 1); drawItemSprite(pen, item, sx, sy, 17); }
    });
    return;
  }
  // The lamp on the crossarm: warm while the pole is on the live network, dark when it is not.
  block(x + 0.44, y + 0.44, 0.12, 0.12, 36, 4, live ? ["#ffe7a6", "#f2b45a", "#c98a3c"] : ["#4a4440", "#2e2a28", "#221f1d"]);
}

function drawFrontierGenerator(generator) {
  const frame = structureFrame(generator, 2, 2);
  const state = generator.status === "commissioned" ? colony.power.reading?.connection : "disconnected";
  frameFloor(frame, 0, 0, 2, 2, 1, "#4c5553", "#b7c4be");
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.72, 0.72, 1, "#6e8f8680", "#d5e4dc");
  if (generator.status !== "commissioned") {
    Object.entries(generator.staged).forEach(([item, count], index) => {
      if (count) frameItem(frame, 0.48 + index * 0.52, 0.6, item, 20, 1);
    });
    return;
  }
  // A steam-style generator: a stone footing, a steel boiler with a copper band, a flue and a lamp on the roof.
  frameBlock(frame, 0.2, 0.2, 1.56, 1.3, 1, 5, LOOK.rock);
  frameBlock(frame, 0.3, 0.3, 1.36, 1.1, 6, 18, LOOK.metal);
  frameBlock(frame, 0.28, 0.28, 1.4, 1.14, 14, 3, LOOK.copper);
  frameBlock(frame, 0.4, 0.4, 0.8, 0.7, 24, 4, LOOK.metal);
  frameBlock(frame, 1.3, 0.46, 0.22, 0.22, 24, 12, LOOK.copper);
  frameBlock(frame, 1.26, 0.42, 0.3, 0.3, 36, 2, LOOK.metal);
  frameBlock(frame, 0.55, 0.55, 0.16, 0.16, 28, 4, state === "burning" ? ["#ffe08a", "#ffe08a", "#f2b84b"] : LOOK.metal);
  // The firebox door sits flat on the boiler wall that faces the entrance, not on the roof (it once floated over the top as a black slab).
  const door = frame.pad().v > 1 ? 1.4 : 0.26;
  const mouth = state === "fuel-starved" ? ["#6a4a3c", "#54392d", "#3e2a21"] : state === "burning" ? ["#ffe08a", "#f09a3a", "#c45a22"]
    : state === "underpowered" ? ["#e7a15a", "#b25a28", "#7a3a1c"] : ["#8a7a6c", "#6f6054", "#54483f"];
  frameBlock(frame, 0.56, door - 0.02, 0.78, 0.06, 7, 11, LOOK.copper);
  frameBlock(frame, 0.64, door - 0.02, 0.62, 0.08, 9, 7, mouth);
  const motion = generatorMotion(generator);
  drawGeneratorWork(frame, motion, machineBeat("generator", motion));
  drawFrontierWires();
}

// Is a tile's centre on the canvas (with a margin for its height)? Belt tiles off screen are skipped.
function tileOnScreen(x, y, margin = 48) {
  const [sx, sy] = screenPoint(iso(x + 0.5, y + 0.5));
  return sx > -margin && sy > -margin && sx < canvasW() + margin && sy < canvasH() + margin;
}

// Is the fuel belt running? Shared by the art and its night glow.
function fuelLegPowered(leg) {
  return leg.status === "commissioned" && colony.legInsideSupply() && (colony.power.reading?.legAllocatedW ?? 0) >= LEG_MIN_WATTS;
}

// Look-trade: the belt is a timber-railed conveyor: plank side rails, earth ties, steel rollers
// (dull when idle, bright when running), and an inserter on a post with a copper arm and a lamp.
// The fuel belt in two parts so the Pixi renderer can bake long belts in short segments: the
// rollers and cargo of tiles `from` to `to` (culled to the screen unless `culled` is false),
// and the head (inserter, lamp, staged kit).
function fuelLegState(leg) {
  const powered = fuelLegPowered(leg);
  const blocked = leg.inserter.state === "blocked";
  const held = leg.status === "commissioned" && (leg.inserter.cargo || leg.belt.some(Boolean));
  const roller = !powered && held ? "#3a3532" : blocked ? "#8a3a32" : powered && held ? "#c4a15a" : LOOK.metal[2];
  return { powered, blocked, held, roller };
}

function drawFrontierFuelLeg(leg) {
  drawFuelLegBelt(leg);
  drawFuelLegHead(leg);
}

// `cargo` false leaves the items out (the Pixi renderer draws them as sliding sprites).
function drawFuelLegBelt(leg, from = 0, to = leg.tiles.length, culled = true, cargo = true) {
  const { powered, roller } = fuelLegState(leg);
  // Batched: one path per part and per cargo face, so a long, loaded belt costs a handful of fills.
  const shown = [];
  for (let index = from; index < to; index++) if (!culled || tileOnScreen(...leg.tiles[index])) shown.push(index);
  const onScreen = shown.map(index => leg.tiles[index]);
  if (!farView()) {
    polygonBatch(onScreen.map(([x, y]) => floorPoints(x + 0.4, y + 0.26, 0.2, 0.48, 1)), LOOK.earth[1]);
    polygonBatch(onScreen.flatMap(([x, y]) => [floorPoints(x, y + 0.28, 1, 0.1, 3), floorPoints(x, y + 0.62, 1, 0.1, 3)]), LOOK.plank[1], LOOK.plank[2]);
  }
  polygonBatch(onScreen.map(([x, y]) => floorPoints(x + 0.08, y + 0.38, 0.84, 0.24, 2)),
    roller, powered ? "#f0d7a4" : "#9aa39c");
  if (!cargo) return;
  const faces = [[], [], []];
  const visible = culled ? point => tileOnScreen(point.x, point.y) : () => true;
  for (const point of beltItemPoints(leg, fuelLegDrains(), from, to)) {
    if (!visible(point)) continue;
    beltItemFaces(point.x, point.y).forEach((face, side) => faces[side].push(face));
  }
  drawBeltItemFaces(faces);
}

function drawFuelLegHead(leg) {
  const { powered } = fuelLegState(leg);
  const [x, y] = leg.tile;
  const arm = ["picking", "carrying", "dropping", "blocked"].includes(leg.inserter.state);
  floor(x + 0.2, y + 0.2, 0.6, 0.6, 1, powered ? "#6e6248" : "#4a463f", powered ? "#e7c98a" : "#b0a898");
  // The inserter: a steel post, a copper arm that lifts to move cargo, and a lamp that lights while it runs.
  block(x + 0.42, y + 0.42, 0.16, 0.16, 1, arm ? 21 : 11, powered ? LOOK.metal : LOOK.rock);
  if (!farView()) {
    block(x + 0.36, y + 0.36, 0.28, 0.12, arm ? 22 : 12, 3, powered ? LOOK.copper : LOOK.earth);
    block(x + 0.6, y + 0.6, 0.1, 0.1, 1, 9, LOOK.plank);
    block(x + 0.58, y + 0.58, 0.14, 0.14, 10, 3, powered ? SHELTER_LIT : LOOK.metal);
  }
  if (leg.inserter.cargo) block(x + 0.3, y + 0.18, 0.28, 0.18, arm ? 20 : 8, 5, frontierItemColor.Charcoal);
  if (leg.status !== "commissioned") block(x + 0.22, y + 0.55, 0.4, 0.22, 2, 6, frontierItemColor.Fittings);
}

// Night glow for the display: a lamp at the inserter while the belt runs, and a soft pool at
// intervals along it where charcoal is moving (capped, so a long belt stays cheap).
const LEG_GLOW_EVERY = 6;
const LEG_GLOW_MAX = 12;
function fuelLegLights() {
  const leg = colony.logistics?.leg;
  if (!leg || !fuelLegPowered(leg)) return [];
  const [x, y] = leg.tile;
  const lights = [{ at: iso(x + 0.65, y + 0.65, 12), radius: 44, warmth: 0.5 }];
  for (let i = 0; i < leg.tiles.length && lights.length <= LEG_GLOW_MAX; i += LEG_GLOW_EVERY) {
    if (!leg.belt.slice(i, i + LEG_GLOW_EVERY).some(Boolean)) continue;
    const [tx, ty] = leg.tiles[i];
    lights.push({ at: iso(tx + 0.5, ty + 0.5, 6), radius: 30, warmth: 0.45 });
  }
  return lights;
}

// Look-power: the map is clean by default. Hovering a site explains it; the view panel turns
// layers on. world.js owns the panel and the pointer and writes these two; the art only reads.
const mapView = { names: false, power: false, machines: true, routes: false, grid: false };
let mapHover = null;

// Every site a pointer can land on: [key, site, width, depth, roof height].
function frontierSites() {
  const poles = colony.power?.poles ?? [];
  return [
    ...colony.piles().map(pile => [pile.id, pile, STOCKPILE_SIZE, STOCKPILE_SIZE, 14]),
    ["farm", colony.farm, FARM_SIZE, FARM_SIZE, 6],
    ...(colony.fields ?? []).map(field => [field.id, field, FARM_SIZE, FARM_SIZE, 6]),
    ...(colony.shelters ?? []).map(shelter => [shelter.id, shelter, STOCKPILE_SIZE, STOCKPILE_SIZE, 30]),
    ["bench", colony.bench, BENCH_WIDTH, 1, 30],
    ["workshop", colony.workshop, 3, 2, 40],
    ["generator", colony.power?.generator, 2, 2, 40],
    ...Object.entries(colony.industry).map(([key, site]) => [key, site, 2, 2, key === "furnace" ? 52 : 30]),
    ["post", colony.market?.post, STOCKPILE_SIZE, STOCKPILE_SIZE, colony.market?.post?.status === "commissioned" ? POST_HEIGHT : 14],
    ["leg", colony.logistics?.leg, 1, 1, 10],
    ...poles.map(pole => [pole.id, pole, 1, 1, 40]),
  ].filter(([, site]) => site?.tile);
}

function poleName(pole) {
  return `Power pole ${(colony.power?.poles ?? []).indexOf(pole) + 1}`;
}

// The site under a point on the map (in map space, before the camera). A building's walls and
// roof count, not just its floor, and the frontmost footprint wins.
function frontierSiteAt(mx, my) {
  let best = null;
  for (const [key, site, width, depth, height] of frontierSites()) {
    const box = key.startsWith("pole-") ? { x: site.tile[0] + 0.2, y: site.tile[1] + 0.2, w: 0.6, d: 0.6 } : structureFrame(site, width, depth).box;
    const { x, y, w, d } = box;
    const hull = [iso(x, y, height), iso(x + w, y, height), iso(x + w, y, 0), iso(x + w, y + d, 0), iso(x, y + d, 0), iso(x, y + d, height)];
    if (!pointInPolygon(mx, my, hull)) continue;
    // A pole is thin and stands taller than most roofs, so a hit on it wins over the building behind.
    const depthKey = x + w + y + d + (key.startsWith("pole-") ? 1000 : 0);
    if (!best || depthKey > best.depthKey) best = { key, site, width, depth, depthKey };
  }
  return best && { key: best.key, site: best.site, width: best.width, depth: best.depth };
}

function pointInPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// What a pole's square reaches: the buildings that draw through poles.
function poleLoads(pole) {
  const reading = colony.power?.reading;
  const loads = [];
  const touches = tiles => tiles.some(tile => colony.poleCovers(pole, tile));
  // Watts actually delivered, not asked for: in a brownout or with no fuel a machine that
  // asks for power but gets none reads as starved, not running.
  const load = (name, asked, delivered) => loads.push({ name, watts: delivered ?? 0,
    running: (delivered ?? 0) > 0, starved: (asked ?? 0) > 0 && !delivered });
  if (touches(colony.workshopTiles())) load("Workshop", reading?.loadsW?.workshop, reading?.allocatedW);
  const leg = colony.logistics?.leg;
  if (leg?.status === "commissioned" && touches([leg.tile, ...leg.tiles])) load("Fuel belt", reading?.loadsW?.leg, reading?.legAllocatedW);
  const pit = colony.industry.charcoal;
  if (pit?.status === "commissioned" && touches(colony.footprintTiles(pit.tile, 2, 2))) load("Charcoal pit", reading?.loadsW?.pit, reading?.pitAllocatedW);
  return loads;
}

// Why a commissioned pole is dead, in the player's words. Null when it is live or unbuilt.
function poleFault(pole) {
  if (pole.status !== "commissioned") return null;
  const live = colony.livePoles();
  if (live.includes(pole)) return null;
  const name = poleName(pole);
  if (live.length) {
    const nearest = Math.min(...live.map(other => colony.kingDistance(other.tile, pole.tile)));
    return `${name} not connected: nearest live pole is ${nearest} tiles away (reach ${POLE_REACH})`;
  }
  const generator = colony.power?.generator;
  if (generator?.status !== "commissioned") return `${name} not connected: no generator running yet`;
  const gap = Math.min(...colony.generatorTiles().map(tile => colony.kingDistance(tile, pole.tile)));
  return `${name} not connected: generator is ${gap} tiles away (its square reaches ${POLE_SUPPLY})`;
}

// Which poles a hover lights up: the pole itself, or the poles feeding a hovered building.
function hoverPoles() {
  if (!mapHover) return [];
  const poles = (colony.power?.poles ?? []).filter(pole => pole.status === "commissioned");
  if (mapHover.key.startsWith("pole-")) return poles.filter(pole => pole === mapHover.site);
  if (mapHover.key === "generator") return colony.livePoles();
  if (!["workshop", "leg", "charcoal"].includes(mapHover.key) || mapHover.site.status !== "commissioned") return [];
  const tiles = mapHover.key === "workshop" ? colony.workshopTiles()
    : mapHover.key === "leg" ? [mapHover.site.tile, ...mapHover.site.tiles] : colony.footprintTiles(mapHover.site.tile, 2, 2);
  return poles.filter(pole => tiles.some(tile => colony.poleCovers(pole, tile)));
}

function supplySquare(pole, fill, stroke, dashed = false) {
  const [x, y] = pole.tile;
  const pts = floorPoints(x - POLE_SUPPLY, y - POLE_SUPPLY, POLE_SUPPLY * 2 + 1, POLE_SUPPLY * 2 + 1, 1);
  if (dashed) pen.setLineDash([6, 5]);
  polygon(pts, fill, stroke);
  if (dashed) pen.setLineDash([]);
}

// On the ground, under the buildings: the tile grid, everyone's routes, and supply squares.
// Will the underlay draw anything this frame? The Pixi renderer uploads its underlay layer only then.
function mapUnderlayShows() {
  if (mapView.grid || mapView.routes || colony.closedTiles.size) return true;
  const poles = (colony.power?.poles ?? []).filter(pole => pole.status === "commissioned");
  return poles.length > 0 && (mapView.power || farView() || hoverPoles().length > 0 || poles.some(pole => poleFault(pole)));
}

function drawMapUnderlay(selectedWorker) {
  if (mapView.grid) drawTileGrid();
  if (mapView.routes) {
    for (const worker of colony.workers) {
      if (worker === selectedWorker || colony.workerAway(worker)) continue;
      const path = colony.workerRoute(worker);
      if (!path.length) continue;
      pen.setLineDash([4, 4]);
      line([iso(worker.x, worker.y, 1), ...path.map(([x, y]) => iso(x + 0.5, y + 0.5, 1))], worker.color + "c0", 1.5);
      pen.setLineDash([]);
    }
  }
  const lit = hoverPoles();
  for (const pole of colony.power?.poles ?? []) {
    if (pole.status !== "commissioned") continue;
    const fault = poleFault(pole);
    if (fault) supplySquare(pole, "#c3584810", "#e0705a", true);
    else if (lit.includes(pole)) {
      supplySquare(pole, "#83e6cc2e", "#9ff2da");
      // Each tile of the square, faintly, so "5 by 5" can be counted.
      const [x, y] = pole.tile;
      for (let i = 1; i < POLE_SUPPLY * 2 + 1; i++) {
        line([iso(x - POLE_SUPPLY + i, y - POLE_SUPPLY, 1), iso(x - POLE_SUPPLY + i, y + POLE_SUPPLY + 1, 1)], "#9ff2da40");
        line([iso(x - POLE_SUPPLY, y - POLE_SUPPLY + i, 1), iso(x + POLE_SUPPLY + 1, y - POLE_SUPPLY + i, 1)], "#9ff2da40");
      }
    } else if (mapView.power || farView()) supplySquare(pole, "#83e6cc14", "#83e6cc70");
  }
}

function drawTileGrid() {
  const corners = [[0, 0], [canvasW(), 0], [0, canvasH()], [canvasW(), canvasH()]]
    .map(point => unprojectTile(...mapPoint(point)));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(colony.map.width, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(colony.map.height, Math.ceil(Math.max(...ys)));
  pen.beginPath();
  for (let x = x0; x <= x1; x++) {
    const [ax, ay] = iso(x, y0, 0);
    const [bx, by] = iso(x, y1, 0);
    pen.moveTo(ax, ay);
    pen.lineTo(bx, by);
  }
  for (let y = y0; y <= y1; y++) {
    const [ax, ay] = iso(x0, y, 0);
    const [bx, by] = iso(x1, y, 0);
    pen.moveTo(ax, ay);
    pen.lineTo(bx, by);
  }
  pen.strokeStyle = "#ffffff22";
  pen.lineWidth = 1;
  pen.stroke();
}

// The inverse of iso() on the ground, in tiles.
function unprojectTile(sx, sy) {
  const horizontal = (sx - 500) / 31;
  const vertical = (sy - 145) / 16;
  return [(vertical + horizontal) / 2, (vertical - horizontal) / 2];
}

// Screen-space notes the overlay leaves for the label pass: distance chips on lit cables.
let powerChips = [];

// Over the buildings: the pulse on live cables, the hovered pole's cables, machine-state dots,
// and a red ring on a dead pole's lamp.
function drawPowerOverlay(time = 0) {
  powerChips = [];
  const cables = frontierCables();
  const burning = colony.power?.reading?.connection === "burning";
  const lit = new Set(hoverPoles());
  for (const entry of cables) {
    const hot = lit.has(entry.from) || lit.has(entry.to);
    if (hot || mapView.power || farView()) {
      cable(entry.a, entry.b, hot ? "#ffd08c" : "#ffd08c90", hot ? 2.2 : 1.4);
      if (hot && mapHover?.key.startsWith("pole-")) powerChips.push({ at: cablePoint(entry.a, entry.b, 0.5), text: entry.from === colony.power.generator ? "generator link" : `${entry.tiles} tiles` });
    }
    if (!entry.live || !burning) continue;
    // Two beads per cable travel toward the far pole, about one span a second.
    for (const offset of [0, 0.5]) {
      const t = reduced ? 0.25 + offset : ((time / 1000 + offset) % 1);
      const [px, py] = cablePoint(entry.a, entry.b, t);
      pen.beginPath();
      pen.arc(px, py, hot ? 2.6 : 2, 0, Math.PI * 2);
      pen.fillStyle = "#ffe08a";
      pen.fill();
    }
  }
  for (const pole of colony.power?.poles ?? []) {
    if (!poleFault(pole)) continue;
    const [x, y] = iso(pole.tile[0] + 0.5, pole.tile[1] + 0.5, 44);
    pen.beginPath();
    pen.arc(x, y, 6, 0, Math.PI * 2);
    pen.strokeStyle = "#ff6b5a";
    pen.lineWidth = 2;
    pen.stroke();
    pen.lineWidth = 1;
  }
  if (mapView.machines) {
    for (const { site, width, depth, height, state, progress } of machineStates()) {
      const box = structureFrame(site, width, depth).box;
      const [x, y] = iso(box.x + box.w / 2, box.y + box.d / 2, height);
      drawMachineBadge(x, y, state, progress);
    }
  }
}

// A state badge: a dark disc, a ring that fills as the batch in hand progresses, and a glyph that
// says the state without colour (play, pause, hourglass, cross, no power).
function drawMachineBadge(x, y, state, progress) {
  const color = state === "none" ? "#e3e8e7" : MACHINE_STATE_COLORS[state];
  pen.beginPath();
  pen.arc(x, y, 8, 0, Math.PI * 2);
  pen.fillStyle = "#101820";
  pen.fill();
  pen.lineWidth = 2;
  pen.strokeStyle = "#3a4650";
  pen.stroke();
  if (progress !== null) {
    pen.beginPath();
    pen.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.04, progress));
    pen.strokeStyle = color;
    pen.stroke();
  } else {
    pen.beginPath();
    pen.arc(x, y, 8, 0, Math.PI * 2);
    pen.strokeStyle = color;
    pen.stroke();
  }
  pen.lineWidth = 1;
  pen.fillStyle = color;
  pen.strokeStyle = color;
  pen.beginPath();
  if (state === "running") {
    pen.moveTo(x - 2.5, y - 3.5);
    pen.lineTo(x + 3.5, y);
    pen.lineTo(x - 2.5, y + 3.5);
    pen.closePath();
    pen.fill();
  } else if (state === "idle") {
    pen.rect(x - 3, y - 3.5, 2, 7);
    pen.rect(x + 1, y - 3.5, 2, 7);
    pen.fill();
  } else if (state === "waiting") {
    pen.moveTo(x - 3, y - 3.5);
    pen.lineTo(x + 3, y - 3.5);
    pen.lineTo(x - 3, y + 3.5);
    pen.lineTo(x + 3, y + 3.5);
    pen.closePath();
    pen.fill();
  } else if (state === "blocked") {
    pen.lineWidth = 2;
    pen.moveTo(x - 3, y - 3);
    pen.lineTo(x + 3, y + 3);
    pen.moveTo(x + 3, y - 3);
    pen.lineTo(x - 3, y + 3);
    pen.stroke();
    pen.lineWidth = 1;
  } else {
    // No power: a bolt struck through.
    pen.moveTo(x + 1.5, y - 4);
    pen.lineTo(x - 2, y + 0.5);
    pen.lineTo(x, y + 0.5);
    pen.lineTo(x - 1.5, y + 4);
    pen.lineTo(x + 2, y - 0.5);
    pen.lineTo(x, y - 0.5);
    pen.closePath();
    pen.fill();
  }
}

const MACHINE_STATE_COLORS = LOOK.state;
const MACHINE_STATE_LABELS = { running: "Running", idle: "Idle", waiting: "Waiting for input", blocked: "Blocked", none: "No power" };
const MACHINE_NAMES = { generator: "Generator", workshop: "Workshop", charcoal: "Charcoal pit", furnace: "Stone furnace", kiln: "Brick kiln", glassworks: "Glassworks", salvage: "Salvage bench", joinery: "Joinery", loom: "Loom", press: "Lamp press", kitchen: "Camp kitchen", jetty: "Fishing jetty", leg: "Fuel belt" };

// One entry per working building, read from what the simulation already reports. `state` picks the
// badge colour and glyph, `reason` says why in a sentence, and `progress` (0 to 1, or null) is how
// far the batch in hand has got. Display only: nothing here changes the colony.
function machineStates() {
  const states = [];
  const reading = colony.power?.reading;
  const generator = colony.power?.generator;
  const entry = (key, site, width, depth, height, state, reason, progress = null) =>
    states.push({ key, site, width, depth, height, state, reason, progress });
  const share = (done, total) => Math.max(0, Math.min(1, done / total));
  const percent = value => `${Math.min(99, Math.floor(value * 100))}%`;
  if (generator?.status === "commissioned") {
    const watts = `${reading?.supplyW ?? 0} of ${GENERATOR_WATTS} W`;
    const reasons = {
      burning: ["running", `Burning charcoal, ${watts} to ${reading?.demandW ?? 0} W asked`],
      underpowered: ["waiting", `Asked for ${reading?.demandW ?? 0} W but supplies only ${reading?.supplyW ?? 0} W`],
      "fuel-starved": ["blocked", "Out of charcoal: everything on the grid is waiting for fuel"],
      idle: ["idle", "Fuelled, and nothing on the grid is drawing power right now"],
      disconnected: ["idle", "No pole links it to a workshop, belt or pit, so it burns nothing"],
    };
    const [state, reason] = reasons[reading?.connection] ?? reasons.disconnected;
    entry("generator", generator, 2, 2, 48, state, reason);
  }
  const workshop = colony.workshop;
  if (workshop?.status === "commissioned") {
    const operator = colony.fabricationOperator("workshop");
    const batch = Boolean(operator?.job.started);
    const electrified = colony.workshopElectrified();
    const watts = reading?.allocatedW ?? 0;
    const progress = batch ? share(operator.job.work, colony.workTicks(colony.fabricationWork(operator.job))) : null;
    if (electrified && batch && watts < WORKSHOP_MIN_WATTS) {
      entry("workshop", workshop, 3, 2, 48, "none", `A batch is paused: it gets ${watts} W and needs ${WORKSHOP_MIN_WATTS} W`, progress);
    } else if (batch) {
      const slow = electrified && (reading?.throttle ?? 100) < 100;
      entry("workshop", workshop, 3, 2, 48, "running", `${operator.name} is making ${FABRICATION[operator.job.recipe].output.toLowerCase()}, ${percent(progress)} done${slow ? `, slowed to ${reading.throttle}% by a brownout` : ""}`, progress);
    } else {
      entry("workshop", workshop, 3, 2, 48, "idle", electrified ? "Powered and ready: no batch is wanted right now" : "Not on a live pole: batches are done by hand, slowly");
    }
  }
  for (const [key, site] of Object.entries(colony.industry)) {
    if (site?.status !== "commissioned") continue;
    const recipe = INDUSTRY[key];
    const operator = colony.industryOperator(key);
    const paused = key === "charcoal" && site.autoFed && (reading?.pitAllocatedW ?? 0) < PIT_MIN_WATTS;
    const auto = key === "charcoal" && site.autoFed && !paused;
    const height = key === "furnace" ? 60 : 36;
    const out = recipe.output.toLowerCase();
    if (key === "jetty") {
      const fish = colony.nodes.filter(node => node.item === "Fish").reduce((sum, node) => sum + node.remaining, 0);
      entry(key, site, 2, 2, height, "idle", `The fishing grounds are open: ${fish} fish to catch`);
      continue;
    }
    if (operator?.job.started) {
      const progress = share(operator.job.work, colony.workTicks(recipe.work));
      entry(key, site, 2, 2, height, "running", `${operator.name} is making ${out}, ${percent(progress)} done`, progress);
    } else if (auto) {
      const progress = share(site.autoWork ?? 0, recipe.work);
      entry(key, site, 2, 2, height, "running", `Cooking ${out} on pole power, ${percent(progress)} done`, progress);
    } else if (paused) {
      entry(key, site, 2, 2, height, "none", `A batch is paused: it gets ${reading?.pitAllocatedW ?? 0} W and needs ${PIT_MIN_WATTS} W`, share(site.autoWork ?? 0, recipe.work));
    } else if (key === "kitchen" ? site.output + industryBatchOut(key) > industryOutputCap(key) : site.output >= INDUSTRY_OUTPUT) {
      entry(key, site, 2, 2, height, "blocked", `Holds ${site.output} ${out}: waiting for a hauler to clear it`);
    } else if (site.input < industryBatchIn(key)) {
      entry(key, site, 2, 2, height, "waiting", `Needs ${industryBatchIn(key)} ${colony.industryInput(key).toLowerCase()} for a batch, holds ${site.input}`);
    } else if (recipe.fuel && site.fuel < recipe.fuel) {
      entry(key, site, 2, 2, height, "waiting", `Needs ${recipe.fuel} ${industryFuelItem(key).toLowerCase()} as fuel, holds ${site.fuel}`);
    } else {
      entry(key, site, 2, 2, height, "idle", "Loaded and ready: no one has picked up the batch yet");
    }
  }
  const leg = colony.logistics?.leg;
  if (leg?.status === "commissioned") {
    const stage = colony.fuelLineStages().find(item => item.id === "belt");
    const state = stage.state === "unpowered" ? "none" : stage.state === "room" || stage.state === "full" ? "idle" : stage.state;
    entry("leg", leg, 1, 1, 26, state, stage.detail.replace(/\.$/, ""));
  }
  return states;
}

function drawFrontierLabels() {
  const badge = createMapBadges();
  // Alerts always show, at any zoom and with names off: a dead pole says why it is dead.
  for (const pole of colony.power?.poles ?? []) {
    const fault = poleFault(pole);
    if (fault) badge(fault, iso(pole.tile[0] + 0.5, pole.tile[1] + 0.5, 50), "#ffe2dc", "#ef6a5a");
  }
  // A machine that is stuck says so even with names off or the state layer hidden; hovering it
  // gives the reason.
  for (const { key, site, width, depth, height, state } of machineStates()) {
    if (state !== "blocked" && state !== "none") continue;
    const box = structureFrame(site, width, depth).box;
    badge(`${MACHINE_NAMES[key]}: ${MACHINE_STATE_LABELS[state].toLowerCase()}`, iso(box.x + box.w / 2, box.y + box.d / 2, height + 12), "#ffe2dc", "#ef6a5a", true);
  }
  for (const { at, text } of powerChips) badge(text, [at[0], at[1] + 8], "#ffebcc", "#f2b84b", true);
  if (camera.zoom < 0.72) return;
  const worker = typeof crewSelected === "undefined" || crewSelected ? colony.workers[selected] : undefined;
  if (worker) {
    const job = worker.job;
    const cargo = job?.stage === "deliver" ? `${job.count} ${job.item} → ${frontierDeliveryDestination(job)}` : worker.name;
    const shown = campfireView(worker);
    badge(cargo, iso(shown.x, shown.y, 38), "#eafff5", worker.color);
  }
  // Names are a view layer (off by default). With it off, hovering a site still names it on the
  // map; the tooltip carries the detail.
  const hovered = mapHover?.site;
  // The primary stockpile is rebuilt on every call, so match by place and id, not identity.
  const sameSite = (a, b) => a === b || (a?.tile && b?.tile && a.id === b.id && a.tile[0] === b.tile[0] && a.tile[1] === b.tile[1]);
  for (const { site, caption, at: [x, y], height, minor } of frontierLabelEntries()) {
    if (!mapView.names && !(hovered && sameSite(site, hovered))) continue;
    badge(caption, iso(x, y, height), "#ffebcc", "#dcc398", minor && mapView.names);
  }
}

// Every name the map can show, most important first (a badge drawn early keeps its own spot,
// later ones move round it). Camp stakes and the fuel belt are minor and give way instead of
// pushing others aside. A label hangs over the middle of its structure, not over its first
// tile, and just above its own roof.
function frontierLabelEntries() {
  const centre = (site, width = 1, depth = 1) => {
    const box = structureFrame(site, width, depth).box;
    return [box.x + box.w / 2, box.y + box.d / 2];
  };
  return [
    // The workshop stands next to the pit, so its label clears the pit's roof height.
    ...(colony.workshop ? [[colony.workshop, "Workshop", centre(colony.workshop, 3, 2), 52]] : []),
    ...(colony.power?.generator ? [[colony.power.generator, "Generator", centre(colony.power.generator, 2, 2), 40]] : []),
    // The furnace has a taller stack than the pit, so its label sits higher.
    ...Object.values(colony.industry).filter(Boolean).map(site =>
      [site, INDUSTRY[site.kind].label, centre(site, 2, 2), site.kind === "furnace" ? 46 : 32]),
    ...colony.piles().map(pile => [pile, `${pileLabel(pile.id)}${pile.inventory ? "" : " staging"}`, centre(pile, STOCKPILE_SIZE, STOCKPILE_SIZE), 12]),
    ...(colony.bench ? [[colony.bench, colony.bench.status === "commissioned" ? (colony.upkeep?.shop ? "Carpentry shop" : "Workbench") : "Workbench staging", centre(colony.bench, BENCH_WIDTH, 1), 32]] : []),
    ...(colony.farm ? [[colony.farm, `Farm · ${colony.farm.status === "commissioned" ? colony.farm.crop : colony.farm.status}`, centre(colony.farm, FARM_SIZE, FARM_SIZE), 12]] : []),
    ...(colony.shelters ?? []).map(shelter => [shelter, `${colony.cabins?.[colony.shelters.indexOf(shelter)]?.status === "commissioned" ? "Cabin" : "Shelter"} ${shelter.id.split("-")[1]}${shelter.status === "commissioned" ? "" : " staging"}`, centre(shelter, STOCKPILE_SIZE, STOCKPILE_SIZE), 30, true]),
    ...(colony.fields ?? []).map(field => [field, `Field ${field.id.split("-")[1]}${field.status === "commissioned" ? "" : " staging"}`, centre(field, FARM_SIZE, FARM_SIZE), 12, true]),
    [null, "Camp", centre({ tile: colony.map.camp }), 12],
    ...(colony.market?.post ? [[colony.market.post, colony.market.post.status === "commissioned"
      ? colony.market.caravan.status === "camped" ? "Trade post · caravan here" : "Trade post"
      : "Trade post staging", centre(colony.market.post, STOCKPILE_SIZE, STOCKPILE_SIZE), 12]] : []),
    ...(colony.logistics?.leg ? [[colony.logistics.leg, "Fuel belt", centre(colony.logistics.leg), 16, true]] : []),
    ...(colony.power?.poles ?? []).map(pole => [pole, poleName(pole), centre(pole), 42, true]),
  ].map(([site, caption, at, height, minor]) => ({ site, caption, at, height, minor }));
}
