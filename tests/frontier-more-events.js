"use strict";

// Stakes ticket 5: the dust storm, the pit fire and the blight. Each comes from the seed, saves and loads in
// every state, and has a way back. v7 seed 197 gets a blight on harvest 3 (day 4.4), a pit fire on day 5, and
// a dust storm on day 9 (the caravan post is up by then).
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS, EVENT_SCHEDULES } = require("../frontier");

const base = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, stakes: true };
const roundTrip = colony => {
  const text = colony.exportSave();
  assert.equal(Colony.fromSave(text).exportSave(), text, `save round-trip at tick ${colony.tick}`);
  return text;
};

// Schedules come from the seed alone, with the gaps the spec names; stakes off keeps none of it.
for (const [kind, spec] of Object.entries(EVENT_SCHEDULES)) {
  const list = seed => new Colony({ ...base, seed }).eventDays(kind, 60).slice();
  const days = list(197);
  assert.deepEqual(list(197), days, `${kind}: same seed, same events`);
  assert.notDeepEqual(list(4242).slice(0, 8), days.slice(0, 8), `${kind}: another seed, other events`);
  assert.equal(days[0], spec.first);
  days.slice(1).forEach((entry, index) => assert.ok(entry - days[index] >= spec.gap && entry - days[index] < spec.gap + spec.spread, `${kind} gap ${index}`));
}
const off = new Colony({ ...base, stakes: false });
for (let tick = 0; tick < 6 * off.dayTicks() * 60; tick++) off.step();
assert.equal(off.stakes, undefined);
assert.equal(off.stormOn(), false);
assert.equal(off.pitOnFire(), false);
assert.deepEqual(off.moreForecasts(), []);

// One run to day 9, keeping a save at the first forecast blight, the first fire and the first forecast storm.
const run = new Colony(base);
const day = run.dayTicks() * 60;
const saves = {};
while (run.tick < 9.6 * day) {
  run.step();
  const more = run.stakes.more;
  if (more.blight.current && !saves.blight) saves.blight = roundTrip(run);
  if (more.fire.current && !saves.fire) saves.fire = roundTrip(run);
  if (more.storm.current && !saves.storm) saves.storm = roundTrip(run);
}
assert.ok(saves.blight && saves.fire && saves.storm, "all three events happen on v7 197");
roundTrip(run);

// An older stakes save (no `more`) still loads, with every event idle.
const older = JSON.parse(Colony.fromSave(saves.blight).exportSave());
delete older.stakes.more;
assert.deepEqual(Colony.fromSave(JSON.stringify(older)).stakes.more, undefined);

// Blight: forecast on the radio and in the Goals pane, then the harvest it hits comes in at half; the next one is whole.
const harvestAfterBlight = control => {
  const colony = Colony.fromSave(saves.blight);
  if (control) colony.blightHit = () => 0;
  assert.equal(colony.stakes.more.blight.current.harvest, colony.farm.harvests + 1);
  assert.deepEqual(colony.moreForecasts().map(entry => entry.kind), ["blight"]);
  assert.ok(colony.messages.some(entry => /Forecast: blight/.test(entry.message)));
  // The event log keeps only the last 64, so watch it as it grows.
  const counts = [];
  let second = null;
  let lastId = colony.sequence - 1;
  while (counts.length < 2 && colony.tick < 9 * day) {
    colony.step();
    for (const event of colony.events) {
      if (event.id > lastId && event.type === "farm-harvested") counts.push(event.count);
    }
    lastId = colony.sequence - 1;
    if (counts.length === 1 && !second) second = colony.exportSave();
  }
  return { colony, first: counts[0], next: counts[1], second };
};
const blighted = harvestAfterBlight(false);
const healthy = harvestAfterBlight(true);
assert.equal(healthy.first, healthy.next, "no blight, two whole harvests");
assert.equal(blighted.next, healthy.next, "the harvest after a blight is whole");
assert.equal(blighted.colony.stakes.more.blight.lost, healthy.first - blighted.first, "the blight took what the harvest lost");
assert.ok(blighted.first < healthy.first && blighted.first >= healthy.first / 2, `half: ${blighted.first} of ${healthy.first}`);
assert.equal(blighted.colony.stakes.more.blight.current, null);
roundTrip(blighted.colony);
assert.ok(blighted.second && Colony.fromSave(blighted.second).stakes.more.blight.lost > 0, "a save right after the blight keeps its loss");
assert.ok(blighted.colony.messages.some(entry => /Blight: the harvest came in/.test(entry.message)));

// Pit fire: no warning, the burning batch is lost, the pit stops, and one worker's one trip puts it out.
const burning = Colony.fromSave(saves.fire);
const fire = burning.stakes.more.fire;
assert.equal(fire.current.day, fire.handled);
assert.equal(fire.lost, 1);
assert.equal(burning.pitOnFire(), true);
assert.equal(burning.industryOperator("charcoal"), undefined, "nobody is burning a batch");
assert.equal(burning.industry.charcoal.autoFed, false);
assert.deepEqual(burning.moreForecasts().map(entry => entry.kind), ["pit-fire"]);
assert.ok(burning.messages.some(entry => /Fire at the charcoal pit/.test(entry.message)));
const watch = (colony, ticks) => {
  let busiest = 0;
  for (let step = 0; step < ticks && colony.pitOnFire(); step++) {
    colony.step();
    busiest = Math.max(busiest, colony.workers.filter(worker => worker.job?.stage === "extinguish").length);
    assert.equal(colony.industryOperator("charcoal"), undefined, "no one burns a batch while the pit is on fire");
  }
  return busiest;
};
const left = Colony.fromSave(saves.fire);
left.chooseFireWork = () => false;
left.workers.forEach(worker => { if (worker.job?.stage === "extinguish") worker.job = null; });
const batchesBefore = left.industry.charcoal.batches;
assert.equal(watch(left, day / 2), 0);
assert.equal(left.pitOnFire(), true, "with nobody sent, the pit stays out");
assert.equal(left.industry.charcoal.batches, batchesBefore, "and burns nothing");
roundTrip(left);
const crew = Colony.fromSave(saves.fire);
assert.equal(watch(crew, day / 2), 1, "exactly one worker goes");
assert.equal(crew.pitOnFire(), false, "and the fire is out");
assert.ok(crew.events.some(event => event.type === "pit-fire-out"));
assert.ok(crew.tick - burning.tick < day / 4, "within a quarter of a day");
assert.equal(crew.stakes.more.fire.lost, 1);
roundTrip(crew);
// A save in the middle of the trip loads and finishes it.
const mid = Colony.fromSave(saves.fire);
while (!mid.workers.some(worker => worker.job?.stage === "extinguish" && worker.job.work > 0) && mid.pitOnFire()) mid.step();
const midText = roundTrip(mid);
const resumed = Colony.fromSave(midText);
assert.equal(watch(resumed, day / 2), 1);
assert.equal(resumed.pitOnFire(), false);

// Dust storm: forecast half a day ahead, closes the caravan's shipments and the district's gathering, then passes.
const storm = Colony.fromSave(saves.storm);
const when = storm.stakes.more.storm.current;
assert.equal(when.day, storm.stakes.more.storm.handled);
assert.equal(when.start - storm.tick <= Math.round(day * 0.5), true, "forecast no more than half a day ahead");
assert.equal(when.end - when.start, Math.round(day * 0.25));
assert.equal(storm.stormOn(), false, "forecast, not yet here");
assert.deepEqual(storm.moreForecasts().map(entry => entry.phase), ["forecast"]);
assert.ok(storm.messages.some(entry => /Forecast: a dust storm/.test(entry.message)));
const tryShipment = colony => {
  const worker = colony.workers.find(entry => !entry.job);
  colony.market.shipments.push({ id: 9999, status: "accepted", direction: "out", item: "Boards", quantity: 1 });
  const chosen = colony.chooseShipment(worker);
  colony.market.shipments.pop();
  return chosen;
};
const districtNode = colony => {
  const worker = colony.workers.find(entry => !entry.job);
  colony.nodes.forEach(node => { if (node.item === "Wood") node.remaining = 0; });
  const donor = colony.nodes.find(node => node.item === "Wood");
  colony.nodes.push({ ...donor, id: "district-test-wood", district: true, remaining: 5, claimed: 0 });
  return colony.closestPatchNode(worker, "Wood")?.id;
};
const quiet = Colony.fromSave(saves.storm);
while (quiet.tick < when.start - 5) quiet.step();
quiet.workers.forEach(worker => { worker.job = null; });
assert.equal(districtNode(Colony.fromSave(saves.storm)), "district-test-wood", "before the storm a district node is reachable");
const closed = Colony.fromSave(saves.storm);
closed.stakes.more.storm.current.start = closed.tick;
assert.equal(closed.stormOn(), true);
assert.equal(districtNode(closed), undefined, "in the storm the district is closed");
// The caravan route: a shipment is taken on a clear day and left alone in a storm.
const clear = Colony.fromSave(saves.storm);
clear.workers.forEach(worker => { worker.job = null; });
const stormy = Colony.fromSave(saves.storm);
stormy.workers.forEach(worker => { worker.job = null; });
stormy.stakes.more.storm.current.start = stormy.tick;
assert.equal(tryShipment(clear), true, "a clear day: the shipment is taken");
assert.equal(tryShipment(stormy), false, "a storm: it is left");
// It passes: the storm arrives, ends, and the radio says so.
const passing = Colony.fromSave(saves.storm);
let sawOn = false;
while (passing.stakes.more.storm.current && passing.tick < when.end + 10) {
  passing.step();
  sawOn ||= passing.stormOn();
  assert.equal(passing.stormOn(), passing.tick >= when.start && passing.tick < when.end || false && passing.stormOn());
}
assert.equal(sawOn, true);
assert.equal(passing.stormOn(), false);
assert.equal(passing.stakes.more.storm.current, null);
assert.ok(passing.messages.some(entry => /dust storm has passed/.test(entry.message)));
roundTrip(passing);

// Save checks refuse nonsense in each event.
const tamper = (text, change) => { const data = JSON.parse(text); change(data); return JSON.stringify(data); };
for (const [label, save, change] of [
  ["a storm that ends before it starts", saves.storm, data => { data.stakes.more.storm.current.end = data.stakes.more.storm.current.start; }],
  ["a storm on the wrong day", saves.storm, data => { data.stakes.more.storm.current.day += 1; }],
  ["a negative loss", saves.blight, data => { data.stakes.more.blight.lost = -1; }],
  ["a blight on the wrong harvest", saves.blight, data => { data.stakes.more.blight.current.harvest += 1; data.stakes.more.blight.handled += 1; }],
  ["a blight loss with no blight", saves.blight, data => { data.stakes.more.blight.lost = 5; }],
  ["a fire with no lost batch", saves.fire, data => { data.stakes.more.fire.lost = 0; }],
  ["a lost batch with no fire", saves.fire, data => { data.stakes.more.fire.lost = 3; }],
  ["an extra field", saves.fire, data => { data.stakes.more.extra = 1; }],
  ["a fire that has not begun", saves.fire, data => { data.stakes.more.fire.current.start = data.tick + 5; }],
]) assert.throws(() => Colony.fromSave(tamper(save, change)), /stakes events|crop accounting|material accounting|morale/, label);
const trip = tamper(midText, data => { data.workers.find(worker => worker.job?.stage === "extinguish").job.tile = [0, 0]; });
assert.throws(() => Colony.fromSave(trip), /stakes events/, "a fire job at the wrong tile");
const noFire = tamper(midText, data => { data.stakes.more.fire.current = null; });
assert.throws(() => Colony.fromSave(noFire), /stakes events|accounting/, "a fire job with no fire");

console.log("frontier-more-events: pass");
