"use strict";

// M6 Research ticket 8 `first-techs`: what the first three tier 3 techs do once learned.
// - Drainage: on v8 5150 no field fits beside the farm (every door must be beside water); once known, a field stands
//   with water up to DRAIN_REACH tiles from its door, and the crew digs it. A save refuses a drained field without it.
// - Coppicing: a felled planted stand regrows from its stump with no seed, in COPPICE_GROW_DAYS, to COPPICE_WOOD.
//   A save refuses a coppiced stand without it.
// - Radio repair: the crew raises a radio mast; a call spends a radio part and brings the caravan a day sooner. After a
//   filled contract the mast hears a second offer. Radio parts stay accounted for through saves.
// Each tech is taught directly (`teach`), so the test does not wait on a project. Before and after numbers on full
// 30-day runs are in docs/context/research.md.
const assert = require("node:assert/strict");
const { DRAIN_REACH, COPPICE_WOOD, COPPICE_GROW_DAYS, MAST_COST } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true };
const teach = (colony, tech) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || id === tech);
};
const learned = (save, tech) => { save.research.known = save.research.known.filter(id => id !== tech); };

// Drainage on v8 5150.
{
  const colony = new Colony(frontierConfig({ version: 8, seed: 5150, preset: "standard", flags: { ...flags, crewPicks: false } }));
  const day = dayTicks(colony);
  assert.ok(runUntil(colony, run => run.fields.some(field => field.status === "commissioned") && !run.fields.some(field => field.status !== "commissioned")
    && run.tick > 4 * day, 12 * day), "the first field stands");
  assert.equal(colony.campFieldSite(), null, "no waterside bed is left beside the farm");
  assert.equal(colony.drainOn(), false);
  teach(colony, "drainage");
  assert.equal(colony.drainOn(), true);
  const site = colony.campFieldSite();
  assert.ok(site, "Drainage opens field ground");
  assert.equal(colony.farmWaterAccess(site.entrance), false, "the new bed's door is off the bank");
  assert.equal(colony.fieldWaterAccess(site.entrance), true, `water within ${DRAIN_REACH} tiles of the door`);
  assert.equal(colony.blueprintFit("field", site.tile, site.orientation).ok, true, "the operator can order a drained field");
  const fields = colony.fields.length;
  assert.ok(runUntil(colony, run => run.fields.length > fields, 10 * day), "the crew marks a drained field");
  const field = colony.fields.at(-1);
  assert.equal(colony.farmWaterAccess(field.entrance), false);
  assert.ok(colony.messages.some(entry => /ditch the ground to the bank/.test(entry.message)), "the crew says it ditches the ground");
  roundTrip(colony, "a drained field round-trips");
  assert.throws(forge(colony, save => learned(save, "drainage")), /camp field/, "no drained field without Drainage");
  console.log(`drainage: field ${colony.fields.length} at ${field.tile} (tick ${field.proposedTick})`);
}

// Coppicing on v7 197.
{
  const colony = new Colony(frontierConfig({ flags: { ...flags, crewPicks: false } }));
  const day = dayTicks(colony);
  assert.ok(runUntil(colony, run => run.groves().some(node => node.readyTick === null && node.remaining > 0), 40 * day), "a planted stand grows");
  teach(colony, "coppicing");
  const grove = colony.groves().find(node => node.readyTick === null && node.remaining > 0);
  const seeds = colony.forestry.seeds;
  assert.ok(runUntil(colony, () => grove.readyTick !== null || !colony.nodes.includes(grove), 20 * day), "the stand is cut and regrows");
  assert.equal(grove.sprouts, 1, "it regrew from the stump");
  assert.equal(grove.capacity, COPPICE_WOOD);
  assert.equal(grove.readyTick - grove.planted, Math.round(day * COPPICE_GROW_DAYS), `${COPPICE_GROW_DAYS} day to regrow`);
  assert.ok(colony.forestry.seeds >= seeds - colony.plantingJobs().length, "no seed went into the stump");
  assert.ok(colony.events.some(event => event.type === "stand-coppiced" && event.node === grove.id));
  roundTrip(colony, "a coppiced stand round-trips");
  assert.throws(forge(colony, save => learned(save, "coppicing")), /planted stand/, "no coppiced stand without Coppicing");
  assert.ok(runUntil(colony, () => grove.readyTick === null, colony.tick + day + 120), "the coppiced stand grows back");
  assert.equal(grove.remaining, COPPICE_WOOD);
  console.log(`coppicing: ${grove.id} regrew to ${grove.remaining} wood`);
}

// Radio repair on v8 197.
{
  const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, crewPicks: false } }));
  const day = dayTicks(colony);
  assert.ok(runUntil(colony, run => run.market.post?.status === "commissioned" && run.industry.salvage?.status === "commissioned", 30 * day));
  assert.equal(colony.industry.mast, null, "no mast before Radio repair");
  teach(colony, "radio-repair");
  assert.ok(runUntil(colony, run => run.industry.mast?.status === "commissioned", colony.tick + 10 * day), "the crew raises the mast");
  assert.deepEqual(Object.keys(colony.industry.mast.staged), Object.keys(MAST_COST));
  roundTrip(colony, "the mast round-trips");
  assert.throws(forge(colony, save => learned(save, "radio-repair")), /industry site/, "no mast without Radio repair");
  const departed = () => colony.market.caravan.status === "away" && colony.industry.mast.heard !== colony.market.caravan.visits;
  assert.ok(runUntil(colony, departed, colony.tick + 5 * day), "the caravan leaves");
  const due = colony.market.caravan.nextTick;
  const parts = colony.industry.mast.batches;
  assert.ok(runUntil(colony, run => run.industry.mast.batches > parts, colony.tick + 2 * day), "someone works the mast");
  assert.equal(colony.market.caravan.nextTick, Math.max(colony.tick + 1, due - day), "the call brings the caravan a day sooner");
  assert.ok(colony.events.some(event => event.type === "mast-called"));
  roundTrip(colony, "radio parts stay accounted for after a call");
  assert.ok(runUntil(colony, run => run.market.caravan.status === "camped", colony.tick + 3 * day), "the caravan camps");
  // A filled contract: the mast hears a second offer before the caravan leaves.
  const state = colony.contractState();
  if (state.current) colony.closeContract("lapsed", "Test: cleared.");
  colony.mastContract();
  assert.equal(state.current?.status, "offered", "a second offer");
  assert.equal(state.current.visit, colony.market.caravan.visits);
  roundTrip(colony, "the second offer round-trips");
  console.log(`radio repair: mast calls ${colony.industry.mast.batches}, caravan visit ${colony.market.caravan.visits}`);
}
// A schema 17 save with Coppicing under way (old samples Wood 6, Seed 4) loads: what the lab holds is kept.
{
  const colony = new Colony(frontierConfig({ flags: { ...flags, crewPicks: false } }));
  assert.equal(colony.pickResearch("coppicing").ok, true);
  assert.ok(runUntil(colony, run => run.research.project?.held.Wood > 0, 400000), "the coppicing project takes wood");
  const legacy = JSON.parse(colony.exportSave());
  const { held } = legacy.research.project;
  legacy.schemaVersion = 17;
  delete legacy.industry.mast;
  legacy.research.project.held = { Wood: held.Wood, Seed: 0, Paper: held.Paper };
  // Boards were no sample then: count any the lab took as used, so the accounting still holds.
  if (held.Boards) legacy.research.used.Boards = (legacy.research.used.Boards ?? 0) + held.Boards;
  for (const worker of legacy.workers) if (worker.job?.purpose === "industry-sample" && worker.job.item === "Boards") worker.job = null;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.deepEqual(Object.keys(loaded.research.project.held), ["Wood", "Boards", "Paper"]);
  assert.equal(loaded.research.project.held.Wood, held.Wood, "the wood stays held");
  roundTrip(loaded, "a migrated coppicing project round-trips");
  console.log(`legacy coppicing project loads holding ${held.Wood} wood`);
}
console.log("research-first-techs ok");
