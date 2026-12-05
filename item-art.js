"use strict";

// Look 2 ticket A1 `art-item-icons`: one drawn shape per item (display only, no rules).
// Every item is painted in a 32 x 32 box, ground at about y 28, light from the top left, with a
// thin dark ink line so it reads at 14 px (carried), 18 px (a stack on the ground) and 20 to 40 px
// (hover card, Inventory, the resource bar). `drawItemIcon` paints into any 2D context;
// `drawItemSprite` paints on the map with a ground shadow; `itemIconUrl` gives a cached data URL
// for DOM use. Each new item adds a row to ITEM_ART (tests/frontier-item-art.js fails without it).
// Shapes are original; colours come from `frontierItemColor` (frontier-art.js) so the palette stays one.

const ITEM_INK = "#1d1a1799";
const ITEM_BOX = 32;

function itemPath(g, points, close = true) {
  g.beginPath();
  points.forEach(([x, y], index) => index ? g.lineTo(x, y) : g.moveTo(x, y));
  if (close) g.closePath();
}

// A filled polygon with the ink outline.
function itemPoly(g, points, fill, ink = true) {
  itemPath(g, points);
  g.fillStyle = fill;
  g.fill();
  if (ink) {
    g.strokeStyle = ITEM_INK;
    g.lineWidth = 1;
    g.stroke();
  }
}

function itemEllipse(g, cx, cy, rx, ry, fill, ink = true) {
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (ink) {
    g.strokeStyle = ITEM_INK;
    g.lineWidth = 1;
    g.stroke();
  }
}

function itemLine(g, points, color, width = 1) {
  itemPath(g, points, false);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.stroke();
  g.lineCap = "butt";
}

// A four-pointed glint.
function itemGlint(g, x, y, r, color = "#f4fbff") {
  itemPoly(g, [[x, y - r], [x + r * 0.28, y - r * 0.28], [x + r, y], [x + r * 0.28, y + r * 0.28], [x, y + r], [x - r * 0.28, y + r * 0.28], [x - r, y], [x - r * 0.28, y - r * 0.28]], color, false);
}

// A sack: a bulging body, a gathered neck and a tie. `lumps` paints on top of the opening.
function itemSack(g, cloth, shade, tie) {
  itemPoly(g, [[10, 12], [22, 12], [27, 21], [25, 27], [7, 27], [5, 21]], cloth);
  itemPoly(g, [[16, 12], [22, 12], [27, 21], [25, 27], [16, 27]], shade, false);
  itemPoly(g, [[11, 12], [13, 8], [19, 8], [21, 12]], cloth);
  itemLine(g, [[11, 12], [21, 12]], tie, 2.4);
  itemLine(g, [[8, 20], [11, 25]], "#ffffff40", 1.2);
}

function itemBrick(g, x, y, w, h, colors) {
  const [lt, mid, dk] = colors;
  itemPoly(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], mid);
  itemPoly(g, [[x, y], [x + w, y], [x + w - 1.2, y + 2.2], [x + 1.2, y + 2.2]], lt, false);
  itemLine(g, [[x + w, y + 1], [x + w, y + h]], dk, 1.2);
}

function itemCog(g, cx, cy, outer, inner, teeth, fill, hole) {
  const points = [];
  for (let i = 0; i < teeth * 4; i++) {
    const angle = (i / (teeth * 4)) * Math.PI * 2;
    const r = Math.floor((i + 1) / 2) % 2 ? inner : outer;
    points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  itemPoly(g, points, fill);
  itemEllipse(g, cx, cy, inner * 0.42, inner * 0.42, hole);
}

const ITEM_ART = {
  Tools(g) {
    itemLine(g, [[8, 28], [21, 9]], "#6b4d33", 3.4);
    itemLine(g, [[8, 28], [21, 9]], "#a47c55", 1.4);
    itemPoly(g, [[7, 9], [14, 4], [24, 4], [29, 10], [24, 9], [15, 9], [11, 13]], "#b8c0c4");
    itemPoly(g, [[14, 4], [24, 4], [29, 10], [24, 9], [15, 9]], "#dfe5e6", false);
    itemLine(g, [[14, 6], [24, 6]], "#ffffff99", 1);
  },
  Rations(g) {
    itemEllipse(g, 16, 22, 13, 6, "#a96f3f");
    itemEllipse(g, 16, 17, 12.5, 8.5, "#e2a456");
    itemEllipse(g, 13, 14, 8, 4.5, "#f4c982", false);
    for (const x of [9, 15, 21]) itemLine(g, [[x, 10.5], [x + 3, 17.5]], "#a96f3f", 1.6);
    itemLine(g, [[4, 24], [28, 24]], "#e9e0c8", 2.4);
  },
  Wood(g, c) {
    itemPoly(g, [[7, 12], [26, 9], [26, 25], [7, 26]], c[1]);
    itemPoly(g, [[7, 12], [26, 9], [26, 14], [7, 17]], c[0], false);
    itemLine(g, [[10, 19], [24, 18]], c[2], 1);
    itemLine(g, [[12, 23], [23, 22]], c[2], 1);
    itemEllipse(g, 26, 17, 3.6, 8, c[2]);
    itemEllipse(g, 7, 19, 4, 7.5, "#d8b283");
    itemEllipse(g, 7, 19, 2.4, 4.6, "#b78c5c", false);
    itemEllipse(g, 7, 19, 0.9, 1.6, "#7a5a3a", false);
    itemLine(g, [[22, 9.5], [24, 4], [27, 2.5]], c[1], 2);
  },
  Stone(g, c) {
    itemPoly(g, [[4, 24], [3, 16], [9, 8], [19, 5], [27, 11], [29, 22], [21, 28], [10, 28]], c[1]);
    itemPoly(g, [[9, 8], [19, 5], [27, 11], [17, 15], [8, 13]], c[0], false);
    itemPoly(g, [[17, 15], [27, 11], [29, 22], [21, 28], [16, 27]], c[2], false);
    itemLine(g, [[17, 15], [16, 27]], ITEM_INK, 1);
    itemLine(g, [[9, 8], [8, 13], [3, 16]], ITEM_INK, 1);
    itemLine(g, [[10, 19], [13, 22]], "#ffffff40", 1.2);
  },
  Clay(g, c) {
    itemEllipse(g, 16, 22, 13, 6.5, c[2]);
    itemEllipse(g, 15, 18, 12, 8, c[1]);
    itemEllipse(g, 11, 14.5, 6.5, 3.8, c[0], false);
    itemEllipse(g, 20, 19, 3.2, 1.8, c[2], false);
    itemLine(g, [[8, 21], [12, 24]], "#ffffff30", 1.2);
  },
  Ore(g, c) {
    itemPoly(g, [[5, 25], [4, 15], [11, 7], [21, 6], [28, 14], [27, 25], [16, 28]], c[1]);
    itemPoly(g, [[11, 7], [21, 6], [28, 14], [17, 16], [9, 14]], c[0], false);
    itemPoly(g, [[17, 16], [28, 14], [27, 25], [16, 28]], c[2], false);
    itemLine(g, [[7, 22], [14, 17], [19, 21]], "#d7954f", 1.8);
    itemGlint(g, 12, 12, 3.6);
    itemGlint(g, 22, 20, 3);
    itemGlint(g, 8, 20, 2);
  },
  Berries(g) {
    itemPoly(g, [[5, 16], [27, 16], [24, 28], [8, 28]], "#b98a54");
    itemPoly(g, [[16, 16], [27, 16], [24, 28], [16, 28]], "#936a3c", false);
    itemLine(g, [[7, 21], [25, 21]], "#6e4d2a", 1);
    itemLine(g, [[9, 25], [23, 25]], "#6e4d2a", 1);
    for (const x of [11, 16, 21]) itemLine(g, [[x, 17], [x, 28]], "#6e4d2a55", 1);
    for (const [x, y, fill] of [[9, 14, "#b9405e"], [16, 12, "#cf5470"], [23, 14, "#b9405e"], [12, 9.5, "#cf5470"], [20, 9.5, "#b9405e"]]) {
      itemEllipse(g, x, y, 3.8, 3.8, fill);
      itemEllipse(g, x - 1.2, y - 1.2, 1, 1, "#ffd5dc", false);
    }
    itemPoly(g, [[15, 7], [19, 3], [22, 7], [18, 8]], "#5f9448");
  },
  Boards(g, c) {
    for (const [x, y, w] of [[3, 20, 25], [5, 14, 24], [4, 8, 23]]) {
      itemPoly(g, [[x, y], [x + w, y], [x + w, y + 5.2], [x, y + 5.2]], c[1]);
      itemPoly(g, [[x, y], [x + w, y], [x + w - 1.2, y + 2], [x + 1.2, y + 2]], c[0], false);
      itemLine(g, [[x + 3, y + 3.6], [x + w * 0.45, y + 3.6]], c[2], 0.9);
      itemEllipse(g, x + 2, y + 2.6, 0.9, 0.9, "#4c3a2a", false);
    }
    itemLine(g, [[3, 27], [28, 27]], "#00000040", 1.4);
  },
  Seed(g, c) {
    itemSack(g, "#cdb98a", "#a99668", "#7a5a3a");
    for (const [x, y] of [[21, 28], [24, 26.4], [18, 29], [26, 29]]) itemEllipse(g, x, y, 1.6, 1, c[0]);
    itemEllipse(g, 14, 6.6, 1.5, 1, c[0]);
    itemEllipse(g, 17.5, 5.6, 1.5, 1, c[0]);
  },
  Crops(g, c) {
    for (const x of [8, 11.5, 15, 19, 22.5, 26]) {
      itemLine(g, [[16, 27], [x, 12]], "#b49a4c", 1.3);
      itemEllipse(g, x, 8, 1.9, 4.6, c[0]);
      itemLine(g, [[x, 4], [x - 1, 1.5]], "#d8c96b", 1);
    }
    itemPoly(g, [[11, 23], [21, 23], [22, 26], [10, 26]], "#7a5a3a");
    itemLine(g, [[12, 28], [20, 28]], "#00000040", 1.4);
  },
  Charcoal(g) {
    itemSack(g, "#4b4546", "#2f2b2c", "#d8d1c0");
    itemPoly(g, [[9, 9], [12, 4], [17, 6], [16, 11]], "#2c282a");
    itemPoly(g, [[15, 8], [18, 3], [23, 5], [22, 10]], "#37323a");
    itemPoly(g, [[12, 4], [17, 6], [14, 7]], "#6a6465", false);
    itemPoly(g, [[18, 3], [23, 5], [20, 6]], "#6a6465", false);
  },
  Alloy(g, c) {
    const ingot = (x, y, w) => {
      itemPoly(g, [[x + 3, y], [x + w - 3, y], [x + w, y + 6], [x, y + 6]], c[0]);
      itemPoly(g, [[x, y + 6], [x + w, y + 6], [x + w - 1, y + 12], [x + 1, y + 12]], c[1]);
      itemLine(g, [[x + 6, y + 2], [x + w - 8, y + 2]], "#ffffffcc", 1.2);
    };
    ingot(8, 5, 17);
    ingot(3, 17, 26);
  },
  Fittings(g, c) {
    itemLine(g, [[6, 24], [6, 12], [18, 12]], ITEM_INK, 8);
    itemLine(g, [[6, 24], [6, 12], [18, 12]], c[1], 6);
    itemLine(g, [[4.5, 24], [4.5, 12], [18, 10.5]], c[0], 1.6);
    itemPoly(g, [[2, 22], [10, 22], [10, 25], [2, 25]], c[2]);
    itemPoly(g, [[16, 7], [19, 7], [19, 17], [16, 17]], c[2]);
    const hex = [];
    for (let i = 0; i < 6; i++) hex.push([22 + Math.cos(i * Math.PI / 3) * 6, 22 + Math.sin(i * Math.PI / 3) * 5]);
    itemPoly(g, hex, c[0]);
    itemEllipse(g, 22, 22, 2.4, 2, "#2d3330");
    itemLine(g, [[17, 20], [20, 17]], "#ffffffaa", 1.1);
  },
  "Tool kits"(g, c) {
    itemLine(g, [[11, 14], [11, 8], [21, 8], [21, 14]], "#9aa09b", 2.4);
    itemPoly(g, [[4, 14], [28, 14], [28, 27], [4, 27]], c[1]);
    itemPoly(g, [[4, 14], [28, 14], [28, 19], [4, 19]], c[0], false);
    itemLine(g, [[4, 19], [28, 19]], ITEM_INK, 1);
    itemPoly(g, [[13.5, 17], [18.5, 17], [18.5, 22], [13.5, 22]], "#d9d2a8");
    itemLine(g, [[4, 14], [28, 14]], "#ffffff55", 1);
    itemLine(g, [[23, 14], [26, 5]], "#6b4d33", 2.4);
    itemPoly(g, [[22, 4], [30, 4], [30, 7], [22, 7]], "#b8c0c4");
  },
  "Drive assemblies"(g, c) {
    itemLine(g, [[3, 24], [29, 24]], ITEM_INK, 4.4);
    itemLine(g, [[3, 24], [29, 24]], "#8c969c", 2.6);
    itemCog(g, 14, 16, 11.5, 8.6, 8, c[1], "#26332b");
    itemEllipse(g, 12, 13, 5, 3.4, c[0], false);
    itemEllipse(g, 14, 16, 3.4, 3.4, "#26332b");
    itemCog(g, 25, 8, 5.5, 4, 5, c[2], "#26332b");
  },
  Bricks(g, c) {
    itemBrick(g, 4, 21, 11, 6, c);
    itemBrick(g, 16, 21, 11, 6, c);
    itemBrick(g, 9, 14, 11, 6, c);
    itemBrick(g, 20, 14, 8, 6, c);
    itemBrick(g, 4, 14, 4, 6, c);
    itemBrick(g, 12, 7, 11, 6, c);
  },
  Sand(g, c) {
    g.beginPath();
    g.moveTo(2, 27);
    g.quadraticCurveTo(8, 26, 12, 16);
    g.quadraticCurveTo(16, 9, 20, 16);
    g.quadraticCurveTo(24, 26, 30, 27);
    g.closePath();
    g.fillStyle = c[0];
    g.fill();
    g.strokeStyle = ITEM_INK;
    g.lineWidth = 1;
    g.stroke();
    itemPoly(g, [[17, 11], [20, 16], [24, 24], [30, 27], [17, 27]], c[1], false);
    itemLine(g, [[8, 23], [13, 22], [15, 18]], c[2], 1);
    itemLine(g, [[19, 22], [24, 24]], c[2], 1);
    for (const [x, y] of [[5, 29], [11, 29.5], [25, 29]]) itemEllipse(g, x, y, 1, 0.7, c[1], false);
  },
  Glass(g) {
    itemPoly(g, [[7, 28], [23, 28], [23, 5], [7, 5]], "#cfeae6c8");
    itemPoly(g, [[10, 25], [20, 25], [20, 8], [10, 8]], "#a7d6d3aa", false);
    itemLine(g, [[9, 24], [17, 9]], "#ffffffee", 2.2);
    itemLine(g, [[15, 25], [20, 16]], "#ffffffaa", 1.4);
    itemLine(g, [[7, 28], [23, 28], [23, 5], [7, 5], [7, 28]], "#5d8a88", 1.6);
    itemLine(g, [[4, 29.5], [27, 29.5]], "#00000040", 1.4);
    itemGlint(g, 25, 8, 3.6, "#ffffff");
  },
  Scrap(g, c) {
    itemPoly(g, [[3, 25], [6, 13], [17, 11], [20, 18], [15, 26]], c[1]);
    itemPoly(g, [[6, 13], [17, 11], [19, 15], [8, 17]], c[0], false);
    itemLine(g, [[10, 22], [26, 6], [28, 11]], "#7d7f80", 2.6);
    itemCog(g, 23, 21, 6.5, 5, 5, "#8a5538", "#3b2c24");
    itemEllipse(g, 11, 20, 1.5, 1.5, "#3b2c24", false);
    itemLine(g, [[5, 24], [14, 24]], "#c06b3a", 1.2);
  },
  "Radio parts"(g, c) {
    itemLine(g, [[24, 10], [27, 2]], "#c4c8c2", 1.4);
    itemEllipse(g, 27.4, 1.8, 1.4, 1.4, "#e2655d", false);
    itemPoly(g, [[3, 12], [27, 12], [29, 25], [5, 27]], "#2f7447");
    itemPoly(g, [[3, 12], [27, 12], [27.6, 15], [3.5, 15]], "#4a9a62", false);
    itemLine(g, [[7, 22], [14, 22], [17, 18], [25, 18]], c[0], 1);
    itemLine(g, [[8, 18], [11, 18]], c[0], 1);
    itemPoly(g, [[9, 15], [16, 15], [16, 20], [9, 20]], "#1f2428");
    itemPoly(g, [[19, 21], [25, 21], [25, 25], [19, 25]], "#1f2428");
    itemPoly(g, [[20, 13.5], [23, 13.5], [23, 17], [20, 17]], "#c9a24a");
    for (const x of [10.5, 12.5, 14.5]) itemLine(g, [[x, 15], [x, 16.6]], "#8a9298", 0.8);
  },
  Reeds(g, c) {
    for (const [x, tip, color] of [[5, 6, c[1]], [9, 3, c[0]], [13, 1.5, c[1]], [17, 2, c[0]], [21, 4, c[1]], [25, 7, c[0]]]) {
      itemLine(g, [[16, 27], [x, tip + 4], [x + (x < 16 ? -0.5 : 0.5), tip]], color, 2.2);
    }
    for (const x of [9, 17]) {
      itemEllipse(g, x + (x < 16 ? -0.3 : 0.6), 6.6, 1.7, 4.3, "#7a5230");
    }
    itemPoly(g, [[11, 20], [21, 20], [22, 24], [10, 24]], "#8a6a40");
    itemLine(g, [[12, 28], [20, 28]], "#00000040", 1.4);
  },
  Furniture(g, c) {
    itemPoly(g, [[7, 3], [23, 3], [23, 17], [7, 17]], c[1]);
    for (const x of [10.5, 15, 19.5]) itemPoly(g, [[x - 1.4, 5], [x + 1.4, 5], [x + 1.4, 16], [x - 1.4, 16]], c[0], false);
    itemPoly(g, [[4, 17], [26, 17], [28, 22], [2, 22]], c[0]);
    itemPoly(g, [[2, 22], [28, 22], [28, 24], [2, 24]], c[2]);
    itemPoly(g, [[4, 24], [8, 24], [8, 29], [4, 29]], c[1]);
    itemPoly(g, [[22, 24], [26, 24], [26, 29], [22, 29]], c[2]);
  },
  Clothing(g, c) {
    itemPoly(g, [[3, 20], [29, 20], [29, 27], [3, 27]], c[1]);
    itemPoly(g, [[3, 20], [29, 20], [28, 22.4], [4, 22.4]], c[0], false);
    itemPoly(g, [[5, 13], [27, 13], [27, 20], [5, 20]], c[0]);
    itemPoly(g, [[7, 7], [25, 7], [25, 13], [7, 13]], c[1]);
    itemLine(g, [[7, 8.5], [25, 8.5]], "#ffffff70", 1);
    itemLine(g, [[7, 16.5], [25, 16.5]], "#e2c882", 1.6);
    itemLine(g, [[6, 24], [26, 24]], "#e2c882", 1.6);
    itemEllipse(g, 16, 10.4, 1.1, 1.1, "#efe3c0", false);
  },
  "Lamp oil"(g) {
    itemPoly(g, [[13, 4], [19, 4], [19, 8], [13, 8]], "#a8794a");
    itemPoly(g, [[13, 8], [19, 8], [19, 13], [13, 13]], "#d6ebe9aa");
    itemEllipse(g, 16, 21, 11.5, 8.5, "#d6ebe9aa");
    itemEllipse(g, 16, 22.4, 9.6, 6.6, "#e9a22e");
    itemEllipse(g, 16, 18.6, 9.4, 2.4, "#f6c970", false);
    itemEllipse(g, 11, 17, 2.4, 1.4, "#ffffffcc", false);
    itemLine(g, [[16, 3], [17, -1]], "#f0b04a", 1.6);
  },
  Fish(g, c) {
    // A fish on its side, head to the left, forked tail, a dark eye and a pale belly line.
    itemPoly(g, [[27, 11], [31, 7], [30, 16], [31, 25], [27, 21]], c[1]);
    itemPath(g, [[3, 16], [8, 10], [16, 8], [24, 11], [28, 16], [24, 21], [16, 24], [8, 22]]);
    g.fillStyle = c[0];
    g.fill();
    g.strokeStyle = ITEM_INK;
    g.lineWidth = 1;
    g.stroke();
    itemPoly(g, [[9, 11], [16, 9], [22, 11], [16, 14]], c[1], false);
    itemLine(g, [[7, 19], [16, 21], [24, 19]], "#eef4f5", 1.2);
    itemLine(g, [[12, 11], [13, 21]], c[2], 1);
    itemEllipse(g, 7.5, 14.5, 1.3, 1.3, "#1d1a17", false);
  },
  Stew(g, c) {
    // A wooden bowl of stew, steaming: brown broth with a crop and a piece of fish in it.
    for (const x of [11, 16, 21]) itemLine(g, [[x, 11], [x - 1.5, 7], [x + 0.5, 3]], "#ffffffaa", 1.3);
    itemEllipse(g, 16, 17, 12.5, 4, "#8a5a30");
    itemPath(g, [[3.5, 17], [28.5, 17], [24, 26], [8, 26]]);
    g.fillStyle = "#a8743f";
    g.fill();
    g.strokeStyle = ITEM_INK;
    g.lineWidth = 1;
    g.stroke();
    itemEllipse(g, 16, 17, 10.8, 3, c[1], false);
    itemEllipse(g, 12, 16.6, 2.4, 1.2, "#e0cf7b", false);
    itemEllipse(g, 19.5, 17.2, 2.8, 1.1, "#c3d2d8", false);
    itemLine(g, [[9, 28], [23, 28]], "#00000040", 1.4);
  },
  Paper(g) {
    // M6 Research ticket 3: a stack of pale reed-fibre sheets, slightly askew, tied with a reed cord; the top sheet ruled.
    itemPoly(g, [[4, 22], [26, 20], [28, 27], [6, 29]], "#cdbf95");
    itemPoly(g, [[5, 18], [27, 17], [28, 23], [6, 25]], "#ddd2ad");
    itemPoly(g, [[3, 12], [25, 10], [28, 19], [6, 21]], "#efe7cc");
    itemPoly(g, [[3, 12], [25, 10], [25.6, 12], [3.6, 14]], "#fbf6e6", false);
    for (const y of [14.5, 16.5, 18.5]) itemLine(g, [[7, y + 0.6], [22, y - 0.8]], "#9fb0b8", 0.8);
    itemLine(g, [[15, 11], [17.5, 20], [18, 28]], "#6f8a3a", 1.8);
    itemLine(g, [[4, 29.5], [27, 28]], "#00000040", 1.4);
  },
  Instruments(g) {
    // M6 Research ticket 3: lab instruments: a glass flask with green liquid beside a brass dial gauge on a wooden base.
    itemPoly(g, [[2, 25], [30, 25], [30, 29], [2, 29]], "#8a6a40");
    itemPoly(g, [[2, 25], [30, 25], [29.4, 26.2], [2.6, 26.2]], "#b08a56", false);
    itemPoly(g, [[8, 5], [12, 5], [12, 12], [16, 22], [16, 25], [4, 25], [4, 22], [8, 12]], "#d6ebe9b8");
    itemPoly(g, [[5.4, 19], [14.6, 19], [16, 22], [16, 25], [4, 25], [4, 22]], "#5fae6a", false);
    itemLine(g, [[7, 4.5], [13, 4.5]], "#5d8a88", 1.6);
    itemLine(g, [[9.4, 7], [9.4, 13], [6.6, 20]], "#ffffffcc", 1.2);
    itemEllipse(g, 23, 15, 6.5, 6.5, "#c9a24a");
    itemEllipse(g, 23, 15, 4.6, 4.6, "#f3ecd6", false);
    itemLine(g, [[23, 15], [25.6, 12]], "#b23a32", 1.2);
    itemLine(g, [[23, 21.5], [23, 25]], "#7d5f2c", 2.2);
    itemGlint(g, 12.5, 9, 2.6, "#ffffff");
  },
  "Roofing felt"(g) {
    // I1 Process ticket 5: a roll of tarred reed felt lying on its side, the end showing its spiral, a loose flap in front.
    itemPoly(g, [[3, 24], [22, 27], [27, 23], [8, 20]], "#2e2a26");
    itemPoly(g, [[9, 6], [27, 9], [27, 23], [9, 20]], "#3a342e");
    itemLine(g, [[10, 8.5], [26, 11.2]], "#8a7a5e", 1.2);
    itemLine(g, [[10, 17.5], [26, 20.2]], "#00000060", 1.4);
    itemEllipse(g, 9, 13, 4.6, 7, "#4a4239");
    for (const r of [3.4, 2.1, 0.9]) itemEllipse(g, 9, 13, r * 0.66, r, "#1f1c19", false);
    itemLine(g, [[12, 9.5], [24, 11.6]], "#ffffff38", 1.6);
  },
  "Insulated wire"(g) {
    // I1 Process ticket 5: a coil of tar-black wire with bright copper at both ends.
    g.lineWidth = 2.6;
    for (const [dy, tone] of [[5, "#1e1c1a"], [2.5, "#2b2825"], [0, "#3a3530"]]) {
      g.strokeStyle = tone;
      g.beginPath();
      g.ellipse(16, 15 + dy, 9.4, 5.2, 0, 0, Math.PI * 2);
      g.stroke();
    }
    itemLine(g, [[24, 13], [29, 7]], "#3a3530", 2.6);
    itemLine(g, [[28, 8], [30, 5.5]], "#d9884a", 1.6);
    itemLine(g, [[7, 20], [3, 25]], "#3a3530", 2.6);
    itemLine(g, [[3.8, 24], [2, 26.5]], "#d9884a", 1.6);
    itemLine(g, [[10, 11.5], [20, 10.4]], "#ffffff40", 1.2);
  },
  Ash(g) {
    // I1 Process ticket 7: a soot-black iron scoop heaped with grey ash, two embers still glowing in it.
    itemPoly(g, [[2, 21], [24, 18], [29, 22], [26, 28], [6, 29]], "#2a2624");
    itemPoly(g, [[24, 18], [29, 22], [26, 28], [23, 24]], "#171514", false);
    itemLine(g, [[24, 20], [31, 13]], "#3b3532", 2.8);
    itemPoly(g, [[5, 21], [9, 13], [14, 9], [19, 11], [23, 16], [24, 20], [14, 23]], "#8f8b86");
    itemPoly(g, [[14, 9], [19, 11], [23, 16], [24, 20], [17, 21]], "#64605c", false);
    itemPoly(g, [[9, 14], [13, 10.4], [15, 12], [11, 16]], "#c4c0b8", false);
    for (const [x, y] of [[8, 18], [12, 19.5], [18, 17], [20, 14], [15, 15]]) itemEllipse(g, x, y, 0.9, 0.6, "#4a4642", false);
    itemEllipse(g, 16.5, 19, 1.6, 1.1, "#ff7a2a", false);
    itemEllipse(g, 16.5, 19, 0.7, 0.5, "#ffd36a", false);
    itemEllipse(g, 10.5, 16.5, 1, 0.7, "#e8521f", false);
    itemLine(g, [[4, 30], [26, 29.5]], "#00000048", 1.4);
  },
  Grit(g) {
    // I1 Process ticket 7: a sack of washed grit, open at the neck, sharp pale grains spilling onto the ground.
    itemSack(g, "#b79a6c", "#8a7048", "#5a4630");
    itemPoly(g, [[12, 9.5], [20, 9.5], [19, 12], [13, 12]], "#d9d6cc", false);
    itemPoly(g, [[18, 27], [24, 23.5], [30, 26], [28, 29.5], [19, 29.5]], "#cfcabe");
    itemPoly(g, [[24, 23.5], [30, 26], [28, 29.5], [25, 27]], "#9d978a", false);
    for (const [x, y] of [[13.5, 10.6], [16.5, 10.2], [18.5, 11], [21.5, 26.2], [24.8, 27.6], [27, 26.4], [20.6, 28.4], [9, 29], [30.5, 29]]) {
      itemPoly(g, [[x - 0.9, y + 0.5], [x, y - 0.8], [x + 0.9, y + 0.4]], "#f2f0ea", false);
    }
    itemLine(g, [[9, 15], [12, 22]], "#00000030", 1.6);
    itemGlint(g, 25.5, 25, 1.6, "#ffffff");
  },
  Soap(g) {
    // I1 Process ticket 8: two cut bars of amber lye soap stacked on a plank, a stamped notch, suds on the top bar.
    itemPoly(g, [[3, 24], [27, 22], [30, 25], [6, 28]], "#7a5636");
    itemPoly(g, [[6, 28], [30, 25], [30, 27], [6, 30]], "#4a321e", false);
    itemPoly(g, [[6, 17], [21, 15.5], [26, 19], [11, 21]], "#e6b45a");
    itemPoly(g, [[6, 17], [11, 21], [11, 26], [6, 22]], "#b8802e");
    itemPoly(g, [[11, 21], [26, 19], [26, 24], [11, 26]], "#cf9a3e");
    itemPoly(g, [[9, 10], [22, 8.5], [27, 12], [14, 13.8]], "#f2c86c");
    itemPoly(g, [[9, 10], [14, 13.8], [14, 18.5], [9, 15]], "#c28a34");
    itemPoly(g, [[14, 13.8], [27, 12], [27, 16.6], [14, 18.5]], "#dba64a");
    itemLine(g, [[17, 15.6], [23, 14.8]], "#8a5a1e90", 1.2);
    for (const [x, y, r] of [[15, 10.6, 1.8], [18, 9.8, 1.4], [20.5, 11, 1.6], [12.5, 11, 1.1]]) itemEllipse(g, x, y, r, r * 0.75, "#fbfaf4");
    itemGlint(g, 11.5, 12.5, 1.4, "#fff6dc");
  },
  Cells(g) {
    // I1 Process ticket 9: a tall teal glass cell of glowing lime lye, a copper cap and a brass terminal, a grimy label.
    itemEllipse(g, 16, 29, 9, 2.6, "#00000040", false);
    itemPoly(g, [[9, 10], [23, 10], [24, 27], [8, 27]], "#2d7f78");
    itemPoly(g, [[9, 10], [16, 10], [16, 28], [8, 27]], "#9be8d9");
    itemPoly(g, [[16, 10], [23, 10], [24, 27], [16, 28]], "#4fb3a6");
    itemPoly(g, [[10.5, 15], [21.5, 15], [22.5, 26], [9.5, 26]], "#a6e22e");
    itemPoly(g, [[10.5, 15], [16, 15], [16, 26.4], [9.5, 26]], "#e4ff7a");
    itemPoly(g, [[16, 15], [21.5, 15], [22.5, 26], [16, 26.4]], "#5fa81a");
    itemPoly(g, [[8, 7], [24, 7], [23, 10.5], [9, 10.5]], "#d9a468");
    itemPoly(g, [[9, 10.5], [23, 10.5], [23, 12], [9, 12]], "#80492a", false);
    itemPoly(g, [[14, 3], [18, 3], [18, 7], [14, 7]], "#e8c25a");
    itemPoly(g, [[16, 3], [18, 3], [18, 7], [16, 7]], "#a8832a", false);
    itemPoly(g, [[11, 19], [21, 19], [21, 23], [11, 23]], "#f2ead0", false);
    itemLine(g, [[12.5, 21], [19.5, 21]], "#5a4a3a", 1);
    itemGlint(g, 12, 13.5, 1.6, "#ffffff");
  },
  "Signal valves"(g) {
    // M6.5 Relay ticket 5: a caravan-bought radio valve: a smoky glass bulb on a black bakelite base with brass pins, a
    // copper anode cage inside and a hot orange filament glow.
    itemEllipse(g, 16, 29.5, 8, 2.2, "#00000040", false);
    itemPoly(g, [[10, 23], [22, 23], [22, 28], [10, 28]], "#1e1a1a");
    itemPoly(g, [[16, 23], [22, 23], [22, 28], [16, 28]], "#0c0a0a", false);
    for (const x of [12, 15, 18]) itemPoly(g, [[x, 28], [x + 1.2, 28], [x + 1.2, 30.5], [x, 30.5]], "#e8c25a", false);
    itemPoly(g, [[11, 23], [10, 12], [12, 6], [16, 3.5], [20, 6], [22, 12], [21, 23]], "#7fa3a8");
    itemPoly(g, [[11, 23], [10, 12], [12, 6], [16, 3.5], [16, 23]], "#cfe6e8", false);
    itemPoly(g, [[13, 21], [13, 11], [19, 11], [19, 21]], "#b06a32", false);
    itemPoly(g, [[14.5, 21], [14.5, 11], [17.5, 11], [17.5, 21]], "#4a2a18", false);
    itemEllipse(g, 16, 15.5, 2.2, 3.6, "#ff8a2a", false);
    itemEllipse(g, 16, 15.5, 1, 2, "#ffe08a", false);
    itemLine(g, [[13, 11], [19, 11]], "#e8a060", 1);
    itemGlint(g, 12.6, 9, 1.6, "#ffffff");
  },
};

// A plain crate for an item with no row yet, in its palette colour.
function itemCrate(g, c) {
  itemPoly(g, [[5, 12], [27, 12], [27, 27], [5, 27]], c[1]);
  itemPoly(g, [[5, 12], [27, 12], [25, 16], [7, 16]], c[0], false);
  itemLine(g, [[5, 12], [27, 27]], c[2], 1.2);
}

function itemColors(item) {
  return (typeof frontierItemColor !== "undefined" && frontierItemColor[item]) || ["#cfd2c8", "#8f958e", "#5d625d"];
}

// Paint one item into a 2D context with its top left at (x, y) and the given pixel size.
// Look 2 D1: a sprite sheet frame `item:<item>` takes its place when one has loaded.
function drawItemIcon(g, item, x, y, size) {
  if (typeof drawSpriteBox === "function" && drawSpriteBox(g, `item:${item}`, x, y, size, size)) return;
  g.save();
  g.translate(x, y);
  g.scale(size / ITEM_BOX, size / ITEM_BOX);
  (ITEM_ART[item] ?? itemCrate)(g, itemColors(item));
  g.restore();
}

// Paint one item on the map: a soft shadow on the ground, then the icon standing on `baseY`.
function drawItemSprite(g, item, centerX, baseY, size) {
  g.beginPath();
  g.ellipse(centerX, baseY, size * 0.38, size * 0.14, 0, 0, Math.PI * 2);
  g.fillStyle = "#0000002e";
  g.fill();
  drawItemIcon(g, item, centerX - size / 2, baseY - size * 0.92, size);
}

// A cached data URL of an item icon for DOM use (hover card, Inventory, the HUD bar). It is drawn at
// twice the 32 px box so it stays crisp on dense screens. Empty where no canvas can be made.
const itemIconCache = new Map();
function itemIconUrl(item) {
  if (itemIconCache.has(item)) return itemIconCache.get(item);
  let url = "";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ITEM_BOX * 2;
    const g = canvas.getContext("2d");
    if (g && typeof canvas.toDataURL === "function") {
      drawItemIcon(g, item, 0, 0, ITEM_BOX * 2);
      url = canvas.toDataURL("image/png");
    }
  } catch {
    url = "";
  }
  itemIconCache.set(item, url);
  return url;
}

// An <img> for the icon (null where the URL could not be made).
function itemIconImage(item, px = 20) {
  const url = itemIconUrl(item);
  if (!url) return null;
  const img = document.createElement("img");
  img.className = "item-icon";
  img.dataset.item = item; // spriteSheets refreshes it when a sheet loads (Look 2 D1)
  img.src = url;
  img.alt = "";
  img.width = img.height = px;
  return img;
}

// The same as HTML text, for tables built from strings.
function itemIconHtml(item, px = 20) {
  const url = ITEM_ART[item] ? itemIconUrl(item) : "";
  return url ? `<img class="item-icon" data-item="${item}" src="${url}" alt="" width="${px}" height="${px}"> ` : "";
}
