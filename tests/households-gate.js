"use strict";

// M5.8 Households ticket 12, the gate. v7 seed 197 and v8 seed 197 (Standard, the New Colony default), New Colony
// flags with `households: true`, 30 sim days. On each map: a shelter the player orders on day 2 stands by day 6; a full
// house holds growth back until the crew builds housing; a child is born and grows into a worker; a trait changes a
// choice the observer names; no settler leaves; at least 12 people live in camp (workers and children). On v8 197 idle
// stays at or under today's (households off). A save taken while a birth is pending loads to the same outcome, with
// no duplicate people or beds. v7 197's idle rises with the bigger crew (lack of work, STATUS Known bugs).
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo } = require("./helpers");
const { BIRTH_DAYS } = require("../frontier");

const DAYS = 30;
// Idle share (jobless worker samples, day 2 to 30) with households off, measured 2026-11-27: v8 197 Standard 24.66%.
const TODAY_IDLE = { 8: 0.2466 };

const farFit = colony => {
  const [cx, cy] = colony.map.camp;
  // Camp reach grows with finished buildings, so stay in the campfire's own ring (SHELTER_RADIUS, 7) as before.
  for (let r = 7; r >= 0; r--) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (colony.blueprintFit("shelter", [x, y], 0).ok) return [x, y];
  }
  throw new Error("no shelter fits on day 2");
};

// Names and bed slots are unique: nobody counted twice, no bed held twice.
const checkUnique = (colony, label) => {
  const children = colony.householdList().flatMap(household => household.children.filter(child => child.grownTick === null).map(child => child.child));
  const names = [...colony.workers.map(worker => worker.name), ...children];
  assert.equal(new Set(names).size, names.length, `${label}: no duplicate people (${names.join(", ")})`);
  const slots = [...colony.workers.map(worker => colony.bedOf(worker)).filter(slot => slot >= 0), ...colony.heldBeds()];
  assert.equal(new Set(slots).size, slots.length, `${label}: no bed held twice`);
};

const play = version => {
  const colony = new Colony(frontierConfig({ version, seed: 197, preset: version === 8 ? "standard" : null, flags: { ...NEW_COLONY, households: true } }));
  const day = dayTicks(colony);
  const label = `v${version} 197`;
  runTo(colony, 2 * day);
  const tile = farFit(colony);
  assert.ok(colony.placeBlueprint("shelter", tile, 0).ok, `${label}: the shelter order is placed`);
  const seen = new Set();
  const facts = { shelterAt: null, events: [], fullWaits: 0, maxPeople: 0, idle: 0, samples: 0, pending: null, after: null };
  runTo(colony, DAYS * day, run => {
    for (const event of run.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      if (["settler-arrived", "settler-left", "child-born", "child-grown", "shelter-commissioned"].includes(event.type)) facts.events.push({ type: event.type, tick: run.tick });
    }
    if (facts.shelterAt === null && run.shelters.some(site => site.tile.join() === tile.join() && site.status === "commissioned")) facts.shelterAt = run.tick;
    if (run.tick % 10 === 0) {
      for (const worker of run.workers) { facts.samples++; if (!worker.job) facts.idle++; }
    }
    if (run.tick % 60 === 0) {
      if (/^Every bed is taken/.test(run.householdArrivalWait() ?? "")) facts.fullWaits++;
      const living = run.householdList().reduce((sum, household) => sum + household.children.filter(child => child.grownTick === null).length, 0);
      facts.maxPeople = Math.max(facts.maxPeople, run.workers.length + living);
    }
    // The first birth forecast: save now, and keep the run's own save a day after the baby is due.
    const due = run.householdList().find(household => household.birth)?.birth.dueTick;
    if (!facts.pending && due) facts.pending = { save: run.exportSave(), tick: run.tick, check: due + day };
    if (facts.pending && !facts.after && run.tick === facts.pending.check) facts.after = run.exportSave();
  });
  return { colony, day, label, tile, facts };
};

for (const version of [7, 8]) {
  const { colony, day, label, tile, facts } = play(version);
  const at = type => facts.events.filter(event => event.type === type).map(event => event.tick / day);

  // An ordered shelter on day 2 stands on its tile by day 6.
  assert.ok(facts.shelterAt !== null && facts.shelterAt <= 6 * day,
    `${label}: the ordered shelter at ${tile.join(",")} stands by day 6 (${facts.shelterAt === null ? "never" : `day ${(facts.shelterAt / day).toFixed(1)}`})`);

  // A full house blocks growth until the crew builds housing: a settler walks in only after a new home stands.
  assert.ok(facts.fullWaits > 0, `${label}: growth waits on a full house at some point`);
  const homes = facts.events.filter(event => event.type === "shelter-commissioned").length + colony.bunkhouses.filter(site => site.status === "commissioned").length;
  assert.ok(homes >= 2, `${label}: the crew built housing (${homes} homes)`);
  assert.equal(at("settler-left").length, 0, `${label}: nobody leaves`);
  assert.ok(colony.bedCount() <= 16 && colony.peopleCount() <= colony.bedCount(), `${label}: everyone has a bed`);

  // A child is born and grows into a worker.
  assert.ok(at("child-born").length >= 1 && at("child-grown").length >= 1,
    `${label}: a child is born (days ${at("child-born").map(d => d.toFixed(1)).join(", ")}) and grows into a worker (${at("child-grown").map(d => d.toFixed(1)).join(", ")})`);

  // A trait changes a choice the observer names.
  const why = colony.workers.map(worker => colony.traitWhy(worker)).find(entry => entry?.last);
  assert.ok(why, `${label}: a trait changed a choice`);
  assert.match(why.last.text, new RegExp(`is an? ${why.label}, so `), `${label}: the observer names it`);

  // At least 12 people (workers and children) by day 30.
  assert.ok(facts.maxPeople >= 12, `${label}: the camp reaches 12 people (${facts.maxPeople})`);

  // Idle stays at or under today's on the New Colony default map.
  const idle = facts.idle / facts.samples;
  if (TODAY_IDLE[version] !== undefined) assert.ok(idle <= TODAY_IDLE[version], `${label}: idle ${(idle * 100).toFixed(1)}% vs today's ${(TODAY_IDLE[version] * 100).toFixed(1)}%`);

  // A save taken during a pending birth loads to the same outcome, with no duplicate people or beds.
  assert.ok(facts.pending && facts.after, `${label}: a birth was forecast and came due in the run`);
  const loaded = Colony.fromSave(facts.pending.save);
  assert.equal(loaded.exportSave(), facts.pending.save, `${label}: the pending-birth save round-trips`);
  checkUnique(loaded, `${label} loaded`);
  runTo(loaded, facts.pending.check);
  assert.equal(loaded.exportSave(), facts.after, `${label}: the loaded save plays on to the same state a day after the birth`);
  assert.ok(facts.pending.check - facts.pending.tick >= BIRTH_DAYS * day, "the check passes the due tick");
  checkUnique(loaded, `${label} after the birth`);
  checkUnique(colony, `${label} day ${DAYS}`);

  console.log(`households-gate ${label}: shelter day ${(facts.shelterAt / day).toFixed(1)}, people ${facts.maxPeople}, `
    + `births ${at("child-born").length}, grown ${at("child-grown").length}, idle ${(idle * 100).toFixed(1)}%`);
}
console.log("households-gate passed");
