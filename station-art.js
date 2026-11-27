"use strict";

// Households ticket 3 art, kept out of frontier-art.js (over its size budget): the camp kitchen's and the
// fishing jetty's frames, and a fishing ground. Display only, drawn with the shared iso helpers.
// The kitchen's fire, steam and smoke are working parts in machine-art.js.

// A station frame for the kitchen or the jetty; false for any other kind, so frontier-art.js draws it.
function drawKitchenStation(frame, site, mouth) {
  if (site.kind === "kitchen") {
    // A camp kitchen: a clay hearth under a timber lean-to, a black pot on the fire, a clay chimney and a wood stack.
    frameBlock(frame, 0.2, 0.2, 1.5, 1.45, 1, 5, LOOK.rock);
    frameBlock(frame, 0.3, 0.3, 0.12, 0.12, 6, 24, LOOK.plank);
    frameBlock(frame, 1.46, 0.3, 0.12, 0.12, 6, 24, LOOK.plank);
    frameBlock(frame, 0.24, 0.22, 1.42, 0.7, 30, 3, frontierItemColor.Boards);
    frameBlock(frame, 0.45, 0.85, 0.8, 0.62, 6, 7, frontierItemColor.Clay);
    frameBlock(frame, 0.56, 1.32, 0.56, 0.05, 6, 5, mouth);
    frameBlock(frame, 0.6, 0.96, 0.5, 0.42, 13, 8, LOOK.metal);
    frameBlock(frame, 0.66, 1.02, 0.38, 0.3, 21, 1, frontierItemColor.Stew);
    frameBlock(frame, 1.35, 0.4, 0.26, 0.26, 6, 34, frontierItemColor.Clay);
    frameBlock(frame, 1.3, 1.05, 0.34, 0.45, 6, 6, frontierItemColor.Wood);
    return true;
  }
  if (site.kind === "jetty") {
    // A fishing jetty: a plank deck on posts at the bank, a drying rack hung with fish and a coiled net.
    for (const [u, v] of [[0.2, 0.2], [1.62, 0.2], [0.2, 1.55], [1.62, 1.55]]) frameBlock(frame, u, v, 0.12, 0.12, 1, 6, LOOK.plank);
    frameBlock(frame, 0.18, 0.18, 1.58, 1.5, 6, 2, frontierItemColor.Boards);
    for (const v of [0.5, 0.85, 1.2]) frameFloor(frame, 0.2, v, 1.54, 0.04, 8, "#79563c");
    frameBlock(frame, 0.4, 0.4, 0.08, 0.08, 8, 18, LOOK.plank);
    frameBlock(frame, 1.3, 0.4, 0.08, 0.08, 8, 18, LOOK.plank);
    frameBlock(frame, 0.4, 0.4, 0.98, 0.06, 26, 2, LOOK.plank);
    for (const u of [0.55, 0.8, 1.05]) frameBlock(frame, u, 0.42, 0.1, 0.05, 15, 10, frontierItemColor.Fish);
    frameBlock(frame, 1.1, 1.0, 0.45, 0.4, 8, 4, ["#a99a76", "#857654", "#5f553e"]);
    return true;
  }
  return false;
}

// A fishing ground: a dark eddy at the bank with fish turning in it, more while it is full (none once fished out).
function drawFishGround(node) {
  const [nx, ny] = node.tile;
  floor(nx + 0.12, ny + 0.16, 0.72, 0.64, 0, "#2f566a66", "#8fc1d2");
  for (let count = 0; count < Math.min(node.remaining, 3); count++) {
    block(nx + 0.24 + count * 0.2, ny + 0.3 + (count % 2) * 0.18, 0.18, 0.08, 1, 2, frontierItemColor.Fish);
  }
}

// M5.8 Households ticket 4: a bunkhouse, the same 2 x 2 as a shelter but taller: brick walls on a stone footing, two rows of
// glazed windows (one per bunk), a long timber roof with two chimneys. Staged boards, bricks and furniture stand on the plot.
function drawBunkhouse(site) {
  const frame = structureFrame(site, STOCKPILE_SIZE, STOCKPILE_SIZE);
  const built = site.status === "commissioned";
  frameFloor(frame, 0, 0, STOCKPILE_SIZE, STOCKPILE_SIZE, 1, built ? "#7a6a4c" : "#76664d90", "#c9ad7e");
  if (!built) {
    const piles = [["Boards", 0.3, 0.4], ["Bricks", 1.1, 0.4], ["Glass", 0.3, 1.15], ["Furniture", 1.1, 1.15]];
    for (const [item, u, v] of piles) if (site.staged[item]) frameBlock(frame, u, v, 0.55, 0.45, 1, 2 + 2 * site.staged[item], frontierItemColor[item]);
    return;
  }
  frameBlock(frame, 0.18, 0.22, 1.64, 1.5, 1, 3, [LOOK.stone, "#6e695f", "#54504a"]);
  frameBlock(frame, 0.22, 0.26, 1.56, 1.42, 4, 18, LOOK.brick);
  frameBlock(frame, 0.19, 0.23, 1.62, 1.48, 21, 2, LOOK.plank);
  const entranceFar = frame.pad().v > STOCKPILE_SIZE / 2;
  const faceV = entranceFar ? 1.68 : 0.26 - 0.04;
  const glass = nightDepth() > 0.5 ? SHELTER_LIT : SHELTER_GLASS;
  frameBlock(frame, 0.84, faceV, 0.32, 0.04, 4, 10, [LOOK.ink, LOOK.ink, LOOK.ink]);
  for (const u of [0.36, 1.36]) frameBlock(frame, u, faceV, 0.26, 0.04, 7, 5, glass);
  for (const u of [0.36, 0.86, 1.36]) frameBlock(frame, u, faceV, 0.26, 0.04, 15, 4, glass);
  frameBlock(frame, 0.1, 0.16, 1.8, 1.62, 23, 3, LOOK.roof);
  frameBlock(frame, 0.24, 0.3, 1.52, 1.34, 26, 3, LOOK.roof);
  frameBlock(frame, 0.45, 0.55, 1.1, 0.84, 29, 3, LOOK.roof);
  for (const u of [0.35, 1.4]) frameBlock(frame, u, 0.4, 0.22, 0.22, 28, 9, LOOK.brick);
  drawChimneySmoke(frame, site);
}

// A home's name on the map and in its card: Shelter N, Cabin N (once its shelter is upgraded) or Bunkhouse N.
function homeName(site) {
  const number = site.id.split("-")[1];
  if (site.kind === "bunkhouse") return `Bunkhouse ${number}`;
  return colony.cabins?.[colony.shelters.indexOf(site)]?.status === "commissioned" ? `Cabin ${number}` : `Shelter ${number}`;
}

// The farm plot and camp-growth fields (moved from frontier-art.js with Look 2 C1, which added the blight look).
function drawFrontierFarm(farm) {
  const frame = structureFrame(farm, FARM_SIZE, FARM_SIZE);
  const growing = farm.crop === "growing";
  const ready = farm.crop === "ready";
  const harvested = farm.crop === "harvested";
  const soil = farm.status !== "commissioned" ? "#76664d90" : ready ? "#6b6a3c" : "#5e4a38";
  frameFloor(frame, 0, 0, FARM_SIZE, FARM_SIZE, 1, soil, ready ? "#e2d385" : "#ae996b");
  const pad = frame.pad();
  frameFloor(frame, pad.u, pad.v, 0.72, 0.72, 1, "#608e9b70", "#9dd1cc");
  if (farm.status !== "commissioned") {
    if (farm.staged.Wood) frameBlock(frame, 0.26, 0.3, 0.57, 0.44, 1, 8, frontierItemColor.Wood);
    if (farm.staged.Stone) frameBlock(frame, 0.26, 0.3, 0.57, 0.44, 1, 3 + 2 * farm.staged.Stone, frontierItemColor.Stone);
    return;
  }
  // Crop rows run along the frame's width, so a turned farm still reads as rows: dark furrows,
  // bright crops (green growing, gold ripe) and a post at each corner.
  // Look 2 C1: blight browns a share of the plants as the harvest it hits comes near (effect-art.js).
  const blight = (growing || ready) && typeof blightShare === "function" ? blightShare() : 0;
  for (let row = 0; row < 4; row++) {
    const u = 0.19 + row * 0.46;
    frameFloor(frame, u, 0.16, 0.23, 1.65, 2, "#43342a");
    for (let column = 0; column < 5; column++) {
      const v = 0.23 + column * 0.32;
      const sick = blight && plantBlighted(blight, farm, row, column);
      if (growing || ready) frameBlock(frame, u + 0.04, v, 0.16, 0.16, 2, (ready ? 11
        : 3 + 5 * (1 - Math.max(0, farm.readyTick - colony.tick) / FARM_GROW_TICKS)) * (sick ? 0.6 : 1),
      sick ? BLIGHT_COLORS[(row + column) % 2] : ready ? frontierItemColor.Crops : ["#a9d084", "#7fa860", "#5a8044"]);
      else frameFloor(frame, u + 0.03, v, 0.14, 0.11, 3, harvested ? "#a48e58" : "#876650");
    }
  }
  for (const [u, v] of [[0.0, 0.0], [1.9, 0.0], [0.0, 1.9], [1.9, 1.9]]) frameBlock(frame, u, v, 0.1, 0.1, 1, 6, LOOK.plank);
}
