"use strict";

// M6 Research ticket 9 `fog-scouts` (frontier/scouting.js): with `fog: true` the map beyond the start is unknown.
// - The start disc and the camp plan's sites are known; the rest is not, and is saved as known tiles.
// - The crew plans only on known ground: no gathering from, or building on, unknown tiles; blueprints say why.
// - Workers see the ground round them; when every source of an item is out of sight, one free worker scouts for it.
// - Field survey's scout post: built once the furnace stands; idle hands scout from it, SCOUT_CAP at once, and see
//   further. Saves keep the fog, the post and scout trips; forged ones are refused.
// Fog off changes nothing: no fog block, every tile known, no post.
const assert = require("node:assert/strict");
const { FOG_START, SCOUT_CAP, SCOUT_POST_SIGHT, SCOUT_COST, fogEncode, fogDecode } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, crewPicks: false };
const teach = (colony, tech) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || id === tech);
};
const knownCount = colony => colony.fogKnown().reduce((sum, bit) => sum + bit, 0);

// The fog's bits round-trip, and a string for another map size or with padding bits set is refused.
{
  const bits = new Uint8Array(21).map((_, index) => Number(index % 3 === 0));
  assert.deepEqual([...fogDecode(fogEncode(bits), 21)], [...bits]);
  assert.equal(fogDecode(fogEncode(bits), 30), null, "wrong length");
  assert.equal(fogDecode(fogEncode(new Uint8Array(24).fill(1)), 21), null, "padding bits");
  assert.equal(fogDecode("not base64!", 21), null);
}

// Fog off: nothing changes.
{
  const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
  runUntil(colony, () => false, 600);
  assert.equal(colony.fogOn(), false);
  assert.equal(colony.tileKnown([0, 0]), true);
  assert.equal(colony.scoutWanted(), false);
  assert.equal(colony.chooseScouting(colony.workers[0]), false);
  const save = JSON.parse(colony.exportSave());
  assert.equal(save.fog, undefined);
  assert.equal(save.industry.scout, null);
  assert.equal(save.schemaVersion, 22);
  // A schema 18 save (no scout slot) loads with it empty.
  delete save.industry.scout;
  save.schemaVersion = 18;
  assert.equal(Colony.fromSave(JSON.stringify(save)).industry.scout, null);
  assert.throws(forge(colony, data => { data.fog = { known: "" }; }), /fog/, "no fog block with fog off");
}

// Fog on, v8 197: the start, planning on known ground, walking sight and a scout for a missing item.
{
  const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, fog: true } }));
  const day = dayTicks(colony);
  const [cx, cy] = colony.map.camp;
  assert.equal(colony.tileKnown([cx + FOG_START, cy]), cx + FOG_START < colony.map.width, "the start disc is known");
  const far = [...colony.nodes].filter(node => !colony.tileKnown(node.tile));
  assert.ok(far.length > colony.nodes.length / 3, `most deposits start in the fog (${far.length} of ${colony.nodes.length})`);
  assert.ok(far.every(node => !colony.nodeOpen(node)), "unknown deposits are not open to gather");
  const start = knownCount(colony);
  assert.ok(start < colony.fogKnown().length / 2, "most of the map is unknown");
  // A blueprint in the fog is refused with a reason.
  const hidden = [];
  for (let y = 0; y < colony.map.height - 2 && !hidden.length; y++) for (let x = 0; x < colony.map.width - 2; x++) {
    if ([[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].every(tile => !colony.tileKnown(tile) && colony.surface(...tile) === "land")) { hidden.push([x, y]); break; }
  }
  assert.ok(runUntil(colony, run => run.farm?.status === "commissioned" && run.project?.status === "commissioned", 4 * day));
  assert.match(colony.blueprintFit("shelter", hidden[0], 0).reason ?? "", /not scouted/);
  assert.ok(knownCount(colony) > start, "walking reveals ground");
  assert.ok(colony.workers.every(worker => colony.tileKnown(worker.tile)), "everyone stands on known ground");
  assert.ok(colony.workers.every(worker => !worker.job?.node || colony.tileKnown(colony.nodes.find(node => node.id === worker.job.node).tile)),
    "nobody gathers from the fog");
  roundTrip(colony, "a fog save round-trips");
  assert.throws(forge(colony, save => { delete save.fog; }), /fog/, "a fog run needs its known tiles");
  assert.throws(forge(colony, save => { save.fog.known = fogEncode(new Uint8Array(colony.fogKnown().length)); }), /fog/, "the start is always known");
  // Every known stone is gone: one free worker walks out to look, and finds some.
  const known = colony.nodes.filter(node => node.item === "Stone" && colony.tileKnown(node.tile));
  for (const node of known) Object.assign(node, { remaining: 0, recoveryTick: null });
  assert.deepEqual(colony.scoutNeeds(), ["Stone"]);
  assert.ok(runUntil(colony, run => run.scouts().length > 0, colony.tick + day), "a worker sets out to scout");
  assert.ok(colony.scouts().every(worker => worker.job.purpose === "scout") && colony.scouts().length === 1, "one at a time without a post");
  assert.ok(runUntil(colony, run => !run.scoutNeeds().includes("Stone"), colony.tick + 4 * day), "the scouts find stone");
  assert.ok(colony.events.some(event => event.type === "scouted"));
  console.log(`fog: ${start} tiles known at the start, ${knownCount(colony)} by tick ${colony.tick}; stone found`);
}

// Field survey's scout post on v8 197: idle hands scout from it, and the ground they reveal grows.
{
  const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, fog: true } }));
  const day = dayTicks(colony);
  assert.ok(runUntil(colony, run => run.industry.furnace?.status === "commissioned", 20 * day), "the furnace stands");
  assert.equal(colony.scoutWanted(), false, "no post before Field survey");
  assert.equal(colony.industryView("scout").waiting, "Needs Field survey.");
  teach(colony, "field-survey");
  assert.ok(runUntil(colony, run => run.industry.scout?.status === "commissioned", colony.tick + 8 * day), "the crew builds the scout post");
  assert.deepEqual(Object.keys(colony.industry.scout.staged), Object.keys(SCOUT_COST));
  assert.ok(colony.tileKnown(colony.industry.scout.tile));
  const before = knownCount(colony);
  let most = 0;
  assert.ok(runUntil(colony, run => {
    most = Math.max(most, run.scouts().length);
    return run.events.some(event => event.type === "scouted" && event.tick > run.industry.scout.commissionedTick)
      && run.scouts().some(worker => worker.job.purpose === "scout-post");
  }, colony.tick + 4 * day), "idle hands scout from the post");
  assert.ok(most <= SCOUT_CAP, `at most ${SCOUT_CAP} scouts out`);
  roundTrip(colony, "a scout trip round-trips");
  const scout = colony.scouts().find(worker => worker.job.purpose === "scout-post");
  assert.throws(forge(colony, save => {
    const index = colony.workers.indexOf(scout);
    save.workers[index].job.tile = [0, 0];
  }), /scout job|unreachable job/, "a scout bound for unknown ground is refused");
  // A closed look-out tile: the save still loads, and the scout gives up the trip.
  const lookout = scout.job.tile;
  colony.setTileClosed(...lookout, true);
  roundTrip(colony, "a scout bound for a closed tile round-trips");
  colony.step();
  assert.ok(!colony.scouts().some(worker => worker.job.tile.join() === lookout.join()), "the scout gives up a closed tile");
  colony.setTileClosed(...lookout, false);
  assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "field-survey"); }), /industry site/,
    "no scout post without Field survey");
  assert.ok(runUntil(colony, () => knownCount(colony) > before + 2 * SCOUT_POST_SIGHT ** 2, colony.tick + 4 * day), "the known ground grows");
  console.log(`scout post: ${before} tiles known when it opened, ${knownCount(colony)} by tick ${colony.tick}; ${most} scouts out at most`);
}
console.log("research-fog-scouts ok");
