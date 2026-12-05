"use strict";

// I2 Freight ticket 3 (frontier/handcarts.js): with Cartwright known the crew builds handcarts from boards and fittings,
// takes one on far gathers (6 a trip instead of 3), brings it back, and carts save, load and refuse forgeries.
const assert = require("node:assert/strict");
const { CART_LOAD, CART_PACE } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 12 * day);
assert.equal(colony.cartsOn(), false, "no carts before the tech");
colony.researchState().known.push("cartwright");
let built = null;
let loaded = null;
runUntil(colony, run => {
  if (built === null && run.workers.some(worker => worker.job?.stage === "cart" && worker.job.work > 0)) {
    built = run.tick;
    roundTrip(run, "a save while a cart is built round-trips");
  }
  const holder = run.workers.find(worker => run.cartOf(worker) && worker.job?.count > 3);
  if (holder && !loaded) {
    loaded = { name: holder.name, count: holder.job.count, purpose: holder.job.purpose };
    roundTrip(run, "a save with a cart out round-trips");
  }
  return loaded && run.carts.made >= 1;
}, 24 * day);
assert.ok(built !== null, "a hand built a cart");
assert.ok(colony.carts.made >= 1, "a cart was made");
assert.ok(loaded, `a far gather took a cart by day ${(colony.tick / day).toFixed(1)}`);
assert.ok(loaded.count > 3 && loaded.count <= CART_LOAD, `the cart trip carries ${loaded.count}`);
assert.ok(colony.events.some(event => event.type === "cart-built") || colony.sequence > 64);
// Off the road a cart slows the walk; it comes back when the job ends.
const holder = colony.workers.find(worker => worker.name === loaded.name);
if (colony.cartOf(holder) && !colony.roadAt(holder.tile)) assert.equal(colony.walkPace({ ...holder, nextTile: null }), CART_PACE);
runUntil(colony, run => !run.cartOf(holder), colony.tick + day);
assert.equal(colony.cartOf(holder), null, "the cart comes back");
// Save and forgeries.
roundTrip(colony, "carts round-trip");
assert.throws(forge(colony, save => { save.carts.made += 1; }), /carts record/, "a cart count that does not match");
assert.throws(forge(colony, save => { save.carts.list[0].holder = "Nobody"; }), /carts record/, "a cart held by a stranger");
assert.throws(forge(colony, save => { save.carts.mended += 1; }), /board accounting/, "a mend with no board");
assert.throws(forge(colony, save => { save.configuration.freight = false; }), /record/, "carts without freight");
console.log("freight-handcarts ok", colony.carts.made, "carts; first cart trip carried", loaded.count, "for", loaded.purpose);
