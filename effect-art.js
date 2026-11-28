"use strict";

// Look 2 C1 `art-effects`: short-lived effects and the look of the stakes events. Display only:
// it reads the colony (its event log, worker positions, the stakes state) and never writes to it,
// so ticks and saves are untouched.
//
//   Transient (spawned from what changed, played on the animation clock, then dropped):
//     dust     a small puff at a walking worker's feet, every FOOTFALL_TILES of ground covered
//     fell     a chopped-out tree tips over away from the cutter, then a dust ring where it lands
//     puff     a ring of dust clouds and a few chips when a building is finished
//     sparkle  a few twinkling stars where a worker drops goods off
//   Event looks (drawn while the event lasts, from the stakes state):
//     dust storm  a sand haze over the map with streaks blowing across it
//     pit fire    flames, embers and a smoke column on the charcoal pit (and a night light, world.js)
//     cold night  a cold wash and frost glints on the ground from dusk to dawn
//     blight      sick, browning plants in the farm and fields (blightShare, drawn by drawFrontierFarm)
//
// Both renderers draw this on #map in render(), after the objects and before the night, so the
// night darkens it the same way (Canvas: drawNight; WebGL: drawOverlayNight's source-atop mask).
// Under reduced motion no transient effect is spawned and the event looks hold still.

const EFFECT_MAX = 220; // live transient effects at most; the oldest go first
const EFFECT_LIFE = Object.freeze({ dust: 0.55, fell: 1.5, puff: 1.25, sparkle: 0.85 });
const FOOTFALL_TILES = 0.45; // ground a walking worker covers between two dust puffs
const FELL_LAND = 0.62; // part of the fell's life at which the trunk hits the ground
const DELIVERY_EVENTS = new Set(["stored", "pile-staged", "industry-delivered", "fabrication-delivered", "power-delivered",
  "logistics-delivered", "wood-delivered", "post-delivered"]);
const EFFECT_COLORS = Object.freeze({
  dust: [214, 196, 160], puff: [240, 232, 214], dustDark: [158, 136, 104], chip: "#b48a5c", spark: "#ffe8a6", sparkCore: "#fffdf2",
  flameOuter: "#d9481f", flame: "#f28a2a", flameCore: "#ffdc7a", ember: "#ffb35a", smoke: [70, 62, 56],
  haze: [201, 165, 112], streak: [232, 206, 160], frostWash: [196, 222, 246], frost: "#eef7ff",
  trunk: ["#a7845d", "#6c553d"], canopy: ["#496249", "#334b3d", "#668064"],
});

const effects = { colony: null, seen: -1, list: [], feet: new Map(), spawned: 0 };

// A fixed 0..1 from a few integers, so frost glints and blight spots stay put between frames.
function effectHash(a, b, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function effectNow() { return typeof animClock === "object" ? animClock.seconds : 0; }
function effectsStill() { return typeof animClock === "object" && animClock.reduced; }
const effectEase = t => 1 - (1 - t) * (1 - t);
const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;

function spawnEffect(kind, at, extra = {}) {
  if (effectsStill()) return;
  effects.list.push({ kind, at, born: effectNow() + (extra.delay ?? 0), life: EFFECT_LIFE[kind], seed: effects.spawned++, ...extra });
  if (effects.list.length > EFFECT_MAX) effects.list.splice(0, effects.list.length - EFFECT_MAX);
}

// Footprint sizes for a finished building's puff, by event type (falls back to 2 by 2).
function puffSize(type) {
  if (["shelter-commissioned", "cabin-commissioned", "bunkhouse-commissioned", "post-commissioned", "commissioned"].includes(type)) return [STOCKPILE_SIZE, STOCKPILE_SIZE];
  if (["field-commissioned", "farm-commissioned"].includes(type)) return [FARM_SIZE, FARM_SIZE];
  if (type === "workshop-commissioned") return [3, 2];
  if (["logistics-commissioned", "splitter-commissioned", "wood-commissioned"].includes(type)) return [1, 1];
  return [2, 2];
}

function workerNamed(name) { return name ? colony.workers.find(worker => worker.name === name) : undefined; }

// New entries in the colony's event log become effects. A new or loaded colony starts from its
// latest event, so a load never replays the old ones.
function readEffectEvents() {
  const log = colony.events ?? [];
  if (effects.colony !== colony) {
    effects.colony = colony;
    effects.seen = log.length ? log[log.length - 1].id : -1;
    effects.list.length = 0;
    effects.feet.clear();
    return;
  }
  for (const event of log) {
    if (event.id <= effects.seen) continue;
    effects.seen = event.id;
    const worker = workerNamed(event.worker);
    if ((event.type === "depleted" || event.type === "land-cleared") && event.item === "Wood") {
      const node = colony.nodes.find(source => source.id === event.node);
      const tile = node?.tile ?? event.tile;
      if (!tile) continue;
      // It falls away from whoever cut it (to the east when nobody stands to one side).
      const side = worker ? Math.sign((worker.x - worker.y) - (tile[0] - tile[1])) : 0;
      spawnEffect("fell", [tile[0] + 0.42, tile[1] + 0.42], { side: side > 0 ? -1 : 1 });
      spawnEffect("puff", [tile[0] + 0.42 + (side > 0 ? -0.7 : 0.7), tile[1] + 0.42], { delay: EFFECT_LIFE.fell * FELL_LAND, size: [0.8, 0.8], small: true });
    } else if (event.type === "commissioned" || event.type.endsWith("-commissioned")) {
      const [w, d] = puffSize(event.type);
      const at = event.tile ? [event.tile[0] + w / 2, event.tile[1] + d / 2] : worker ? [worker.x, worker.y] : null;
      if (at) spawnEffect("puff", at, { size: [w, d] });
    } else if (DELIVERY_EVENTS.has(event.type) && worker && !colony.workerAway?.(worker)) {
      spawnEffect("sparkle", [worker.x, worker.y]);
    }
  }
}

// A walking worker kicks up a little dust every FOOTFALL_TILES; one puff a frame at most, so
// fast-forward does not flood the map. Jumps (a load, a district trip) only reset the count.
function readFootfalls() {
  const seen = new Set();
  for (const worker of colony.workers) {
    if (colony.workerAway?.(worker)) continue;
    seen.add(worker);
    const last = effects.feet.get(worker);
    if (!last) { effects.feet.set(worker, { x: worker.x, y: worker.y, walked: 0, step: 0 }); continue; }
    const moved = Math.hypot(worker.x - last.x, worker.y - last.y);
    last.x = worker.x;
    last.y = worker.y;
    if (moved > 2) { last.walked = 0; continue; }
    last.walked += moved;
    if (last.walked < FOOTFALL_TILES) continue;
    last.walked %= FOOTFALL_TILES;
    last.step ^= 1;
    if (!farView()) spawnEffect("dust", [worker.x, worker.y], { foot: last.step ? 1 : -1 });
  }
  for (const worker of effects.feet.keys()) if (!seen.has(worker)) effects.feet.delete(worker);
}

// ---- transient effects ---------------------------------------------------------------------

function drawDust(effect, t) {
  const [sx, sy] = iso(effect.at[0], effect.at[1]);
  const grow = effectEase(t);
  const fade = (1 - t) * 0.5;
  for (let i = 0; i < 3; i++) {
    const spread = effectHash(effect.seed, i) - 0.5;
    const x = sx + effect.foot * 3 + spread * 10 * grow - 4 * grow;
    const y = sy + 1 - grow * (2 + i * 1.5);
    pen.fillStyle = rgba(i ? EFFECT_COLORS.dust : EFFECT_COLORS.dustDark, fade * (i ? 1 : 0.7));
    pen.beginPath();
    pen.ellipse(x, y, 1.6 + grow * 3.2, 0.9 + grow * 1.7, 0, 0, Math.PI * 2);
    pen.fill();
  }
}

function drawFell(effect, t) {
  const [bx, by] = iso(effect.at[0], effect.at[1]);
  const land = FELL_LAND;
  // Slow lean, then a fast fall, a small bounce, and a fade as the logs are taken.
  const angle = t < land ? (t / land) ** 2.2 * 1.42 : 1.42 - Math.sin((t - land) / (1 - land) * Math.PI) * 0.08 * (1 - (t - land) / (1 - land));
  const alpha = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2;
  pen.save();
  pen.globalAlpha *= alpha;
  pen.translate(bx, by);
  pen.rotate(angle * effect.side);
  // The same blocky tree as the standing one (frontier-art.js): a two-tone trunk and a canopy
  // box (lit top, near face, shaded side), turned about the stump.
  const [bark, barkDark] = EFFECT_COLORS.trunk;
  const [leaf, leafDark, leafLight] = EFFECT_COLORS.canopy;
  pen.fillStyle = bark;
  pen.fillRect(-3.5, -30, 3.5, 30);
  pen.fillStyle = barkDark;
  pen.fillRect(0, -30, 3.5, 30);
  const box = (x, y, w, h, lift) => {
    pen.fillStyle = leaf;
    pen.fillRect(x, y, w / 2, h);
    pen.fillStyle = leafDark;
    pen.fillRect(x + w / 2, y, w / 2, h);
    pen.fillStyle = leafLight;
    pen.beginPath();
    pen.moveTo(x, y); pen.lineTo(x + w / 2, y - lift); pen.lineTo(x + w, y); pen.lineTo(x + w / 2, y + lift); pen.closePath();
    pen.fill();
  };
  box(-19, -40, 38, 17, 9);
  box(-12, -49, 24, 8, 6);
  pen.restore();
}

function drawPuff(effect, t) {
  const [w, d] = effect.size ?? [2, 2];
  const [cx, cy] = effect.at;
  const grow = effectEase(t);
  const clouds = effect.small ? 5 : 10;
  const reach = effect.small ? 0.45 : 0.6;
  for (let i = 0; i < clouds; i++) {
    const turn = (i / clouds) * Math.PI * 2 + effectHash(effect.seed, i) * 0.5;
    const out = reach + grow * 0.35;
    const [x, y] = iso(cx + Math.cos(turn) * w * out * 0.5, cy + Math.sin(turn) * d * out * 0.5, 2 + grow * (effect.small ? 6 : 14) * (0.6 + effectHash(i, effect.seed)));
    const r = (effect.small ? 3 : 6) + grow * (effect.small ? 4 : 10);
    pen.fillStyle = rgba(i % 3 ? EFFECT_COLORS.puff : EFFECT_COLORS.dust, (1 - t) * 0.8);
    pen.beginPath();
    pen.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2);
    pen.fill();
  }
  if (effect.small) return;
  // Chips and shavings thrown out in a short arc.
  pen.fillStyle = EFFECT_COLORS.chip;
  for (let i = 0; i < 6; i++) {
    const turn = effectHash(effect.seed, i + 20) * Math.PI * 2;
    const [x, y] = iso(cx + Math.cos(turn) * w * (0.3 + t * 0.5), cy + Math.sin(turn) * d * (0.3 + t * 0.5), 6 + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 18);
    pen.globalAlpha = Math.max(0, 1 - t * 1.4);
    pen.fillRect(x - 1, y - 1, 2.2, 1.6);
  }
  pen.globalAlpha = 1;
}

function drawStar(x, y, size, alpha) {
  pen.fillStyle = `rgba(255, 232, 166, ${alpha.toFixed(3)})`;
  pen.beginPath();
  pen.moveTo(x, y - size); pen.lineTo(x + size * 0.28, y); pen.lineTo(x, y + size); pen.lineTo(x - size * 0.28, y); pen.closePath();
  pen.moveTo(x - size, y); pen.lineTo(x, y + size * 0.28); pen.lineTo(x + size, y); pen.lineTo(x, y - size * 0.28); pen.closePath();
  pen.fill();
  pen.fillStyle = `rgba(255, 253, 242, ${alpha.toFixed(3)})`;
  pen.beginPath();
  pen.arc(x, y, size * 0.22, 0, Math.PI * 2);
  pen.fill();
}

function drawSparkle(effect, t) {
  const [sx, sy] = iso(effect.at[0], effect.at[1], 16);
  for (let i = 0; i < 4; i++) {
    const start = i * 0.14;
    const local = (t - start) / 0.55;
    if (local <= 0 || local >= 1) continue;
    const x = sx + (effectHash(effect.seed, i) - 0.5) * 22;
    const y = sy + (effectHash(i, effect.seed) - 0.5) * 14 - local * 6;
    drawStar(x, y, 2 + Math.sin(local * Math.PI) * 3.2, Math.sin(local * Math.PI) * 0.95);
  }
}

const EFFECT_PAINT = { dust: drawDust, fell: drawFell, puff: drawPuff, sparkle: drawSparkle };

function drawTransientEffects(now, view) {
  let kept = 0;
  for (const effect of effects.list) {
    const t = (now - effect.born) / effect.life;
    if (t >= 1) continue;
    effects.list[kept++] = effect;
    if (t < 0) continue;
    const [x, y] = iso(effect.at[0], effect.at[1]);
    if (x < view.left - 80 || x > view.right + 80 || y < view.top - 80 || y > view.bottom + 80) continue;
    EFFECT_PAINT[effect.kind](effect, t);
  }
  effects.list.length = kept;
}

// ---- event looks ---------------------------------------------------------------------------

// 0..1 for an event window: eases in over the first `edge` of it and out over the last.
function eventRamp(start, end, tick = colony.tick, edge = 0.12) {
  if (tick < start || tick >= end) return 0;
  const t = (tick - start) / Math.max(1, end - start);
  return Math.min(1, t / edge, (1 - t) / edge);
}

function stormStrength() {
  const storm = colony.stakes?.more?.storm.current;
  return storm && colony.stormOn?.() ? eventRamp(storm.start, storm.end) : 0;
}

// The cold night from dusk to dawn; a night the huts could not warm is harsher.
function frostStrength() {
  const night = colony.stakes?.current;
  if (!night || night.warm === null || night.warm === undefined) return 0;
  return eventRamp(night.start, night.end, colony.tick, 0.15) * (night.warm ? 0.7 : 1);
}

// How far blight has spread in the crop, 0 to 1, from its forecast to the harvest it hits.
function blightShare() {
  const blight = colony.stakes?.more?.blight.current;
  const farm = colony.farm;
  if (!blight || !farm || farm.crop === "harvested" || farm.readyTick === null || farm.readyTick === undefined) return 0;
  const day = colony.dayTicks() * 60;
  const left = Math.max(0, farm.readyTick - colony.tick);
  return Math.max(0.25, Math.min(1, 1 - left / (day * 0.5)));
}
// Whether one plant shows the blight: a fixed share of the plants, more as it spreads.
function plantBlighted(share, site, row, column) {
  return share > 0 && effectHash(site.tile[0] * 7 + row, site.tile[1] * 7 + column, 17) < share * 0.75;
}
const BLIGHT_COLORS = [["#9b8a52", "#76683e", "#56492c"], ["#7a6a44", "#5a4d32", "#423823"]];

function drawStormHaze(strength, view, now) {
  const { left, top, right, bottom } = view;
  pen.fillStyle = rgba(EFFECT_COLORS.haze, 0.36 * strength);
  pen.fillRect(left, top, right - left, bottom - top);
  // Slow banks of thicker dust rolling west.
  const width = right - left;
  const height = bottom - top;
  for (let i = 0; i < 7; i++) {
    const phase = effectsStill() ? effectHash(i, 13) : (now * (0.03 + effectHash(i, 15) * 0.03) + effectHash(i, 17)) % 1;
    const x = right + width * 0.3 - phase * width * 1.6;
    const y = top + (0.1 + effectHash(i, 19) * 0.8) * height;
    const r = (0.18 + effectHash(i, 21) * 0.16) * width;
    const bank = pen.createRadialGradient ? pen.createRadialGradient(x, y, 0, x, y, r) : null;
    if (bank) {
      bank.addColorStop(0, rgba(EFFECT_COLORS.haze, 0.26 * strength));
      bank.addColorStop(1, rgba(EFFECT_COLORS.haze, 0));
      pen.fillStyle = bank;
    } else pen.fillStyle = rgba(EFFECT_COLORS.haze, 0.1 * strength);
    pen.beginPath();
    pen.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
    pen.fill();
  }
  // Streaks of blown sand, westward and a little down, wrapping across the view.
  pen.strokeStyle = rgba(EFFECT_COLORS.streak, 0.55 * strength);
  pen.lineWidth = 1.5 / Math.max(0.3, camera.zoom);
  pen.beginPath();
  for (let i = 0; i < 70; i++) {
    const speed = 0.18 + effectHash(i, 3) * 0.22;
    const phase = effectsStill() ? effectHash(i, 9) : (now * speed + effectHash(i, 5)) % 1;
    const x = right - phase * (width + 120) + 60;
    const y = top + effectHash(i, 7) * height + phase * 40;
    const length = (18 + effectHash(i, 11) * 34) / Math.max(0.4, camera.zoom);
    pen.moveTo(x, y);
    pen.lineTo(x + length, y - length * 0.18);
  }
  pen.stroke();
}

function drawFrost(strength, view) {
  pen.fillStyle = rgba(EFFECT_COLORS.frostWash, 0.24 * strength);
  pen.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  if (farView()) return;
  // Glints on a fixed share of land tiles in view, all in one path.
  const corners = [[view.left, view.top], [view.right, view.top], [view.left, view.bottom], [view.right, view.bottom]].map(([sx, sy]) => {
    const a = (sx - 500) / 31;
    const b = (sy - 145) / 16;
    return [(a + b) / 2, (b - a) / 2];
  });
  const xs = corners.map(c => c[0]);
  const ys = corners.map(c => c[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(colony.map.width - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(colony.map.height - 1, Math.ceil(Math.max(...ys)));
  pen.fillStyle = `rgba(238, 247, 255, ${(0.9 * strength).toFixed(3)})`;
  pen.beginPath();
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if (effectHash(x, y, 5) > 0.55 || colony.map.water(x, y)) continue;
      for (let i = 0; i < 3; i++) {
        const [sx, sy] = iso(x + 0.1 + effectHash(x, y, i + 1) * 0.8, y + 0.1 + effectHash(y, x, i + 3) * 0.8);
        const size = 1.2 + effectHash(x + i, y, 9) * 1.2;
        pen.rect(sx - size, sy - 0.4, size * 2, 0.8);
        pen.rect(sx - 0.4, sy - size, 0.8, size * 2);
      }
    }
  }
  pen.fill();
}

function drawPitFire(now) {
  const pit = colony.industry?.charcoal;
  if (!pit || !colony.pitOnFire?.()) return;
  const box = structureFrame(pit, 2, 2).box;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.d / 2;
  const [bx, by] = iso(cx, cy, 22);
  // Smoke: dark puffs rising and drifting west, behind the flames.
  for (let i = 0; i < 5; i++) {
    const phase = effectsStill() ? i / 5 : (now / 2.6 + i / 5) % 1;
    pen.fillStyle = rgba(EFFECT_COLORS.smoke, 0.6 * (1 - phase) * Math.min(1, phase * 5 + 0.3));
    pen.beginPath();
    pen.ellipse(bx - phase * 22 + Math.sin(i * 2.1) * 3, by - 18 - phase * 58, 6 + phase * 13, 4 + phase * 8, 0, 0, Math.PI * 2);
    pen.fill();
  }
  // Flames: tongues across the mound, each flickering on its own beat.
  const tongues = [[-16, 0.8], [-8, 1.15], [0, 1.4], [8, 1.05], [15, 0.75]];
  for (const [layer, color, scale] of [[0, EFFECT_COLORS.flameOuter, 1], [1, EFFECT_COLORS.flame, 0.7], [2, EFFECT_COLORS.flameCore, 0.42]]) {
    pen.fillStyle = color;
    pen.beginPath();
    tongues.forEach(([dx, tall], i) => {
      const flick = typeof animPhase === "function" ? animPhase("pit-fire", 0.42 + i * 0.07, i * 0.29 + layer * 0.13) : 0.5;
      const h = (12 + 10 * tall + Math.sin(flick * Math.PI * 2) * 5) * scale;
      const w = (6 + tall * 2) * scale;
      const lean = Math.sin(flick * Math.PI * 2 + i) * 2.5;
      const x = bx + dx * (1 - layer * 0.08);
      const y = by + 4 + Math.abs(dx) * 0.25;
      pen.moveTo(x - w, y);
      pen.quadraticCurveTo(x - w * 0.8, y - h * 0.55, x + lean, y - h);
      pen.quadraticCurveTo(x + w * 0.8, y - h * 0.55, x + w, y);
      pen.closePath();
    });
    pen.fill();
  }
  // Embers flying up.
  pen.fillStyle = EFFECT_COLORS.ember;
  for (let i = 0; i < 7; i++) {
    const phase = effectsStill() ? i / 7 : (now / (1.1 + effectHash(i, 1) * 0.8) + effectHash(i, 2)) % 1;
    const x = bx + (effectHash(i, 4) - 0.5) * 30 + Math.sin(phase * 6 + i) * 4;
    const y = by - 8 - phase * 46;
    pen.globalAlpha = 1 - phase;
    pen.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
  }
  pen.globalAlpha = 1;
}

// The pit fire lights the night like any lamp (nightLights adds it).
function effectLights() {
  const pit = colony.industry?.charcoal;
  if (!pit || !colony.pitOnFire?.()) return [];
  const box = structureFrame(pit, 2, 2).box;
  return [{ at: iso(box.x + box.w / 2, box.y + box.d / 2, 26), radius: 125, warmth: 1 }];
}

// What is visible, in camera (iso) units.
function effectView() {
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  return { left, top, right, bottom };
}

// The one entry point: render() calls it inside the camera transform, after the objects.
function drawMapEffects() {
  if (!colony?.frontier) return;
  readEffectEvents();
  readFootfalls();
  const now = effectNow();
  const view = effectView();
  pen.save();
  drawPitFire(now);
  drawTransientEffects(now, view);
  const frost = frostStrength();
  if (frost) drawFrost(frost, view);
  const storm = stormStrength();
  if (storm) drawStormHaze(storm, view, now);
  // Look 2 B5: flocks over wide water by day (life-art.js).
  if (typeof drawBirds === "function") drawBirds(view);
  pen.restore();
}

// Every light source of the night, in map units (moved here from world.js with Look 2 C1). Both
// renderers read it through nightLightsOnScreen() in world.js.
function nightLights() {
  const lights = [{ at: iso(colony.map.camp[0] + 0.5, colony.map.camp[1] + 0.5, 8), radius: 95, warmth: 0.55 }];
  // The campfire only burns while crew sit round it (frontier-art.js).
  if (colony.frontier && campfireLit()) {
    const [fx, fy] = campfireTile();
    lights.push({ at: iso(fx + 0.5, fy + 0.5, 8), radius: 70, warmth: 0.6 });
  }
  const generator = colony.power?.generator;
  if (generator?.status === "commissioned" && colony.power.reading?.connection === "burning") {
    const box = structureFrame(generator, 2, 2).box;
    lights.push({ at: iso(box.x + box.w / 2, box.y + box.d / 2, 12), radius: 120, warmth: 0.6 });
  }
  // Pole lamps on the live network glow a little after dark.
  for (const pole of colony.power ? colony.livePoles() : []) {
    lights.push({ at: iso(pole.tile[0] + 0.5, pole.tile[1] + 0.5, 38), radius: 34, warmth: 0.5 });
  }
  // A hut's windows glow, so each one throws a small pool of lamplight.
  for (const shelter of colony.homeSites?.() ?? colony.shelters ?? []) {
    if (shelter.status !== "commissioned") continue;
    const box = structureFrame(shelter, STOCKPILE_SIZE, STOCKPILE_SIZE).box;
    lights.push({ at: iso(box.x + box.w / 2, box.y + box.d / 2, 8), radius: 48, warmth: 0.5 });
  }
  // The trade post's lantern burns at night, and brighter while the caravan camps there.
  const post = colony.market?.post;
  if (post?.status === "commissioned") {
    const box = structureFrame(post, STOCKPILE_SIZE, STOCKPILE_SIZE).box;
    lights.push({ at: iso(box.x + box.w / 2, box.y + box.d / 2, 14), radius: colony.market.caravan?.status === "camped" ? 85 : 52, warmth: 0.5 });
  }
  // The fuel belt glows where charcoal moves while it runs.
  lights.push(...fuelLegLights());
  lights.push(...effectLights()); // a pit fire
  for (const site of Object.values(colony.industry)) {
    // The field lab's lamp burns every night (station-art.js), like a hut's window.
    if (site?.kind === "lab" && site.status === "commissioned") {
      const box = structureFrame(site, 2, 2).box;
      lights.push({ at: iso(box.x + box.w / 2, box.y + box.d / 2, 12), radius: 56, warmth: 0.5 });
      continue;
    }
    if (site?.status !== "commissioned" || !colony.industryOperator(site.kind)?.job.started) continue;
    const box = structureFrame(site, 2, 2).box;
    lights.push({ at: iso(box.x + box.w / 2, box.y + box.d / 2, 10), radius: 80, warmth: 0.45 });
  }
  return lights;
}
