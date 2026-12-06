"use strict";

// Workers (look-workers, Look 2 B2 `art-worker-actions`). Display only: it reads the colony and
// draws into `pen`; the rules never see it, so saves and ticks are untouched.
//
// Small timber-and-cloth figures like the concept: a skin-toned head under a cap in the worker's
// own colour (the colour the crew pane and route lines use), a slate tunic, dark trousers, a
// bedroll pack on the back. The footprint, height and hit box are the same in every pose.
//
// `workerAction(worker)` says what the worker is doing this frame; `drawWorker` draws it.
//   walk / stand   stride and arms at the sides
//   haul           carrying a load in both arms (the item from ITEM_ART)
//   chop           axe swing (felling a tree, clearing land)
//   mine           pick swing (ore, stone, scrap)
//   dig            shovel (clay, sand; beating out a pit fire)
//   pick           crouched, gathering by hand (berries, reeds, seeds, surveying, harvest)
//   hammer         hammer strokes (building, the bench, workshop and machines)
//   fish           rod out over the water, the tip bobbing (fishing grounds by the jetty)
//   stir           ladle round the pot (the camp kitchen)
//   hoe            hoe strokes (planting, watering, replanting)
//   eat            hand to mouth for a moment after a meal
//   sit / sleep    seated at the campfire, talking or nodding off
// Each work pose is a loop of WORKER_FRAMES whole frames from the animation clock
// (anim-clock.js), so the Pixi renderer bakes each frame once and then swaps textures. Under
// prefers-reduced-motion the clock returns frame 0, a readable still pose.
LOOK.skin = ["#f0c9a2", "#d9a77c", "#b88660"];
LOOK.tunic = ["#8793ab", "#66738f", "#4c5871"];
LOOK.trousers = ["#5b6476", "#434b5d", "#323949"];
LOOK.workerShadow = "rgba(30, 24, 18, 0.22)";
const TOOL_STEEL = ["#d5dbdb", "#9aa3a5", "#687174"];
const TOOL_HANDLE = "#7d5c3b";

const WORKER_FRAMES = 4;
// Frames a second per pose; walking keeps its own stride from the sim clock.
const WORKER_ACTION_FPS = { chop: 5, mine: 5, dig: 4, hoe: 4, hammer: 7, pick: 4, fish: 2, stir: 3, eat: 3, sit: 1.5, sleep: 1 };
// Job stages where the worker stands at its job tile and works over time (frontier/crew.js `work`).
const WORKER_WORK_STAGES = new Set(["gather", "clear", "replant", "extinguish", "survey", "plant", "water", "harvest",
  "craft", "fabricate", "process", "build", "roof", "lab"]);
const WORKER_GATHER_ACTION = { Wood: "chop", Ore: "mine", Stone: "mine", Scrap: "mine", Clay: "dig", Sand: "dig", Fish: "fish" };
const WORKER_STAGE_ACTION = { clear: "chop", extinguish: "dig", survey: "pick", replant: "hoe", plant: "hoe", water: "hoe", harvest: "pick" };
// A meal is instant in the rules; the eat pose shows for this many sim ticks after one.
const EAT_SHOW_TICKS = 150;

// Hands and tool head per pose frame, relative to the worker: f = tiles toward the facing,
// s = tiles to the side, z = height. `lean` moves the torso forward, `crouch` lowers it.
// `hands[0]` holds the tool; a two-handed tool runs from hands[1] (the butt) out to `head`.
const WORKER_MOTION = {
  chop: [
    { lean: 0, hands: [[-0.02, 0.06, 27], [0, 0.02, 24]], head: [-0.15, 0.06, 37], tool: "axe" },
    { lean: 0.02, hands: [[0.1, 0.05, 25], [0.07, 0.02, 22]], head: [0.22, 0.05, 34], tool: "axe" },
    { lean: 0.06, hands: [[0.24, 0.05, 12], [0.17, 0.02, 14]], head: [0.43, 0.05, 7], tool: "axe" },
    { lean: 0.04, hands: [[0.18, 0.05, 15], [0.12, 0.02, 16]], head: [0.35, 0.05, 18], tool: "axe" },
  ],
  mine: [
    { lean: 0, hands: [[-0.02, 0.06, 27], [0, 0.02, 24]], head: [-0.15, 0.06, 37], tool: "pick" },
    { lean: 0.02, hands: [[0.1, 0.05, 25], [0.07, 0.02, 22]], head: [0.22, 0.05, 34], tool: "pick" },
    { lean: 0.07, hands: [[0.24, 0.05, 11], [0.17, 0.02, 13]], head: [0.42, 0.05, 1], tool: "pick" },
    { lean: 0.04, hands: [[0.18, 0.05, 15], [0.12, 0.02, 16]], head: [0.34, 0.05, 12], tool: "pick" },
  ],
  dig: [
    { lean: 0.04, hands: [[0.12, 0.05, 13], [0.02, 0.03, 20]], head: [0.34, 0.05, 0], tool: "shovel" },
    { lean: 0.06, hands: [[0.15, 0.05, 11], [0.05, 0.03, 18]], head: [0.37, 0.05, -1], tool: "shovel" },
    { lean: 0.02, hands: [[0.1, 0.05, 16], [0, 0.03, 22]], head: [0.3, 0.05, 9], tool: "shovel" },
    { lean: 0, hands: [[0.08, 0.06, 19], [-0.02, 0.03, 24]], head: [0.26, 0.1, 17], tool: "shovel", clod: true },
  ],
  hoe: [
    { lean: 0, hands: [[0.06, 0.05, 20], [0, 0.03, 23]], head: [0.26, 0.05, 29], tool: "hoe" },
    { lean: 0.04, hands: [[0.16, 0.05, 15], [0.08, 0.03, 18]], head: [0.44, 0.05, 3], tool: "hoe" },
    { lean: 0.05, hands: [[0.14, 0.05, 12], [0.06, 0.03, 15]], head: [0.37, 0.05, 1], tool: "hoe" },
    { lean: 0.02, hands: [[0.1, 0.05, 14], [0.03, 0.03, 17]], head: [0.29, 0.05, 3], tool: "hoe" },
  ],
  hammer: [
    { lean: 0.02, hands: [[0.06, 0.13, 26], [0.22, -0.08, 10]], head: [0.03, 0.13, 33], tool: "hammer" },
    { lean: 0.02, hands: [[0.14, 0.13, 21], [0.22, -0.08, 10]], head: [0.23, 0.13, 27], tool: "hammer" },
    { lean: 0.05, hands: [[0.22, 0.13, 12], [0.23, -0.08, 9]], head: [0.33, 0.13, 8], tool: "hammer" },
    { lean: 0.04, hands: [[0.18, 0.13, 16], [0.22, -0.08, 10]], head: [0.28, 0.13, 18], tool: "hammer" },
  ],
  pick: [
    { lean: 0.08, crouch: 6, hands: [[0.28, 0.1, 3], [0.2, -0.1, 9]] },
    { lean: 0.08, crouch: 6, hands: [[0.22, 0.1, 8], [0.27, -0.1, 4]] },
    { lean: 0.1, crouch: 6, hands: [[0.29, 0.08, 2], [0.21, -0.1, 7]] },
    { lean: 0.08, crouch: 6, hands: [[0.2, 0.1, 9], [0.28, -0.1, 3]] },
  ],
  fish: [
    { lean: 0, hands: [[0.14, 0.06, 13], [0.05, 0.03, 11]], head: [0.55, 0.06, 27], tool: "rod" },
    { lean: 0, hands: [[0.14, 0.06, 13], [0.05, 0.03, 11]], head: [0.56, 0.06, 25], tool: "rod" },
    { lean: 0.01, hands: [[0.15, 0.06, 12], [0.06, 0.03, 10]], head: [0.57, 0.06, 22], tool: "rod" },
    { lean: 0, hands: [[0.14, 0.06, 13], [0.05, 0.03, 11]], head: [0.56, 0.06, 25], tool: "rod" },
  ],
  stir: [
    { lean: 0.03, hands: [[0.2, 0.08, 13], [0.18, -0.1, 10]], head: [0.3, 0.06, 3], tool: "ladle" },
    { lean: 0.03, hands: [[0.24, 0.03, 13], [0.18, -0.1, 10]], head: [0.33, 0.01, 3], tool: "ladle" },
    { lean: 0.04, hands: [[0.22, -0.03, 13], [0.18, -0.1, 10]], head: [0.31, -0.04, 3], tool: "ladle" },
    { lean: 0.03, hands: [[0.17, 0.03, 13], [0.18, -0.1, 10]], head: [0.27, 0.01, 3], tool: "ladle" },
  ],
  eat: [
    { lean: 0, hands: [[0.14, 0.08, 12], [0.16, -0.06, 11]], bowl: true },
    { lean: 0, hands: [[0.12, 0.07, 17], [0.16, -0.06, 11]], bowl: true },
    { lean: 0.01, hands: [[0.07, 0.04, 21], [0.16, -0.06, 11]], bowl: true },
    { lean: 0, hands: [[0.12, 0.07, 17], [0.16, -0.06, 11]], bowl: true },
  ],
  haul: [{ lean: 0, hands: [[0.2, 0.13, 11], [0.2, -0.13, 11]] }],
  sit: [
    { seated: true, hands: [[0.2, 0.1, 5], [0.2, -0.1, 5]] },
    { seated: true, hands: [[0.2, 0.1, 5], [0.2, -0.1, 5]] },
    { seated: true, hands: [[0.18, 0.13, 12], [0.2, -0.1, 5]] },
    { seated: true, hands: [[0.2, 0.1, 6], [0.2, -0.1, 5]] },
  ],
  sleep: [
    { seated: true, nod: 1, hands: [[0.17, 0.08, 4], [0.17, -0.08, 4]] },
    { seated: true, nod: 1, breath: 1, hands: [[0.17, 0.08, 4], [0.17, -0.08, 4]] },
    { seated: true, nod: 2, breath: 1, hands: [[0.17, 0.08, 4], [0.17, -0.08, 4]] },
    { seated: true, nod: 1, hands: [[0.17, 0.08, 4], [0.17, -0.08, 4]] },
  ],
};

// Face triple [top, near, side] for a worker's cap from their colour: lit top, mid near, dark side.
function capFaces(color) {
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const tone = k => "#" + rgb.map(v => Math.round(v * k).toString(16).padStart(2, "0")).join("");
  return [tone(1), tone(0.82), tone(0.62)];
}

function workerCargo(worker) {
  return worker.haul?.pickedUp ? worker.haul.item : worker.job?.stage === "deliver" ? worker.job.item : null;
}

// The meal count each worker had when last seen, and the tick it last went up.
const workerMealSeen = new WeakMap();
function workerJustAte(worker) {
  const source = worker.source ?? worker;
  const meals = source.meals ?? 0;
  const seen = workerMealSeen.get(source);
  if (!seen || meals < seen.meals || colony.tick < seen.tick) {
    workerMealSeen.set(source, { meals, tick: -Infinity });
    return false;
  }
  if (meals > seen.meals) Object.assign(seen, { meals, tick: colony.tick });
  return colony.tick - seen.tick < EAT_SHOW_TICKS;
}

// The work pose for a worker standing at its job tile, or null.
function workerJobAction(worker) {
  const job = worker.job;
  if (!job || worker.nextTile || !WORKER_WORK_STAGES.has(job.stage) || typeof colony.jobTile !== "function") return null;
  const at = colony.jobTile(worker);
  if (!at || !worker.tile || at[0] !== worker.tile[0] || at[1] !== worker.tile[1]) return null;
  if (job.stage === "gather") return WORKER_GATHER_ACTION[colony.nodes.find(node => node.id === job.node)?.item] ?? "pick";
  if (job.stage === "process" && job.machine === "kitchen") return "stir";
  return WORKER_STAGE_ACTION[job.stage] ?? "hammer";
}

// What the worker is doing this frame: { action, frame, stride, cargo }.
function workerAction(worker) {
  if (worker.child) return childAction(worker); // households ticket 6: a child figure (child-art.js)
  const cargo = workerCargo(worker);
  const moving = Boolean(worker.nextTile);
  const stride = moving && !reduced ? Math.sin(colony.time * 18) * 0.08 : 0;
  let action = cargo ? "haul" : moving ? "walk" : "stand";
  if (worker.gathered) action = typeof campfireNaps === "function" && campfireNaps(worker) ? "sleep" : "sit";
  else if (workerJustAte(worker)) action = "eat";
  else action = workerJobAction(worker) ?? action;
  const fps = WORKER_ACTION_FPS[action];
  const index = Math.max(0, colony.workers?.indexOf(worker.source ?? worker) ?? 0);
  const frame = fps && typeof animFrame === "function" ? animFrame(`worker-${action}`, fps, WORKER_FRAMES, index * 0.37 % 1) : 0;
  const cart = typeof colony.cartOf === "function" && colony.carts?.list.length && colony.cartOf(worker.source ?? worker);
  return { action, frame, stride, cargo, ...(worker.job?.stage === "scout" ? { scout: true } : {}), ...(cart ? { cart: true } : {}) };
}

// Which frame of a sprite strip of `count` frames a pose shows: work poses use their own frame,
// walking and hauling follow the stride (the WebGL worker cache keys on both already).
function workerSpriteIndex(pose, count) {
  if ((pose.action === "walk" || pose.action === "haul") && count > 1) {
    return Math.round(((pose.stride ?? 0) / 0.08 + 1) / 2 * (count - 1));
  }
  return pose.frame ?? 0;
}

// The sheet frame for a worker's body, or null: { key, frame }.
function workerSpriteFrame(action, facing) {
  if (typeof spriteSheets !== "object") return null;
  for (const key of [`worker:${action}:${facing}`, `worker:${action}`]) {
    const frame = spriteSheets.frame(key);
    if (frame) return { key, frame };
  }
  return null;
}

// Where that frame lands around the worker's feet (screen units), so the WebGL bake box holds it.
function workerSpriteBounds(action, facing) {
  const found = workerSpriteFrame(action, facing);
  if (!found) return null;
  const { sw, sh, scale, anchor } = found.frame;
  const w = sw * scale, h = sh * scale;
  return { left: -w * anchor[0], top: -h * anchor[1], right: w * (1 - anchor[0]), bottom: h * (1 - anchor[1]) };
}

function drawWorkerSprite(action, facing, pose, sx, sy) {
  const found = workerSpriteFrame(action, facing);
  return Boolean(found) && drawSpriteAt(pen, found.key, sx, sy, workerSpriteIndex(pose, found.frame.count));
}

// A tool's head at screen point `head`, its handle running from `grip` (both screen points).
function drawToolHead(kind, grip, head) {
  const len = Math.hypot(head[0] - grip[0], head[1] - grip[1]) || 1;
  const u = [(head[0] - grip[0]) / len, (head[1] - grip[1]) / len];
  const n = [-u[1], u[0]];
  const at = (a, b) => [head[0] + u[0] * a + n[0] * b, head[1] + u[1] * a + n[1] * b];
  if (kind === "axe") {
    polygon([at(-4, 0), at(1, 0), at(2, 5), at(-5, 5)], TOOL_STEEL[1], "#4a4f50");
    line([at(2, 5), at(-5, 5)], TOOL_STEEL[0], 1.2);
  } else if (kind === "pick") {
    pen.beginPath();
    const [a, b, c] = [at(-2, -6), at(1, 0), at(-2, 6)];
    pen.moveTo(...a);
    pen.quadraticCurveTo(...b, ...c);
    pen.strokeStyle = TOOL_STEEL[2];
    pen.lineWidth = 2.2;
    pen.stroke();
    pen.lineWidth = 1;
  } else if (kind === "shovel") {
    polygon([at(-1, -2.5), at(-1, 2.5), at(5, 2), at(7, 0), at(5, -2)], TOOL_STEEL[1], "#4a4f50");
  } else if (kind === "hoe") {
    line([at(0, 0), at(2, 4.5)], TOOL_STEEL[2], 2.4);
  } else if (kind === "rod") {
    // The line hangs from the tip to the water.
    line([head, [head[0] + u[0] * 2, head[1] + 24]], "#e9eef0b0", 0.8);
    pen.beginPath();
    pen.ellipse(head[0] + u[0] * 2, head[1] + 24, 1.4, 1.1, 0, 0, Math.PI * 2);
    pen.fillStyle = "#e0574f";
    pen.fill();
  } else if (kind === "ladle") {
    pen.beginPath();
    pen.ellipse(head[0], head[1], 2.2, 1.3, 0, 0, Math.PI * 2);
    pen.fillStyle = TOOL_STEEL[1];
    pen.fill();
  } else if (kind === "hammer") {
    polygon([at(-1.5, -3.5), at(1.5, -3.5), at(1.5, 3.5), at(-1.5, 3.5)], TOOL_STEEL[2], "#2f3436");
  }
}

// `pose` freezes what is drawn (the Pixi renderer bakes one texture per pose frame); without it
// the worker's own action this frame is drawn.
// I2 Freight ticket 3: a handcart pushed ahead of the worker: plank bed with dark iron corners, two spoked wheels
// across the way it rolls, the load heaped in it.
const CART_WOOD = ["#c48a4c", "#8e5a2c", "#5f3a1c"];
function drawHandcart(cx, cy, dx, dy, cargo) {
  const across = [dy, dx];
  for (const side of [-1, 1]) {
    const [wx, wy] = iso(cx + across[0] * side * 0.24, cy + across[1] * side * 0.24, 4);
    pen.beginPath();
    pen.ellipse(wx, wy, dx ? 3 : 5, dx ? 5 : 3, 0, 0, Math.PI * 2);
    pen.fillStyle = "#2b2219";
    pen.fill();
    pen.strokeStyle = "#9a7a52";
    pen.stroke();
  }
  block(cx - 0.2, cy - 0.2, 0.4, 0.4, 5, 6, CART_WOOD);
  floor(cx - 0.2, cy - 0.2, 0.06, 0.06, 11, "#3a3530");
  floor(cx + 0.14, cy + 0.14, 0.06, 0.06, 11, "#3a3530");
  line([iso(cx - dx * 0.2, cy - dy * 0.2, 11), iso(cx - dx * 0.42, cy - dy * 0.42, 14)], "#6e4a2a", 2);
  if (cargo) block(cx - 0.13, cy - 0.13, 0.26, 0.26, 11, 4, cargoColors[cargo] || frontierItemColor[cargo] || CART_WOOD);
}

function drawWorker(worker, active, pose = workerAction(worker)) {
  if (worker.child) return drawChild(worker, active, pose);
  const { x, y } = worker;
  const { facing, dx, dy, facesViewer } = workerPose(worker);
  const [sx, sy] = iso(x, y);
  const action = pose.action ?? "stand";
  const motion = WORKER_MOTION[action]?.[pose.frame ?? 0] ?? WORKER_MOTION[action]?.[0] ?? null;
  const seated = Boolean(motion?.seated);
  const stride = seated ? 0 : pose.stride ?? 0;
  const lift = Math.abs(stride) * 10;
  const drop = seated ? 5 : motion?.crouch ?? 0;
  const lean = motion?.lean ?? 0;
  // Torso origin: leans toward the facing.
  const bx = x + dx * lean;
  const by = y + dy * lean;
  // A point near the worker: f tiles ahead, s to the side, z up.
  const at = (f, s, z) => iso(x + dx * f - dy * s, y + dy * f + dx * s, z);
  pen.beginPath();
  pen.ellipse(sx, sy + 2, active ? 15 : 11, active ? 7 : 5, 0, 0, Math.PI * 2);
  pen.fillStyle = LOOK.workerShadow;
  pen.fill();
  if (active) {
    pen.strokeStyle = worker.color;
    pen.lineWidth = 1.5;
    pen.stroke();
    pen.lineWidth = 1;
  }
  const cargo = pose.cargo !== undefined ? pose.cargo : workerCargo(worker);
  if (pose.cart) drawHandcart(x + dx * 0.5, y + dy * 0.5, dx, dy, cargo);
  // Look 2 D1: a sprite sheet body (`worker:<action>:<facing>`, else `worker:<action>`) replaces the
  // drawn one; the shadow, ring and carried item stay code-drawn.
  if (drawWorkerSprite(action, facing, pose, sx, sy)) {
    if (cargo && !seated && ITEM_ART[cargo]) {
      const [ix, iy] = iso(x + dx * 0.27, y + dy * 0.27, 6);
      drawItemSprite(pen, cargo, ix, iy, 17);
    }
    return;
  }
  const drawCargo = () => {
    if (!cargo || seated) return;
    const cx = x + dx * 0.27;
    const cy = y + dy * 0.27;
    if (ITEM_ART[cargo]) {
      // Look 2 A1: the item itself, held out in front.
      const [ix, iy] = iso(cx, cy, 6 + lift);
      drawItemSprite(pen, cargo, ix, iy, 17);
      return;
    }
    const colors = cargoColors[cargo] || frontierItemColor[cargo] || powerCargoColor;
    block(cx - 0.19, cy - 0.16, 0.38, 0.32, 8 + lift, 11, colors);
    const strap = dx ? [0.29, 0.07] : [0.07, 0.28];
    floor(cx - strap[0] / 2, cy - strap[1] / 2, ...strap, 20 + lift, LOOK.paper);
  };
  // The tool runs from the butt (the lower hand; a hammer's one hand) out to its head. A tool
  // swung back over the shoulder is behind the head, so it is drawn on the body's far side.
  const toolBehind = Boolean(motion?.tool) && motion.head[0] < 0;
  const drawTool = () => {
    if (!motion?.tool) return;
    const [f, s, z] = motion.hands[motion.tool === "hammer" || motion.tool === "ladle" ? 0 : 1];
    const butt = at(f, s, z + lift);
    const tip = at(motion.head[0], motion.head[1], motion.head[2] + lift);
    line([butt, tip], TOOL_HANDLE, 1.8);
    drawToolHead(motion.tool, butt, tip);
    if (motion.clod) block(x + dx * 0.3 - dy * 0.1 - 0.04, y + dy * 0.3 + dx * 0.1 - 0.04, 0.08, 0.08, 22, 3, LOOK.earth);
  };
  const drawToolBehind = () => toolBehind && drawTool();
  // Arms, hands and tool: everything held out in front.
  const drawHeld = () => {
    if (!motion) {
      drawCargo();
      return;
    }
    const hands = motion.hands.map(([f, s, z]) => [f, s, z + lift]);
    const shoulder = s => at(lean, s, 15 + lift - drop);
    // The arm on the far side goes first: a positive side offset is nearer the viewer when (dx - dy) > 0.
    const near = side => (dx - dy) * side > 0;
    const order = [0, 1].sort((a, b) => Number(near(hands[a][1])) - Number(near(hands[b][1])));
    const drawArm = i => {
      const [f, s, z] = hands[i];
      line([shoulder(Math.sign(s) * 0.15 || 0.15), at(f, s, z)], LOOK.tunic[1], 3);
      const [hx, hy] = at(f, s, z);
      pen.beginPath();
      pen.ellipse(hx, hy, 1.9, 1.7, 0, 0, Math.PI * 2);
      pen.fillStyle = LOOK.skin[1];
      pen.fill();
    };
    drawArm(order[0]);
    if (!toolBehind && !near(motion.head?.[1] ?? 0)) drawTool();
    drawCargo();
    if (motion.bowl) {
      const [f, s, z] = hands[1];
      block(x + dx * f - dy * s - 0.06, y + dy * f + dx * s - 0.06, 0.12, 0.12, z - 3, 3, LOOK.plank);
      const [mx, my] = at(...hands[0]);
      pen.beginPath();
      pen.ellipse(mx, my - 1.5, 1.6, 1.4, 0, 0, Math.PI * 2);
      pen.fillStyle = "#c84a5a";
      pen.fill();
    }
    drawArm(order[1]);
    if (!toolBehind && near(motion.head?.[1] ?? 0)) drawTool();
  };
  // M6 Research ticket 9: a scout carries a tall pack and a staff (fog-art.js).
  const drawPack = () => pose.scout ? drawScoutPack(at, lift, drop, dx, dy, bx, by) : block(bx - dx * 0.2 - 0.1, by - dy * 0.2 - 0.1, 0.2, 0.2, 8 + lift - drop, 9, LOOK.plank);
  if (facesViewer) drawToolBehind();
  if (!facesViewer) drawHeld();
  if (facesViewer) drawPack();
  if (seated) {
    // Legs out in front along the ground.
    for (const side of [-0.08, 0.08]) {
      const [ax, ay] = [x - dy * side, y + dx * side];
      const [ex, ey] = [ax + dx * 0.3, ay + dy * 0.3];
      block(Math.min(ax, ex) - 0.06, Math.min(ay, ey) - 0.06, Math.abs(ex - ax) + 0.12, Math.abs(ey - ay) + 0.12, 0, 3, LOOK.trousers);
    }
  } else {
    const legs = 6 - drop;
    block(x - 0.08 - dy * 0.1 + dx * stride, y - 0.08 + dx * 0.1 + dy * stride, 0.14, 0.15, 0, legs, LOOK.trousers);
    block(x - 0.08 + dy * 0.1 - dx * stride, y - 0.08 - dx * 0.1 - dy * stride, 0.14, 0.15, 0, legs, LOOK.trousers);
  }
  const breath = motion?.breath ?? 0;
  block(bx - 0.17, by - 0.14, 0.34, 0.28, 6 + lift - drop, 11 + breath, LOOK.tunic);
  if (!motion) {
    for (const side of [-0.2, 0.2]) {
      block(x - dy * side - 0.05, y + dx * side - 0.06, 0.1, 0.12, 8 + lift - Math.sign(side) * stride * 20, 8, LOOK.skin);
    }
  }
  // Head and cap; a sleeper's head nods forward and down.
  const nod = motion?.nod ?? 0;
  const hx = bx + dx * nod * 0.03;
  const hy = by + dy * nod * 0.03;
  const headZ = 17 + lift - drop + breath - nod;
  block(hx - 0.11, hy - 0.1, 0.22, 0.2, headZ, 7, LOOK.skin);
  if (!nod && facing === "south") {
    frontPanel(hx - 0.07, hy + 0.1, 0.14, headZ + 3, 1.5, LOOK.ink);
  } else if (!nod && facing === "east") {
    sidePanel(hx + 0.11, hy - 0.07, 0.14, headZ + 3, 1.5, LOOK.ink);
  }
  block(hx - 0.13, hy - 0.12, 0.26, 0.24, headZ + 7, 3, capFaces(worker.color));
  if (!facesViewer) drawPack();
  if (!facesViewer) drawToolBehind();
  if (facesViewer) drawHeld();
}
