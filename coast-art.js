"use strict";

// Look 2 C2 (display only): shores, cliffs and running water.
// - Shores are rounded where land and water meet at a corner: a land corner with water on both
//   sides is cut along a quarter circle about the tile centre, and a water corner with land on
//   both sides gets a sand fillet along the same curve, so a stair-stepped coast reads as a wavy
//   beach. Where the land stands in front of lower water, a sand bank face fills the drop (it used
//   to be a dark gap), with a foam line at the water's edge.
// - Cliffs are rock masses with strata, a crack, scree at the foot and a sunlit top edge; a ridge's
//   neighbours share their sides, so a run of cliff tiles reads as one wall, not a row of boxes.
// - Rivers (water one tile wide) shimmer in the direction they flow, toward the nearest lake.
// Everything is painted with the 2D art helpers, so the Canvas map, the cached ground chunks and
// the WebGL chunk textures (pixi-renderer.js bakeCell) all show the same art.

const COAST_DROP = 7; // water lies this far below the land (view units; paintGroundTile's z)
const COAST_LIP = 0.18; // sand lip on the land side, in tiles
const COAST_SHALLOWS = 0.3; // shallows band on the water side, in tiles
const COAST_BANK = ["#b89c6c", "#a78b5c", "#8b7149"]; // [top, near, side] of the sand bank
const COAST_FOAM = "#eef8f2b0";
const COAST_ARC_STEPS = 6;
// Corners in walking order round a tile, so a cut corner can be spliced into the outline.
const COAST_CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];

// Points of the quarter circle about the tile centre (radius r) next to corner [cx, cy], from the
// edge point on the corner's x side to the one on its y side; `flip` walks it the other way.
function coastArc(cx, cy, r, flip) {
  const sx = cx ? 1 : -1, sy = cy ? 1 : -1, points = [];
  for (let i = 0; i <= COAST_ARC_STEPS; i++) {
    const a = (flip ? COAST_ARC_STEPS - i : i) / COAST_ARC_STEPS * Math.PI / 2;
    points.push([0.5 + sx * r * Math.cos(a), 0.5 + sy * r * Math.sin(a)]);
  }
  return points;
}

// Called by groundTiles() once per map: works out each shore tile's cut and filled corners and its
// shore bands (sand lip on land, shallows on water, each stopping where a curve takes over).
function coastShapes(tiles, map, biome) {
  const wet = (x, y, self) => {
    const here = biome(x, y);
    return here ? here === "water" : self;
  };
  for (const tile of tiles) {
    const { x, y, water } = tile;
    const side = (dx, dy) => wet(x + dx, y + dy, water);
    if (![[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => side(dx, dy) !== water)) continue;
    const coast = { cuts: [], fills: [] };
    for (const [cx, cy] of COAST_CORNERS) {
      const a = side(cx ? 1 : -1, 0), b = side(0, cy ? 1 : -1);
      if (!water && a && b) coast.cuts.push([cx, cy]);
      if (water && !a && !b) coast.fills.push([cx, cy]);
    }
    const rounded = ([cx, cy]) => (water ? coast.fills : coast.cuts).some(([u, v]) => u === cx && v === cy);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (side(dx, dy) === water) continue;
      // The two corners at the ends of this side, in the along-side order (y for an x side, x for a y side).
      const ends = dx ? [[dx > 0 ? 1 : 0, 0], [dx > 0 ? 1 : 0, 1]] : [[0, dy > 0 ? 1 : 0], [1, dy > 0 ? 1 : 0]];
      const from = rounded(ends[0]) ? 0.5 : 0, to = rounded(ends[1]) ? 0.5 : 1;
      if (water) tile.edges.push({ dx, dy, color: LOOK.shallows + "88", width: COAST_SHALLOWS, from, to });
      else tile.edges.push({ dx, dy, color: LOOK.sand + "cc", width: COAST_LIP, from, to });
      // A bank face where the land's front side drops to the water. It stops where the water tile
      // beyond fills its corner (that fillet brings its own face) or this tile's corner is cut.
      if (!water && (dx > 0 || dy > 0)) {
        const fillAt = end => !wet(x + dx + (dx ? 0 : end ? 1 : -1), y + dy + (dy ? 0 : end ? 1 : -1), true);
        (coast.faces ??= []).push({ dx, dy, from: from || (fillAt(0) ? 0.5 : 0), to: to < 1 || fillAt(1) ? 0.5 : 1 });
      }
    }
    tile.coast = coast;
  }
}

// Outline of a land tile with its cut corners rounded off (tile-local u, v).
function coastLandOutline(coast) {
  const points = [];
  COAST_CORNERS.forEach(([cx, cy], i) => {
    if (coast.cuts.some(([u, v]) => u === cx && v === cy)) points.push(...coastArc(cx, cy, 0.5, i % 2 === 1));
    else points.push([cx, cy]);
  });
  return points;
}

const coastPoly = (tile, points, z) => points.map(([u, v]) => iso(tile.x + u, tile.y + v, z));

// Blends two #rrggbb colours (t = 0 gives a, 1 gives b).
function coastMix(a, b, t) {
  const channel = offset => Math.round(parseInt(a.slice(offset, offset + 2), 16) * (1 - t) + parseInt(b.slice(offset, offset + 2), 16) * t);
  return "#" + [1, 3, 5].map(offset => channel(offset).toString(16).padStart(2, "0")).join("");
}

// A vertical face from z = 0 down to the water along a run of tile-local points; only the parts
// that face the viewer (+x or +y) are drawn, shaded like block() sides.
function coastFace(tile, points) {
  const runs = [];
  let last = -2;
  for (let i = 1; i < points.length; i++) {
    const [u0, v0] = points[i - 1], [u1, v1] = points[i];
    // Outward normal of the segment, taking the water to lie on the segment's right-hand side.
    const nx = v1 - v0, ny = u0 - u1;
    if (nx + ny <= 0.0001) continue;
    const t = Math.max(0, nx) / (Math.max(0, nx) + Math.max(0, ny));
    const color = coastMix(COAST_BANK[1], COAST_BANK[2], t);
    const low0 = iso(tile.x + u0, tile.y + v0, -COAST_DROP), low1 = iso(tile.x + u1, tile.y + v1, -COAST_DROP);
    polygon([iso(tile.x + u0, tile.y + v0, 0), iso(tile.x + u1, tile.y + v1, 0), low1, low0], color, color);
    if (last === i - 1) runs.at(-1).push(low1); else runs.push([low0, low1]);
    last = i;
  }
  // The foam at the water's edge, one line per run so its joints do not double up.
  for (const run of runs) line(run, COAST_FOAM, 1);
}

// Under the land top: water showing through cut corners and every bank face.
function paintCoastUnder(tile) {
  const { coast } = tile;
  if (tile.water) return;
  for (const [cx, cy] of coast.cuts) {
    const sliver = [[cx, cy], ...coastArc(cx, cy, 0.5)];
    for (const z of [0, -COAST_DROP]) {
      polygon(coastPoly(tile, sliver, z), LOOK.water);
      polygon(coastPoly(tile, sliver, z), LOOK.shallows + "88");
    }
  }
  for (const { dx, dy, from, to } of coast.faces ?? []) {
    if (to <= from) continue;
    // Walk the side with the water on the right: +x side runs down v, +y side runs back along u.
    coastFace(tile, dx ? [[1, from], [1, to]] : [[to, 1], [from, 1]]);
  }
  coast.cuts.forEach(([cx, cy]) => {
    const i = COAST_CORNERS.findIndex(([u, v]) => u === cx && v === cy);
    coastFace(tile, coastArc(cx, cy, 0.5, i % 2 === 1));
  });
}

// The land top of a tile with cut corners.
function paintCoastFloor(tile, stroke) {
  polygon(coastPoly(tile, coastLandOutline(tile.coast), 0), tile.color, stroke);
}

// Over the floor and straight bands: the sand lip round a cut corner, or a water tile's shallows,
// bank face and sand fillet in each filled corner.
function paintCoastOver(tile) {
  const { coast } = tile;
  if (!tile.water) {
    for (const [cx, cy] of coast.cuts) polygon(coastPoly(tile, [...coastArc(cx, cy, 0.5), ...coastArc(cx, cy, 0.5 - COAST_LIP, true)], 0), LOOK.sand + "cc");
    return;
  }
  for (const [cx, cy] of coast.fills) {
    polygon(coastPoly(tile, [...coastArc(cx, cy, 0.5), ...coastArc(cx, cy, 0.5 - COAST_SHALLOWS, true)], -COAST_DROP), LOOK.shallows + "88");
  }
  for (const [cx, cy] of coast.fills) {
    // The fillet's water lies toward the tile centre; walk the arc with that on the right.
    const i = COAST_CORNERS.findIndex(([u, v]) => u === cx && v === cy);
    coastFace(tile, coastArc(cx, cy, 0.5, i % 2 === 0));
    polygon(coastPoly(tile, [[cx, cy], ...coastArc(cx, cy, 0.5)], 0), LOOK.sand, LOOK.sand);
  }
}

// --- Cliffs ------------------------------------------------------------------------------------

const CLIFF_ROCK = [["#aaa291", "#857e70", "#645e54"], ["#a59f90", "#7f796c", "#5f5a51"], ["#b0a796", "#8a8172", "#686156"]];
const CLIFF_TOP = ["#9fa184", "#a3a088", "#98a07f"]; // weathered, a little overgrown
const CLIFF_LIT = "#f1ead6";
const CLIFF_INSET = 0.12;
const CLIFF_FACETS = 3;

// A cliff tile: a rock mass whose height drifts smoothly along the ridge. Sides next to another
// cliff tile run to the tile edge (the ridge is one wall); open sides step in a little, with scree
// at the foot. The faces are broken into rock columns of their own shade, the top is weathered
// stone with moss, and the top edge catches the sun.
function drawCliff({ x, y }) {
  const seed = colony.configuration.seed >>> 0;
  const cliffAt = (cx, cy) => colony.map.cliff ? colony.map.cliff(cx, cy) : colony.map.biomeAt?.(cx, cy) === "cliff";
  const rise = 11 + groundDrift(seed, x, y, 4) * 8;
  const open = { w: !cliffAt(x - 1, y), e: !cliffAt(x + 1, y), n: !cliffAt(x, y - 1), s: !cliffAt(x, y + 1) };
  const inset = (side, salt) => open[side] ? CLIFF_INSET + groundUnit(seed, x, y, salt) * 0.08 : 0;
  const x0 = x + inset("w", 0xa1), x1 = x + 1 - inset("e", 0xa2), y0 = y + inset("n", 0xa3), y1 = y + 1 - inset("s", 0xa4);
  const rock = CLIFF_ROCK[groundHash(seed, x, y, 0xa5) % CLIFF_ROCK.length];
  // Scree: a few fallen stones at the foot of the open front sides.
  for (let i = 0; i < 2; i++) {
    const roll = groundUnit(seed, x, y, 0xb0 + i);
    if (roll > 0.6 || !(i ? open.s : open.e)) continue;
    const along = 0.15 + groundUnit(seed, x, y, 0xb4 + i) * 0.6, size = 0.07 + roll * 0.08;
    block(i ? x0 + along * (x1 - x0) : x1 + 0.03, i ? y1 + 0.03 : y0 + along * (y1 - y0), size, size * 0.8, 0, 1.5 + roll * 3, rock);
  }
  // Faces as rock columns: the near (+y) face, then the side (+x) face, each split at hashed points.
  const cuts = salt => {
    const at = [0];
    for (let i = 1; i < CLIFF_FACETS; i++) at.push((i + (groundUnit(seed, x, y, salt + i) - 0.5) * 0.6) / CLIFF_FACETS);
    return [...at, 1];
  };
  const near = cuts(0xc0), side = cuts(0xc8);
  for (let i = 1; i < near.length; i++) {
    const a = x0 + (x1 - x0) * near[i - 1], b = x0 + (x1 - x0) * near[i];
    const tone = groundShade(rock[1], (groundUnit(seed, x, y, 0xd0 + i) - 0.5) * 0.14);
    polygon([iso(a, y1, 0), iso(b, y1, 0), iso(b, y1, rise), iso(a, y1, rise)], tone, tone);
  }
  for (let i = 1; i < side.length; i++) {
    const a = y0 + (y1 - y0) * side[i - 1], b = y0 + (y1 - y0) * side[i];
    const tone = groundShade(rock[2], (groundUnit(seed, x, y, 0xd8 + i) - 0.5) * 0.16);
    polygon([iso(x1, a, 0), iso(x1, b, 0), iso(x1, b, rise), iso(x1, a, rise)], tone, tone);
  }
  // A fine stratum across each face, a little out of level, and the column joints.
  const tilt = (groundUnit(seed, x, y, 0xa6) - 0.5) * 2, h = rise * (0.4 + groundUnit(seed, x, y, 0xa7) * 0.2);
  line([iso(x0, y1, h + tilt), iso(x1, y1, h - tilt)], rock[2] + "99", 1);
  line([iso(x1, y0, h - tilt), iso(x1, y1, h + tilt)], "#4f4b4499", 1);
  for (const at of near.slice(1, -1)) line([iso(x0 + (x1 - x0) * at, y1, rise - 1), iso(x0 + (x1 - x0) * at, y1, 1)], rock[2] + "aa", 1);
  // The top: weathered stone, moss on some, the sunlit rim on the back edges and a softer front rim.
  const top = CLIFF_TOP[groundHash(seed, x, y, 0xa9) % CLIFF_TOP.length];
  floor(x0, y0, x1 - x0, y1 - y0, rise, top, top);
  if (groundUnit(seed, x, y, 0xa8) < 0.45) floor(x0 + 0.15 + groundUnit(seed, x, y, 0xaa) * 0.3, y0 + 0.2, 0.32, 0.26, rise, "#7f9a5e");
  if (open.n) line([iso(x0, y0, rise), iso(x1, y0, rise)], CLIFF_LIT, 1.3);
  if (open.w) line([iso(x0, y0, rise), iso(x0, y1, rise)], CLIFF_LIT, 1.3);
  line([iso(x0, y1, rise), iso(x1, y1, rise)], rock[0], 1);
  line([iso(x1, y0, rise), iso(x1, y1, rise)], rock[0], 1);
}

// Far view draws no props, so a cliff tile is a flat rock tile with a lit back edge and a shaded
// front edge, and a ridge still reads as a line on the map.
function paintFarCliff(tile) {
  const cliffAt = (cx, cy) => colony.map.cliff?.(cx, cy);
  const { x, y } = tile;
  floor(x, y, 1, 1, 0, CLIFF_ROCK[0][1]);
  if (!cliffAt(x, y - 1)) floor(x, y, 1, 0.25, 0, CLIFF_LIT + "cc");
  if (!cliffAt(x - 1, y)) floor(x, y, 0.25, 1, 0, CLIFF_LIT + "cc");
  if (!cliffAt(x, y + 1)) floor(x, y + 0.7, 1, 0.3, 0, CLIFF_ROCK[0][2]);
  if (!cliffAt(x + 1, y)) floor(x + 0.7, y, 0.3, 1, 0, CLIFF_ROCK[0][2]);
}

// --- Moving water (live on the map layer; the cached ground stays still) -------------------------

// Look-motion: pale glints wink on a share of the water tiles, each on its own beat, so a lake
// is not a flat plate. Nothing is drawn under prefers-reduced-motion; the static ripple marks remain.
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

// Rivers: water tiles that are in no 2 by 2 block of water. Each flows toward the nearest wide
// water (a walk over river tiles), which is where the v8 generator's rivers end.
const RIVER_PERIOD = 1.6; // seconds for a ripple to cross a tile
const RIVER_STREAKS = 2;
let riverCache = null;
function riverTiles() {
  const map = colony.map;
  if (riverCache?.map === map) return riverCache.tiles;
  const { width, height } = map;
  const wet = (x, y) => x >= 0 && y >= 0 && x < width && y < height && (map.biomeAt ? map.biomeAt(x, y) === "water" : map.water?.(x, y));
  const wide = (x, y) => [[-1, -1], [0, -1], [-1, 0], [0, 0]].some(([ox, oy]) =>
    wet(x + ox, y + oy) && wet(x + ox + 1, y + oy) && wet(x + ox, y + oy + 1) && wet(x + ox + 1, y + oy + 1));
  const distance = new Map(), queue = [];
  const river = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!wet(x, y)) continue;
    if (wide(x, y)) { distance.set(y * width + x, 0); queue.push([x, y]); } else river.push([x, y]);
  }
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head], d = distance.get(y * width + x);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, key = ny * width + nx;
      if (!wet(nx, ny) || distance.has(key)) continue;
      distance.set(key, d + 1);
      queue.push([nx, ny]);
    }
  }
  const seed = colony.configuration.seed >>> 0;
  const tiles = [];
  for (const [x, y] of river) {
    const d = distance.get(y * width + x);
    if (d === undefined) continue;
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => distance.get((y + dy) * width + x + dx) === d - 1 && wet(x + dx, y + dy));
    if (next) tiles.push({ x, y, dx: next[0], dy: next[1], phase: groundUnit(seed, x, y, 0x6a) });
  }
  riverCache = { map, tiles };
  return tiles;
}

// Where a river's ripples sit now: along-flow position 0..1 and brightness, from the one animation
// clock (anim-clock.js), so they follow the frame's instant and stop when reduced motion turns on.
function riverRipples(tile) {
  const ripples = [];
  for (let i = 0; i < RIVER_STREAKS; i++) {
    const s = animPhase("river", RIVER_PERIOD, tile.phase + i / RIVER_STREAKS);
    ripples.push({ s, side: (i % 2 ? 0.28 : -0.22) + (tile.phase - 0.5) * 0.1, alpha: Math.sin(s * Math.PI) * 0.55 });
  }
  return ripples;
}

function drawWaterGlints(time = 0) {
  // `reduced` is read at load; animClock also follows the setting changed while the page is open.
  if (reduced || animClock.reduced || farView()) return;
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  const onScreen = tile => {
    const [sx, sy] = iso(tile.x, tile.y);
    return !(sx < left - 32 || sx > right + 32 || sy < top - 40 || sy > bottom + 10);
  };
  pen.save();
  for (const tile of glintTiles()) {
    const level = glintLevel(tile, time);
    if (level <= 0.02 || !onScreen(tile)) continue;
    pen.globalAlpha = level * 0.7;
    floor(tile.x + tile.u, tile.y + tile.v, 0.28, 0.04, -6, "#f2fffb");
  }
  for (const tile of riverTiles()) {
    if (!onScreen(tile)) continue;
    for (const { s, side, alpha } of riverRipples(tile)) {
      if (alpha <= 0.03) continue;
      pen.globalAlpha = alpha;
      // A short streak along the flow, offset to one side of the channel's centre line.
      const along = s - 0.5, cx = 0.5 + tile.dx * along + tile.dy * side, cy = 0.5 + tile.dy * along + tile.dx * side;
      const lx = tile.dx ? 0.26 : 0.04, ly = tile.dy ? 0.26 : 0.04;
      floor(tile.x + cx - lx / 2, tile.y + cy - ly / 2, lx, ly, -6, "#e6faf6");
    }
  }
  pen.restore();
}
