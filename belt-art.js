"use strict";

// Renderer R4 `pixi-belts` / Look 2 B4 (display only, no rules): where belt items are drawn and
// how one looks. Shared by the Canvas belt (drawFuelLegBelt in frontier-art.js) and the Pixi
// renderer, which bakes one item texture and slides pooled sprites to these points.

// Belt items slide. The rules move a whole run of items one slot every
// LEG_BELT_TICKS of belt work; between steps an item that will move on the next step is drawn
// `beltWork / LEG_BELT_TICKS` of the way to its next tile, so it glides instead of hopping. An item
// that is waiting (the slot ahead stays full) sits on its own tile. Under reduced motion items
// sit on their tiles, as before. `drains` says whether the last slot empties on the next step.
function beltItemPoints(leg, drains, from = 0, to = leg.tiles.length) {
  const { belt, tiles } = leg;
  const last = belt.length - 1;
  const progress = reduced ? 0 : Math.max(0, Math.min(1, (leg.beltWork ?? 0) / LEG_BELT_TICKS));
  // Moving runs are found from the front: an item moves if the slot ahead is empty or moves too.
  let ahead = Boolean(drains);
  const moves = [];
  for (let index = last; index >= from; index--) {
    ahead = belt[index] ? ahead : true;
    if (index < to) moves[index - from] = ahead;
  }
  const points = [];
  for (let index = from; index < to; index++) {
    const item = belt[index];
    if (!item) continue;
    const [x, y] = tiles[index];
    const t = moves[index - from] ? progress : 0;
    if (!t) { points.push({ index, item, x, y }); continue; }
    const next = tiles[index + 1] ?? (index > 0 ? [2 * x - tiles[index - 1][0], 2 * y - tiles[index - 1][1]] : [x, y]);
    points.push({ index, item, x: x + (next[0] - x) * t, y: y + (next[1] - y) * t });
  }
  return points;
}

// Does the fuel belt's last slot empty on the next step (the generator takes charcoal)?
function fuelLegDrains() {
  return (colony.power?.generator?.fuel ?? GENERATOR_FUEL) < GENERATOR_FUEL;
}

// One belt item as block faces (near, side, top) at tile position (x, y); the Pixi renderer bakes
// the same shape once and slides it.
const beltItemFaces = (x, y) => blockFaces(x + 0.34, y + 0.36, 0.28, 0.22, 4, 6);

function drawBeltItemFaces(faces) {
  const [top, near, side] = frontierItemColor.Charcoal;
  polygonBatch(faces[0], near);
  polygonBatch(faces[1], side);
  polygonBatch(faces[2], top, "#ffffff16");
}
