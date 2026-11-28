"use strict";

// M6 Research ticket 1: the tech registry is read only. Its rows pass every check, each check
// fires on a forged list (cycle, unknown item or building, a lock with no tech, a tech that
// unlocks nothing), and nothing the crew can build today sits behind a tier 3 tech.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, RESEARCH_KNOWN_TIER, researchKnownTech, researchProblems, contentCounts } = require("../frontier");

assert.deepEqual(researchProblems(), []);
assert.ok(RESEARCH_TECHS.filter(researchKnownTech).length >= 13, "known techs sum up today's content");
assert.ok(RESEARCH_TECHS.some(row => row.tier > RESEARCH_KNOWN_TIER), "at least one tech to learn");
for (const row of RESEARCH_TECHS.filter(row => !researchKnownTech(row))) assert.ok(row.work >= 1 && row.work <= 2, `${row.id}: tier 3 takes 1 to 2 lab days`);

const forged = (id, patch) => RESEARCH_TECHS.map(row => row.id === id ? { ...row, ...patch } : row);
const fires = (techs, pattern, label, content) => assert.ok(researchProblems(techs, content).some(text => pattern.test(text)), `${label} is not refused`);
// A cycle (tiers equal so the tier check alone cannot hide it).
fires(forged("drainage", { needs: ["coppicing"] }).map(row => row.id === "coppicing" ? { ...row, needs: ["drainage"] } : row), /^cycle: /, "a cycle");
fires(forged("drainage", { samples: { Moonrock: 2 } }), /unknown sample item Moonrock/, "an unknown sample item");
fires(forged("field-survey", { unlocks: { buildings: ["sky-tower"] } }), /unknown building sky-tower/, "an unknown building");
fires(forged("radio-repair", { unlocks: { buildings: [] } }), /radio-repair: unlocks nothing/, "a tech that unlocks nothing");
fires(RESEARCH_TECHS, /sky-tower: locked with no tech/, "a lock with no tech", { planned: [{ id: "sky-tower", kind: "building" }] });
// Ticket 8: the radio mast is built content a tier 3 tech teaches; it must be locked behind that tech.
fires(forged("radio-repair", { unlocks: { buildings: [] } }), /building radio-mast: no tech sums it up/, "a learned building nobody teaches");
fires(forged("radio-repair", { unlocks: { buildings: [] } }).map(row => row.id === "salvage" ? { ...row, unlocks: { ...row.unlocks, buildings: [...row.unlocks.buildings, "radio-mast"] } } : row),
  /building radio-mast: should be learned with radio-repair/, "a learned building that is not locked");
fires(forged("drainage", { needs: ["unknown-tech"] }), /needs unknown tech/, "an unknown need");
fires(forged("drainage", { unlocks: { buildings: ["kiln"] } }), /building kiln: unlocked by both/, "locking a building that exists today");
fires(RESEARCH_TECHS.filter(row => row.id !== "belts"), /building splitter: no tech sums it up/, "a building no tech covers");
fires(forged("coppicing", { samples: {}, work: 0 }), /coppicing: a project needs samples/, "a free project");
fires(forged("farming", { work: 1 }), /farming: a known tech takes no samples/, "lab work on a known tech");
// Ticket 9 built the scout post, so a planned line for it is refused.
fires(RESEARCH_TECHS, /scout-post: planned but already built/, "a planned row that already exists", { planned: [{ id: "scout-post", kind: "building" }] });

assert.equal(contentCounts().technologies, RESEARCH_TECHS.length);
console.log("frontier-research ok", RESEARCH_TECHS.length, "techs,", RESEARCH_TECHS.filter(researchKnownTech).length, "known");
