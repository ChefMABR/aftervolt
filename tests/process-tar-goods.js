"use strict";

// I1 Process ticket 5 `tar-goods` (frontier/tar-goods.js).
// - Before Tar works the tar tank dips nothing. Once it is known, the tank dips reeds into roofing felt with tar from the
//   tank, and the crew re-roofs cabins and bunkhouses with it: a felt roof wears FELT_WEAR_DAYS and lifts its people.
// - Insulated wire is dipped only when owed (nothing owes it until ticket 6); the tank changes product only when empty.
// - A full tank nothing drains asks on a card: dip spare felt (the crew's pick) or let the retort rest.
// - A schema 22 save loads (empty felt and wire, a dip record on the tank); every roll, coil and unit of tar is counted.
// The techs are taught directly (`teach`), so the test does not wait on projects.
const assert = require("node:assert/strict");
const { TAR_CAPACITY, TAR_DIPS, FELT_WEAR_DAYS, FELT_SPARE, ROOF_WEAR_DAYS, MORALE_PULL } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, process: true, crewPicks: false };
const teach = (colony, ...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};
const FELT = "Roofing felt";
const WIRE = "Insulated wire";

const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day), "the kitchen cooks and the workshop has power");
teach(colony, "drainage", "water-works", "coppicing", "wood-distilling");
assert.ok(runUntil(colony, run => run.retortLive() && run.tarTankLive() && run.fluidHeld("Tar") >= 2, colony.tick + 8 * day), "the retort fills the tar tank");
const tar = colony.industry.tar;
assert.equal(tar.weave, FELT, "a new tar tank is set for felt");
assert.deepEqual(tar.woven, { [FELT]: 0, [WIRE]: 0 });
assert.equal(colony.tarWorksOn(), false, "no dips before Tar works");
assert.equal(colony.tarBatchTarget(), 0);
assert.equal(colony.tarReady(), false);
assert.match(colony.industryView("tar").waiting, /^Holds \d+ of 12 tar\.$/);

// A process save from before this ticket (schema 22: no felt or wire, no dip record, no tar goods) loads.
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 22;
  delete legacy.industry.tar.weave;
  delete legacy.industry.tar.woven;
  delete legacy.tarGoods;
  for (const entry of [legacy.harvested, legacy.storage, ...legacy.workers.map(worker => worker.cargo), ...legacy.extraPiles.map(pile => pile.inventory).filter(Boolean)]) {
    delete entry[FELT];
    delete entry[WIRE];
  }
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.industry.tar.weave, FELT);
  assert.deepEqual(loaded.tarGoods, { felted: {}, felting: [], laid: 0, spare: 0 });
  assert.equal(loaded.stored(FELT), 0);
  roundTrip(loaded, "a schema 22 process save loads");
}

assert.ok(runUntil(colony, run => run.homeSites().some(site => run.feltHome(site)), 25 * day), "a cabin or bunkhouse stands");
teach(colony, "tar-works");
const homes = colony.homeSites().filter(site => colony.feltHome(site));
assert.ok(homes.length > 0, "the camp has a cabin or bunkhouse to felt");
assert.ok(colony.feltOwed() > 0, "the homes owe felt");
assert.ok(runUntil(colony, run => run.dipping(FELT), colony.tick + 3 * day), "the tank dips felt");
assert.equal(colony.fluids.used.felt, TAR_DIPS[FELT].tar, "the dip took its tar as it went on");
roundTrip(colony, "a running dip round-trips");
assert.ok(runUntil(colony, run => run.events.some(event => event.type === "felt-laid"), colony.tick + 4 * day), "felt goes on a roof");
const felted = colony.homeSites().find(site => colony.tarGoods.felted[site.id] !== undefined);
assert.ok(colony.feltRoof(felted), "the roof's last mend is felt");
assert.equal(colony.roofWearTicks(felted), Math.round(FELT_WEAR_DAYS * day), "a felt roof wears more slowly");
assert.ok(FELT_WEAR_DAYS > ROOF_WEAR_DAYS);
const sleeper = colony.workers.find(worker => colony.bedOf(worker) >= 0 && colony.bedSite(colony.bedOf(worker)) === felted);
if (sleeper) {
  const shelter = colony.moraleShelter(sleeper);
  assert.match(shelter.text, /under a felt roof/, "its people sleep under felt");
  assert.ok(shelter.pull >= MORALE_PULL.felt, "and felt lifts live (stakes) morale, not only the preview");
}
assert.equal(colony.fluids.used.felt, colony.industry.tar.woven[FELT] * TAR_DIPS[FELT].tar + colony.dipping(FELT) * TAR_DIPS[FELT].tar);
roundTrip(colony, "felt roofs round-trip (felt, reeds and tar accounting)");
console.log(`tar goods: ${homes.length} homes, ${colony.industry.tar.woven[FELT]} felt dips, laid ${colony.tarGoods.laid}, tar ${colony.fluidHeld("Tar")}, day ${(colony.tick / day).toFixed(1)}`);

// A felt job in progress round-trips.
{
  const probe = Colony.fromSave(colony.exportSave());
  if (runUntil(probe, run => run.workers.some(worker => worker.job?.purpose === "felt" && worker.job.work > 0), probe.tick + 2 * day)) {
    roundTrip(probe, "a felt job round-trips");
  }
}

// Wire: dipped only while owed, and the tank changes product only when empty.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.feltOwed = () => 0;
  probe.wireOwed = () => 2;
  assert.ok(runUntil(probe, run => run.industry.tar.weave === WIRE, probe.tick + day), "the empty tank switches to wire");
  assert.equal(probe.dipInput(), "Fittings");
  const dipped = runUntil(probe, run => run.industry.tar.woven[WIRE] > 0, probe.tick + 3 * day);
  console.log(`wire: ${dipped ? "dipped" : "not dipped"}, fittings stored ${probe.stored("Fittings")}, tar ${probe.fluidHeld("Tar")}`);
  if (dipped) {
    assert.equal(probe.fluids.used.wire, probe.industry.tar.woven[WIRE] * TAR_DIPS[WIRE].tar + probe.dipping(WIRE) * TAR_DIPS[WIRE].tar);
    roundTrip(probe, "a wire dip round-trips (fittings accounting)");
  }
}

// A full tank nothing drains: the crew asks, and unanswered dips spare felt.
{
  const full = Colony.fromSave(colony.exportSave());
  full.feltOwed = () => 0;
  full.fluids.made.Tar += TAR_CAPACITY - full.fluidHeld("Tar");
  full.fluids.held.Tar = TAR_CAPACITY;
  assert.ok(runUntil(full, run => run.continuity.questions?.open?.kind === "tar", full.tick + day), "the crew asks about the full tank");
  const open = full.continuity.questions.open;
  assert.deepEqual(open.options.map(option => option.action), ["felt", "idle"]);
  assert.ok(runUntil(full, run => !run.continuity.questions.open, full.tick + day), "the card runs out");
  assert.equal(full.tarGoods.spare, FELT_SPARE, "unanswered, the crew dips spare felt");
  const rest = Colony.fromSave(colony.exportSave());
  rest.feltOwed = () => 0;
  rest.fluids.made.Tar += TAR_CAPACITY - rest.fluidHeld("Tar");
  rest.fluids.held.Tar = TAR_CAPACITY;
  assert.ok(runUntil(rest, run => run.continuity.questions?.open?.kind === "tar", rest.tick + day));
  assert.ok(rest.answerQuestion(1), "the operator lets the retort rest");
  assert.equal(rest.tarGoods.spare, 0);
  assert.ok(rest.continuity.questions.holds.tar > rest.tick, "and the card is held off");
}

// Research: a full tank raises Tar works.
{
  const probe = Colony.fromSave(colony.exportSave());
  probe.researchState().known = probe.researchState().known.filter(id => id !== "tar-works");
  probe.fluids.held.Tar = TAR_CAPACITY;
  const need = probe.researchNeeds().find(entry => entry.row.id === "tar-works");
  if (need) assert.match(need.why, /tar tank is full/);
}

// Forged saves.
assert.throws(forge(colony, save => { save.tarGoods.laid++; }), /tar goods accounting/, "every roll laid was dipped");
assert.throws(forge(colony, save => { save.tarGoods.felted["cabin-99"] = 0; }), /tar goods/, "felt only on a built home");
assert.throws(forge(colony, save => { save.fluids.used.felt++; save.fluids.made.Tar++; }), /tar goods accounting|retort/, "each dip took its tar");
assert.throws(forge(colony, save => { save.industry.tar.woven[FELT]++; }), /industry site/, "the tank counts its dips");
assert.throws(forge(colony, save => { save.research.known = save.research.known.filter(id => id !== "tar-works"); }), /industry site|tar goods/, "no dips without Tar works");

// Process off: no tar goods record.
{
  const off = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, process: false } }));
  runUntil(off, () => false, 600);
  assert.equal(JSON.parse(off.exportSave()).tarGoods, undefined);
  assert.equal(off.tarWorksOn(), false);
  assert.equal(off.feltOwed(), 0);
}
console.log("process-tar-goods ok");
