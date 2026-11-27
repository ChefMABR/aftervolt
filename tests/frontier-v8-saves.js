"use strict";

// v8 New Colony saves load (found by the code health check, 2026-11-27). No suite saved a v8 New Colony run, and two
// rules broke loading:
// - seed 9001 Standard: the workshop goes up turned (orientation 1), 2 wide and 3 deep, but the load check used the
//   3 x 2 footprint, so the salvage bench beside it read as overlapping ("workshop footprint", from about day 1).
// - seed 197 Rich with households: a wood-yield trip unloads at the main stockpile but its wood was not counted as on
//   its way, so other hauls filled the pile while it was out and the delivery overfilled it ("stockpile storage", day 13.8).
// - seed 4242 Standard with households: a furnace fuel haul carries up to FURNACE_FUEL (4) charcoal in one trip, but the
//   load check capped every industry haul at 3 ("industry haul", day 6.07).
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, roundTrip, forge } = require("./helpers");
const { FURNACE_FUEL } = require("../frontier");
const fullFuelHaul = colony => colony.workers.find(worker => worker.job?.purpose === "industry-fuel" && worker.job.count === FURNACE_FUEL);

const runs = [
  { seed: 9001, preset: "standard", flags: NEW_COLONY, days: 3, check: colony => colony.workshop?.orientation % 2 === 1, what: "a turned workshop" },
  { seed: 197, preset: "rich", flags: { ...NEW_COLONY, households: true, traits: false, skills: false, requests: false }, days: 15,
    check: (colony, seen) => seen.woodYield, what: "a wood-yield trip" },
  { seed: 4242, preset: "standard", flags: { ...NEW_COLONY, households: true, traits: false, skills: false, requests: false }, days: 6.5,
    check: (colony, seen) => seen.fullFuel, what: `a ${FURNACE_FUEL}-charcoal fuel haul` },
];

for (const { seed, preset, flags, days, check, what } of runs) {
  const label = `v8 ${seed} ${preset}${flags.households ? " households" : ""}`;
  const colony = new Colony(frontierConfig({ version: 8, seed, preset, flags }));
  const day = dayTicks(colony);
  const seen = { woodYield: false, fullFuel: false };
  while (colony.tick < days * day) {
    colony.step();
    if (colony.workers.some(worker => worker.job?.purpose === "wood-yield")) seen.woodYield = true;
    const hauler = !seen.fullFuel && fullFuelHaul(colony);
    if (hauler) {
      seen.fullFuel = true;
      roundTrip(colony, `${label}: save with a full fuel haul round-trips`);
      const index = colony.workers.indexOf(hauler);
      assert.throws(forge(colony, save => { save.workers[index].job.count = FURNACE_FUEL + 1; }), /industry haul/,
        `${label}: a fuel haul over the fuel slot is refused`);
    }
    if (colony.tick % 1000 === 0) {
      for (const pile of colony.piles()) {
        if (pile.inventory) assert.ok(colony.stockpileFree(pile.id) >= 0, `${label}: ${pile.id} not overfilled at tick ${colony.tick}`);
      }
      roundTrip(colony, `${label}: save at tick ${colony.tick} round-trips`);
    }
  }
  assert.ok(check(colony, seen), `${label}: the run has ${what}`);
  console.log(`${label}: saves load every 1,000 ticks to day ${days} (${what})`);
}
console.log("frontier-v8-saves: pass");
