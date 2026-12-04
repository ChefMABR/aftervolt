"use strict";

// Operator voice ticket 3, moved out of frontier-art.js: the idle crew's campfire. Display only.
// Loads after life-art.js, before frontier-art.js (which lists and draws the views).

// Campfire (operator voice ticket 3). View only: the simulation never moves a worker here, so
// play and saves are unchanged. A worker with no job who stands still for CAMPFIRE_DELAY ticks
// is drawn walking to a ring slot round a fire near the camp, where it chats or naps. The moment
// it takes a job it is drawn walking back to where its real tile is. Selection, picking and the
// idle labels still read the real worker. The drawn walk follows the crew's own route (tile
// centres from `colony.route`) and seats only on land, so a figure never crosses water or a cliff.
const CAMPFIRE_DELAY = 240;
const CAMPFIRE_SPEED = 0.032;
const campfireState = { colony: null, tile: null, views: new Map(), lastTick: 0 };

function campfireTile() {
  const state = campfireState;
  if (state.colony !== colony) Object.assign(state, { colony, tile: null, views: new Map(), lastTick: colony.tick });
  const usable = campfireUsable;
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

// I1 Process ticket 8: after dark the crew meets at the wash house door (frontier/wash-house.js) instead of the fire.
function eveningAtWashHouse() {
  return typeof nightDepth === "function" && nightDepth() > 0.5 && Boolean(colony.eveningSpot?.());
}

// Where the idle crew gathers now: the campfire, or the wash house door after dark.
function gatherTile() {
  return eveningAtWashHouse() ? colony.eveningSpot() : campfireTile();
}

function campfireUsable(tile) {
  return colony.walkable(tile) && !colony.nodes.some(node => !node.district && node.tile[0] === tile[0] && node.tile[1] === tile[1]);
}

// The eight seats round the fire, less any whose tile is water, cliff or taken; with all eight free
// a worker sits where it always did.
function campfireSlot(index) {
  const [fx, fy] = gatherTile();
  const seats = [];
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + 0.4;
    const seat = [fx + 0.5 + Math.cos(angle) * 0.95, fy + 0.5 + Math.sin(angle) * 0.95];
    if (campfireUsable(seat.map(Math.floor))) seats.push(seat);
  }
  return seats.length ? seats[index % seats.length] : [fx + 0.5, fy + 0.5];
}

// Points from the view's spot to `end` along the crew's route: its own tile's centre, each tile
// centre on the way, then `end`. Null when the crew could not walk there. The first centre is
// skipped when the view already stands on the line to the next one (or on the end tile), so a new
// path partway along a step carries on instead of stepping back.
function campfirePath(view, end) {
  const from = [Math.floor(view.x), Math.floor(view.y)];
  const route = colony.route(from, end.map(Math.floor));
  if (!route) return null;
  const centre = [from[0] + 0.5, from[1] + 0.5];
  const next = route[0];
  const onLine = !next || (next[0] !== from[0] ? Math.abs(view.y - centre[1]) < 1e-6 : Math.abs(view.x - centre[0]) < 1e-6);
  return [...(onLine ? [] : [centre]), ...route.map(([x, y]) => [x + 0.5, y + 0.5]), end];
}

// Moves the view up to `step` along its path; the last segment walked sets the facing.
function campfireWalk(view, step) {
  while (view.path.length && step > 0) {
    const [px, py] = view.path[0];
    const gap = Math.hypot(px - view.x, py - view.y);
    if (gap > 0.001) [view.dx, view.dy] = [px - view.x, py - view.y];
    const run = gap > 0.001 ? Math.min(1, step / gap) : 1;
    view.x += (px - view.x) * run;
    view.y += (py - view.y) * run;
    step -= gap;
    if (run >= 1) view.path.shift();
  }
}

// Drawn copy of a worker: same fields, but standing where the campfire (or the wash house after dark) puts it. A worker the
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
  let settling = idle && colony.tick - view.idleSince >= CAMPFIRE_DELAY;
  let target = settling ? campfireSlot(index) : [worker.x, worker.y];
  // A straight line used to carry the figure over water and cliffs; it walks the route instead,
  // and a worker the fire cannot be walked to stays where it is.
  // Walking home, the goal is the worker's tile; its exact spot (which moves every tick) only
  // replaces the path's last point, so the route is not rebuilt each tick.
  const goal = (settling ? "fire" : "home") + target.map(Math.floor).join();
  if (view.goal !== goal) {
    view.goal = goal;
    view.path = campfirePath(view, target);
    if (!view.path && settling) {
      settling = false;
      target = [worker.x, worker.y];
      view.goal = "home" + target.map(Math.floor).join();
      view.path = campfirePath(view, target);
    }
    view.path ??= [target];
  } else if (view.path.length) view.path[view.path.length - 1] = target;
  else view.path = [target];
  const dt = Math.min(colony.tick - view.tick, 600);
  view.tick = colony.tick;
  if (dt > 0) campfireWalk(view, dt * CAMPFIRE_SPEED * (settling ? 1 : 2.2));
  const [tx, ty] = target;
  view.moving = Math.hypot(tx - view.x, ty - view.y) > 0.02;
  view.settled = settling && !view.moving;
  state.views.set(worker, view);
  if (!idle && !view.moving) { state.views.delete(worker); return worker; }
  if (!settling && !view.moving) return worker;
  const drawn = Object.create(worker);
  drawn.source = worker;
  drawn.x = view.x;
  drawn.y = view.y;
  const [fx, fy] = gatherTile();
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
  return colony.frontier && Boolean(campfireTile()) && !eveningAtWashHouse() && campfireCrowd().length > 0;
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
