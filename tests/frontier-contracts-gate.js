"use strict";

// M5.7 ticket 3, the gate. v5 seed 197 with goods on and `contracts: true` (what New Colony now starts with).
// Over 12 sim days the operator accepts every offer; the crew fills at least one, every contract closes
// with a status, the card keeps the history, and the whole run saves and loads back identically.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FRONTIER_PATCH_DEFAULTS } = require("../frontier");

const colony = new Colony({ scenario: "frontier", terrain: "frontier-generated", generatorVersion: 5, size: "standard",
  seed: 197, patchSettings: FRONTIER_PATCH_DEFAULTS, contracts: true });
const DAYS = 12;
const day = colony.dayTicks() * 60;
while (colony.tick < 4000) colony.step();
const post = colony.requestTradePost();
while (post.status !== "commissioned") { colony.step(); assert.ok(colony.tick < 20000, "trade post built"); }

let accepted = 0;
while (colony.tick < DAYS * day) {
  colony.step();
  if (colony.contractCard()?.canDecide && colony.acceptContract()) accepted++;
}
const log = colony.market.contracts.log;
const filled = log.filter(entry => entry.status === "filled");
assert.ok(accepted >= 2, `the caravan keeps offering (accepted ${accepted})`);
assert.ok(filled.length >= 1, `the crew fills at least one accepted contract (log: ${log.map(entry => entry.status).join(", ")})`);
assert.ok(filled.every(entry => entry.reward > 0), "a filled contract paid a reward");
assert.ok(log.every(entry => ["filled", "failed", "declined", "lapsed"].includes(entry.status)), "every logged contract is closed");
assert.match(colony.contractCard().history, new RegExp(`${filled.length} filled`));
const text = colony.exportSave();
assert.equal(Colony.fromSave(text).exportSave(), text, "gate run round-trips");
console.log(`frontier-contracts-gate ok (${filled.length} filled of ${log.length} closed)`);
