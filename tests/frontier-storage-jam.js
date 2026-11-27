"use strict";

// Storage jam with every stockpile slot covered (found in households ticket 4). The map has a few expansion slots for
// extra stockpiles; homes and stations near camp can cover them all. With storage full of goods and no wood or stone in
// store, the logistics goal used to wait for storage to free up for good, and the camp goal behind it. Now a stockpile
// goes on open land near camp once the slots are covered, and gathers its own wood and stone from the deposits.
// Checked with and without `households: true` on v8 seed 197 Standard with the New Colony flags.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset, SHELTER_RADIUS, CAMP_PILE_EXTRA } = require("../frontier");

const map = mapgenPreset("standard", 197);
const flags = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size: "standard", seed: 197,
  patchSettings: map.patchSettings, mapSettings: map, stakes: true, contracts: true, bricks: true, glass: true, salvage: true,
  comforts: true, upkeep: true };
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

for (const households of [false, true]) {
  const label = households ? "households" : "plain";
  const colony = new Colony({ ...flags, ...(households ? { households: true } : {}) });
  const day = colony.dayTicks() * 60;
  while (colony.tick < 8 * day && !(colony.continuity.startedTick !== null && colony.farm?.harvests >= 2 && !colony.campBuilding())) colony.step();
  assert.ok(colony.continuity.startedTick !== null, `${label}: the camp is running`);

  // Homes on every open stockpile slot, built from the map's own stone and clay as the crew would.
  const sponsor = colony.workers[0];
  const mine = (site, item, count) => {
    const node = colony.nodes.find(entry => entry.item === item && entry.remaining > count);
    node.remaining -= count;
    node.gathered += count;
    colony.harvested[item] += count;
    site.staged[item] += count;
  };
  for (const slot of colony.map.sites.expansion) {
    const site = colony.chooseFootprint("expansion", [], [slot]);
    if (!site) continue;
    const shelter = colony.campSite(colony.proposeCamp(sponsor, { kind: "shelter", why: "Test: a home on a stockpile slot.", site }));
    mine(shelter, "Stone", 3);
    mine(shelter, "Clay", 1);
    Object.assign(shelter, { status: "commissioned", work: 1, commissionedTick: colony.tick });
    colony.finishCampBuilding(sponsor, shelter);
  }
  assert.equal(colony.chooseFootprint("expansion", []), null, `${label}: every stockpile slot is covered`);

  // No wood or stone in store (back to its deposits), and every slot full of ore from the map's deposits.
  const piles = colony.piles().filter(pile => pile.inventory);
  for (const pile of piles) {
    for (const item of ["Wood", "Stone"]) {
      const count = pile.inventory[item];
      if (!count) continue;
      const node = colony.nodes.find(entry => entry.item === item && entry.gathered >= count);
      node.remaining += count;
      node.gathered -= count;
      colony.harvested[item] -= count;
      pile.inventory[item] = 0;
    }
    while (colony.stockpileFree(pile.id) > 0) {
      const node = colony.nodes.find(entry => entry.item === "Ore" && entry.remaining > 0);
      const count = Math.min(colony.stockpileFree(pile.id), node.remaining);
      node.remaining -= count;
      node.gathered += count;
      colony.harvested.Ore += count;
      pile.inventory.Ore += count;
    }
  }
  colony.cache.clear();
  colony.navigationRevision++;
  assert.equal(colony.stored("Wood") + colony.stored("Stone"), 0, `${label}: no wood or stone in store`);
  assert.equal(piles.reduce((sum, pile) => sum + colony.stockpileFree(pile.id), 0), 0, `${label}: storage is full`);
  const jammed = colony.exportSave();
  assert.equal(Colony.fromSave(jammed).exportSave(), jammed, `${label}: the jammed camp round-trips`);

  // Stockpile orders waiting on the nearest open land (these three cover all 12 nearest candidates on this map) do not
  // hide open land farther out.
  if (!households) {
    const probe = Colony.fromSave(jammed);
    const orders = [[32, 17], [32, 20], [30, 16]];
    assert.ok(orders.every(tile => probe.placeBlueprint("stockpile", tile).ok), "stockpile orders wait near camp");
    const site = probe.stockpileSite([]);
    assert.ok(site, "open land is still found past the orders");
    const reserved = probe.blueprintTiles();
    assert.ok(frontierFootprint(site.tile, 2, 2, 0).every(point => !reserved.has(frontierKey(point))), "not under an order");
  }

  // The crew builds another stockpile on open land near camp, from wood and stone it gathers.
  const before = colony.extraPiles.length;
  const start = colony.tick;
  let save = null;
  while (colony.tick < start + 4 * day && !colony.extraPiles.slice(before).some(pile => pile.inventory)) {
    colony.step();
    if (!save && colony.extraPiles[before]?.status === "supplying" && Object.values(colony.extraPiles[before].staged).some(Boolean)) {
      save = colony.exportSave();
    }
  }
  const pile = colony.extraPiles[before];
  assert.ok(pile?.inventory, `${label}: a new stockpile stands (decision: ${colony.continuity.decision?.why})`);
  assert.ok(!colony.map.sites.expansion.some(slot => same(slot, pile.tile)), `${label}: it is off the covered slots`);
  const [cx, cy] = colony.map.camp;
  assert.ok(Math.max(Math.abs(pile.tile[0] - cx), Math.abs(pile.tile[1] - cy)) <= SHELTER_RADIUS, `${label}: it stands near camp`);
  assert.ok(colony.extraPileCap() === colony.map.sites.expansion.length + CAMP_PILE_EXTRA);
  const days = (colony.tick - start) / day;
  assert.ok(days < 3, `${label}: built in ${days.toFixed(2)} days`);

  // Saves with the new stockpile under way and built load and play on; a forged one far from camp is refused.
  assert.ok(save, `${label}: a save with the stockpile part supplied`);
  const loaded = Colony.fromSave(save);
  assert.equal(loaded.exportSave(), save, `${label}: the save mid-build round-trips`);
  const built = colony.exportSave();
  assert.equal(Colony.fromSave(built).exportSave(), built, `${label}: the save with the new stockpile round-trips`);
  const forged = JSON.parse(built);
  forged.extraPiles[before].tile = [cx + SHELTER_RADIUS + 6, cy];
  assert.throws(() => Colony.fromSave(JSON.stringify(forged)), /extra stockpile/, `${label}: a stockpile far from camp is refused`);
  console.log(`frontier-storage-jam ${label} ok: ${pile.id} at ${pile.tile.join(",")} in ${days.toFixed(2)} days`);
}
