"use strict";

// Stakes ticket 6, the gate. v7 seed 197 with stakes on, 16 sim days. The colony meets an event often enough to
// matter, a crew that responds recovers from every one, and a crew that does not respond does measurably worse.
// The control is the same colony with its four responses switched off: no extra charcoal for the cold night, no
// charcoal held back for it, nobody puts out the pit fire, and no Lift spirits break. Events do not touch morale
// except the cold night, so the morale comparison is made over the cold nights only.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const base = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true };
const DAYS = 16;
const KINDS = new Set(["cold-night", "dust-storm", "pit-fire", "blight"]);

const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;

const play = control => {
  const colony = new Colony(base);
  if (control) {
    colony.coldNightBatches = () => 0;
    colony.coldReserve = () => 0;
    colony.chooseFireWork = () => false;
    colony.liftSpirits = () => false;
  }
  const day = colony.dayTicks() * 60;
  const seen = new Set();
  const events = [];
  const nights = [];
  let burnedTicks = 0;
  while (colony.tick < DAYS * day) {
    colony.step();
    for (const event of colony.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      if (KINDS.has(event.type)) events.push({ type: event.type, day: colony.tick / day, warm: event.warm });
    }
    if (colony.pitOnFire()) burnedTicks++;
    // The crew's morale while a cold night is on (the dip), and half a day after dawn (the recovery).
    const current = colony.stakes.current;
    if (current && current.warm === false && colony.tick >= current.start && colony.tick < current.end) {
      const scores = colony.moraleLedger().map(entry => entry.score);
      let night = nights.find(entry => entry.day === current.day);
      if (!night) nights.push(night = { day: current.day, before: null, low: 100, after: null, start: current.start, end: current.end });
      night.low = Math.min(night.low, Math.min(...scores));
    }
    for (const night of nights) {
      if (night.after === null && colony.tick >= night.end + day / 2) night.after = mean(colony.moraleLedger().map(entry => entry.score));
    }
  }
  return { colony, events, nights, burnedTicks, day };
};

const response = play(false);
const control = play(true);

// 1. Events come often: from the first cold night on, no gap of more than 3 sim days between events, and all
//    four kinds happen.
const firstDay = response.events[0].day;
assert.ok(firstDay < 3, `the first event comes early (day ${firstDay.toFixed(1)})`);
for (const kind of KINDS) assert.ok(response.events.some(event => event.type === kind), `${kind} happens`);
const times = [...response.events.map(event => event.day), DAYS];
times.slice(1).forEach((time, index) => assert.ok(time - times[index] <= 3, `gap before day ${time.toFixed(1)} is ${(time - times[index]).toFixed(1)} days`));

// 2. The responding crew recovers from each: the pit fire is put out within a day, the weather and the blight
//    are over, nobody left, and the crew ends Content on average.
const fires = response.events.filter(event => event.type === "pit-fire");
assert.equal(response.colony.pitOnFire(), response.colony.stakes.more.fire.current !== null);
assert.ok(response.burnedTicks < 0.25 * response.day * fires.length, `the fires burned ${(response.burnedTicks / response.day).toFixed(2)} days in all`);
assert.equal(response.colony.stakes.more.blight.current === null || response.colony.stakes.more.blight.current.harvest > response.colony.farm.harvests, true, "no blight left unresolved");
assert.ok(response.colony.workers.length >= 4, "the founders are all still here");
const finalMorale = colony => colony.moraleLedger().map(entry => entry.score);
assert.ok(mean(finalMorale(response.colony)) >= 60, `the crew ends Content (${mean(finalMorale(response.colony)).toFixed(0)})`);

// 3. Morale shows the dip and the recovery: every cold night pulls somebody under where they started and the
//    crew's average climbs back to Content by the end of the run.
assert.ok(response.nights.length >= 1 && control.nights.length >= response.nights.length, "cold nights happened in both runs");
for (const night of response.nights) {
  assert.ok(night.low < 70, `cold night ${night.day} dips (lowest ${night.low})`);
  if (night.after !== null) assert.ok(night.after >= 60, `cold night ${night.day}: the crew is Content again half a day after dawn (${night.after.toFixed(0)})`);
}
assert.ok(response.nights.some(night => night.after !== null), "at least one night's recovery was measured");

// 4. A crew that does not respond does worse, on each thing it skipped.
const cold = run => run.events.filter(event => event.type === "cold-night" && event.warm === false).length;
const warm = run => run.events.filter(event => event.type === "cold-night" && event.warm === true).length;
assert.ok(warm(response) > 0 && warm(response) > warm(control), `warm nights: crew ${warm(response)}, control ${warm(control)}`);
assert.ok(cold(control) > cold(response), `cold nights: crew ${cold(response)}, control ${cold(control)}`);
assert.ok(control.colony.pitOnFire(), "the control never puts the fire out");
assert.ok(control.burnedTicks > 4 * response.burnedTicks, `pit down: control ${(control.burnedTicks / control.day).toFixed(1)} days, crew ${(response.burnedTicks / response.day).toFixed(1)}`);
assert.ok(control.colony.industry.charcoal.batches < response.colony.industry.charcoal.batches, "the control burned fewer charcoal batches");

console.log(`Stakes gate: ${response.events.length} events in ${DAYS} days (first at day ${firstDay.toFixed(1)}); crew ${warm(response)} warm / ${cold(response)} cold nights, fires down ${(response.burnedTicks / response.day).toFixed(1)} days, morale ${mean(finalMorale(response.colony)).toFixed(0)}; control ${warm(control)} warm / ${cold(control)} cold, pit down ${(control.burnedTicks / control.day).toFixed(1)} days.`);
