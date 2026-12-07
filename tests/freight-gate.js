"use strict";

// I2 Freight ticket 11, the gate (docs/context/freight.md). v8 seed 197, New Colony flags, nobody at the controls, 60
// days with freight and the same 60 days without: the crew lays roads and builds handcarts once it walks far, spends a
// clearly smaller share of its ticks walking on days 31 to 60, and nobody leaves. The second camp and the motor wagon wait
// for the relay's techs here (freight-gate-taught.js runs them); the relay gates (relay-gate*.js) play with freight on.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { FreightLedger } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip } = require("./helpers");

const DAYS = 60;
const world = fs.readFileSync(path.join(__dirname, "..", "world.js"), "utf8");
assert.match(world, /const MORE_TO_BUILD = \{[^}]*freight: true[^}]*\}/, "New Colony plays with freight on");

const play = freight => {
  const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight };
  const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
  const ledger = new FreightLedger();
  const left = new Set();
  runTo(colony, DAYS * dayTicks(colony), run => {
    ledger.observe(run);
    for (const event of run.events) if (event.type === "settler-left") left.add(event.id);
  });
  return { colony, left: left.size, walking: ledger.shares(31, DAYS).walking };
};

const started = Date.now();
const on = play(true);
const off = play(false);
const { colony } = on;
assert.ok(colony.knows("roads") && colony.roads.tiles.length >= 40, `roads laid (${colony.roads.tiles.length})`);
assert.ok(off.walking - on.walking >= 0.1, `walking ${(on.walking * 100).toFixed(1)}% with freight, ${(off.walking * 100).toFixed(1)}% without`);
assert.equal(on.left + off.left, 0, "nobody leaves");
roundTrip(colony, "the day 60 save round-trips");
console.log("freight-gate ok: roads", colony.roads.tiles.length, "carts", colony.carts.list.length, "walking",
  `${(on.walking * 100).toFixed(1)}% vs ${(off.walking * 100).toFixed(1)}%`, Math.round((Date.now() - started) / 1000), "s");
