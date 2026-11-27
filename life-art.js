"use strict";

// Look 2 B5 `art-world-life`: the world moves a little on its own. Display only: it reads the
// colony and the animation clock (anim-clock.js) and never writes, so ticks and saves are untouched.
//
//   trees    lean and sway in a wind that rolls across the map in slow gusts (harder in a dust
//            storm); a sapling bends more, a seedling or a stump stands still. The art is not
//            redrawn: the renderers shear the tree about its trunk base (Canvas: a transform
//            around entry.paint; WebGL: the sprite's skew), so swaying costs no texture bakes.
//   crops    a planted field shows its stage: bare furrows, sown mounds, sprouts, leafy tufts,
//            tall stalks, green heads, ripe gold heads, then stubble. Tall and ripe crops ripple
//            in the wind, row by row (frames from animFrame, so WebGL keeps each frame baked).
//   birds    small flocks circle over wide water by day; none at night, in a storm or far view.
//   smoke    a hut someone lives in smokes: a thin wisp by day, fuller puffs from dusk to dawn.
//            An empty hut stays cold.
//
// Under reduced motion (also when it is switched on mid-game: animClock.reduced follows the
// setting) trees stand straight, crops hold frame 0, and there are no birds or smoke puffs.

const SWAY = Object.freeze({
  period: 3.6, // seconds for one sway back and forth
  gustPeriod: 14, // seconds between the strongest gusts
  lean: 0.012, // steady lean downwind in a gust (shear: screen px sideways per px of height)
  wave: 0.02, // sway each way in calm air
  gust: 0.016, // extra sway at the top of a gust
  storm: 0.035, // extra lean and sway in a full dust storm
  roll: 0.03, // cycles of phase per tile along the wind, so a gust rolls across a stand
  sapling: 1.6, // a young tree bends this much more
});
const CROP_SWAY_FRAMES = 6;
const CROP_STAGES = ["sprout", "leafy", "tall", "heading"];
const SMOKE_START = 0.3; // night depth from which a lived-in hut lets up its full evening smoke
const BIRD = Object.freeze({ period: 18, altitude: 50, span: 4.6, color: "#2d2b29", shadow: "rgba(20, 36, 44, 0.13)",
  maxSites: 48, spacing: 12, reach: 2, margin: 4 });

function lifeStill() { return typeof animClock !== "object" || animClock.reduced; }
const lifeHash = (x, y, salt = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// --- Trees -------------------------------------------------------------------------------

// The wind's two phases, read from the clock once per drawn frame.
const wind = { at: -1, sway: 0, gust: 0 };
function windNow() {
  const now = animClock.seconds;
  if (wind.at !== now) Object.assign(wind, { at: now, sway: animPhase("tree-sway", SWAY.period), gust: animPhase("wind-gust", SWAY.gustPeriod) });
  return wind;
}

// How far a standing tree leans this frame: a shear (screen px sideways per px above its base,
// positive leans east on screen), or 0 when it stands still.
function treeSway(node) {
  if (lifeStill() || (typeof farView === "function" && farView())) return 0;
  let bend = 1;
  if (node.planted !== undefined && node.readyTick !== null) {
    const stage = colony.groveStage(node);
    if (stage === "seedling" || stage === "felled") return 0;
    if (stage === "sapling") bend = SWAY.sapling;
  } else if (node.item !== "Wood" || !node.remaining) return 0;
  const [x, y] = node.tile;
  const along = x * 0.8 + y * 0.35; // the wind blows toward the east of the screen
  const { sway, gust } = windNow();
  const storm = typeof stormStrength === "function" ? stormStrength() : 0;
  const strength = 0.5 + 0.5 * Math.sin(2 * Math.PI * (gust - along * SWAY.roll * 0.4));
  const swing = Math.sin(2 * Math.PI * (sway - along * SWAY.roll + lifeHash(x, y, 5) * 0.18));
  return bend * ((SWAY.lean + SWAY.storm * storm) * strength + (SWAY.wave + SWAY.gust * strength + SWAY.storm * storm) * swing);
}

// The point a tree bends about: the foot of its trunk.
function treeBase(node) { return [node.tile[0] + 0.42, node.tile[1] + 0.41]; }

// Canvas path: paint an object, sheared about its base when it sways.
function paintSwayed(entry) {
  const shear = entry.sway ? entry.sway() : 0;
  if (!shear) return entry.paint();
  const [, baseY] = iso(...entry.swayAt);
  pen.save();
  pen.transform(1, 0, -shear, 1, shear * baseY, 0);
  entry.paint();
  pen.restore();
}

// --- Crops -------------------------------------------------------------------------------

// What a farm or field shows: none (not built), fallow, furrow (to plant), sown (planted, to be
// watered), the four growing stages, ripe, stubble.
function cropStage(farm) {
  if (farm.status !== "commissioned") return "none";
  if (farm.crop === "ready") return "ripe";
  if (farm.crop === "harvested") return "stubble";
  if (farm.crop === "planting") return farm.plantedTick !== null && farm.plantedTick !== undefined ? "sown" : "furrow";
  if (farm.crop !== "growing") return "fallow";
  const grown = 1 - Math.max(0, farm.readyTick - colony.tick) / FARM_GROW_TICKS;
  return CROP_STAGES[Math.max(0, Math.min(CROP_STAGES.length - 1, Math.floor(grown * CROP_STAGES.length)))];
}

// The wind frame for crops tall enough to move (0 when still or far).
function cropSwayFrame(stage) {
  if (!["tall", "heading", "ripe"].includes(stage) || lifeStill() || (typeof farView === "function" && farView())) return 0;
  return animFrame("crop-sway", 3, CROP_SWAY_FRAMES);
}

// Blight in twentieths, so a field's look (and its WebGL frame) changes in steps, not every tick.
function cropBlight(stage) {
  if (stage === "none" || stage === "stubble" || stage === "fallow" || typeof blightShare !== "function") return 0;
  return Math.round(blightShare() * 20) / 20;
}

// Everything a farm's paint reads, for the WebGL frame cache (pixi-renderer.js `look()`).
function farmLook(farm) {
  const stage = cropStage(farm);
  const staged = farm.status === "commissioned" ? "" : `${farm.staged?.Wood ?? 0},${farm.staged?.Stone ?? 0}`;
  return `${farm.status}|${stage}|${farm.orientation ?? 0}|${staged}|${cropBlight(stage)}|${cropSwayFrame(stage)}`;
}

const CROP_COLORS = Object.freeze({
  shoot: ["#b6dc8c", "#8cb866", "#678f4b"],
  leaf: ["#9ccb78", "#76a456", "#567f40"],
  stalk: ["#7fae5e", "#5f8a45", "#476b36"],
  head: ["#c8cf7e", "#a3a85c", "#7d8146"],
  ripeStalk: ["#c9b766", "#a48f48", "#7c6a35"],
  stubble: ["#bba566", "#93804b", "#6e5f39"],
  sown: "#6a5040", seed: "#c7ab72", fallow: "#876650", wet: "#4f3d31",
});

// A box in the farm's frame, its top pushed east on screen by `lean` tiles (wind).
function leanBlock(frame, u, v, uw, vd, z, h, colors, lean) {
  const r = frame.rect(u, v, uw, vd);
  block(r.x + lean, r.y - lean, r.w, r.d, z, h, colors);
}

// One plant (or mound) in the slot at (u, v) of the crop rows. `sick` plants are blighted.
function drawCropPlant(frame, u, v, stage, sway, sick, row, column) {
  const lean = sway ? 0.028 * Math.sin(2 * Math.PI * (sway / CROP_SWAY_FRAMES - row * 0.14 - column * 0.05)) : 0;
  if (stage === "fallow" || stage === "furrow") return frameFloor(frame, u + 0.03, v, 0.14, 0.11, 3, CROP_COLORS.fallow);
  if (stage === "sown") {
    frameFloor(frame, u + 0.03, v, 0.14, 0.11, 3, CROP_COLORS.wet);
    return frameFloor(frame, u + 0.07, v + 0.03, 0.05, 0.05, 3.5, CROP_COLORS.seed);
  }
  if (stage === "stubble") {
    frameFloor(frame, u + 0.03, v, 0.14, 0.11, 3, "#a48e58");
    return frameBlock(frame, u + 0.06, v + 0.03, 0.05, 0.05, 3, 2, CROP_COLORS.stubble);
  }
  if (sick) {
    const colors = BLIGHT_COLORS[(row + column) % 2];
    return frameBlock(frame, u + 0.04, v, 0.16, 0.16, 2, stage === "sprout" ? 2 : stage === "leafy" ? 3 : 5, colors);
  }
  if (stage === "sprout") {
    frameBlock(frame, u + 0.03, v + 0.06, 0.06, 0.04, 2, 2, CROP_COLORS.shoot);
    return frameBlock(frame, u + 0.1, v + 0.03, 0.05, 0.05, 2, 3, CROP_COLORS.shoot);
  }
  if (stage === "leafy") {
    frameBlock(frame, u + 0.03, v + 0.01, 0.15, 0.15, 2, 3, CROP_COLORS.leaf);
    return frameBlock(frame, u + 0.06, v + 0.04, 0.09, 0.09, 5, 2, CROP_COLORS.shoot);
  }
  const ripe = stage === "ripe";
  // Tall plants are a clump in three tiers: leaves round the foot, a body that bends half as far,
  // and a top (leaf, green head or gold head) that moves with the wind. Heights vary a little.
  const tall = (row * 5 + column) % 3 - 1;
  frameBlock(frame, u + 0.02, v + 0.01, 0.15, 0.15, 2, 4, ripe ? CROP_COLORS.ripeStalk : CROP_COLORS.leaf);
  leanBlock(frame, u + 0.035, v + 0.025, 0.12, 0.12, 6, 4 + tall, ripe ? CROP_COLORS.ripeStalk : CROP_COLORS.stalk, lean * 0.5);
  const top = ripe ? frontierItemColor.Crops : stage === "heading" ? CROP_COLORS.head : CROP_COLORS.leaf;
  leanBlock(frame, u + 0.05, v + 0.04, 0.09, 0.09, 10 + tall, ripe ? 4 : 3, top, lean);
}

// --- Birds over water ---------------------------------------------------------------------

let birdCache = null;
// Middles of wide water (every tile within BIRD.reach is water), at least BIRD.spacing tiles apart
// and BIRD.margin tiles in from the map edge.
function birdSites() {
  const map = colony.map;
  if (birdCache?.map === map) return birdCache.sites;
  const { width = 0, height = 0 } = map;
  const wet = (x, y) => x >= 0 && y >= 0 && x < width && y < height && (map.biomeAt ? map.biomeAt(x, y) === "water" : Boolean(map.water?.(x, y)));
  const reach = BIRD.reach, margin = BIRD.margin; // a flock circles up to 3 tiles out: keep it over the map
  const sites = [];
  for (let y = margin; y < height - margin && sites.length < BIRD.maxSites; y += 2) {
    for (let x = margin; x < width - margin && sites.length < BIRD.maxSites; x += 2) {
      if (!wet(x, y) || sites.some(site => Math.abs(site.x - x) < BIRD.spacing && Math.abs(site.y - y) < BIRD.spacing)) continue;
      let open = true;
      for (let dy = -reach; dy <= reach && open; dy++) for (let dx = -reach; dx <= reach && open; dx++) open = wet(x + dx, y + dy);
      if (open) sites.push({ x: x + 0.5, y: y + 0.5, count: 3 + Math.floor(lifeHash(x, y, 9) * 3), turn: lifeHash(x, y, 3) < 0.5 ? 1 : -1, own: lifeHash(x, y, 7) });
    }
  }
  birdCache = { map, sites };
  return sites;
}

// Where each bird of a flock is this frame, in map units, and its wing (-1 up to 1 down; 0 gliding).
function flockBirds(site) {
  const birds = [];
  const lap = animPhase("birds", BIRD.period, site.own);
  for (let i = 0; i < site.count; i++) {
    const angle = 2 * Math.PI * (site.turn * lap + i * 0.075 + lifeHash(i, site.count, 11) * 0.03);
    const radius = 1.9 + lifeHash(i, Math.round(site.x), 13) * 0.9;
    const x = site.x + radius * Math.cos(angle);
    const y = site.y + radius * Math.sin(angle) * 0.8;
    const z = BIRD.altitude + 5 * Math.sin(2 * Math.PI * (lap * 3 + i * 0.21));
    const flapping = animPhase("bird-flap", 4.5, site.own + i * 0.37) < 0.45;
    const wing = flapping ? [-1, -0.3, 1, -0.3][animFrame("bird-wing", 9, 4, i * 0.25 + site.own)] : -0.15;
    birds.push({ x, y, z, wing });
  }
  return birds;
}

// Drawn on #map with the effects (effect-art.js drawMapEffects), so they fly over the sprites.
function drawBirds(view) {
  if (lifeStill() || (typeof farView === "function" && farView()) || !colony.map) return;
  const night = typeof nightDepth === "function" ? nightDepth() : 0;
  const storm = typeof stormStrength === "function" ? stormStrength() : 0;
  const alpha = Math.min(1, Math.max(0, 1 - night * 2.2)) * Math.max(0, 1 - storm * 3);
  if (alpha <= 0.02) return;
  pen.save();
  for (const site of birdSites()) {
    const [sx, sy] = iso(site.x, site.y);
    if (sx < view.left - 140 || sx > view.right + 140 || sy < view.top - 40 || sy > view.bottom + 120) continue;
    for (const bird of flockBirds(site)) {
      const [gx, gy] = iso(bird.x, bird.y, -6);
      pen.globalAlpha = alpha;
      pen.fillStyle = BIRD.shadow;
      pen.beginPath();
      pen.ellipse(gx, gy, 3, 1.2, 0, 0, Math.PI * 2);
      pen.fill();
      const [bx, by] = iso(bird.x, bird.y, bird.z);
      const tip = BIRD.span, drop = bird.wing * 3;
      pen.strokeStyle = BIRD.color;
      pen.lineWidth = 1.5;
      pen.beginPath();
      pen.moveTo(bx - tip, by + drop);
      pen.quadraticCurveTo(bx - tip * 0.45, by - 1 + drop * 0.2, bx, by);
      pen.quadraticCurveTo(bx + tip * 0.45, by - 1 + drop * 0.2, bx + tip, by + drop);
      pen.stroke();
    }
  }
  pen.restore();
}

// --- Chimney smoke ------------------------------------------------------------------------

// Someone sleeps in this home: a shelter's settler, or any bed of a bunkhouse.
function homeInUse(site) {
  if (site.status !== "commissioned") return false;
  if (site.kind === "bunkhouse") return (site.beds ?? []).some(bed => bed.settler !== null && bed.settler !== undefined);
  const index = colony.shelters?.indexOf(site) ?? -1;
  if (index < 0 || typeof colony.shelterSettler !== "function") return true;
  return colony.shelterSettler(index) !== null;
}

// The puffs over a lived-in hut's chimney this frame: a thin wisp of two by day, three fuller
// ones from dusk to dawn, rising, drifting down-right with the light wind and fading.
function chimneySmoke(site) {
  if (lifeStill() || !homeInUse(site)) return [];
  const evening = nightDepth() >= SMOKE_START;
  const own = ((site.tile[0] * 7 + site.tile[1] * 13) % 10) / 10;
  const count = evening ? 3 : 2;
  const base = animPhase("chimney", evening ? 8.3 : 10, own);
  const puffs = [];
  for (let i = 0; i < count; i++) {
    const phase = (base + i / count) % 1;
    puffs.push({ phase, rise: phase * (evening ? 26 : 30), drift: phase * (evening ? 0.35 : 0.45),
      size: (evening ? 0.16 : 0.1) + phase * (evening ? 0.14 : 0.12), alpha: (1 - phase) * (evening ? 0.55 : 0.32) });
  }
  return puffs;
}

// `z` is the chimney top's height in the hut's frame.
function drawChimneySmoke(frame, site, z = 29) {
  if (typeof farView === "function" && farView()) return;
  for (const puff of chimneySmoke(site)) {
    pen.save();
    pen.globalAlpha = puff.alpha;
    frameBlock(frame, 1.4 + puff.drift - puff.size / 2 + 0.07, 0.45 + puff.drift - puff.size / 2 + 0.07, puff.size, puff.size, z + puff.rise, 3, ["#e4e1d8", "#c9c6bc", "#aeaba2"]);
    pen.restore();
  }
}
