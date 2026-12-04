"use strict";

// M6 Research ticket 9 `fog-scouts` art (frontier/scouting.js). Display only.
// - The fog: unknown ground under a cool haze in the underlay (world.js `canvasMapUnderlay`, which the WebGL renderer
//   also paints into its underlay layer), so buildings and the crew stay above it. The edge is soft: known tiles at the
//   edge take a light veil, unknown tiles beside known ground a thinner haze than the deep fog beyond. Deposits in the
//   fog are not drawn (frontier-art.js `frontierObjectList`).
// - Field survey's scout post (`drawScoutStation`, from station-art.js): a timber lookout on a stone pad, a ladder, a
//   railed platform under a small roof and a pennant in the camp's colour.
// - A scout carries a tall travel pack and a staff (worker-art.js `drawWorker`, `pose.scout`).
const FOG_COLOR = "34, 40, 52";
const FOG_SHADES = [null, `rgba(${FOG_COLOR}, 0.28)`, `rgba(${FOG_COLOR}, 0.68)`, `rgba(${FOG_COLOR}, 0.94)`];

function fogShows() { return typeof colony.fogOn === "function" && colony.fogOn(); }

// A tile the art may show: always with fog off.
function fogSeen(tile) { return !fogShows() || colony.tileKnown(tile); }

// The fog's revision, for the WebGL underlay's redraw check (0 with fog off).
function fogArtKey() { return fogShows() ? colony.fogKey() : 0; }

// Shade per tile: 0 clear, 1 known at the edge, 2 unknown beside known ground, 3 deep fog. Kept per fog revision.
let fogShadeCache = null;
function fogShades() {
  const key = fogArtKey();
  if (fogShadeCache?.colony === colony && fogShadeCache.key === key) return fogShadeCache.shades;
  const { width, height } = colony.map;
  const known = colony.fogKnown();
  const shades = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const here = known[y * width + x];
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (known[ny * width + nx] !== here) { near = true; break; }
    }
    shades[y * width + x] = here ? (near ? 1 : 0) : near ? 2 : 3;
  }
  fogShadeCache = { colony, key, shades };
  return shades;
}

// Unknown ground under the haze: one batched path per shade, tiles on screen only.
function drawFog() {
  if (!fogShows()) return;
  const { width, height } = colony.map;
  const shades = fogShades();
  const [left, top] = mapPoint([0, 0]);
  const [right, bottom] = mapPoint([canvasW(), canvasH()]);
  const shapes = [[], [], [], []];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const shade = shades[y * width + x];
    if (!shade) continue;
    const [sx, sy] = iso(x + 0.5, y + 0.5);
    if (sx < left - 40 || sx > right + 40 || sy < top - 24 || sy > bottom + 24) continue;
    // A hair of overlap so the deep fog has no seams between tiles.
    shapes[shade].push(floorPoints(x - 0.02, y - 0.02, 1.04, 1.04, 0));
  }
  for (const shade of [1, 2, 3]) if (shapes[shade].length) polygonBatch(shapes[shade], FOG_SHADES[shade], null, 64);
}

// Field survey's scout post: a timber lookout tower on a stone pad with a ladder, a railed platform, a small roof and
// a pennant. Any other kind goes on to the wash house, the cell bench and the battery bank (station-art.js), the end of the chain.
function drawScoutStation(frame, site) {
  if (site.kind !== "scout") return drawWashHouse(frame, site);
  frameBlock(frame, 0.3, 0.3, 1.4, 1.4, 1, 3, [LOOK.stone, "#6e695f", "#54504a"]);
  for (const [u, v] of [[0.5, 0.5], [1.38, 0.5], [0.5, 1.38], [1.38, 1.38]]) frameBlock(frame, u, v, 0.12, 0.12, 4, 34, LOOK.plank);
  // Cross braces half way up, then the platform and its rail.
  for (const v of [0.5, 1.38]) frameBlock(frame, 0.5, v, 1.0, 0.06, 18, 2, LOOK.plank);
  frameBlock(frame, 0.42, 0.42, 1.16, 1.16, 38, 3, frontierItemColor.Boards);
  for (const [u, v, w, d] of [[0.42, 0.42, 1.16, 0.05], [0.42, 1.53, 1.16, 0.05], [0.42, 0.42, 0.05, 1.16], [1.53, 0.42, 0.05, 1.16]]) {
    frameBlock(frame, u, v, w, d, 41, 6, LOOK.plank);
  }
  // The ladder up the near side.
  const near = frame.pad().v > 1 ? 1.6 : 0.36;
  frameBlock(frame, 0.86, near, 0.05, 0.05, 4, 34, LOOK.plank);
  frameBlock(frame, 1.12, near, 0.05, 0.05, 4, 34, LOOK.plank);
  for (const z of [10, 18, 26, 34]) frameBlock(frame, 0.86, near, 0.31, 0.04, z, 1, LOOK.plank);
  // Corner posts, roof and the pennant on its pole.
  for (const [u, v] of [[0.46, 0.46], [1.48, 0.46], [0.46, 1.48], [1.48, 1.48]]) frameBlock(frame, u, v, 0.06, 0.06, 47, 12, LOOK.plank);
  frameBlock(frame, 0.36, 0.36, 1.28, 1.28, 59, 3, LOOK.thatch);
  frameBlock(frame, 0.98, 0.98, 0.05, 0.05, 62, 14, LOOK.plank);
  frameBlock(frame, 1.03, 0.98, 0.3, 0.04, 70, 6, ["#e0574f", "#b9443d", "#8f332e"]);
  return true;
}

// A scout's tall travel pack (a bedroll strapped on top) and a staff in hand: worker-art.js calls this in place of the
// small pack while the worker is on a scout trip.
function drawScoutPack(at, lift, drop, dx, dy, bx, by) {
  block(bx - dx * 0.22 - 0.12, by - dy * 0.22 - 0.12, 0.24, 0.24, 7 + lift - drop, 14, LOOK.plank);
  block(bx - dx * 0.22 - 0.15, by - dy * 0.22 - 0.07, 0.3, 0.14, 21 + lift - drop, 4, ["#8c9a6a", "#6f7c52", "#56603f"]);
  line([at(0.12, 0.24, 0), at(0.12, 0.24, 30 + lift)], TOOL_HANDLE, 1.6);
}
