"use strict";

// M6 Research ticket 2 `research-locks`: with `research: true`, `knows(tech)` and `available(id, kind)`
// gate the build menu, blueprints, crew proposals and recipes. Nothing buildable today is locked; a lock
// forged on today's content shows greyed with "Needs <tech>.", is refused as a blueprint and is never
// proposed by the crew. Saves gain `research` (schema 14); older saves start with every known tech, and
// a tech whose building already stands counts as known.
const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { FrontierColony, RESEARCH_TECHS, BLUEPRINT_COST, researchKnownTech } = require("../frontier");
const { frontierConfig, NEW_COLONY } = require("./helpers");

const flags = { ...NEW_COLONY, research: true };
const knownIds = RESEARCH_TECHS.filter(researchKnownTech).map(row => row.id);
const loads = (text, label) => assert.throws(() => Colony.fromSave(text), /Invalid Frontier save: research\./, label);

// Research off: nothing changes and nothing is saved.
const off = new Colony(frontierConfig({ flags: NEW_COLONY }));
assert.ok(off.knows("drainage") && off.available("radio-mast") && off.available("drain", "ability"));
assert.equal(JSON.parse(off.exportSave()).schemaVersion, 19);
assert.ok(!("research" in JSON.parse(off.exportSave())), "a research-off save has no research block");

// Research on with the real registry: today's content is all available, tier 3 is locked.
const colony = new Colony(frontierConfig({ flags }));
assert.deepEqual(colony.researchState().known, knownIds);
for (const kind of Object.keys(BLUEPRINT_COST)) assert.ok(colony.available(kind), `${kind} is buildable today`);
assert.ok(colony.knows("farming") && !colony.knows("drainage"));
assert.equal(colony.researchNeed("radio-mast"), "Needs Radio repair.");
assert.equal(colony.researchNeed("scout-post"), "Needs Field survey.");
assert.ok(!colony.available("drain", "ability") && !colony.available("coppice", "ability"));
assert.ok(colony.available("bricks", "recipe") && colony.available("kiln"));
while (colony.farm?.status !== "commissioned") colony.step();
assert.ok(colony.blueprintMenu().every(entry => colony.researchNeed(entry.kind) === null), "no menu entry is locked today");
const saved = colony.exportSave();
assert.deepEqual(JSON.parse(saved).research, { known: knownIds, pick: null, project: null, used: {} });
assert.equal(Colony.fromSave(saved).exportSave(), saved, "a research save loads to the same save");

// Forged saves are refused.
const forge = patch => JSON.stringify(Object.assign(JSON.parse(saved), patch));
loads(forge({ research: { known: [...knownIds, "moon-base"], pick: null, project: null, used: {} } }), "an unknown tech");
loads(forge({ research: { known: knownIds.slice(1), pick: null, project: null, used: {} } }), "a known tier missing");
loads(forge({ research: { known: [...knownIds, "drainage", "drainage"], pick: null, project: null, used: {} } }), "a tech twice");
loads(forge({ research: { known: [...knownIds, "drainage"], pick: null, extra: 1 } }), "an extra field");
loads(forge({ research: undefined }), "no block on schema 14");
loads(JSON.stringify(Object.assign(JSON.parse(off.exportSave()), { research: { known: knownIds, pick: null, project: null, used: {} } })), "a block with research off");
const drained = forge({ research: { known: [...knownIds, "drainage"], pick: null, project: null, used: {} } });
assert.ok(Colony.fromSave(drained).knows("drainage"), "a learned tech loads");

// An older save (schema 13) with research on starts with every known tech.
const legacy = JSON.parse(saved);
legacy.schemaVersion = 13;
delete legacy.research;
assert.deepEqual(Colony.fromSave(JSON.stringify(legacy)).researchState().known, knownIds);

// A lock forged on today's content: the farm and the kiln behind a tier 3 tech.
const original = FrontierColony.prototype.researchTechs;
const forged = [...RESEARCH_TECHS.map(row => ({ ...row, unlocks: { ...row.unlocks,
  buildings: (row.unlocks.buildings ?? []).filter(id => !["farm", "kiln"].includes(id)) } })),
{ id: "test-works", label: "Test works", tier: 3, needs: [], samples: { Wood: 1 }, work: 1, unlocks: { buildings: ["farm", "kiln"] }, why: "A forged lock for this test." }];
FrontierColony.prototype.researchTechs = () => forged;
try {
  // The farm stands in the save, so its tech counts as known on load, old save or new.
  assert.ok(Colony.fromSave(JSON.stringify(legacy)).knows("test-works"), "a standing building's tech is known (schema 13)");
  assert.ok(Colony.fromSave(saved).knows("test-works"), "a standing building's tech is known (schema 14)");
  // A fresh run: the kiln is greyed with its reason, refused as a blueprint and never proposed.
  const locked = new Colony(frontierConfig({ flags }));
  assert.ok(!locked.knows("test-works") && !locked.available("kiln"));
  const kiln = locked.blueprintMenu().find(entry => entry.kind === "kiln");
  assert.equal(kiln.available, false);
  assert.equal(kiln.why, "Needs Test works.");
  assert.equal(locked.blueprintFit("kiln", locked.map.camp, 0).reason, "Needs Test works.");
  assert.equal(locked.placeBlueprint("kiln", locked.map.camp, 0).ok, false);
  assert.ok(locked.buildVetoed("kiln"), "the crew holds a locked kind like a vetoed one");
  locked.proposeIndustry(locked.workers[0], "kiln");
  assert.equal(locked.industry.kiln, null, "a locked station is never proposed");
  locked.research.known.push("test-works");
  assert.ok(locked.available("kiln") && locked.blueprintGate("kiln") !== "Needs Test works.", "learning the tech unlocks it");
} finally {
  FrontierColony.prototype.researchTechs = original;
}
console.log("research-locks ok", knownIds.length, "known techs, locks gate menu, blueprints and proposals");
