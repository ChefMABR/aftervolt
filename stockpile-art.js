"use strict";

// Look 2 ticket A2 `art-stockpiles` (display only, no rules). A stockpile yard's goods stand in
// bays, each good stacked the way it would be kept: logs in a pile, stone and ore in heaps, sacks
// in a pyramid, boards, bricks and ingots on a pallet, made goods in crates, and anything else as
// its own icon (item-art.js). Every stack grows with the count, up to the 24 slots a pile holds.
// Art paints the 2D pen in world units through iso(); Pixi bakes it like any other structure.

const STOCK_FULL = typeof STOCKPILE_CAPACITY === "number" ? STOCKPILE_CAPACITY : 24;

// How each item is kept. Items missing here stand as their icon.
const STOCK_STYLE = {
  Wood: "logs",
  Stone: "heap", Ore: "heap", Clay: "heap", Sand: "heap", Scrap: "heap",
  Seed: "sacks", Charcoal: "sacks",
  Boards: "pallet", Bricks: "pallet", Alloy: "pallet",
  Glass: "crates", "Radio parts": "crates", "Tool kits": "crates", "Drive assemblies": "crates",
  "Lamp oil": "crates", Fittings: "crates", Rations: "crates",
};

// Bays in the yard's local units (u along its width, v along its depth): three across, two deep.
// The bay that stands on the drop-off pad is left free so the pad still reads.
const STOCK_BAYS = [0.16, 0.76, 1.36].flatMap(u => [0.16, 1.08].map(v => ({ u, v, uw: 0.48, vd: 0.76 })));

// A small stable hash so heaps keep their shape from frame to frame and in every bake.
function stockHash(...parts) {
  let n = 0x811c9dc5;
  for (const part of parts) for (const ch of String(part)) n = Math.imul(n ^ ch.charCodeAt(0), 0x01000193);
  n ^= n >>> 15;
  n = Math.imul(n, 0x2c1b3c6d);
  n ^= n >>> 12;
  return (n >>> 0) / 4294967296;
}

function stockColors(item) {
  return (typeof frontierItemColor !== "undefined" && frontierItemColor[item]) || ["#cfd2c8", "#8f958e", "#5d625d"];
}

const stockFill = (count, max) => Math.max(1, Math.min(max, Math.ceil(count * max / STOCK_FULL)));

// A closed screen path, filled and optionally stroked.
function stockShape(points, fill, stroke, width = 1) {
  pen.beginPath();
  points.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y));
  pen.closePath();
  pen.fillStyle = fill;
  pen.fill();
  if (stroke) {
    pen.strokeStyle = stroke;
    pen.lineWidth = width;
    pen.stroke();
    pen.lineWidth = 1;
  }
}

// --- Logs: a pyramid of logs lying along x, end grain showing on the near end ------------------
function stockLogs(r, count, c) {
  const logs = stockFill(count, 10);
  const across = 4;
  const radius = r.d / (across * 2); // in tiles along y
  const tall = radius * 30; // the same radius in pixels of height, so the ends look round
  const x0 = r.x + 0.04, x1 = r.x + r.w - 0.04;
  const placed = [];
  for (let layer = 0, left = logs; left > 0 && layer < across; layer++) {
    const inRow = Math.min(left, across - layer);
    for (let i = 0; i < inRow; i++) placed.push({ layer, y: r.y + radius * (1 + layer + i * 2) });
    left -= inRow;
  }
  // Two stakes on the near end keep the pile from rolling.
  for (const y of [r.y + 0.02, r.y + r.d - 0.06]) block(x1 + 0.01, y, 0.04, 0.04, 1, Math.min(4, logs) * tall * 0.5 + 4, LOOK.plank);
  for (const { layer, y } of placed) {
    const z = 1 + tall + layer * tall * 1.72;
    const a = iso(x0, y, z), b = iso(x1, y, z);
    const ux = -31 * radius, uy = 16 * radius; // one radius along y on screen
    // The body: a band between the log's top and bottom lines.
    stockShape([[a[0], a[1] - tall], [b[0], b[1] - tall], [b[0], b[1] + tall], [a[0], a[1] + tall]], c[1]);
    stockShape([[a[0], a[1] - tall], [b[0], b[1] - tall], [b[0], b[1] - tall * 0.35], [a[0], a[1] - tall * 0.35]], c[0]);
    line([[a[0], a[1] + tall * 0.55], [b[0], b[1] + tall * 0.55]], c[2], 1);
    // The near end: an ellipse in the y-z plane with growth rings.
    const ring = scale => Array.from({ length: 14 }, (_, k) => {
      const t = (k / 14) * Math.PI * 2;
      return [b[0] + Math.cos(t) * ux * scale, b[1] + Math.cos(t) * uy * scale - Math.sin(t) * tall * scale];
    });
    stockShape(ring(1), "#d8b283", c[2]);
    stockShape(ring(0.6), "#c49a68");
    stockShape(ring(0.22), "#8a6a44");
  }
}

// --- Heaps: a mound in the item's colours with lumps on it ----------------------------------------
const HEAP_LUMP = {
  Stone: { size: 1, sharp: true },
  Ore: { size: 0.9, sharp: true, glint: "#f4fbff", vein: "#d7954f" },
  Clay: { size: 1.1, sharp: false, sheen: "#ffffff30" },
  Sand: { size: 0, sharp: false },
  Scrap: { size: 1, sharp: true, rust: "#b0643a", metal: "#9aa3a6" },
};
function stockHeap(r, count, c, item) {
  const fill = Math.sqrt(Math.min(count, STOCK_FULL) / STOCK_FULL);
  // A heap spreads a little past its bay; it is low and wide, as loose goods settle.
  const radius = (r.w + r.d) / 4 * (0.55 + 0.45 * fill);
  const [cx, cy] = iso(r.x + r.w / 2, r.y + r.d / 2, 1);
  const a = radius * 43.8, b = radius * 22.6, height = 3 + 11 * fill;
  // The mound: a lower half of the footprint ellipse, then a raised upper half.
  pen.beginPath();
  pen.ellipse(cx, cy, a, b, 0, 0, Math.PI);
  pen.ellipse(cx, cy, a, b * 0.45 + height, 0, Math.PI, Math.PI * 2);
  pen.closePath();
  pen.fillStyle = c[1];
  pen.fill();
  pen.strokeStyle = "#1d1a1740";
  pen.stroke();
  // The sunlit upper left.
  pen.beginPath();
  pen.ellipse(cx - a * 0.2, cy - height * 0.2, a * 0.6, (b * 0.45 + height) * 0.6, 0, Math.PI * 0.95, Math.PI * 2);
  pen.closePath();
  pen.fillStyle = c[0] + "b0";
  pen.fill();
  const look = HEAP_LUMP[item] ?? HEAP_LUMP.Stone;
  if (!look.size) {
    // Sand: wind ripples instead of lumps.
    for (let i = 1; i <= 3; i++) {
      const s = i / 4;
      pen.beginPath();
      pen.ellipse(cx, cy - (b * 0.45 + height) * (1 - s * s) + 1, a * s, b * s, 0, Math.PI * 1.05, Math.PI * 1.95);
      pen.strokeStyle = c[2] + "90";
      pen.stroke();
    }
    return;
  }
  const lumps = 3 + Math.round(count * 0.75);
  const spots = [];
  for (let i = 0; i < lumps; i++) {
    const t = stockHash(item, i, "t") * Math.PI * 2;
    const s = Math.sqrt(stockHash(item, i, "s")) * 0.85;
    spots.push({ x: cx + Math.cos(t) * a * s, y: cy + Math.sin(t) * b * 0.8 * s - (b * 0.45 + height) * 0.8 * (1 - s * s), size: (2.6 + stockHash(item, i, "z") * 2.2) * look.size, i });
  }
  spots.sort((p, q) => p.y - q.y);
  for (const { x, y, size, i } of spots) {
    if (look.sharp) {
      const k = stockHash(item, i, "k") * 0.8;
      const shape = [[x - size, y + size * 0.4], [x - size * (0.7 - k * 0.3), y - size * 0.6], [x + size * 0.2, y - size], [x + size, y - size * 0.3], [x + size * 0.8, y + size * 0.6], [x - size * 0.1, y + size * 0.8]];
      const body = look.rust && i % 3 === 0 ? look.rust : look.metal && i % 2 ? look.metal : c[2];
      stockShape(shape, body, "#1d1a1760");
      stockShape([[x - size * (0.7 - k * 0.3), y - size * 0.6], [x + size * 0.2, y - size], [x + size * 0.6, y - size * 0.45], [x - size * 0.2, y - size * 0.1]], look.metal && i % 2 ? "#c9d0d2" : c[0]);
      if (look.vein && i % 3 === 1) line([[x - size * 0.6, y + size * 0.2], [x + size * 0.4, y - size * 0.1]], look.vein, 1);
      if (look.glint && i % 4 === 0) stockShape([[x, y - size * 1.3], [x + 0.5, y - size * 0.5], [x + size * 0.8, y - size * 0.3], [x + 0.5, y - size * 0.1], [x, y + size * 0.6], [x - 0.5, y - size * 0.1], [x - size * 0.8, y - size * 0.3], [x - 0.5, y - size * 0.5]], look.glint);
    } else {
      pen.beginPath();
      pen.ellipse(x, y, size * 1.2, size * 0.8, 0, 0, Math.PI * 2);
      pen.fillStyle = c[2];
      pen.fill();
      pen.beginPath();
      pen.ellipse(x - size * 0.2, y - size * 0.25, size * 0.8, size * 0.45, 0, 0, Math.PI * 2);
      pen.fillStyle = look.sheen ?? c[0];
      pen.fill();
    }
  }
}

// --- Sacks: a pyramid of tied sacks, 2 by 2 a layer, three layers ---------------------------------
function stockSacks(r, count, c, item) {
  const sacks = stockFill(count, 10);
  const slots = [];
  for (let layer = 0; layer < 3; layer++) {
    const side = 2 - (layer > 0 ? 0.5 : 0) - (layer > 1 ? 0.5 : 0);
    const cells = layer === 0 ? [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]] : layer === 1 ? [[0.5, 0.5], [0.5, 1.5], [0, 1], [1, 1]] : [[0.5, 1]];
    for (const [i, j] of cells) slots.push({ layer, i, j, side });
  }
  const cloth = item === "Charcoal" ? ["#5a5354", "#423c3d", "#2a2627"] : c;
  const tie = item === "Charcoal" ? "#d8d1c0" : "#8a6a44";
  slots.slice(0, sacks)
    .sort((p, q) => p.layer - q.layer || (p.i + p.j) - (q.i + q.j))
    .forEach(({ layer, i, j }) => {
      const [x, y] = iso(r.x + r.w * (0.27 + i * 0.46), r.y + r.d * (0.18 + j * 0.32), 1 + layer * 7);
      const w = 8.5, h = 9;
      stockShape([[x - w, y], [x - w * 0.9, y - h * 0.7], [x - w * 0.4, y - h], [x + w * 0.4, y - h], [x + w * 0.9, y - h * 0.7], [x + w, y], [x + w * 0.6, y + 3], [x - w * 0.6, y + 3]], cloth[1], "#1d1a1770");
      stockShape([[x - w * 0.85, y - h * 0.6], [x - w * 0.4, y - h * 0.95], [x + w * 0.2, y - h * 0.95], [x - w * 0.1, y - h * 0.4]], cloth[0]);
      line([[x + w * 0.35, y - h * 0.85], [x + w * 0.55, y - h - 2.5]], tie, 1.6);
      if (item === "Charcoal") stockShape([[x - 3, y - h], [x - 1, y - h - 3], [x + 2, y - h - 2], [x + 1, y - h + 1]], "#2c282a");
    });
}

// --- Pallets: a low pallet with courses of boards, bricks or ingots ------------------------------
// Units a course and course height in pixels: about six courses when full.
const PALLET_LAYER = { Boards: [4, 2.6], Bricks: [4, 3], Alloy: [3, 3] };
function stockPallet(r, count, c, item) {
  const units = Math.max(1, Math.min(STOCK_FULL, count));
  const [per, h] = PALLET_LAYER[item] ?? [3, 3];
  const x = r.x + 0.04, y = r.y + 0.06, w = r.w - 0.08, d = r.d - 0.12;
  block(x, y, w, d, 1, 1.6, LOOK.plank);
  for (const s of [0.15, 0.5, 0.85]) line([iso(x + w * s, y + d, 1), iso(x + w * s, y + d, 2.6)], "#5a4b3a", 1);
  const layers = Math.ceil(units / per);
  for (let layer = 0; layer < layers; layer++) {
    const here = Math.min(per, units - layer * per);
    const z = 2.6 + layer * h;
    // Ingots cross each course; boards and bricks lie the same way every course.
    const across = item === "Alloy" && layer % 2 === 1;
    for (let k = 0; k < here; k++) {
      const gap = item === "Alloy" ? 0.03 : 0;
      const bx = across ? x + 0.02 + k * (w / per) + gap / 2 : x + 0.02;
      const by = across ? y + 0.02 : y + k * (d / per) + gap / 2;
      const bw = across ? w / per - gap : w - 0.04;
      const bd = across ? d - 0.04 : d / per - gap;
      block(bx, by, bw, bd, z, h, c);
      if (item === "Bricks") {
        // Staggered joints on the near face.
        const off = layer % 2 ? 0.5 : 0;
        for (let j = 1; j < 4; j++) {
          const jx = bx + bw * ((j - off) / 3);
          if (jx > bx && jx < bx + bw) line([iso(jx, by + bd, z), iso(jx, by + bd, z + h)], "#e6d3bf90", 1);
        }
      } else if (item === "Boards" && k === here - 1) {
        line([iso(bx + 0.06, by + bd, z + h * 0.5), iso(bx + bw - 0.06, by + bd, z + h * 0.5)], c[2] + "80", 0.8);
      }
    }
  }
}

// --- Crates: wooden crates two a course, three courses high, the good shown on top --------------------------
function stockCrates(r, count, c, item) {
  const crates = stockFill(count, 6);
  // One column of two crates a course, up to three courses.
  const slots = [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]].slice(0, crates)
    .sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const size = Math.min(r.w, r.d / 2) * 0.88;
  let top;
  for (const [j, layer] of slots) {
    const x = r.x + (r.w - size) / 2;
    const y = r.y + 0.04 + j * (r.d / 2);
    const z = 1 + layer * 10;
    block(x, y, size, size * 0.92, z, 10, LOOK.plank);
    // Slats and a band in the item's colour so a crate tells its contents at a glance.
    line([iso(x, y + size * 0.92, z + 5), iso(x + size, y + size * 0.92, z + 5)], c[1], 2);
    line([iso(x + size, y, z + 5), iso(x + size, y + size * 0.92, z + 5)], c[2], 2);
    line([iso(x + 0.02, y + size * 0.92, z + 1), iso(x + size - 0.02, y + size * 0.92, z + 9)], "#7d5c3b", 1);
    top = { x: x + size / 2, y: y + size * 0.46, z: z + 10 };
  }
  // The top crate is open: its good stands on it.
  if (top) {
    const [sx, sy] = iso(top.x, top.y, top.z);
    drawItemSprite(pen, item, sx, sy + 2, 15);
  }
}

// --- Anything else: the item's own icon, in rows that rise as the count grows -------------------
function stockIcons(r, count, item) {
  const n = stockFill(count, 7);
  const spots = [[0.3, 0.28, 0], [0.72, 0.28, 0], [0.3, 0.72, 0], [0.72, 0.72, 0], [0.5, 0.42, 1], [0.5, 0.74, 1], [0.5, 0.58, 2]];
  for (const [su, sv, layer] of spots.slice(0, n).sort((p, q) => p[2] - q[2] || (p[0] + p[1]) - (q[0] + q[1]))) {
    const [sx, sy] = iso(r.x + r.w * su, r.y + r.d * sv, 1 + layer * 8);
    drawItemSprite(pen, item, sx, sy, 16);
  }
}

const STOCK_DRAW = { logs: stockLogs, heap: stockHeap, sacks: stockSacks, pallet: stockPallet, crates: stockCrates };

// One good in one world rectangle, stacked by its style.
function drawStockGood(r, item, count) {
  const style = STOCK_STYLE[item];
  if (STOCK_DRAW[style]) STOCK_DRAW[style](r, count, stockColors(item), item);
  else stockIcons(r, count, item);
}

// The goods in a yard (stockpile or staging yard). `frame` is the yard's structureFrame; goods
// fill the bays clear of the drop-off pad, back to front. A yard holding more kinds than it has
// bays shows the largest stacks. Corner posts are drawn in the same depth order.
function drawStockpileGoods(frame, goods, posts = []) {
  const pad = frame.pad();
  const free = STOCK_BAYS.filter(bay => {
    const cu = bay.u + bay.uw / 2, cv = bay.v + bay.vd / 2;
    return !(cu > pad.u && cu < pad.u + 0.66 && cv > pad.v - 0.1 && cv < pad.v + 0.76);
  });
  let entries = Object.entries(goods ?? {}).filter(([, count]) => count > 0);
  if (entries.length > free.length) {
    const keep = new Set(entries.slice().sort((a, b) => b[1] - a[1]).slice(0, free.length).map(([item]) => item));
    entries = entries.filter(([item]) => keep.has(item));
  }
  const draws = entries.map(([item, count], index) => {
    const bay = free[index];
    const r = frame.rect(bay.u, bay.v, bay.uw, bay.vd);
    return { depth: r.x + r.y + (r.w + r.d) / 2, paint: () => drawStockGood(r, item, count) };
  });
  for (const [u, v] of posts) {
    const r = frame.rect(u, v, 0.14, 0.14);
    // A post stands at the yard's edge, outside every bay: bias it so a heap spilling past its bay
    // never paints over the post beside it.
    draws.push({ depth: r.x + r.y + 0.64, paint: () => block(r.x, r.y, r.w, r.d, 1, 7, LOOK.plank) });
  }
  draws.sort((a, b) => a.depth - b.depth).forEach(draw => draw.paint());
}
