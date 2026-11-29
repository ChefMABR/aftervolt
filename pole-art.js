"use strict";

// Power poles, moved out of frontier-art.js, and the I1 Process ticket 6 tiers: the camp stake, the line pole (a tarred
// post with glass insulators on insulated wire) and the pylon (a timber lattice on a stone footing that powers nothing
// below it). Display only. Loads before frontier-art.js, which lists the poles and draws the overlays.

// Where each tier's wire hangs (the crossarm), in pixels above the ground.
const POLE_TOPS = Object.freeze({ short: 36, line: 46, pylon: 58 });
const TARRED = ["#5e4a36", "#40321f", "#2c2216"];
const INSULATOR = ["#cfe8df", "#93b8ac", "#6a8c82"];

function poleTop(pole) {
  return POLE_TOPS[pole.tier] ?? POLE_TOPS.short;
}

function poleName(pole) {
  return `${POLE_TIERS[pole.tier].label} ${(colony.power?.poles ?? []).indexOf(pole) + 1}`;
}

// Cables sag between posts and carry a moving pulse while the generator burns (look-power).
// A hovered pole's own cables are drawn again, brighter, by drawPowerOverlay().
function frontierCables() {
  const poles = (colony.power?.poles ?? []).filter(pole => pole.status === "commissioned");
  const live = new Set(colony.livePoles().map(pole => pole.id));
  const top = pole => iso(pole.tile[0] + 0.5, pole.tile[1] + 0.5, poleTop(pole));
  const cables = [];
  for (let i = 0; i < poles.length; i++) {
    for (let j = i + 1; j < poles.length; j++) {
      if (!colony.polesLink(poles[i], poles[j])) continue;
      const tiles = colony.kingDistance(poles[i].tile, poles[j].tile);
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

// The lamp at the top: warm while the pole is on the live network, dark when it is not.
function poleLamp(x, y, z, live) {
  block(x + 0.44, y + 0.44, 0.12, 0.12, z, 4, live ? ["#ffe7a6", "#f2b45a", "#c98a3c"] : ["#4a4440", "#2e2a28", "#221f1d"]);
}

function drawFrontierPole(pole) {
  const [x, y] = pole.tile;
  const live = pole.status === "commissioned" && colony.livePoles().some(other => other.id === pole.id);
  const built = pole.status === "commissioned";
  const ghost = ["#8d877c", "#5c574e", "#3c3832"];
  if (!built) {
    floor(x + 0.3, y + 0.3, 0.4, 0.4, 1, "#00000030");
    block(x + 0.44, y + 0.44, 0.12, 0.12, 0, poleTop(pole), ghost);
    const staged = Object.entries(pole.staged ?? {});
    const step = staged.length > 2 ? 0.25 : 0.4;
    staged.forEach(([item, count], index) => {
      if (count) { const [sx, sy] = iso(x + 0.22 + index * step, y + 0.74, 1); drawItemSprite(pen, item, sx, sy, 17); }
    });
    return;
  }
  if (pole.tier === "line") return drawLinePole(x, y, live);
  if (pole.tier === "pylon") return drawPylon(x, y, live);
  floor(x + 0.3, y + 0.3, 0.4, 0.4, 1, "#00000030");
  block(x + 0.44, y + 0.44, 0.12, 0.12, 0, 36, ["#a07a52", "#6e5034", "#4c3624"]);
  block(x + 0.16, y + 0.42, 0.68, 0.1, 31, 3, ["#a07a52", "#6e5034", "#4c3624"]);
  poleLamp(x, y, 36, live);
}

// A tarred post, taller than a stake, with a stone collar, two crossarms and glass insulators under the wire.
function drawLinePole(x, y, live) {
  floor(x + 0.26, y + 0.26, 0.48, 0.48, 1, "#00000038");
  block(x + 0.36, y + 0.36, 0.28, 0.28, 0, 3, LOOK.rock);
  block(x + 0.43, y + 0.43, 0.14, 0.14, 3, 43, TARRED);
  for (const z of [41, 33]) {
    block(x + 0.1, y + 0.42, 0.8, 0.1, z, 3, TARRED);
    for (const u of [0.14, 0.76]) block(x + u, y + 0.43, 0.08, 0.08, z + 3, 3, INSULATOR);
  }
  poleLamp(x, y, 46, live);
}

// Four timber legs on a stone footing, braced at three heights, with a wide crossarm and insulators at the top.
function drawPylon(x, y, live) {
  floor(x + 0.1, y + 0.1, 0.8, 0.8, 1, "#00000040");
  block(x + 0.14, y + 0.14, 0.72, 0.72, 0, 4, LOOK.rock);
  for (const [u, v] of [[0.2, 0.2], [0.68, 0.2], [0.2, 0.68], [0.68, 0.68]]) block(x + u, y + v, 0.12, 0.12, 4, 50, TARRED);
  for (const z of [16, 32, 48]) {
    block(x + 0.2, y + 0.24, 0.6, 0.04, z, 2, LOOK.plank);
    block(x + 0.24, y + 0.72, 0.52, 0.04, z, 2, LOOK.plank);
    block(x + 0.24, y + 0.2, 0.04, 0.6, z, 2, LOOK.plank);
    block(x + 0.72, y + 0.24, 0.04, 0.52, z, 2, LOOK.plank);
  }
  block(x + 0.02, y + 0.42, 0.96, 0.12, 54, 4, TARRED);
  for (const u of [0.04, 0.46, 0.88]) block(x + u, y + 0.44, 0.08, 0.08, 58, 3, INSULATOR);
  poleLamp(x, y, 58, live);
}

// Why a commissioned pole is dead, in the player's words. Null when it is live or unbuilt.
function poleFault(pole) {
  if (pole.status !== "commissioned") return null;
  const live = colony.livePoles();
  if (live.includes(pole)) return null;
  const name = poleName(pole);
  if (live.length) {
    const nearest = Math.min(...live.map(other => colony.kingDistance(other.tile, pole.tile)));
    return `${name} not connected: nearest live pole is ${nearest} tiles away (reach ${POLE_TIERS[pole.tier].reach})`;
  }
  const generator = colony.power?.generator;
  if (generator?.status !== "commissioned") return `${name} not connected: no generator running yet`;
  if (POLE_TIERS[pole.tier].supply < 0) return `${name} not connected: a pylon links poles only, not the generator`;
  const gap = Math.min(...colony.generatorTiles().map(tile => colony.kingDistance(tile, pole.tile)));
  return `${name} not connected: generator is ${gap} tiles away (its square reaches ${POLE_SUPPLY})`;
}
