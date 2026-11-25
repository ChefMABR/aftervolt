"use strict";

const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const patchSettings = process.argv.includes("--sparse")
  ? Object.fromEntries(Object.keys(FRONTIER_PATCH_DEFAULTS).map(item => [item, { frequency: 25, size: 25, richness: 25 }]))
  : FRONTIER_PATCH_DEFAULTS;
const blockedRoute = process.argv.includes("--blocked-route");
const settings = blockedRoute
  ? { scenario: "frontier", terrain: "frontier-fixed", generatorVersion: 1, seed: 197 }
  : { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5, size: "standard", seed: 197, patchSettings };
const colony = new Colony(settings);
colony.enableIdleTrace();
let goalTick;
let reopenTick;
while (colony.tick < 84000) {
  if (blockedRoute && reopenTick === undefined && colony.farm?.crop === "growing" && colony.farm.readyTick === colony.tick + 1) {
    colony.setTileClosed(...colony.farm.entrance, true);
    reopenTick = colony.tick + 120;
  }
  if (reopenTick === colony.tick) colony.setTileClosed(...colony.farm.entrance, false);
  colony.step();
  if (goalTick === undefined && colony.goalComplete()) goalTick = colony.tick;
}
const intervals = colony.idleReport();
const workers = colony.workers.map(({ name }) => {
  const rows = intervals.filter(interval => interval.worker === name);
  const totals = {};
  for (const interval of rows) totals[interval.reason] = (totals[interval.reason] ?? 0) + interval.duration;
  return { worker: name, ticksByReason: totals, longest: rows.sort((a, b) => b.duration - a.duration)[0] };
});
console.log(JSON.stringify({
  configuration: colony.configuration, ticksPerSecond: 60, endTick: colony.tick, goalTick, reopenTick, workers,
  ...(process.argv.includes("--summary") ? {} : { intervals }),
}, null, 2));
