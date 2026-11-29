"use strict";

// The camp's build radius grows with the camp: a blueprint may stand near the campfire or near anything
// the crew has finished, and the crew's own shelter and stockpile search reaches out the same way once the
// ring round camp is full.

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, FRONTIER_MAP_DEFAULTS, SHELTER_RADIUS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
  size: FRONTIER_MAP_DEFAULTS.size, seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS });
while (colony.farm?.status !== "commissioned") colony.step();
const [cx, cy] = colony.map.camp;
const far = [cx + SHELTER_RADIUS + 5, cy];
const tooFar = tile => colony.blueprintFit("shelter", tile, 0).reason === "It is too far from camp.";

assert.ok(colony.nearCamp([cx + SHELTER_RADIUS, cy], SHELTER_RADIUS) && !colony.nearCamp(far, SHELTER_RADIUS), "radius is measured from the campfire");
assert.ok(tooFar(far), "past the radius it is too far");
// An unfinished building does not move the radius; a finished one does.
colony.extraPiles.push({ status: "supplying", tile: [cx + SHELTER_RADIUS, cy], entrance: [cx + SHELTER_RADIUS, cy + 2] });
assert.ok(tooFar(far), "a building still going up does not extend the reach");
colony.extraPiles[0].status = "commissioned";
assert.ok(!tooFar(far), "a finished building extends the reach");
assert.ok(colony.campReachTiles(SHELTER_RADIUS).some(([x, y]) => x === far[0] && y === far[1]), "the crew's search covers the extended reach");
assert.ok(tooFar([cx + 2 * SHELTER_RADIUS + 1, cy]), "the reach grows one building at a time");

// The crew's own search: with no room inside the ring round camp (the footprint check refuses every ring tile),
// it falls back to land out by the finished pile, and only then.
const inRing = ([x, y]) => Math.abs(x - cx) <= SHELTER_RADIUS && Math.abs(y - cy) <= SHELTER_RADIUS;
const choose = colony.chooseFootprint.bind(colony);
colony.chooseFootprint = (kind, demand, list, ...rest) => {
  const out = (list ?? []).filter(tile => !inRing(tile));
  return out.length ? choose(kind, demand, out, ...rest) : null;
};
colony.walkable = (point, ...rest) => true;
const site = colony.campShelterSite();
assert.ok(site && !inRing(site.tile) && colony.nearCamp(site.tile, SHELTER_RADIUS), "the crew builds a shelter beyond the full ring");
assert.ok(colony.stockpileSite([]) === null || !inRing(colony.stockpileSite([]).tile), "a stockpile goes out by the finished pile too");
console.log("frontier-camp-reach ok");
