"use strict";

// M6 Research ticket 10 `finds` art (frontier/finds.js). Display only; nothing shows in the fog.
// - A discovery pin (a red flag on a thin post) stands over a cache still holding something and a ruin not yet searched.
// - A cache is a small wooden crate with a short glint that comes round every few seconds.
// - A ruin is a broken stone wall with a fallen block; once searched, the pin is gone and only the wall stays.
// frontier-art.js `frontierObjectList` adds these entries, so both renderers draw them.
const FIND_PIN = ["#e0574f", "#b9443d", "#8f332e"];
const FIND_RUIN_STONE = ["#a8a196", "#7d776d", "#5d5850"];
const FIND_CRATE = ["#b89263", "#8d6a43", "#6b5032"];

function findPin(x, y) {
  line([iso(x, y, 0), iso(x, y, 30)], "#3b3128", 1.4);
  polygon([iso(x, y, 30), iso(x + 0.28, y - 0.1, 26), iso(x, y, 21)], FIND_PIN[0], FIND_PIN[2]);
}

function drawFindCache(node) {
  const [x, y] = node.tile;
  floor(x + 0.22, y + 0.3, 0.56, 0.46, 0, "#00000022");
  block(x + 0.28, y + 0.34, 0.42, 0.34, 0, 9, FIND_CRATE);
  block(x + 0.28, y + 0.34, 0.42, 0.04, 9, 1, LOOK.plank);
  if (farView()) return;
  findPin(x + 0.66, y + 0.32);
  // A short glint off the crate's iron band, about a fifth of each cycle.
  const phase = animPhase("find-glint", 3.2, (x * 7 + y * 3) % 10 / 10);
  if (phase < 0.2) {
    const [gx, gy] = iso(x + 0.42, y + 0.36, 9);
    depositGlint(gx, gy, 2 + 5 * Math.sin(phase / 0.2 * Math.PI));
  }
}

function drawFindRuin(ruin, searched) {
  const [x, y] = ruin.tile;
  floor(x + 0.12, y + 0.16, 0.76, 0.66, 0, "#6d675d40");
  block(x + 0.16, y + 0.24, 0.12, 0.5, 0, 16, FIND_RUIN_STONE);
  block(x + 0.28, y + 0.24, 0.24, 0.1, 0, 10, FIND_RUIN_STONE);
  block(x + 0.52, y + 0.24, 0.14, 0.1, 0, 5, FIND_RUIN_STONE);
  block(x + 0.5, y + 0.52, 0.2, 0.16, 0, 4, FIND_RUIN_STONE);
  if (!searched && !farView()) findPin(x + 0.72, y + 0.36);
}

// The map entries for finds in sight: caches with something left, and every ruin (pinned until searched).
function findObjects() {
  if (typeof colony.findSites !== "function" || !fogShows()) return [];
  const objects = [];
  for (const node of colony.nodes) {
    if (!node.cache || !node.remaining || !fogSeen(node.tile)) continue;
    const [x, y] = node.tile;
    objects.push({ bounds: { x: x + 0.22, y: y + 0.3, w: 0.56, d: 0.46 }, paint: () => drawFindCache(node), height: 30,
      key: `cache:${node.id}`, live: "anim" });
  }
  const { searched } = colony.findsState();
  for (const ruin of colony.findSites().ruins) {
    if (!fogSeen(ruin.tile)) continue;
    const [x, y] = ruin.tile;
    const done = searched.includes(ruin.id);
    objects.push({ bounds: { x: x + 0.12, y: y + 0.16, w: 0.76, d: 0.66 }, paint: () => drawFindRuin(ruin, done), height: done ? 16 : 30,
      key: `ruin:${ruin.id}`, live: "still", watch: done });
  }
  return objects;
}
