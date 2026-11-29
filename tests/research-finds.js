"use strict";

// M6 Research ticket 10 `finds` (frontier/finds.js): with `fog: true` caches and ruins lie in the fog.
// - The same map and flags place the same finds, past the start and in reach; ruins only in research runs.
// - A cache in sight is carried to storage; a ruin in sight is searched for field notes, worth half a write-up.
// - The camped caravan sells one survey chart a visit, within half the credits held, and it reveals ground.
// - Saves keep the finds block; forged ones are refused; a fog save from before schema 20 loads with no finds.
// Fog off changes nothing: no finds, no block.
const assert = require("node:assert/strict");
const { FIND_CACHES, FIND_RUINS, CHART_PRICE, FOG_START } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, crewPicks: false };
const fogged = (extra = {}) => new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, fog: true, ...extra } }));

// Fog off: no finds and no block.
{
  const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
  assert.deepEqual(colony.findSites(), { ruins: [], caches: [] });
  assert.ok(!colony.nodes.some(node => node.cache));
  assert.equal(colony.chooseFind(colony.workers[0]), false);
  assert.equal(JSON.parse(colony.exportSave()).finds, undefined);
  assert.throws(forge(colony, save => { save.finds = { placed: true, searched: [], notes: [], charts: [] }; }), /finds/);
}

// Placement: fixed by the map, past the start, in reach, spread out; no ruins without research.
{
  const colony = fogged();
  const sites = colony.findSites();
  assert.equal(sites.ruins.length, FIND_RUINS);
  assert.equal(sites.caches.length, FIND_CACHES.length);
  assert.deepEqual(fogged().findSites(), sites, "the same map places the same finds");
  const tiles = [...sites.ruins, ...sites.caches].map(find => find.tile);
  assert.ok(tiles.every(tile => !colony.tileKnown(tile) && colony.route(colony.map.camp, tile) !== null), "in the fog and in reach");
  assert.ok(tiles.every(tile => Math.hypot(tile[0] - colony.map.camp[0], tile[1] - colony.map.camp[1]) > FOG_START));
  assert.ok(tiles.every((a, i) => tiles.every((b, j) => i === j || Math.hypot(a[0] - b[0], a[1] - b[1]) >= 9)), "spread out");
  assert.deepEqual(colony.nodes.filter(node => node.cache).map(node => node.id), sites.caches.map(cache => cache.id));
  assert.ok(sites.caches.every(cache => ["Fittings", "Seed", "Scrap"].includes(cache.item)));
  assert.ok(!fogged({ salvage: false }).findSites().caches.some(cache => cache.item === "Scrap"), "no scrap cache without salvage");
  assert.deepEqual(colony.scoutNeeds().filter(item => item === "Fittings"), [], "a cache is not a source to scout for");
  assert.equal(fogged({ research: false }).findSites().ruins.length, 0, "ruins need research");
  assert.deepEqual(JSON.parse(colony.exportSave()).finds, { placed: true, searched: [], notes: [], charts: [] });
}

// Caches and ruins in sight: once the field lab stands a cache is carried in and a ruin searched, one trip at a time; saves keep it and refuse forgeries. v7 197 with Drainage picked at the start, so the lab comes early.
{
  const colony = new Colony(frontierConfig({ flags: { ...flags, fog: true } }));
  assert.equal(colony.pickResearch("drainage").ok, true);
  const day = dayTicks(colony);
  assert.ok(runUntil(colony, run => run.project?.status === "commissioned", 2 * day), "the stockpile stands");
  const cache = colony.nodes.find(node => node.cache && node.item === "Fittings");
  const ruin = colony.findSites().ruins[0];
  colony.reveal(cache.tile, 1, "Camp");
  colony.reveal(ruin.tile, 1, "Camp");
  assert.ok(colony.messages.some(entry => entry.message.startsWith(`Found a cache at ${cache.tile.join(",")}`)));
  assert.ok(colony.messages.some(entry => entry.message.startsWith(`Spotted a ruin at ${ruin.tile.join(",")}`)));
  let most = 0;
  assert.ok(runUntil(colony, run => {
    assert.equal(run.findTrips().length, 0, "no find trips before the lab");
    return run.industry.lab?.status === "commissioned";
  }, 300000), "the field lab stands");
  let searching = false;
  assert.ok(runUntil(colony, run => {
    most = Math.max(most, run.findTrips().length);
    if (!searching && run.ruinSearches().length) {
      searching = true;
      roundTrip(run, "a ruin search round-trips");
      assert.throws(forge(run, save => {
        const index = run.workers.findIndex(worker => worker.job?.purpose === "ruin");
        save.workers[index].job.tile = [...cache.tile];
      }), /ruin search|unreachable job/, "a search away from a ruin is refused");
    }
    return run.findsState().searched.includes(ruin.id) && cache.remaining === 0 && !run.findTrips().length;
  }, colony.tick + 6 * day), "the cache is carried in and the ruin searched");
  assert.equal(most, 1, "one find trip at a time");
  assert.ok(searching);
  assert.ok(colony.events.some(event => event.type === "ruin-searched"));
  assert.equal(colony.notesLeft(), 1);
  roundTrip(colony, "finds round-trip");
  assert.throws(forge(colony, save => { save.finds.searched.push("ruin-9"); }), /finds/, "an unknown ruin is refused");
  assert.throws(forge(colony, save => { save.finds.notes = ["drainage", "coppicing"]; }), /finds/, "more notes than ruins searched");
  assert.throws(forge(colony, save => { save.finds.notes = ["field-survey"]; }), /field notes/, "notes in a tech not learned");
  assert.throws(forge(colony, save => { save.finds.charts = [save.market.caravan.visits + 1]; }), /survey charts/, "a chart on a visit that never came");
  assert.throws(forge(colony, save => { delete save.finds; }), /finds/, "a fog run needs its finds block");
  // A fog save from before schema 20: no finds block and no caches; it loads with none, and keeps none.
  const legacy = JSON.parse(fogged().exportSave());
  delete legacy.finds;
  legacy.schemaVersion = 19;
  const ids = new Set(colony.findSites().caches.map(entry => entry.id));
  legacy.nodes = legacy.nodes.filter(node => !ids.has(node.id));
  const old = Colony.fromSave(JSON.stringify(legacy));
  assert.ok(!old.nodes.some(node => node.cache) && old.findSites().ruins.length === 0);
  assert.equal(JSON.parse(old.exportSave()).finds.placed, false);
  roundTrip(old, "a legacy fog save round-trips with no finds");
  console.log(`finds: cache ${cache.id} carried in, ${ruin.id} searched by tick ${colony.tick}`);
}

// Field notes do half a write-up, once per project, only once its paper is in.
{
  const colony = fogged();
  const row = colony.researchTechs().find(entry => entry.id === "drainage");
  const need = colony.projectWork(row, "write-up");
  const held = Object.fromEntries(colony.projectItems(row).map(item => [item, colony.projectNeed(row, item)]));
  const project = { tech: row.id, stage: "write-up", held: { ...held, Paper: 0 }, bench: colony.projectWork(row, "bench"), write: 0,
    testers: ["A"], writers: [], paused: null, reviewAt: null };
  colony.findsState().searched.push("ruin-1");
  colony.useFieldNotes(project);
  assert.equal(project.write, 0, "no notes before the paper");
  project.held.Paper = held.Paper;
  colony.useFieldNotes(project);
  assert.equal(project.write, Math.ceil(need / 2));
  assert.deepEqual(colony.findsState().notes, ["drainage"]);
  colony.findsState().searched.push("ruin-2");
  colony.useFieldNotes(project);
  assert.equal(project.write, Math.ceil(need / 2), "one set of notes per project");
  assert.equal(colony.notesLeft(), 1);
}

// Survey charts: the camped caravan sells one a visit, within half the credits held, and it shows the ground.
{
  const colony = fogged();
  const day = dayTicks(colony);
  assert.ok(runUntil(colony, run => run.market.caravan.status === "camped" && run.tick < run.market.caravan.leaveTick - 600
    && run.tradeBudget() >= CHART_PRICE, 20 * day), "a caravan camps while the crew holds credits");
  assert.notEqual(colony.industry.lab?.status, "commissioned");
  // Before the field lab a chart is bought only for a real need: every deposit in sight of an item is gone.
  assert.equal(colony.chartTarget(), null, "nothing worth a chart yet");
  const item = ["Stone", "Clay", "Ore", "Wood"].find(name => colony.nodes.some(node => node.item === name && !node.district && node.remaining > 0 && !colony.tileKnown(node.tile)));
  const emptied = colony.nodes.filter(entry => entry.item === item && colony.tileKnown(entry.tile)).map(node => [node, node.remaining, node.recoveryTick, node.gathered]);
  for (const [node] of emptied) Object.assign(node, { remaining: 0, recoveryTick: null });
  const target = colony.chartTarget();
  assert.ok(target && !colony.tileKnown(target), `the chart looks for hidden ${item}`);
  assert.ok(runUntil(colony, run => run.findsState().charts.length > 0, colony.tick + 60), "the crew buys a chart");
  assert.ok(colony.tileKnown(target), "the chart shows the ground");
  const market = colony.market;
  const visit = market.caravan.visits;
  assert.deepEqual(colony.findsState().charts, [visit]);
  assert.ok(market.spent >= CHART_PRICE);
  const bought = colony.events.find(event => event.type === "chart-bought");
  assert.ok(bought && colony.messages.some(entry => entry.message.startsWith(`Bought a survey chart from the caravan for ${CHART_PRICE} credits`)));
  runUntil(colony, () => false, colony.tick + 240);
  assert.equal(colony.findsState().charts.filter(entry => entry === visit).length, 1, "one chart a visit");
  // Put the emptied deposits back as they were (nobody can gather from an empty one), so the save's accounting holds.
  for (const [node, remaining, recoveryTick, gathered] of emptied) if (node.gathered === gathered) Object.assign(node, { remaining, recoveryTick });
  roundTrip(colony, "a chart purchase round-trips");
  console.log(`charts: bought on visit ${visit} at tick ${bought.tick}; treasury ${market.treasury}, spent ${market.spent}`);
}
console.log("research-finds ok");
