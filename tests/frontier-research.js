"use strict";

// M6 Research ticket 1: the tech registry is read only. Its rows pass every check, each check
// fires on a forged list (cycle, unknown item or building, a lock with no tech, a tech that
// unlocks nothing), and nothing the crew can build today sits behind a tier 3 tech. Tiers 1 and 2 are camp trials.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, RESEARCH_KNOWN_TIER, researchKnownTech, researchProblems, contentCounts } = require("../frontier");

assert.deepEqual(researchProblems(), []);
assert.ok(RESEARCH_TECHS.filter(researchKnownTech).length >= 13, "known techs sum up today's content");
assert.ok(RESEARCH_TECHS.some(row => row.tier > RESEARCH_KNOWN_TIER), "at least one tech to learn");
for (const row of RESEARCH_TECHS.filter(row => row.tier === 3)) assert.ok(row.work >= 1 && row.work <= 2, `${row.id}: tier 3 takes 1 to 2 lab days`);
for (const row of RESEARCH_TECHS.filter(row => row.tier === 4 && row.flag !== "freight")) assert.ok(row.work >= 3 && row.work <= 5 && row.flag === "process", `${row.id}: tier 4 is process, 3 to 5 lab days`);
// Samples the lab can fetch (a deposit or a stockpiled craft) and the save's accounting counts with labSamples (save-checks.js).
const { FRONTIER_NODES } = require("../frontier");
for (const row of RESEARCH_TECHS.filter(row => row.tier === 5 && row.flag !== "freight")) assert.ok(row.work >= 3 && row.work <= 6 && row.flag === "relay", `${row.id}: tier 5 is relay, 3 to 6 lab days`);
// I2 Freight: tiers 3 to 6 behind `freight`; a tier N freight tech takes the lab days of tier N (tier 6 up to 6 days).
const days = { 3: [1, 2], 4: [3, 5], 5: [3, 6], 6: [4, 6] };
for (const row of RESEARCH_TECHS.filter(row => row.flag === "freight")) assert.ok(row.work >= days[row.tier][0] && row.work <= days[row.tier][1], `${row.id}: freight lab days`);
assert.deepEqual(RESEARCH_TECHS.filter(row => row.tier === 6).map(row => row.flag), ["freight"], "only freight reaches tier 6");
const fetchable = new Set([...FRONTIER_NODES.map(node => node[1]), "Sand", "Reeds", "Scrap", "Boards", "Fittings", "Glass", "Radio parts"]);
for (const row of RESEARCH_TECHS.filter(row => row.tier > 0)) for (const item of Object.keys(row.samples)) assert.ok(fetchable.has(item), `${row.id}: sample ${item} the lab can fetch and saves count`);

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
fires(forged("coppicing", { samples: {}, work: 0 }), /coppicing: a project needs lab work/, "a free project");
fires(forged("farming", { work: 1 }), /farming: a tier 0 tech takes no samples/, "lab work on a tier 0 tech");
// 2026-11-29 camp trials: tiers 1 and 2 take crew days and no samples, and the crew's trial order lists each once,
// after its needs.
fires(forged("carpentry", { work: 0 }), /carpentry: a project needs lab work/, "a free camp trial");
fires(forged("carpentry", { samples: { Wood: 2 } }), /carpentry: a camp trial takes no samples/, "a camp trial with samples");
fires(forged("coppicing", { samples: {} }), /coppicing: a lab project needs samples/, "a lab project without samples");
const { researchTrialTech, RESEARCH_TRIAL_ORDER } = require("../frontier");
const trials = RESEARCH_TECHS.filter(researchTrialTech);
assert.deepEqual([...RESEARCH_TRIAL_ORDER].sort(), trials.map(row => row.id).sort(), "the crew's trial order lists every tier 1 and 2 tech once");
for (const row of trials) {
  assert.ok(row.work >= 0.25 && row.work <= 0.6, `${row.id}: a short trial`);
  for (const need of row.needs.filter(id => RESEARCH_TRIAL_ORDER.includes(id))) assert.ok(RESEARCH_TRIAL_ORDER.indexOf(need) < RESEARCH_TRIAL_ORDER.indexOf(row.id), `${row.id} after ${need}`);
}
// Ticket 9 built the scout post, so a planned line for it is refused.
fires(RESEARCH_TECHS, /scout-post: planned but already built/, "a planned row that already exists", { planned: [{ id: "scout-post", kind: "building" }] });
// I1 Process ticket 2: planned recipes, the process flag, and the tree a run sees.
fires(forged("tar-works", { unlocks: { recipes: ["moon-glue"] } }), /unknown recipe moon-glue/, "an unknown recipe");
fires(RESEARCH_TECHS, /bricks: planned but already built/, "a planned recipe that already exists", { planned: [{ id: "bricks", kind: "recipe" }] });
fires(forged("field-survey", { needs: ["camp", "water-works"] }), /field-survey: needs water-works, which only process runs have/, "an unflagged tech needing a process one");
fires(forged("water-works", { needs: ["drainage", "signal-work"] }), /water-works: needs signal-work, which only relay runs have/, "a process tech needing a relay one");
fires(forged("signal-work", { flag: "moon" }), /signal-work: only a tier 3\+ tech takes a run flag, and only process, relay or freight/, "an unknown run flag");
fires(forged("farming", { flag: "process" }), /farming: only a tier 3\+ tech takes a run flag/, "a flagged known tech");
const { FrontierColony } = require("../frontier");
const { prototype } = FrontierColony;
const tree = configuration => prototype.researchTechs.call({ configuration, processOn: prototype.processOn, relayOn: prototype.relayOn, freightOn: prototype.freightOn });
const FREIGHT = RESEARCH_TECHS.filter(row => row.flag === "freight").length;
assert.equal(FREIGHT, 6, "six freight techs");
const base = RESEARCH_TECHS.length - FREIGHT;
assert.ok(tree({ research: true }).every(row => !row.flag), "without process the tree is today's");
assert.equal(tree({ research: true }).length, base - 9);
assert.equal(tree({ research: true, process: true }).length, base - 2, "process adds the seven tier 4 techs");
assert.equal(tree({ research: true, relay: true }).length, base - 9, "relay without process adds nothing (its techs need tier 4)");
assert.equal(tree({ research: true, process: true, relay: true }).length, base, "relay adds the two tier 5 techs");
assert.equal(tree({ research: true, freight: true }).length, base - 9, "freight without process adds nothing");
assert.equal(tree({ research: true, process: true, freight: true }).length, base - 2 + FREIGHT, "freight adds its six techs");
assert.deepEqual(tree({ research: true, process: true, relay: true, freight: true }), [...RESEARCH_TECHS], "every flag gives the full list");
assert.equal(tree({ research: true, process: true }), tree({ process: true }), "one list per flag set");
fires(forged("roads", { needs: ["fired-clay", "relay-survey"] }), /roads: needs relay-survey, which only relay runs have/, "a freight tech needing a relay one");
// A process run saves a tier 4 pick and loads it; a run without process refuses that research block.
const { Colony, NEW_COLONY, frontierConfig } = require("./helpers");
const run = flags => new Colony(frontierConfig({ version: 8, flags: { ...NEW_COLONY, research: true, ...flags } }));
const processRun = run({ process: true });
processRun.researchState().known.push("drainage");
assert.ok(processRun.pickResearch("water-works").ok);
const saved = processRun.exportSave();
assert.equal(Colony.fromSave(saved).research.pick, "water-works");
// A relay run saves its flag and offers the tier 5 techs; without process the flag does nothing.
const relayRun = run({ process: true, relay: true });
assert.equal(relayRun.researchTechs().length, base);
assert.equal(JSON.parse(relayRun.exportSave()).configuration.relay, true);
assert.equal(Colony.fromSave(relayRun.exportSave()).researchTechs(), relayRun.researchTechs(), "the flag survives a save");
assert.notEqual(run({ relay: true }).researchTechs(), relayRun.researchTechs());
const freightRun = run({ process: true, freight: true });
assert.ok(freightRun.researchTechs().some(row => row.id === "roads") && JSON.parse(freightRun.exportSave()).configuration.freight === true);
assert.equal(Colony.fromSave(freightRun.exportSave()).researchTechs(), freightRun.researchTechs(), "the freight flag survives a save");
const plain = JSON.parse(run({}).exportSave());
assert.ok(!("process" in plain.configuration) && !("relay" in plain.configuration) && JSON.parse(saved).configuration.process === true, "only a process run saves the flag");
assert.throws(() => Colony.fromSave(JSON.stringify({ ...plain, research: JSON.parse(saved).research })), /research/);

assert.equal(contentCounts().technologies, RESEARCH_TECHS.length);
console.log("frontier-research ok", RESEARCH_TECHS.length, "techs,", RESEARCH_TECHS.filter(researchKnownTech).length, "known");
