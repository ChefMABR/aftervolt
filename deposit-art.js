"use strict";

// Look 2 A3 `art-deposits`: each deposit has its own shape and shrinks as it is worked. Display
// only: it reads a node ({ item, tile, remaining, capacity, recovery }) and draws into `pen` with
// the shared iso helpers; the rules never see it. Shapes are original.
//
//   Ore      dark angular rocks with rust veins and glints
//   Stone    rounded grey boulders with pebbles
//   Clay     a dug pit with a cut bank and clay lumps on the rim
//   Sand     a pale patch of ripples with a dune heap
//   Scrap    a rusted heap: plates, a pipe, a wheel
//   Berries  a leafy bush hung with berries
//   Seed     wild grass with seed heads
//   Reeds    a clump of stalks with brown heads in a damp patch
// The amount left (`depositShare`) sets the size and the number of pieces. An empty deposit that
// comes back shows its bare form (bush with no berries, cut reeds, a flat pit); one that is gone
// for good leaves scarred ground and rubble. Trees stay in frontier-art.js (forestry draws them).
// Each piece sits at a fixed spot per tile (`groundUnit`), so the Pixi bake stays the same until
// the node changes. Loads after canvas-art.js; frontier-art.js calls `drawDeposit`.

const DEPOSIT_INK = "#1d1a1748";
const DEPOSIT_GLINT = "#f4fbff";
const DEPOSIT_RUST = ["#c7773e", "#9a5530", "#6e3c22"];
const DEPOSIT_LEAF = ["#7fae62", "#5d8a4c", "#41653a"];
const DEPOSIT_LEAF_BARE = ["#93a676", "#728559", "#55653f"];
const DEPOSIT_SCAR = ["#7a6a55aa", "#5a4c3c"];

// How much is left, 0 to 1.
function depositShare(node) {
  if (!node.remaining) return 0;
  if (!node.capacity) return 1;
  return Math.max(0, Math.min(1, node.remaining / node.capacity));
}

// Pieces drawn for a share: at least one while anything is left, `most` when full.
const depositPieces = (share, most) => share > 0 ? Math.max(1, Math.ceil(share * most)) : 0;

// A fixed 0..1 value per tile and salt, so pieces do not jump between frames.
function depositRoll(node, salt) {
  const seed = (typeof colony !== "undefined" && colony.configuration?.seed) >>> 0;
  return groundUnit(seed, node.tile[0], node.tile[1], salt);
}

// Screen point of a spot inside the tile (u, v from 0 to 1), raised by z.
const depositAt = (node, u, v, z = 0) => iso(node.tile[0] + u, node.tile[1] + v, z);

function depositOval(cx, cy, rx, ry, steps = 14) {
  const points = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    points.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return points;
}

// A four-pointed glint.
function depositGlint(x, y, r) {
  polygon([[x, y - r], [x + r * 0.3, y - r * 0.3], [x + r, y], [x + r * 0.3, y + r * 0.3], [x, y + r], [x - r * 0.3, y + r * 0.3], [x - r, y], [x - r * 0.3, y - r * 0.3]], DEPOSIT_GLINT);
}

// An angular rock: lit front-left face, shaded front-right face, sunlit top, ink silhouette.
function depositRock(x, y, w, h, [top, near, side], lean = 0) {
  const left = [x - w, y], right = [x + w, y], bottom = [x + lean * 0.3, y + w * 0.42];
  const peak = [x + lean, y - h], shoulderL = [x - w * 0.82, y - h * 0.45], shoulderR = [x + w * 0.78, y - h * 0.52];
  const ridge = [x + lean * 0.5 + w * 0.06, y - h * 0.28];
  polygon([left, shoulderL, peak, shoulderR, right, bottom], near, DEPOSIT_INK);
  polygon([bottom, ridge, shoulderR, right], side);
  polygon([shoulderL, peak, shoulderR, ridge], top);
  return { peak, ridge, shoulderL, shoulderR };
}

// A rounded boulder: a dark dome, a lit cap toward the sun, a highlight.
function depositBoulder(x, y, w, h, [top, near, side]) {
  const dome = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (i / 10);
    dome.push([x + Math.cos(a) * w, y - Math.sin(a) * h]);
  }
  for (let i = 1; i < 8; i++) {
    const a = Math.PI * (i / 8);
    dome.push([x - Math.cos(a) * w, y + Math.sin(a) * w * 0.36]);
  }
  polygon(dome, side, DEPOSIT_INK);
  polygon(depositOval(x - w * 0.16, y - h * 0.42, w * 0.74, h * 0.6, 12), near);
  polygon(depositOval(x - w * 0.3, y - h * 0.68, w * 0.34, h * 0.22, 10), top);
}

// Bare, scarred ground where a finite deposit was worked out, with a little rubble.
function depositScar(node, rubble) {
  const [cx, cy] = depositAt(node, 0.5, 0.5);
  polygon(depositOval(cx, cy, 20, 9, 12), DEPOSIT_SCAR[0], DEPOSIT_SCAR[1]);
  for (let i = 0; i < 3; i++) {
    const [px, py] = depositAt(node, 0.3 + depositRoll(node, 0x31 + i) * 0.4, 0.3 + depositRoll(node, 0x41 + i) * 0.4);
    depositRock(px, py, 2.6, 2.4, rubble);
  }
}

function drawOreDeposit(node, share) {
  const colors = frontierItemColor.Ore;
  const spots = [[0.32, 0.36, 1], [0.62, 0.3, 0.8], [0.66, 0.62, 0.9], [0.36, 0.68, 0.7]];
  const count = depositPieces(share, spots.length);
  const grow = 0.55 + share * 0.45;
  for (let i = 0; i < count; i++) {
    const [u, v, size] = spots[i];
    const [x, y] = depositAt(node, u, v);
    const w = 10.5 * size * grow, h = 15 * size * grow;
    const lean = (depositRoll(node, 0x10 + i) - 0.5) * w * 0.8;
    const { peak, ridge, shoulderL, shoulderR } = depositRock(x, y, w, h, colors, lean);
    // A rust vein across the lit face and the top, and a glint on the ridge.
    line([[shoulderL[0] + w * 0.2, shoulderL[1] + h * 0.18], [ridge[0] - w * 0.1, ridge[1] - h * 0.05], [x + lean * 0.3, y + w * 0.2]], DEPOSIT_RUST[0], 1.4);
    line([[peak[0] - w * 0.1, peak[1] + h * 0.2], [shoulderR[0] - w * 0.25, shoulderR[1] + h * 0.05]], DEPOSIT_RUST[1], 1);
    depositGlint((peak[0] + shoulderL[0]) / 2, (peak[1] + shoulderL[1]) / 2 + 1, 1.6 + size);
  }
}

function drawStoneDeposit(node, share) {
  const colors = frontierItemColor.Stone;
  const spots = [[0.4, 0.42, 1], [0.66, 0.36, 0.72], [0.62, 0.66, 0.82], [0.3, 0.7, 0.6]];
  const count = depositPieces(share, spots.length);
  const grow = 0.55 + share * 0.45;
  for (let i = 0; i < count; i++) {
    const [u, v, size] = spots[i];
    const [x, y] = depositAt(node, u, v);
    const w = 10 * size * grow;
    depositBoulder(x, y, w, w * (0.85 + depositRoll(node, 0x20 + i) * 0.3), colors);
    // A crack down the shaded side.
    line([[x + w * 0.35, y - w * 0.7], [x + w * 0.45, y - w * 0.35], [x + w * 0.3, y]], colors[2], 1);
  }
  // Pebbles shaken loose.
  for (let i = 0; i < 3; i++) {
    const [px, py] = depositAt(node, 0.2 + depositRoll(node, 0x51 + i) * 0.6, 0.55 + depositRoll(node, 0x61 + i) * 0.35);
    polygon(depositOval(px, py, 2.2, 1.3, 8), colors[1]);
  }
}

function drawClayDeposit(node, share) {
  const colors = frontierItemColor.Clay;
  const [cx, cy] = depositAt(node, 0.5, 0.52);
  // The pit: a wet dark hollow, deeper-looking the more has been dug.
  polygon(depositOval(cx, cy, 19, 9, 16), "#5e4337", DEPOSIT_INK);
  polygon(depositOval(cx + 1, cy + 1.5, 14, 6, 14), share ? "#4a342c" : "#4f6a6a");
  if (!share) {
    // Left to settle: water stands in the pit.
    polygon(depositOval(cx + 2, cy + 2, 10, 4, 12), "#6f9a9a");
    return;
  }
  // The cut bank behind the pit: layered, as tall as what is left.
  const h = 2 + share * 5;
  const back = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI + Math.PI * (i / 10);
    back.push([cx + Math.cos(a) * 19, cy + Math.sin(a) * 9]);
  }
  // The top sits back from the pit edge, so the bank reads as a sloped cut, not a wall.
  const bankTop = back.map(([x, y]) => [cx + (x - cx) * 1.12, y - h - 2]).reverse();
  polygon([...back, ...bankTop], colors[1], DEPOSIT_INK);
  polygon(back.slice(2, 9).map(([x, y]) => [x, y - h * 0.5]).concat(back.slice(2, 9).reverse().map(([x, y]) => [x, y - h * 0.62])), colors[2]);
  polygon(bankTop.concat(bankTop.slice().reverse().map(([x, y]) => [x - 1, y - 2.5])), colors[0]);
  // Lumps set out on the rim, one per few loads left.
  const lumps = depositPieces(share, 3);
  for (let i = 0; i < lumps; i++) {
    const [x, y] = depositAt(node, 0.72 - i * 0.12, 0.8 - i * 0.04);
    polygon(depositOval(x, y - 2, 4, 2.8, 10), colors[0], DEPOSIT_INK);
    polygon(depositOval(x + 1, y - 1, 2.6, 1.4, 8), colors[1]);
  }
}

function drawSandDeposit(node, share) {
  const colors = frontierItemColor.Sand;
  const [cx, cy] = depositAt(node, 0.5, 0.5);
  polygon(depositOval(cx, cy, 24, 11, 16), colors[0] + "cc");
  // Ripples: curved strokes across the patch.
  for (let i = 0; i < 4; i++) {
    const oy = cy - 6 + i * 4, ox = (depositRoll(node, 0x70 + i) - 0.5) * 6;
    const half = 15 - Math.abs(i - 1.5) * 3;
    line([[cx + ox - half, oy + 1], [cx + ox - half * 0.4, oy - 1], [cx + ox + half * 0.3, oy + 0.6], [cx + ox + half, oy - 0.8]], colors[1], 1);
  }
  if (!share) return;
  // The heap, lower as it is dug.
  const [hx, hy] = depositAt(node, 0.46, 0.46);
  const w = 8 + share * 7, h = 3 + share * 8;
  depositBoulder(hx, hy, w, h, colors);
  line([[hx - w * 0.5, hy - h * 0.55], [hx, hy - h * 0.75], [hx + w * 0.4, hy - h * 0.6]], colors[2] + "aa", 1);
}

function drawScrapDeposit(node, share) {
  const colors = frontierItemColor.Scrap;
  const [cx, cy] = depositAt(node, 0.5, 0.52);
  const grow = 0.55 + share * 0.45;
  const w = 17 * grow, h = 9 * grow;
  // The heap of rust and grit underneath.
  depositBoulder(cx, cy, w, h, [colors[1], colors[2], "#46372f"]);
  const pieces = depositPieces(share, 4);
  // A bent plate leaning on the heap.
  if (pieces >= 1) {
    polygon([[cx - w * 0.75, cy - 1], [cx - w * 0.2, cy - h * 0.95], [cx - w * 0.05, cy - h * 0.6], [cx - w * 0.6, cy + 1]], "#9aa4a2", DEPOSIT_INK);
    line([[cx - w * 0.62, cy - 2], [cx - w * 0.18, cy - h * 0.7]], DEPOSIT_RUST[1], 1.2);
  }
  // A length of pipe across the top.
  if (pieces >= 2) {
    line([[cx - w * 0.2, cy - h * 1.05], [cx + w * 0.55, cy - h * 0.45]], "#3a3634", 3.6);
    line([[cx - w * 0.2, cy - h * 1.05], [cx + w * 0.55, cy - h * 0.45]], DEPOSIT_RUST[0], 2);
  }
  // A cart wheel on its side.
  if (pieces >= 3) {
    polygon(depositOval(cx + w * 0.45, cy + 1, 5, 2.6, 12), "#3a3634");
    polygon(depositOval(cx + w * 0.45, cy + 0.4, 3, 1.4, 10), colors[1]);
  }
  // A rusted panel at the back.
  if (pieces >= 4) polygon([[cx + w * 0.05, cy - h * 0.8], [cx + w * 0.4, cy - h * 1.3], [cx + w * 0.62, cy - h * 0.85], [cx + w * 0.3, cy - h * 0.45]], DEPOSIT_RUST[1], DEPOSIT_INK);
  if (share) depositGlint(cx - w * 0.35, cy - h * 0.72, 2);
}

// A round leafy bush built of overlapping clumps, lit from the upper left.
function depositBush(node, x, y, r, leaf) {
  polygon(depositOval(x, y - r * 0.55, r, r * 0.68, 14), leaf[2], DEPOSIT_INK);
  polygon(depositOval(x - r * 0.3, y - r * 0.72, r * 0.62, r * 0.46, 12), leaf[1]);
  polygon(depositOval(x + r * 0.32, y - r * 0.62, r * 0.5, r * 0.38, 12), leaf[1]);
  polygon(depositOval(x - r * 0.38, y - r * 0.88, r * 0.32, r * 0.22, 10), leaf[0]);
}

function drawBerryDeposit(node, share) {
  const [x, y] = depositAt(node, 0.5, 0.56);
  const r = 13;
  depositBush(node, x, y, r, share ? DEPOSIT_LEAF : DEPOSIT_LEAF_BARE);
  const berries = depositPieces(share, 7);
  const colors = frontierItemColor.Berries;
  for (let i = 0; i < berries; i++) {
    const a = depositRoll(node, 0x80 + i) * Math.PI * 2, d = 0.25 + depositRoll(node, 0x90 + i) * 0.6;
    const bx = x + Math.cos(a) * r * d * 0.9, by = y - r * 0.6 + Math.sin(a) * r * d * 0.5;
    polygon(depositOval(bx, by, 1.9, 1.9, 8), colors[0], colors[2]);
    polygon(depositOval(bx - 0.5, by - 0.6, 0.6, 0.6, 6), "#f6d2d8");
  }
}

function drawSeedDeposit(node, share) {
  const [x, y] = depositAt(node, 0.5, 0.56);
  polygon(depositOval(x, y, 11, 4.5, 12), "#5d7d4a66");
  const stalks = share ? 7 : 5;
  const colors = frontierItemColor.Seed;
  for (let i = 0; i < stalks; i++) {
    const bx = x - 8 + i * (16 / (stalks - 1));
    const tall = share ? 9 + depositRoll(node, 0xa0 + i) * 6 : 3;
    const tip = [bx + (depositRoll(node, 0xb0 + i) - 0.4) * 5, y - tall];
    line([[bx, y + 1], tip], share ? "#8aa35e" : "#a39a6a", 1.1);
    if (share) polygon(depositOval(tip[0], tip[1] - 1.4, 1.3, 2.6, 8), colors[0], colors[2]);
  }
}

function drawReedDeposit(node, share) {
  const [x, y] = depositAt(node, 0.5, 0.55);
  // A damp patch.
  polygon(depositOval(x, y, 17, 7.5, 14), "#4f6a5a88");
  const count = share ? 4 + depositPieces(share, 8) : 7;
  const colors = frontierItemColor.Reeds;
  for (let i = 0; i < count; i++) {
    const bx = x - 12 + depositRoll(node, 0xc0 + i) * 24;
    const by = y - 3 + depositRoll(node, 0xd0 + i) * 6;
    if (!share) {
      // Cut stubs; they grow back.
      line([[bx, by], [bx, by - 3]], colors[1], 1.4);
      continue;
    }
    const tall = 14 + depositRoll(node, 0xe0 + i) * 10;
    const tip = [bx + (depositRoll(node, 0xf0 + i) - 0.5) * 6, by - tall];
    line([[bx, by], tip], i % 2 ? colors[1] : colors[0], 1.3);
    // Every other stalk carries a brown head.
    if (i % 2 === 0) line([[tip[0] + 0.2, tip[1] + 6], [tip[0], tip[1] + 1.5]], "#6a4a2c", 2.6);
  }
}

const DEPOSIT_ART = Object.freeze({
  Ore: drawOreDeposit, Stone: drawStoneDeposit, Clay: drawClayDeposit, Sand: drawSandDeposit, Scrap: drawScrapDeposit,
  Berries: drawBerryDeposit, Seed: drawSeedDeposit, Reeds: drawReedDeposit,
});

// Draw a non-tree deposit at its tile. False when this item has no deposit art (the caller falls back).
function drawDeposit(node) {
  const paint = DEPOSIT_ART[node.item];
  if (!paint) return false;
  const share = depositShare(node);
  // Worked-out rock and scrap leave a scar and rubble (and a small piece if it comes back). Pits, sand, bushes, grass and reeds show their bare form.
  if (!share && (node.item === "Ore" || node.item === "Stone" || node.item === "Scrap")) {
    depositScar(node, node.item === "Ore" ? frontierItemColor.Ore : node.item === "Scrap" ? frontierItemColor.Scrap : frontierItemColor.Stone);
    // One that comes back shows a first small piece on the scar.
    if (node.recovery) paint(node, 0.05);
    return true;
  }
  paint(node, share);
  return true;
}

// How tall a deposit stands, for its shadow.
function depositHeight(node) {
  const share = depositShare(node);
  if (!share) return node.item === "Berries" ? 12 : 3;
  const tall = { Ore: 14, Stone: 11, Clay: 10, Sand: 9, Scrap: 12, Berries: 12, Seed: 10, Reeds: 22 }[node.item] ?? 8;
  return Math.round(tall * (node.item === "Berries" || node.item === "Seed" || node.item === "Reeds" ? 1 : 0.55 + share * 0.45));
}
