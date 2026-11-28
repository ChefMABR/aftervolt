"use strict";

// M5.8 Households ticket 8 `traits`. v8 seed 197, Rich preset, New Colony flags and `households: true`. Every person
// has one trait fixed by their name (the four founders one each, a grown child their own), and each trait changes one
// named choice: a Homebody leaves a far trip to a free worker, a Hardy worker shrugs off a cold night, a Tinkerer
// leaves clearing and planting to the others, an Early riser keeps working on Lift spirits until morale is under 45.
// The observer's "why" names the trait; the Crew pane card shows it with a drawn portrait. Traits are not saved: a
// save loads and plays on to the same state. `traits: false` and households off give no traits.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, runTo, roundTrip } = require("./helpers");
const { FRONTIER_TRAITS, FRONTIER_TRAIT_ORDER, HOMEBODY_REACH, EARLY_RISER_BREAK, FRONTIER_CHILDREN } = require("../frontier");
const { refreshCrewCard } = require("../crew-card");

const config = frontierConfig({ version: 8, preset: "rich", flags: { ...NEW_COLONY, households: true, candidates: false } });
const colony = new Colony(config);
const day = dayTicks(colony);
const byName = (run, name) => run.workers.find(worker => worker.name === name);

// One trait each for the founders, a trait for every settler and child name, none without households or with traits off.
assert.deepEqual(colony.workers.map(worker => colony.traitOf(worker)), FRONTIER_TRAIT_ORDER, "the four founders have one trait each");
assert.ok(FRONTIER_CHILDREN.every(([name]) => FRONTIER_TRAIT_ORDER.includes(colony.traitOf(name))), "a grown child has a trait of their own");
assert.equal(new Colony(frontierConfig({ version: 8, preset: "rich", flags: NEW_COLONY })).traitOf(colony.workers[0]), null, "households off: no traits");
assert.equal(new Colony({ ...config, traits: false }).traitOf(colony.workers[0]), null, "traits false: no traits");
assert.equal(colony.traitWhy(colony.workers[0]).last, null, "no choice changed yet");

// Played on, each trait changes a choice and the observer's why names it.
const firstDay = {};
assert.ok(runUntil(colony, run => {
  for (const [name, note] of Object.entries(run.traitNotes ?? {})) firstDay[run.traitOf(name)] ??= { name, day: note.tick / day };
  return FRONTIER_TRAIT_ORDER.every(trait => firstDay[trait]);
}, 30 * day), `every trait changes a choice within 30 days (${JSON.stringify(firstDay)})`);
const pattern = { homebody: /they left a trip for \w+ \d+ tiles from camp to someone else\.$/, hardy: /a cold night with no charcoal did not lower their morale\.$/,
  tinkerer: /they left clearing and planting to someone else and kept to station work\.$/, earlyRiser: /they kept working instead of a break at morale \d+\.$/ };
for (const trait of FRONTIER_TRAIT_ORDER) {
  const { name } = firstDay[trait];
  const why = colony.traitWhy({ name });
  assert.equal(why.label, FRONTIER_TRAITS[trait].label);
  assert.match(why.last.text, new RegExp(`^${name} is an? ${FRONTIER_TRAITS[trait].label}, so `), why.last.text);
  assert.match(why.last.text, pattern[trait], why.last.text);
}
console.log(`traits: first choices ${FRONTIER_TRAIT_ORDER.map(trait => `${trait} ${firstDay[trait].name} day ${firstDay[trait].day.toFixed(2)}`).join(", ")}`);

// Each choice side by side with a worker without the trait, on copies of a save.
const save = colony.exportSave();
const copy = () => Colony.fromSave(save);
const [homebody, hardy, tinkerer, earlyRiser] = FRONTIER_TRAIT_ORDER.map(trait => colony.workers.find(worker => colony.traitOf(worker) === trait).name);
{
  // Homebody: a stocking trip to a node beyond HOMEBODY_REACH is left while someone else is free; a food run is not.
  const run = copy();
  const [cx, cy] = run.map.camp;
  const far = run.nodes.find(node => Math.abs(node.tile[0] - cx) + Math.abs(node.tile[1] - cy) > HOMEBODY_REACH);
  assert.ok(far, "a node lies beyond the homebody's reach");
  for (const worker of run.workers) if (worker.name !== homebody) worker.job = null;
  assert.equal(run.homebodySkips(byName(run, homebody), far, "storage"), true, "a Homebody leaves the far trip");
  assert.equal(run.homebodySkips(byName(run, homebody), far, "forage"), false, "but still forages");
  assert.equal(run.homebodySkips(byName(run, hardy), far, "storage"), false, "others take far trips");
  for (const worker of run.workers) if (worker.name !== homebody) worker.job = { stage: "gather" };
  assert.equal(run.homebodySkips(byName(run, homebody), far, "storage"), false, "with nobody else free, the Homebody goes");
}
{
  // Hardy: a cold night with no charcoal pulls everyone's morale but theirs.
  const run = copy();
  run.stakes.current = { day: 1, start: run.tick - 1, end: run.tick + day, need: 2, warm: false };
  const event = name => run.moraleReasons(byName(run, name), null).find(reason => reason.id === "event");
  assert.ok(event(homebody).pull < 0, "a cold night pulls morale");
  assert.equal(event(hardy).pull, 0, "a Hardy worker shrugs it off");
  assert.match(event(hardy).text, /Hardy/);
}
{
  // Tinkerer: clearing and planting are left to a free worker while the camp clears land or replants.
  const run = copy();
  run.continuity.active = { ...(run.continuity.active ?? {}), kind: "space" };
  for (const worker of run.workers) if (worker.name !== tinkerer) worker.job = null;
  assert.equal(run.tinkererSkipsField(byName(run, tinkerer)), true, "a Tinkerer leaves the clearing");
  assert.equal(run.tinkererSkipsField(byName(run, homebody)), false, "others clear land");
  run.continuity.active = { ...run.continuity.active, kind: "camp" };
  assert.equal(run.tinkererSkipsField(byName(run, tinkerer)), false, "only while land is cleared or trees planted");
}
{
  // Early riser: on Lift spirits a Low worker takes a break; an Early riser only below EARLY_RISER_BREAK.
  const run = copy();
  run.continuity.active = { ...(run.continuity.active ?? {}), kind: "spirits" };
  const records = run.moraleRecords();
  for (const record of records) Object.assign(record, { score: EARLY_RISER_BREAK + 5, breakUntil: null });
  assert.equal(run.liftSpirits(byName(run, homebody)), true, "a Low worker takes a break");
  assert.equal(run.liftSpirits(byName(run, earlyRiser)), false, "an Early riser keeps working");
  records[run.workers.findIndex(worker => worker.name === earlyRiser)].score = EARLY_RISER_BREAK - 5;
  assert.equal(run.liftSpirits(byName(run, earlyRiser)), true, "until morale is well down");
}

// The Crew pane card: the trait, what it does, the why, and a portrait drawn once per worker.
const nodes = { "crew-card": { hidden: true }, "crew-trait": {}, "crew-trait-line": {}, "crew-trait-why": {} };
let drawn = 0;
const ctx = new Proxy({}, { get: (target, key) => key === "fillRect" ? () => drawn++ : () => {} });
nodes["crew-portrait"] = { width: 96, dataset: {}, getContext: () => ctx };
const doc = { getElementById: id => nodes[id] ?? null };
const index = colony.workers.findIndex(worker => worker.name === firstDay.hardy.name);
refreshCrewCard(doc, colony, index, true);
assert.equal(nodes["crew-card"].hidden, false);
assert.equal(nodes["crew-trait"].textContent, "Hardy");
assert.equal(nodes["crew-trait-line"].textContent, FRONTIER_TRAITS.hardy.line);
assert.equal(nodes["crew-trait-why"].textContent, `Why: ${colony.traitWhy(colony.workers[index]).last.text}`);
assert.ok(drawn > 5, "the portrait is drawn");
const once = drawn;
refreshCrewCard(doc, colony, index, true);
assert.equal(drawn, once, "the portrait is drawn once per worker");
refreshCrewCard(doc, colony, index, false);
assert.equal(nodes["crew-card"].hidden, true, "no card with nobody selected");
refreshCrewCard(doc, new Colony({ ...config, traits: false, skills: false }), 0, true);
assert.equal(nodes["crew-card"].hidden, true, "no card without traits or skills");

// Not saved: a save round-trips, keeps no trait records, and plays on to the same state as the run.
assert.ok(!("traitNotes" in JSON.parse(save)), "trait notes are not saved");
const loaded = roundTrip(colony, "a traits run round-trips");
assert.deepEqual(loaded.workers.map(worker => loaded.traitOf(worker)), colony.workers.map(worker => colony.traitOf(worker)));
const until = colony.tick + day;
runTo(colony, until);
runTo(loaded, until);
assert.equal(loaded.exportSave(), colony.exportSave(), "a loaded traits run plays on to the same state");
console.log("households-traits passed");
