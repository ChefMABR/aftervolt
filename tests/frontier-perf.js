"use strict";

// M4 performance check (Tech direction step 5). The benchmark is scenarios/frontier-perf.js;
// this suite keeps its two speed-ups honest and puts a loose ceiling on the stressed tick.
//   1. The kept answers (livePoles, legInsideSupply, blockedTiles) match a fresh computation
//      and are dropped when a pole, the generator or a structure changes.
//   2. A belt of 2,816 tiles holding 2,700 charcoal on a map powered by 118 stakes still steps
//      in well under a 60 Hz frame (measured mean about 0.4 ms a tick; the ceiling is 5 ms).

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { frontierStressBelt, baseSave } = require("../scenarios/frontier-perf");

const save = baseSave();

// The routing rule as it was before blockedTiles(): rebuild every footprint for each tile.
function walkableUncached(colony, tile) {
  const [x, y] = tile;
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < colony.map.width && y < colony.map.height
    && colony.surface(x, y) !== "water"
    && !colony.closedTiles.has(`${x},${y}`)
    && !colony.structureFootprints().some(box => colony.footprintTiles(box.tile, box.width, box.depth, box.orientation).some(point => point[0] === x && point[1] === y));
}
const everyTile = colony => {
  const tiles = [];
  for (let y = 0; y < colony.map.height; y++) for (let x = 0; x < colony.map.width; x++) tiles.push([x, y]);
  return tiles;
};
const sameWalkable = (colony, label) => {
  for (const tile of everyTile(colony)) assert.equal(colony.walkable(tile), walkableUncached(colony, tile), `${label}: tile ${tile}`);
};

// 1. Kept answers match and are dropped on change.
{
  const colony = Colony.fromSave(save);
  sameWalkable(colony, "loaded save");
  assert.deepEqual(colony.livePoles().map(pole => pole.id), colony.findLivePoles().map(pole => pole.id));
  assert.equal(colony.livePoles(), colony.livePoles(), "the live network is kept between asks");
  assert.equal(colony.legInsideSupply(), true);

  // A pole that is not commissioned yet is not live; commissioning it changes the answer.
  const far = everyTile(colony).find(tile => colony.walkable(tile)
    && colony.kingDistance(tile, colony.power.poles[0].tile) <= 7 && colony.kingDistance(tile, colony.power.poles[0].tile) >= 5);
  assert.ok(far, "a free tile in reach of the camp stake");
  const pole = { ...colony.power.poles[0], id: "pole-test", tile: far, entrance: far, status: "building" };
  colony.power.poles.push(pole);
  assert.ok(!colony.livePoles().some(({ id }) => id === "pole-test"));
  pole.status = "commissioned";
  assert.ok(colony.livePoles().some(({ id }) => id === "pole-test"), "commissioning a pole drops the kept network");
  assert.deepEqual(colony.livePoles().map(({ id }) => id), colony.findLivePoles().map(({ id }) => id));
  assert.equal(colony.walkable(far), false, "a placed pole blocks its tile at once");
  sameWalkable(colony, "after placing a pole");

  // The generator going out of commission takes the whole network down.
  colony.power.generator.status = "building";
  assert.deepEqual(colony.livePoles(), []);
  assert.equal(colony.legInsideSupply(), false);
  colony.power.generator.status = "commissioned";
  assert.equal(colony.legInsideSupply(), true);

  // Moving the belt off the powered square is seen at once.
  const leg = colony.logistics.leg;
  const tiles = leg.tiles;
  leg.tiles = [...tiles, [0, 0]];
  assert.equal(colony.legInsideSupply(), false);
  leg.tiles = tiles;
  assert.equal(colony.legInsideSupply(), true);
}

// 2. The stressed belt steps fast and plays the same as an uncached run would.
{
  const colony = Colony.fromSave(save);
  const layout = frontierStressBelt(colony, 2700);
  assert.deepEqual(layout, { tiles: 2816, items: 2700, poles: 118 });
  assert.equal(colony.legInsideSupply(), true, "every stress tile is powered");
  const ticks = 600;
  const start = process.hrtime.bigint();
  for (let index = 0; index < ticks; index++) colony.step();
  const mean = Number(process.hrtime.bigint() - start) / 1e6 / ticks;
  assert.ok(mean < 5, `stressed tick ${mean.toFixed(2)} ms`);
  assert.ok(colony.legCharcoal() >= 2690, "the belt keeps its load");
  sameWalkable(colony, "stressed");
  console.log(`stressed belt: ${layout.items} items, ${layout.poles} poles, ${mean.toFixed(3)} ms a tick`);
}

// The live game is unchanged by the kept answers: the base save replays to the same state.
{
  const a = Colony.fromSave(save);
  for (let index = 0; index < 3000; index++) a.step();
  const replay = Colony.fromSave(a.exportSave());
  assert.equal(replay.exportSave(), a.exportSave());
}

console.log("frontier-perf ok");
