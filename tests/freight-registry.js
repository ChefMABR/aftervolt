"use strict";

// I2 Freight ticket 1 (docs/context/freight.md): the freight flag, its techs in the research tree, the traffic count and
// the walking share. Nothing here changes play: the techs unlock planned content only.
const assert = require("node:assert/strict");
const { FreightLedger, RESEARCH_PLANNED } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);

// The tree: freight techs join, tier 6 is a column, and each unlocks only planned content until its ticket.
const tree = colony.researchTree().columns;
assert.deepEqual(tree.map(column => column.tier).slice(-1), [6], "tier 6 is the last column");
const freight = colony.researchTechs().filter(row => row.flag === "freight").map(row => row.id);
assert.deepEqual(freight, ["roads", "cartwright", "bridges", "second-camp", "motor-works", "canal"]);
for (const id of ["road", "cart-shed", "bridge", "outpost", "motor-depot"]) {
  assert.ok(RESEARCH_PLANNED.some(entry => entry.id === id && entry.kind === "building"), `${id} is planned`);
  assert.equal(colony.available(id, "building"), false, `${id} waits on its tech`);
}
const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, freight: false } }));
assert.ok(!off.researchTechs().some(row => row.flag === "freight"), "no freight techs without the flag");

// Traffic and the walking share over two days.
const ledger = new FreightLedger();
runTo(colony, 2 * day, run => ledger.observe(run));
const busiest = colony.busiestTiles(5);
assert.equal(busiest.length, 5, "the crew has walked somewhere");
assert.ok(busiest.every((entry, index) => index === 0 || entry.steps <= busiest[index - 1].steps), "busiest first");
assert.equal(colony.trafficAt(busiest[0].tile), busiest[0].steps);
assert.equal(colony.trafficAt([-1, 0]), 0, "off the map counts nothing");
const shares = ledger.shares();
assert.ok(Math.abs(shares.walking + shares.working + shares.idle - 1) < 1e-9, "shares add up");
assert.ok(shares.walking > 0.2, `the crew walks (${(shares.walking * 100).toFixed(0)}%)`);

// Each new day halves the count; the count is never saved.
const tile = busiest[0].tile;
const before = colony.trafficAt(tile);
colony.tick += day;
assert.equal(colony.trafficAt(tile), before >> 1, "a new day halves the count");
colony.tick -= day;
assert.ok(!("freightTraffic" in JSON.parse(colony.exportSave())), "traffic is not saved");
assert.equal(Colony.fromSave(colony.exportSave()).configuration.freight, true, "the flag survives a save");
console.log("freight-registry ok", (shares.walking * 100).toFixed(0) + "% walking,", busiest[0].steps, "steps on the busiest tile");
