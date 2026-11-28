"use strict";

// M5.8 Households ticket 9 `skills`. v8 seed 197, Rich preset, New Colony flags and `households: true`. Every worker
// practises five job families (gather, haul, build, craft, farm); practice is days of that work, saved, and speeds it
// up to +25% at SKILL_FULL_DAYS[family]. When the worker deciding could take station, farm or build work and a free
// worker later in the tick's order is SKILL_HANDOFF more skilled, the work is left to them (even ticks only). The
// Crew pane card lists the skills and the last hand-off. A save keeps the practice and plays on to the same state.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, runTo, roundTrip, forge } = require("./helpers");
const { SKILL_FAMILIES, SKILL_BONUS, SKILL_FULL_DAYS, SKILL_HANDOFF } = require("../frontier");
const { refreshCrewCard } = require("../crew-card");

const config = frontierConfig({ version: 8, preset: "rich", flags: { ...NEW_COLONY, households: true, candidates: false, requests: false } });
const colony = new Colony(config);
const day = dayTicks(colony);

// Off without households or with skills false; on, everyone starts with no practice.
const plain = new Colony(frontierConfig({ version: 8, preset: "rich", flags: NEW_COLONY }));
assert.equal(plain.skillsCard(plain.workers[0]), null, "households off: no skills");
assert.equal(plain.workers[0].skills, undefined, "households off: no skills record on a worker");
assert.equal(plain.skilledEffort({ job: { stage: "craft" }, skills: { craft: 9 } }, 1), 1, "households off: no speed-up");
const pinned = new Colony({ ...config, skills: false });
assert.equal(pinned.skillsCard(pinned.workers[0]), null, "skills false: no skills");
assert.equal(pinned.configuration.skills, false, "skills false is kept in the configuration");
assert.deepEqual(colony.workers.map(worker => worker.skills), colony.workers.map(() => ({})), "founders start with no practice");
assert.equal(colony.skillsCard(colony.workers[0]).text, "Skills: no practice yet");
assert.deepEqual(SKILL_FAMILIES, ["gather", "haul", "build", "craft", "farm"]);
assert.equal(SKILL_BONUS, 0.25);

// The speed-up grows with practice to +25% and stops there; work stages and the delivery walk pick their family.
const probe = { job: { stage: "process" }, skills: { craft: SKILL_FULL_DAYS.craft / 2 } };
assert.equal(colony.skillBonus(probe, "craft"), SKILL_BONUS / 2, "half the practice gives half the bonus");
assert.equal(colony.skilledEffort(probe, 1), 1 + SKILL_BONUS / 2, "station work is craft");
probe.skills.craft = SKILL_FULL_DAYS.craft;
assert.equal(colony.skilledEffort(probe, 1), 1 + SKILL_BONUS, "full practice gives +25%");
assert.equal(probe.skills.craft, SKILL_FULL_DAYS.craft, "practice is capped at the full days");
const walker = { job: { stage: "deliver" }, skills: { haul: SKILL_FULL_DAYS.haul } };
assert.equal(colony.haulEffort(walker, 1), 1 + SKILL_BONUS, "a delivery walk is hauling");
assert.equal(colony.haulEffort({ job: { stage: "pickup" }, skills: { haul: SKILL_FULL_DAYS.haul } }, 1), 1, "walking to a pickup is not");
for (const [stage, family] of [["gather", "gather"], ["clear", "gather"], ["build", "build"], ["roof", "build"], ["craft", "craft"],
  ["fabricate", "craft"], ["plant", "farm"], ["harvest", "farm"], ["replant", "farm"]]) {
  const worker = { job: { stage } };
  colony.skilledEffort(worker, 1);
  assert.ok(worker.skills[family] > 0, `${stage} practises ${family}`);
}
assert.equal(colony.skilledEffort({ job: { stage: "care" } }, 1), 1, "minding a child is no family");

// When two workers are free, the more skilled one takes the work: the first leaves it on an even tick.
{
  const run = new Colony(config);
  const [first, second] = run.workers;
  run.tick = 10;
  assert.equal(run.skillDefers(first, "craft"), false, "equal practice: no hand-off");
  second.skills.craft = SKILL_FULL_DAYS.craft * SKILL_HANDOFF / SKILL_BONUS;
  assert.equal(run.skillDefers(first, "craft"), true, "a free, more skilled worker later in the order takes it");
  assert.equal(run.skillDefers(second, "craft"), false, "the skilled one does not hand it back");
  assert.equal(run.skilledChoice(second, "craft", () => true), true);
  assert.match(run.skillsCard(second).last.text, /^Morrow left the craft work to Vesper, who is more practised at it \(\+5%\)\.$/);
  run.tick = 11;
  assert.equal(run.skillDefers(first, "craft"), false, "odd ticks never hand off, so work waits at most one tick");
  run.tick = 12;
  second.job = { stage: "craft" };
  assert.equal(run.skillDefers(first, "craft"), false, "a busy worker is not free to take it");
  second.job = null;
  second.energy = 40;
  assert.equal(run.skillDefers(first, "craft"), false, "a hungry worker will go and eat first");
  assert.equal(run.skillDefers(run.workers[2], "craft"), false, "only a worker later in the order, who decides this tick");
}

// Played on: everyone practises the work they do, and a hand-off happens on its own.
let handoff = null;
assert.ok(runUntil(colony, run => {
  handoff ??= Object.values(run.skillNotes ?? {})[0] ?? null;
  return handoff && run.tick >= 8 * day;
}, 20 * day), "a less practised worker leaves work to a more practised one within 20 days");
assert.match(handoff.text, /^\w+ left the (craft|farm|build) work to \w+, who is more practised at it \(\+\d+%\)\.$/, handoff.text);
for (const worker of colony.workers.slice(0, 4)) {
  const practised = SKILL_FAMILIES.filter(family => colony.skillBonus(worker, family) > 0);
  assert.ok(practised.length >= 3, `${worker.name} practises at least three families (${practised})`);
  assert.ok(Object.entries(worker.skills).every(([family, days]) => days > 0 && days <= SKILL_FULL_DAYS[family]));
}
const best = SKILL_FAMILIES.map(family => Math.max(...colony.workers.map(worker => colony.skillBonus(worker, family))));
assert.ok(best.some(bonus => bonus >= 0.1), `someone is at least 10% faster at something by day 8 (${best})`);

// The Crew pane card lists the skills, best first, and the last hand-off.
const index = colony.workers.findIndex(worker => colony.skillNotes?.[worker.name]);
const nodes = { "crew-card": { hidden: true }, "crew-trait": {}, "crew-trait-line": {}, "crew-trait-why": {}, "crew-skills": {} };
const doc = { getElementById: id => nodes[id] ?? null };
refreshCrewCard(doc, colony, index, true);
const card = colony.skillsCard(colony.workers[index]);
assert.match(card.text, /^Skills: (Gather|Haul|Build|Craft|Farm) \+\d+%(, \w+ \+\d+%)*$/, card.text);
assert.ok(card.skills.every((entry, at) => at === 0 || card.skills[at - 1].bonus >= entry.bonus), "best skill first");
assert.equal(nodes["crew-skills"].textContent, `${card.text}. ${card.last.text}`);
nodes["crew-card"].hidden = true;
refreshCrewCard(doc, new Colony({ ...config, traits: false }), 0, true);
assert.equal(nodes["crew-card"].hidden, false, "traits off: the card still shows skills");
assert.equal(nodes["crew-trait"].textContent, "No trait");
assert.equal(nodes["crew-skills"].textContent, "Skills: no practice yet.");

// A save keeps practice and plays on to the same state; a forged skill is refused.
const loaded = roundTrip(colony, "a skills run round-trips");
assert.deepEqual(loaded.workers.map(worker => worker.skills), colony.workers.map(worker => worker.skills), "practice is saved");
runTo(colony, colony.tick + day);
runTo(loaded, loaded.tick + day);
assert.equal(loaded.exportSave(), colony.exportSave(), "a loaded skills run plays on to the same day");
assert.throws(forge(colony, save => { save.workers[0].skills.juggling = 1; }), /worker skills/);
assert.throws(forge(colony, save => { save.workers[0].skills.haul = -1; }), /worker skills/);
assert.throws(forge(colony, save => { save.workers[0].skills.craft = SKILL_FULL_DAYS.craft + 1; }), /worker skills/);
assert.throws(forge(colony, save => { save.workers[0].skills = 3; }), /worker skills/);
const older = JSON.parse(colony.exportSave());
for (const worker of older.workers) delete worker.skills;
assert.deepEqual(Colony.fromSave(JSON.stringify(older)).workers[0].skills, {}, "a ticket 8 save loads with no practice");

console.log(`households-skills: first hand-off day ${(handoff.tick / day).toFixed(2)} (${handoff.text}); day ${(colony.tick / day).toFixed(1)} best `
  + SKILL_FAMILIES.map((family, at) => `${family} +${Math.round(best[at] * 100)}%`).join(", "));
console.log("households-skills passed");
