"use strict";

const assert = require("node:assert/strict");

function fillPrimary(colony) {
  // Stage a full inherited stockpile from actual finite deposits. Workers decide how to respond.
  for (const item of ["Wood", "Stone", "Ore", "Clay"]) {
    for (const node of colony.nodes.filter(node => node.item === item)) {
      let room = colony.stockpileFree();
      if (item === "Wood" || item === "Stone") room = Math.min(room, 4 - colony.storage[item]);
      const count = Math.min(room, node.remaining - colony.nodeClaims(node));
      if (count <= 0) continue;
      node.remaining -= count;
      node.gathered += count;
      colony.harvested[item] += count;
      colony.storage[item] += count;
    }
  }
  assert.equal(colony.stockpileFree(), 0);
}

module.exports = fillPrimary;
