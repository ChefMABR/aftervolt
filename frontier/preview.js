"use strict";

// New Colony map preview painter. Draws only on the canvas context it is handed.
const FRONTIER_PREVIEW_COLORS = Object.freeze({ Wood: "#7ede93", Stone: "#d3d8e1", Clay: "#ff9c6d", Ore: "#91befa", Berries: "#f08bb3", Seed: "#f5d269" });

function paintFrontierPreview(paint, map, width) {
  const cell = width / map.width;
  const biomeInk = { water: "#245975", silt: "#6f8f55", timber: "#2c6a3c", brine: "#cbb98a", foundry: "#9a624c" };
  if (typeof map.biomeAt === "function") {
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      paint.fillStyle = biomeInk[map.biomeAt(x, y)] || "#334b3d";
      const left = Math.floor(x * cell);
      const top = Math.floor(y * cell);
      paint.fillRect(left, top, Math.ceil((x + 1) * cell) - left, Math.ceil((y + 1) * cell) - top);
    }
  } else {
  paint.fillStyle = "#334b3d";
  paint.fillRect(0, 0, width, Math.ceil(cell * map.height));
  paint.fillStyle = "#245975";
  for (let y = 0; y < map.height; y++) {
    let start = null;
    for (let x = 0; x <= map.width; x++) {
      if (x < map.width && map.water(x, y)) {
        start ??= x;
      } else if (start !== null) {
        const left = Math.floor(start * cell);
        paint.fillRect(left, Math.floor(y * cell), Math.ceil(x * cell) - left, Math.ceil(cell));
        start = null;
      }
    }
  }
  }
  for (const patch of map.patches ?? []) {
    const type = patch.item === "Forage" ? "Berries" : patch.item;
    paint.fillStyle = FRONTIER_PREVIEW_COLORS[type] + "48";
    for (const [x, y] of patch.sites) paint.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
  }
  for (const [, item, x, y, amount] of map.nodes) {
    paint.fillStyle = FRONTIER_PREVIEW_COLORS[item];
    paint.beginPath();
    paint.arc((x + 0.5) * cell, (y + 0.5) * cell, Math.max(2.3, Math.min(cell * 0.44, 2 + Math.sqrt(amount) * 0.55)), 0, 2 * Math.PI);
    paint.fill();
  }
  const [x, y] = map.camp;
  paint.strokeStyle = "#fff0ab";
  paint.lineWidth = 2;
  paint.strokeRect((x + 0.5) * cell - 4, (y + 0.5) * cell - 4, 8, 8);
}
