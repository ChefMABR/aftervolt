"use strict";

// Children (M5.8 Households ticket 6 `children`). Display only: it reads the colony and draws into `pen`; the rules
// never see it. A child still at home (frontier/families.js `homeChildren`) plays by their home's door: they stand,
// hop, trot a step out to a free tile beside the door, sit there a while and trot back, on a loop from the animation
// clock (anim-clock.js), so it holds still under reduced motion. When a parent is home on a care job, the child stands
// by them at the door. Children are drawn smaller than workers: a tunic in the child's own colour (the colour of their
// name in FRONTIER_CHILDREN), a big head with hair and no cap, no pack and no tools.
//
// `childFigures()` gives worker-shaped figures ({ child: true, x, y, tile, nextTile, facing, ... }) that
// frontier-art.js `frontierDrawWorkers` adds to the worker list, so both renderers sort and draw them with the crew:
// `drawWorker` hands a child figure to `drawChild`, and the WebGL map bakes each child pose once like a worker pose.
const CHILD_PLAY_SECONDS = 18;
const CHILD_FRAMES = 4;
const CHILD_FPS = { hop: 4, stand: 1, sit: 1, walk: 0 };
const CHILD_HAIR = [["#7a5236", "#5f3f29", "#47301f"], ["#d6a85a", "#b98c44", "#94702f"], ["#3d2b22", "#2e2019", "#211712"]];
// The loop: [phase it starts, action, where] where 0 is the door and 1 the play spot.
const CHILD_LOOP = [[0, "stand", 0], [0.12, "hop", 0], [0.3, "walk", 0], [0.4, "sit", 1], [0.72, "walk", 1], [0.82, "hop", 0]];

const childSpotCache = new Map();

// The free tile beside a home's door where its children play, or the door itself.
function childSpot(door) {
  const key = `${door[0]},${door[1]}|${colony.navigationRevision ?? 0}`;
  if (childSpotCache.has(key)) return childSpotCache.get(key);
  const blocked = typeof colony.blockedTiles === "function" ? colony.blockedTiles() : new Set();
  let spot = door;
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const tile = [door[0] + dx, door[1] + dy];
    if (typeof colony.walkable === "function" && colony.walkable(tile, undefined, blocked)
      && !colony.nodes?.some(node => node.tile[0] === tile[0] && node.tile[1] === tile[1])) {
      spot = tile;
      break;
    }
  }
  if (childSpotCache.size > 64) childSpotCache.clear();
  childSpotCache.set(key, spot);
  return spot;
}

function childFigures() {
  if (!colony.frontier || typeof colony.homeChildren !== "function" || !colony.householdsOn()) return [];
  return colony.homeChildren().map(({ child }) => childFigure(child)).filter(Boolean);
}

function childFigure(child) {
  const door = colony.bedSite(child.slot)?.entrance;
  const entry = FRONTIER_CHILDREN[child.child];
  if (!door || !entry) return null;
  const spot = childSpot(door);
  const toward = [Math.sign(spot[0] - door[0]), Math.sign(spot[1] - door[1])];
  // At the door the child stands a little to the side of it, toward the play spot, so a parent at the door stays clear.
  const at = where => where ? [spot[0] + 0.5, spot[1] + 0.5] : [door[0] + 0.5 + toward[0] * 0.32, door[1] + 0.5 + toward[1] * 0.32];
  const figure = { child: true, number: child.child, name: entry[0], color: entry[1], tile: [...door], nextTile: null, facing: "south" };
  const carer = colony.workers.find(worker => worker.job?.stage === "care" && worker.job.child === child.child && !worker.nextTile
    && worker.tile[0] === door[0] && worker.tile[1] === door[1]);
  if (carer) {
    [figure.x, figure.y] = at(0);
    figure.facing = workerDirection(-toward[0], -toward[1]);
    figure.action = "stand";
    return figure;
  }
  const phase = animPhase(`child-${child.child}`, CHILD_PLAY_SECONDS, child.child * 0.37 % 1);
  const step = CHILD_LOOP.findLastIndex(([start]) => phase >= start);
  const [start, action, where] = CHILD_LOOP[step];
  const end = CHILD_LOOP[step + 1]?.[0] ?? 1;
  figure.action = action;
  if (action === "walk") {
    const from = at(where), to = at(1 - where), run = (phase - start) / (end - start);
    figure.x = from[0] + (to[0] - from[0]) * run;
    figure.y = from[1] + (to[1] - from[1]) * run;
    figure.tile = where ? [...spot] : [...door];
    figure.nextTile = where ? [...door] : [...spot];
    if (figure.tile[0] === figure.nextTile[0] && figure.tile[1] === figure.nextTile[1]) figure.nextTile = null;
  } else {
    [figure.x, figure.y] = at(where);
    figure.facing = where ? workerDirection(-toward[0], -toward[1]) : "south";
  }
  return figure;
}

// What a child figure is doing this frame, in the shape `workerAction` gives: { action, frame, stride, cargo }.
function childAction(figure) {
  const action = figure.action === "walk" && !figure.nextTile ? "stand" : figure.action ?? "stand";
  const fps = CHILD_FPS[action];
  const frame = fps ? animFrame(`child-${action}`, fps, CHILD_FRAMES, figure.number * 0.29 % 1) : 0;
  const stride = action === "walk" && !reduced ? Math.sin(colony.time * 22) * 0.08 : 0;
  return { action, frame, stride, cargo: null };
}

// A child at its feet (x, y): about two thirds of a worker's height.
function drawChild(figure, active, pose = childAction(figure)) {
  const { x, y } = figure;
  const { facing, dx, dy, facesViewer } = workerPose(figure);
  const [sx, sy] = iso(x, y);
  const hop = pose.action === "hop" ? [0, 2.5, 4, 2.5][pose.frame] ?? 0 : 0;
  const seated = pose.action === "sit";
  const stride = (pose.stride ?? 0) * 0.8;
  pen.beginPath();
  pen.ellipse(sx, sy + 1.5, (active ? 10 : 7) - hop * 0.4, (active ? 5 : 3.5) - hop * 0.2, 0, 0, Math.PI * 2);
  pen.fillStyle = LOOK.workerShadow;
  pen.fill();
  const tunic = capFaces(figure.color);
  const hair = CHILD_HAIR[figure.number % CHILD_HAIR.length];
  const drop = seated ? 3 : 0;
  if (seated) {
    for (const side of [-0.06, 0.06]) {
      const [ax, ay] = [x - dy * side, y + dx * side];
      const [ex, ey] = [ax + dx * 0.2, ay + dy * 0.2];
      block(Math.min(ax, ex) - 0.04, Math.min(ay, ey) - 0.04, Math.abs(ex - ax) + 0.08, Math.abs(ey - ay) + 0.08, 0, 2, LOOK.trousers);
    }
  } else {
    block(x - 0.06 - dy * 0.06 + dx * stride, y - 0.06 + dx * 0.06 + dy * stride, 0.1, 0.1, hop, 4, LOOK.trousers);
    block(x - 0.06 + dy * 0.06 - dx * stride, y - 0.06 - dx * 0.06 - dy * stride, 0.1, 0.1, hop, 4, LOOK.trousers);
  }
  const body = 4 + hop - drop;
  block(x - 0.11, y - 0.09, 0.22, 0.18, body, 7, tunic);
  // Arms at the sides, swinging with the stride; up in the air on a hop.
  for (const side of [-0.14, 0.14]) {
    const swing = Math.sign(side) * stride * 14;
    const raise = hop ? 5 : 0;
    block(x - dy * side - 0.035, y + dx * side - 0.04, 0.07, 0.08, body + 1 + raise - swing, 5, LOOK.skin);
  }
  // A big head for the size, with hair on top and at the back.
  const headZ = body + 7;
  block(x - 0.1, y - 0.09, 0.2, 0.18, headZ, 7, LOOK.skin);
  if (facing === "south") {
    frontPanel(x - 0.05, y + 0.09, 0.03, headZ + 3, 1.5, LOOK.ink);
    frontPanel(x + 0.03, y + 0.09, 0.03, headZ + 3, 1.5, LOOK.ink);
  } else if (facing === "east") {
    sidePanel(x + 0.1, y - 0.05, 0.1, headZ + 3, 1.5, LOOK.ink);
  }
  if (!facesViewer) block(x - dx * 0.09 - 0.1, y - dy * 0.09 - 0.09, 0.2, 0.18, headZ + 2, 5, hair);
  block(x - 0.11, y - 0.1, 0.22, 0.2, headZ + 6, 2.5, hair);
}
