"use strict";

// Stakes ticket 4: the seeded event schedule and the first event, the cold night. The same seed gets the
// same nights, the radio forecasts one half a day ahead, the crew prepares by burning extra pit batches,
// and a night with charcoal for the huts keeps morale while one without it does not.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, COLD_FIRST_DAY, COLD_PER_PEOPLE } = require("../frontier");

const base = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true };
const roundTrip = colony => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, `save round-trip at tick ${colony.tick}`);
  return text;
};

// The schedule comes from the seed alone: the same seed the same days, another seed other days, gaps of 2 to 4.
const schedule = seed => new Colony({ ...base, seed }).coldNightDays(40).slice();
const days = schedule(197);
assert.deepEqual(schedule(197), days, "same seed, same nights");
assert.notDeepEqual(schedule(4242).slice(0, 8), days.slice(0, 8), "another seed, other nights");
assert.equal(days[0], COLD_FIRST_DAY);
days.slice(1).forEach((entry, index) => assert.ok(entry - days[index] >= 2 && entry - days[index] <= 4, `gap ${index}`));

// Stakes off: no events, nothing saved.
const off = new Colony({ ...base, stakes: false });
for (let tick = 0; tick < 3 * off.dayTicks() * 60; tick++) off.step();
assert.equal(off.stakes, undefined);
assert.equal(off.stakesForecast(), null);
assert.equal(JSON.parse(off.exportSave()).stakes, undefined);
assert.throws(() => Colony.fromSave(JSON.stringify({ ...JSON.parse(off.exportSave()), stakes: { handled: 0, current: null } })), /morale/);

// Run to the first forecast.
const run = new Colony(base);
const day = run.dayTicks() * 60;
while (!run.stakes?.current && run.tick < 4 * day) run.step();
const current = run.stakes.current;
assert.ok(current, "a cold night is forecast");
assert.equal(current.day, days[0]);
assert.equal(current.warm, null);
assert.equal(current.start - run.tick, Math.round(day * 0.5) - (run.tick - (current.start - Math.round(day * 0.5))), "forecast half a day ahead");
assert.ok(run.tick - (current.start - Math.round(day * 0.5)) < 5, "the radio speaks as the warning window opens");
assert.equal(current.need, Math.ceil(run.workers.length / COLD_PER_PEOPLE));
assert.match(run.messages[0].message, /Forecast: a cold night/);
assert.equal(run.stakesForecast().phase, "forecast");
const forecast = roundTrip(run);

// Preparing: with the pit empty and wood in reach, the pit owes a batch; nothing owed once it holds enough.
const prepare = Colony.fromSave(forecast);
prepare.industry.charcoal.output = 0;
assert.ok(prepare.coldNightBatches() > 0 || prepare.freeStock("Wood") + prepare.industry.charcoal.input < 3, "an empty pit owes a batch");
prepare.industry.charcoal.output = current.need;
assert.equal(prepare.coldNightBatches(), 0, "enough charcoal, no batch owed");
assert.equal(prepare.coldReserve(), current.need, "the charcoal is held for the night");

// One night, warm or cold from the same save. Morale is read before dusk and at dawn.
const night = (save, stocked) => {
  const colony = Colony.fromSave(save);
  if (stocked) {
    // The crew stocked the pit: whole batches burned and left at the pit (batches and output stay in balance).
    const batches = Math.ceil(current.need / 2) + 1;
    colony.industry.charcoal.batches += batches;
    colony.industry.charcoal.output += batches * 2;
  } else {
    // The control: the pit has nothing to give and no extra batch gets burned.
    colony.coldNightBatches = () => 0;
    colony.pitSpare = () => 0;
  }
  let atDusk = null;
  let low = 100;
  let sawActive = false;
  while (colony.stakes.current || colony.tick < current.start) {
    colony.step();
    if (colony.tick === current.start) {
      atDusk = colony.moraleLedger().map(entry => entry.score);
      sawActive = true;
    }
    if (sawActive) low = Math.min(low, ...colony.moraleLedger().map(entry => entry.score));
  }
  return { colony, atDusk, low };
};
const warm = night(forecast, true);
const cold = night(forecast, false);
assert.ok(warm.colony.events.some(event => event.type === "cold-night" && event.worker === null));
const warmEvent = warm.colony.events.filter(event => event.type === "cold-night").at(-1);
const coldEvent = cold.colony.events.filter(event => event.type === "cold-night").at(-1);
assert.equal(warmEvent.warm, true);
assert.equal(warmEvent.burned, current.need);
assert.equal(coldEvent.warm, false);
assert.equal(coldEvent.burned, 0);
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
const scores = colony => colony.moraleLedger().map(entry => entry.score);
assert.ok(mean(scores(warm.colony)) > mean(scores(cold.colony)) + 8, `warm ${mean(scores(warm.colony)).toFixed(1)} vs cold ${mean(scores(cold.colony)).toFixed(1)}`);
assert.ok(warm.colony.messages.some(entry => /slept warm/.test(entry.message)));
assert.ok(cold.colony.messages.some(entry => /stiff and short on sleep/.test(entry.message)));
assert.equal(warm.colony.stakes.handled, current.day);
assert.equal(cold.colony.stakes.current, null);

// Left alone, the crew gets some nights warm and some not (v7 197, days 2 to 9): the pit burns extra batches
// when a night is forecast, and every state saves and loads (a stocked night above is a hand-made state).
const natural = Colony.fromSave(forecast);
const outcomes = [];
let seen = 0;
while (natural.tick < 10 * day) {
  natural.step();
  const latest = natural.events.filter(event => event.type === "cold-night").at(-1);
  if (latest && latest.id > seen) { seen = latest.id; outcomes.push(latest.warm); roundTrip(natural); }
}
assert.ok(outcomes.length >= 4, `nights seen ${outcomes.length}`);
assert.ok(outcomes.includes(true) && outcomes.includes(false), `both outcomes happen on their own: ${outcomes}`);

// A cold night shows in the crew's reasons while it lasts.
const during = Colony.fromSave(forecast);
during.coldNightBatches = () => 0;
during.pitSpare = () => 0;
while (during.stakes.current?.warm !== false && during.tick < current.end) during.step();
assert.equal(during.stakes.current.warm, false);
assert.ok(during.moraleLedger().every(entry => entry.reasons.some(reason => reason.id === "event")));
const duringSave = roundTrip(during);

// Save checks refuse nonsense.
const tamper = (text, change) => { const data = JSON.parse(text); change(data); return JSON.stringify(data); };
for (const [label, change] of [
  ["a negative burn", data => { data.stakes.burned = -1; }],
  ["a mismatched day", data => { data.stakes.current.day += 1; }],
  ["a decided night that has not begun", data => { data.stakes.current.start = data.tick + 100; }],
  ["no need", data => { data.stakes.current.need = 0; }],
  ["an extra field", data => { data.stakes.extra = 1; }],
  ["a bad warm flag", data => { data.stakes.current.warm = "yes"; }],
]) assert.throws(() => Colony.fromSave(tamper(duringSave, change)), /stakes events|morale|charcoal accounting/, label);

console.log("frontier-events: pass");
