"use strict";

// New Colony map preview painter. Draws only on the canvas context it is handed.
const FRONTIER_PREVIEW_COLORS = Object.freeze({ Wood: "#7ede93", Stone: "#d3d8e1", Clay: "#ff9c6d", Ore: "#91befa", Berries: "#f08bb3", Seed: "#f5d269" });

function paintFrontierPreview(paint, map, width, options = {}) {
  const showResources = options.resources !== false;
  const cell = width / map.width;
  // The same sunlit palette as the game map (look-map-views); plain colours where LOOK is not loaded.
  const look = typeof LOOK === "undefined" ? null : LOOK;
  const biomeInk = look ? { water: look.water, ...look.ground } : { water: "#3f8591", silt: "#93b068", timber: "#6f9a57", brine: "#d2bd84", foundry: "#ab8461", sand: "#d9c48f", marsh: "#6f8a62", cliff: "#8a8478" };
  const shoreSand = look?.sand ?? "#dcc891", shoreShallows = look?.shallows ?? "#7fc0b8";
  const isWater = (x, y) => typeof map.biomeAt === "function" ? map.biomeAt(x, y) === "water" : map.water(x, y);
  if (typeof map.biomeAt === "function") {
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      paint.fillStyle = biomeInk[map.biomeAt(x, y)] || biomeInk.scrub || "#9ca46f";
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
  // Shores, as on the map: a sand lip on land and pale shallows on water where the two meet.
  const edge = Math.max(1, Math.round(cell * 0.28));
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    const water = isWater(x, y);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || isWater(nx, ny) === water) continue;
      paint.fillStyle = water ? shoreShallows : shoreSand;
      const left = x * cell, top = y * cell;
      if (dx) paint.fillRect(Math.floor(dx > 0 ? left + cell - edge : left), Math.floor(top), edge, Math.ceil(cell));
      else paint.fillRect(Math.floor(left), Math.floor(dy > 0 ? top + cell - edge : top), Math.ceil(cell), edge);
    }
  }
  for (const patch of showResources ? map.patches ?? [] : []) {
    const type = patch.item === "Forage" ? "Berries" : patch.item;
    paint.fillStyle = FRONTIER_PREVIEW_COLORS[type] + "48";
    for (const [x, y] of patch.sites) paint.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
  }
  for (const [, item, x, y, amount] of showResources ? map.nodes : []) {
    paint.fillStyle = FRONTIER_PREVIEW_COLORS[item];
    paint.beginPath();
    paint.arc((x + 0.5) * cell, (y + 0.5) * cell, Math.max(2.3, Math.min(cell * 0.44, 2 + Math.sqrt(amount) * 0.55)), 0, 2 * Math.PI);
    paint.fill();
  }
  const [x, y] = map.camp;
  paint.strokeStyle = look?.lamp ?? "#fff0ab";
  paint.lineWidth = 2;
  paint.strokeRect((x + 0.5) * cell - 4, (y + 0.5) * cell - 4, 8, 8);
}
