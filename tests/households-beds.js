"use strict";

// M5.8 Households ticket 4 `beds-bunkhouse`. v8 seed 197, Rich preset, New Colony flags and `households: true`.
// Housing is beds: the founders' huts hold 4, a shelter 1, a bunkhouse 4. A finished shelter is an empty bed (saved
// on its record), and a settler walks in from the map edge to take it once food allows. While every bed is taken
// and food would allow one more, growth waits on housing with a named reason. Saves taken with an empty bed and with
// a settler on the walk in load and play on to the same state, and forged beds and walks are refused. Then, on the
// same run, every shelter is finished from stores to test the bunkhouse: its bill reaches the stations' targets, the
// crew marks and builds it, settlers walk in to its bunks under their own names, and it saves and loads.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { mapgenPreset, BUNKHOUSE_COST, ARRIVAL_WALK } = require("../frontier");

const map = mapgenPreset("rich", 197);
const flags = { terrain: "frontier-generated", scenario: "frontier", generatorVersion: 8, size: "standard", seed: 197,
  patchSettings: map.patchSettings, mapSettings: map, stakes: true, contracts: true, bricks: true, glass: true, salvage: true,
  comforts: true, upkeep: true };
const colony = new Colony({ ...flags, households: true, traits: false, skills: false, requests: false });
const day = colony.dayTicks() * 60;

// The founders fill the huts: four beds, none free, and growth names housing as what it waits for.
assert.equal(colony.bedCount(), 4);
assert.equal(colony.freeBed(), -1);
assert.match(colony.housingWait(), /^Every bed is taken: 4 people in 4 beds\. The next shelter \(1 bed\) needs 3 stone, 1 clay\.$/);

const seen = { emptySave: null, emptyTick: null, walkSave: null, walker: null, start: null, arrivedAt: null, fullWhy: null };
const run = (target, until, watch = false) => {
  while (target.tick < until) {
    target.step();
    if (!watch) continue;
    const shelter = target.shelters[0];
    if (seen.emptySave === null && shelter?.status === "commissioned") {
      assert.equal(shelter.settler, null, "a finished shelter is an empty bed");
      assert.equal(shelter.occupants, 0);
      assert.equal(target.workers.length, 4, "building the shelter brings nobody with it");
      seen.emptySave = target.exportSave();
      seen.emptyTick = target.tick;
    }
    const walker = target.workers.find(worker => worker.job?.stage === "arrive");
    if (walker && !seen.walker) {
      seen.walker = walker.name;
      seen.start = [...walker.tile];
      seen.door = [...walker.job.tile];
      seen.logged = target.events.some(event => event.tick === target.tick && event.type === "settler-arrived" && event.site === "shelter-1")
        && /Wren is walking in from the edge of the map/.test(target.messages[0].message);
    }
    if (walker && seen.walkSave === null && !frontierSame(walker.tile, seen.start)) seen.walkSave = target.exportSave();
    if (seen.walker && seen.arrivedAt === null && !walker) seen.arrivedAt = target.tick;
    if (seen.fullWhy === null && target.freeBed() < 0 && target.householdShelterWait() === null && target.workers.length > 4) {
      seen.fullWhy = target.householdArrivalWait();
    }
  }
};
const frontierSame = (a, b) => a[0] === b[0] && a[1] === b[1];

// Stop once the first settler is in and growth has waited on a full house (by day 12): the bunkhouse part below finishes
// the shelters itself, and the crew grows faster since households ticket 12.
for (let until = 12 * day; colony.tick < until && !(seen.arrivedAt !== null && seen.fullWhy !== null);) run(colony, colony.tick + 60, true);
assert.ok(seen.emptySave, "the first shelter stands");
assert.equal(seen.walker, "Wren", "the first settler takes the first shelter's bed");
const wren = colony.workers.find(worker => worker.name === "Wren");
assert.ok(wren, "Wren joined");
const walk = colony.route(seen.start, seen.door);
assert.ok(walk.length > 0 && walk.length <= ARRIVAL_WALK, `Wren walked in ${walk.length} tiles (at most ${ARRIVAL_WALK})`);
assert.deepEqual(seen.door, colony.shelters[0].entrance, "the walk ends at the shelter's door");
assert.ok(seen.arrivedAt > seen.emptyTick, "the settler arrives after the bed is ready");
assert.equal(colony.shelters[0].settler, "Wren");
assert.equal(colony.bedOf(wren), 0);
assert.equal(colony.workers.indexOf(wren), 4, "settlers keep bed order behind the founders");
assert.match(seen.fullWhy, /^Every bed is taken: \d+ people in \d+ beds\./, "full housing names why growth waits");
assert.ok(seen.logged, "the arrival is logged and said on the radio");

// Saves with an empty bed and with a settler walking in load and play on to the same state as the run itself.
const later = colony.tick;
for (const save of [seen.emptySave, seen.walkSave]) {
  assert.ok(save);
  const loaded = Colony.fromSave(save);
  assert.equal(loaded.exportSave(), save, "the save round-trips");
  run(loaded, later);
  assert.equal(loaded.exportSave(), colony.exportSave(), "the loaded run reaches the same state");
}

// Forged beds and walks are refused.
const forge = (save, change) => {
  const record = JSON.parse(save);
  change(record);
  return () => Colony.fromSave(JSON.stringify(record));
};
assert.throws(forge(seen.emptySave, save => { save.shelters[0].settler = "Tamsin"; save.shelters[0].vacantSince = null; }), /camp shelter occupant/);
assert.throws(forge(seen.emptySave, save => { save.shelters[0].occupants = 4; }), /camp shelter occupant/);
assert.throws(forge(seen.walkSave, save => { save.workers.find(worker => worker.name === "Wren").job.tile = [0, 0]; }), /arrival walk|unreachable/);
assert.throws(forge(seen.walkSave, save => { save.workers.find(worker => worker.name === "Wren").job.work = 5; }), /arrival walk/);
assert.throws(forge(seen.emptySave, save => { save.bunkhouses = [{ ...save.shelters[0], id: "bunkhouse-1", kind: "bunkhouse" }]; }), /bunkhouses/);

// Without households a shelter still brings its settler to the door at once, and nobody walks in.
const plain = new Colony(flags);
assert.equal(plain.homeSites().length, 0);
assert.equal(plain.bunkhouseOn(), false);

// The bunkhouse. Finish every shelter from the map's own stone and clay (mined, counted and staged as the crew
// would) and settle a settler in each, so every bed is taken. The crew then makes the bunkhouse's bill and builds it.
const mine = (site, item, count) => {
  const node = colony.nodes.find(entry => entry.item === item && entry.remaining > count);
  node.remaining -= count;
  node.gathered += count;
  colony.harvested[item] += count;
  site.staged[item] += count;
};
assert.equal(colony.bunkhousesBilled(), 0, "no bunkhouse is billed before every shelter stands");
const sponsor = colony.workers[0];
while (colony.shelters.length < 4) {
  while (colony.campBuilding()) colony.step();
  const id = colony.proposeCamp(sponsor, { kind: "shelter", why: "Test: every shelter." });
  const site = colony.campSite(id);
  for (const [item, count] of Object.entries(site.staged).map(([item]) => [item, { Stone: 3, Clay: 1 }[item]])) mine(site, item, count);
  Object.assign(site, { status: "commissioned", work: 1, commissionedTick: colony.tick });
  colony.finishCampBuilding(sponsor, site);
  const slot = colony.shelters.indexOf(site);
  Object.assign(site, { occupants: 1, settler: colony.settlerEntry(slot, 0)[0], vacantSince: null });
  colony.addSettler(site, slot);
}
// A settler who left frees their bed; the next one walks in to it.
for (let until = colony.tick + 4 * day; colony.tick < until && (colony.freeBed() >= 0 || colony.workers.some(worker => worker.job?.stage === "arrive"));) colony.step();
assert.deepEqual(colony.workers.slice(4).map(worker => colony.bedOf(worker)), [0, 1, 2, 3], "settlers in bed order");
assert.deepEqual(colony.workers.slice(4).map(worker => worker.name), colony.shelters.map((site, slot) => colony.bedSettler(slot)));
assert.equal(colony.bedCount(), 8);
assert.equal(colony.freeBed(), -1);
assert.equal(colony.bunkhousesBilled(), 1, "the next bunkhouse is billed once every shelter stands");
assert.deepEqual(Object.keys(BUNKHOUSE_COST).map(item => colony.housingOwed(item)), Object.values(BUNKHOUSE_COST), "its whole bill is owed");
assert.ok(colony.tradeReserve("Boards") >= BUNKHOUSE_COST.Boards, "the caravan does not get the bunkhouse's boards");
const midSave = colony.exportSave();
assert.equal(Colony.fromSave(midSave).exportSave(), midSave, "a camp with every shelter full round-trips");

// The crew would turn stored bricks and glass into cabins when the camp goal gets a turn; do that from stores here, so the
// kiln's cabin bricks do not fill storage while this test waits on the bunkhouse.
const cabinFromStores = () => {
  if (colony.campBuilding() || colony.cabins.length >= colony.shelters.length
    || !Object.entries(colony.cabinCost()).every(([item, count]) => colony.freeStock(item) >= count)) return;
  const id = colony.proposeCamp(sponsor, { kind: "cabin", why: "Test: a cabin from stores." });
  const site = colony.campSite(id);
  for (const [item, count] of Object.entries(colony.cabinCost())) for (let i = 0; i < count; i++) { colony.takeStored(item); site.staged[item]++; }
  Object.assign(site, { status: "commissioned", work: 1, commissionedTick: colony.tick });
  colony.finishCampBuilding(sponsor, site);
};
const bunk = { marked: null, why: null, builtSave: null, bunkSettler: null };
const watchBunk = until => {
  while (colony.tick < until && !bunk.bunkSettler) {
    colony.step();
    if (colony.tick % 600 === 0) cabinFromStores();
    const site = colony.bunkhouses[0];
    if (site && !bunk.marked) { bunk.marked = colony.tick; bunk.why = site.reason; }
    if (site?.status === "commissioned" && !bunk.builtSave) {
      assert.deepEqual(site.beds.map(bed => bed.settler), [null, null, null, null], "a finished bunkhouse is four empty beds");
      assert.equal(colony.bedCount(), 12);
      bunk.builtSave = colony.exportSave();
    }
    if (site?.beds?.[0].settler) bunk.bunkSettler = site.beds[0].settler;
  }
};
watchBunk(colony.tick + 14 * day);
assert.ok(bunk.marked, "the crew marks a bunkhouse");
assert.match(bunk.why, /Every bed is taken: 8 people in 8 beds.*bunkhouse near camp sleeps 4 \(bunkhouse 1 of 2\)/);
assert.ok(bunk.builtSave, "the bunkhouse is built");
const reloaded = Colony.fromSave(bunk.builtSave);
assert.equal(reloaded.exportSave(), bunk.builtSave, "a save with an empty bunkhouse round-trips");
assert.throws(forge(bunk.builtSave, save => { save.bunkhouses[0].beds[0].settler = "Wren"; save.bunkhouses[0].beds[0].occupants = 1;
  save.bunkhouses[0].beds[0].vacantSince = null; }), /bunkhouse beds/);
assert.throws(forge(bunk.builtSave, save => { save.bunkhouses[0].beds.pop(); }), /bunkhouse beds/);
assert.throws(forge(bunk.builtSave, save => { save.bunkhouses[0].staged.Furniture = 3; }), /incomplete bill/);
// Clothes are checked against the whole crew on load, bunk settlers too: a save with more people clothed than live in
// the huts and shelters loads.
for (let until = colony.tick + 8 * day; colony.tick < until && colony.comforts.worn.length <= 8;) colony.step();
assert.ok(colony.comforts.worn.length > 8, "more people clothed than the huts and shelters hold");
const clothed = colony.exportSave();
assert.equal(Colony.fromSave(clothed).exportSave(), clothed, "a save with clothed bunk settlers round-trips");
console.log(`households-beds ok: Wren walked ${walk.length} tiles, bunkhouse marked day ${(bunk.marked / day).toFixed(1)}`
  + `, first bunk ${bunk.bunkSettler ?? "still waiting for food"}`);
