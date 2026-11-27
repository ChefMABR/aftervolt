"use strict";

// Map width and height in view units. world.js sets canvas.viewW/viewH and keeps the pixel buffer
// a multiple of them; anything else (a test canvas) falls back to its own size.
const canvasW = () => canvas.viewW || canvas.width;
const canvasH = () => canvas.viewH || canvas.height;

// Named colours the Look tickets share (the table is in docs/context/visuals.md). New art takes
// its colours from here so the mood stays one warm, sunlit set; existing art moves over ticket by ticket.
const LOOK = {
  state: { running: "#5fd38d", idle: "#c9d1d6", waiting: "#f2b84b", blocked: "#ef6a5a" },
  lamp: "#ffe08a", timber: "#a07a52", stone: "#8d877c", grass: "#7fa860", ink: "#3c3832", paper: "#f9f4de",
  shadow: "rgba(30, 24, 18, 0.28)",
  // Sunlit ground (look-ground): one base colour per biome, a lit and a shaded sea, and the sand lip between them.
  ground: { silt: "#93b068", timber: "#6f9a57", brine: "#d2bd84", foundry: "#ab8461", sand: "#d9c48f", marsh: "#6f8a62", cliff: "#8a8478", scrub: "#9ca46f", camp: "#bda676" },
  water: "#3f8591", shallows: "#7fc0b8", sand: "#dcc891",
  // Camp buildings (look-camp-buildings): face triples [top, near, side], light from the upper left.
  // Industry buildings (look-industry-buildings): cobble, brick, steel, copper and packed earth, same face order.
  rock: ["#b4ae9f", "#8d877c", "#6b665c"], brick: ["#c58a6a", "#a06548", "#7c4c36"], metal: ["#a9b4b6", "#788688", "#55646a"],
  copper: ["#d9a468", "#ad6e3c", "#80492a"], earth: ["#9b8564", "#75634a", "#574936"],
  plank: ["#c9a674", "#a07a52", "#7d5c3b"], roof: ["#c8664d", "#9a4a3a", "#763729"], thatch: ["#e0c383", "#b9984f", "#8f7338"],
};

function polygon(points, color, stroke) {
  pen.beginPath();
  points.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y));
  pen.closePath();
  pen.fillStyle = color;
  pen.fill();
  if (stroke) {
    pen.strokeStyle = stroke;
    pen.stroke();
  }
}

// Many shapes of one colour as one path: one fill (and one stroke) instead of one per shape.
// Very long paths rasterize slowly, so shapes go in chunks.
const POLYGON_BATCH = 8;
// A belt carrying thousands of items is drawn this way (M4 performance check).
function polygonBatch(shapes, color, stroke, chunk = POLYGON_BATCH) {
  pen.fillStyle = color;
  if (stroke) pen.strokeStyle = stroke;
  for (let start = 0; start < shapes.length; start += chunk) {
    pen.beginPath();
    for (const points of shapes.slice(start, start + chunk)) {
      points.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y));
      pen.closePath();
    }
    pen.fill();
    if (stroke) pen.stroke();
  }
}

const floorPoints = (x, y, w, d, z) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)];

// The three faces of block(), for polygonBatch: near, side, top.
const blockFaces = (x, y, w, d, z, h) => [
  [iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)],
  [iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)],
  floorPoints(x, y, w, d, z + h),
];

function floor(x, y, w, d, z, color, stroke) {
  polygon([iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)], color, stroke);
}

function block(x, y, w, d, z, h, [top, near, side]) {
  polygon([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], near);
  polygon([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], side);
  floor(x, y, w, d, z + h, top, "#ffffff16");
}

const steel = ["#647075", "#424b50", "#282f38"];
const cargoColors = {
  Ore: ["#ccac92", "#856455", "#493b39"],
  Alloy: ["#d6dde0", "#85949e", "#4e5c6b"],
  Circuits: ["#8fedcd", "#328f7c", "#24504d"],
  Rations: ["#ffe0a0", "#ba854d", "#765235"],
};

function line(points, color, width = 1) {
  pen.beginPath();
  points.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y));
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.stroke();
  pen.lineWidth = 1;
}

// A power cable hangs between two screen points: the sag grows with the span.
function cableSag(a, b) {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + Math.min(18, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.12)];
}

// A point part way along the hanging cable (t from 0 to 1), for the pulse and distance chips.
function cablePoint(a, b, t) {
  const c = cableSag(a, b);
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}

function cable(a, b, color, width = 1) {
  const c = cableSag(a, b);
  pen.beginPath();
  pen.moveTo(a[0], a[1]);
  pen.quadraticCurveTo(c[0], c[1], b[0], b[1]);
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.stroke();
  pen.lineWidth = 1;
}

function frontPanel(x, y, width, base, height, color, edge) {
  polygon([iso(x, y, base), iso(x + width, y, base), iso(x + width, y, base + height),
    iso(x, y, base + height)], color, edge);
}

const powerCargoColor = ["#c4b0db", "#817198", "#534a6b"];
const workerDirection = (dx, dy) => dx > 0 ? "east" : dx < 0 ? "west" : dy < 0 ? "north" : "south";

function frontDepth({ x, y, w, d }) {
  return x + y + w + d;
}

// Compare two structures along a screen column. A footprint's front edge is the far corner
// of the tile it shares with that column, so a small object standing in front of a large
// building's corner must draw after it. Whole-rectangle depth alone puts that object on the
// roof, which is why a camp stake could paint over a workshop.
function structureDepth({ x, y, w, d }, column) {
  const min = x - (y + d);
  const max = x + w - y;
  const ray = Math.min(max, Math.max(min, column));
  return Math.min(2 * (x + w) - ray, 2 * (y + d) + ray);
}

// Along a projected screen column, compare the feet to the actual front edge
// of the footprint. A single depth value for the entire roof hides workers
// who are already in front of its left-hand edge.
function groundDrawOrder(structures, workers) {
  const slots = Array.from({ length: structures.length + 1 }, () => []);
  for (const worker of [...workers].sort((a, b) => a.x + a.y - b.x - b.y)) {
    const depth = worker.x + worker.y;
    const column = worker.x - worker.y;
    const defaultSlot = structures.findIndex(entry => depth < frontDepth(entry.bounds));
    let before = structures.length;
    let after = 0;
    structures.forEach(({ bounds: { x, y, w, d } }, index) => {
      const min = x - (y + d);
      const max = x + w - y;
      if (column < min - 0.33 || column > max + 0.33) return;
      const ray = Math.min(max, Math.max(min, column));
      const edge = Math.min(2 * (x + w) - ray, 2 * (y + d) + ray);
      if (depth < edge) before = Math.min(before, index);
      else after = Math.max(after, index + 1);
    });
    const slot = Math.max(after, Math.min(before, defaultSlot < 0 ? structures.length : defaultSlot));
    slots[slot].push({ worker });
  }
  return structures.flatMap((structure, index) => [...slots[index], { structure }]).concat(slots.at(-1));
}

const workerFacingVectors = {
  east: [1, 0], south: [0, 1], west: [-1, 0], north: [0, -1],
};

function workerPose(worker) {
  const facing = worker.nextTile ? workerDirection(worker.nextTile[0] - worker.tile[0], worker.nextTile[1] - worker.tile[1])
    : worker.facing;
  const [dx, dy] = workerFacingVectors[facing];
  return { facing, dx, dy, facesViewer: dx > 0 || dy > 0 };
}

function sidePanel(x, y, width, base, height, color) {
  polygon([iso(x, y, base), iso(x, y + width, base), iso(x, y + width, base + height),
    iso(x, y, base + height)], color);
}
