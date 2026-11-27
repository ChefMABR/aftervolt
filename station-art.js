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
