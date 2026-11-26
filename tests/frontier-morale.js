"use strict";

// Stakes ticket 1: the read-only morale ledger. It reports a score and named reasons per worker,
// and reading it changes nothing: ticks and saves match a run that never reads it.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { MORALE_STATES, FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const configuration = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 7,
  size: "standard", seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, tradeGoods: false };
const watched = new Colony(configuration);
const control = new Colony(configuration);

function check(colony) {
  const ledger = colony.moraleLedger();
  assert.equal(ledger.length, colony.workers.length);
  ledger.forEach((entry, index) => {
    assert.equal(entry.name, colony.workers[index].name);
    assert.ok(Number.isInteger(entry.score) && entry.score >= 0 && entry.score <= 100);
    assert.equal(entry.stateLabel, MORALE_STATES[entry.state]);
    assert.equal(entry.state, entry.score >= 60 ? "content" : entry.score >= 30 ? "low" : "miserable");
    assert.deepEqual(entry.reasons.map(reason => reason.id), ["food", "rest", "shelter"]);
    const sum = entry.reasons.reduce((total, reason) => total + reason.delta, 0);
    assert.equal(entry.score, Math.max(0, Math.min(100, 70 + sum)));
  });
  return ledger;
}

// A fresh crew: four founders, housed, fed, all content.
const fresh = check(watched);
assert.equal(fresh.length, 4);
assert.ok(fresh.every(entry => entry.state === "content"));

// A hungry worker with an empty store is Low or worse, and the reason names it.
const hungry = new Colony(configuration);
const sample = hungry.workers[0];
sample.energy = 20;
for (const item of ["Crops", "Berries", "Rations"]) sample.cargo[item] = 0;
const entry = check(hungry)[0];
assert.equal(entry.reasons[0].delta, -25);
assert.match(entry.reasons[0].text, /exhausted/);
assert.notEqual(entry.state, "content");

// Reading the ledger every tick changes nothing.
for (let tick = 0; tick < 1500; tick++) {
  watched.step();
  control.step();
  if (tick % 25 === 0) check(watched);
}
assert.equal(JSON.stringify(watched.exportSave()), JSON.stringify(control.exportSave()));
console.log("frontier-morale ok");
