"use strict";

// M6 Research ticket 4 `field-lab`: with research on and a project picked, the crew builds a field lab near camp from
// boards, bricks, glass and two instruments, and the workshop makes those instruments only then. Without a pick no lab
// is marked and nothing changes. Saves round-trip, refuse a forged lab or pick, and a schema 15 save loads.
const assert = require("node:assert/strict");
const { LAB_COST } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, research: true };
const LIMIT = 300000;

// Picks: refused with research off, for a known tech and for an unknown id; a tier 3 project is taken.
const off = new Colony(frontierConfig({ flags: NEW_COLONY }));
assert.equal(off.pickResearch("radio-repair").ok, false);
assert.equal(off.labWanted(), false);
const colony = new Colony(frontierConfig({ flags }));
assert.match(colony.pickResearch("workshop").reason, /known already/);
assert.match(colony.pickResearch("rocketry").reason, /no such project/);
assert.equal(colony.researchPick(), null);

// No pick: the stations the lab needs stand, and still no lab is marked and no instrument made.
// Crew picks off (ticket 7): the crew would pick a project itself half a day after the stations stand.
const quiet = new Colony(frontierConfig({ flags: { ...flags, crewPicks: false } }));
while (quiet.tick < LIMIT && !quiet.labBilled() && !(quiet.workshop?.status === "commissioned"
  && ["kiln", "glassworks"].every(kind => quiet.industry[kind]?.status === "commissioned"))) quiet.step();
assert.ok(quiet.tick < LIMIT, "the workshop, kiln and glassworks stand");
const quietAt = quiet.tick;
for (let index = 0; index < 20000; index++) quiet.step();
assert.equal(quiet.industry.lab, null, "no lab without a pick");
assert.equal(quiet.fabrication.batches.instruments, 0, "no instruments without a pick");
assert.deepEqual(JSON.parse(quiet.exportSave()).research, { known: quiet.research.known, pick: null, project: null, used: {} });

// A schema 15 research save (before this ticket) loads: no lab slot, no pick.
const legacy = JSON.parse(quiet.exportSave());
legacy.schemaVersion = 15;
delete legacy.industry.lab;
delete legacy.research.pick;
assert.equal(Colony.fromSave(JSON.stringify(legacy)).exportSave(), quiet.exportSave(), "a schema 15 save upgrades");

// Picked at the start: the lab is marked once its stations stand, its bill is made and delivered, and it is built.
assert.equal(colony.pickResearch("radio-repair").ok, true);
assert.equal(colony.researchPick().id, "radio-repair");
let markedTick = null;
let supplyingSave = null;
while (colony.tick < LIMIT && colony.industry.lab?.status !== "commissioned") {
  colony.step();
  const lab = colony.industry.lab;
  if (markedTick === null && lab) {
    markedTick = colony.tick;
    assert.equal(colony.fabrication.batches.instruments, 0, "no instrument before the lab is marked");
    assert.deepEqual(colony.labAsks(), { Paper: 0, Instruments: LAB_COST.Instruments });
  }
  if (!supplyingSave && lab?.status === "supplying" && Object.values(lab.staged).some(Boolean)) supplyingSave = colony.exportSave();
  if (colony.tick % 20000 === 0) roundTrip(colony, `round trip at ${colony.tick}`);
}
const lab = colony.industry.lab;
assert.ok(markedTick, "the lab is marked");
assert.equal(lab?.status, "commissioned", `the lab is built (marked at ${markedTick})`);
assert.deepEqual(lab.staged, { ...LAB_COST }, "the whole bill is staged");
assert.equal(colony.fabrication.batches.instruments, LAB_COST.Instruments, "the workshop made exactly the lab's instruments");
assert.deepEqual(colony.labAsks(), { Paper: 0, Instruments: 0 });
assert.equal(colony.industryBatchTarget("lab"), 0);
assert.match(colony.industryView("lab").waiting, /Ready for project work on Radio repair/);
roundTrip(colony, "round trip with the lab built");
console.log(`lab: stations by ${quietAt} without a pick; with a pick marked at ${markedTick}, built by ${lab.commissionedTick}`);

// A save taken mid-bill replays the same.
assert.ok(supplyingSave, "a save while the bill is delivered");
const replay = Colony.fromSave(supplyingSave);
const reference = Colony.fromSave(supplyingSave);
for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
assert.equal(replay.exportSave(), reference.exportSave());

// Forged labs and picks are refused.
const refused = (change, label, reason = /Invalid Frontier save/) => assert.throws(forge(colony, change), reason, label);
refused(save => { save.industry.lab.staged.Boards -= 1; }, "a board lost from the lab", /incomplete bill|board accounting/);
refused(save => { save.industry.lab.batches = 1; }, "a lab batch", /industry site/);
refused(save => { save.research.pick = "workshop"; }, "a known tech picked", /research/);
refused(save => { save.research.pick = "rocketry"; }, "an unknown pick", /research/);
refused(save => { delete save.research.pick; }, "a research block without its pick", /research/);
assert.throws(forge(quiet, save => { save.configuration.research = false; delete save.research; save.industry.lab = { ...lab }; }), /Invalid Frontier save/,
  "a lab in a research-off run");
console.log("field-lab ok");
