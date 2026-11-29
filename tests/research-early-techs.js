"use strict";

// 2026-11-29 `earlyResearch` (New Colony): a colony starts knowing only Hand work and Farming. The crew tries the tier 1
// and 2 techs out at the stockpile in RESEARCH_TRIAL_ORDER, one at a time: a short bench test there (crew time, no
// samples), and the tech is known. Nothing a tech unlocks is built before it is known. A save taken mid-trial loads and
// plays on the same; a trial forged past its bench test is refused. Runs without the flag know tiers 0 to 2.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, RESEARCH_TRIAL_ORDER } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
assert.deepEqual(colony.researchState().known, ["hand-work", "farming"], "a new colony knows only the basics");
assert.equal(colony.available("bench"), false, "the bench waits on Carpentry");
assert.equal(colony.researchNeed("bench"), "Needs Carpentry.");
assert.equal(colony.researchTree().columns[1].label, "Tier 1: try out at camp");
// A lab tech waits for the camp trials (a lab pick would hold the slot with no lab to work it).
{
  const probe = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
  const lab = probe.researchTechs().find(row => row.tier === 3);
  probe.researchState().known.push(...lab.needs.filter(need => !probe.knows(need)));
  assert.match(probe.pickResearch(lab.id).reason ?? "", /camp trials/, "a lab tech waits for the camp trials");
}

// Every tech a building stands for is known by then, and the trials run in the crew's order at the stockpile.
const learned = [];
const stages = new Set();
let benchSave = null;
runTo(colony, 9 * day, run => {
  for (const row of run.researchTechs()) {
    for (const id of row.unlocks.buildings ?? []) if (run.researchStands(id)) assert.ok(run.knows(row.id), `${id} stands before ${row.label} is known`);
  }
  for (const id of run.research.known) if (!learned.includes(id)) learned.push(id);
  const project = run.labProject();
  if (!project) return;
  assert.ok(run.researchTrial(run.projectRow(project)), "only camp trials before the lab");
  stages.add(project.stage);
  for (const worker of run.workers.filter(({ job }) => job?.stage === "lab")) assert.deepEqual(worker.job.tile, run.project.entrance, "trials are worked at the stockpile");
  if (!benchSave && project.bench > 0 && run.workers.some(({ job }) => job?.purpose === "bench-test")) benchSave = { save: run.exportSave(), tick: run.tick };
});
assert.deepEqual(learned.slice(2), RESEARCH_TRIAL_ORDER.slice(0, learned.length - 2), "trials in the crew's order");
assert.ok(RESEARCH_TRIAL_ORDER.every(id => colony.knows(id)), `every camp trial is learned by day 9 (${learned.join(", ")})`);
assert.deepEqual([...stages], ["bench"], "a trial is a bench test only");
assert.deepEqual(colony.research.used, {}, "trials use up nothing");
assert.ok(colony.workshop?.status === "commissioned" && colony.power.generator?.status === "commissioned", "the workshop and generator are up");
roundTrip(colony, "round trip after the trials");

// A save with a tester at the stockpile loads and plays on to the same state.
assert.ok(benchSave, "a save during a trial");
const original = Colony.fromSave(benchSave.save);
assert.equal(original.exportSave(), benchSave.save, "the mid-trial save round-trips");
const copy = Colony.fromSave(benchSave.save);
runTo(original, benchSave.tick + 600);
runTo(copy, benchSave.tick + 600);
assert.equal(copy.exportSave(), original.exportSave(), "the mid-trial save plays on the same");
// A trial has no write-up: one forged past its bench test is refused.
assert.throws(forge(Colony.fromSave(benchSave.save), save => { save.research.project.stage = "write-up"; }), /research/);

// Without the flag (older saves, older suites) tiers 0 to 2 are known and nothing early is locked.
const plain = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, earlyResearch: false } }));
assert.equal(plain.researchState().known.length, 14, "tiers 0 to 2 known without the flag");
assert.ok(plain.available("bench") && !plain.researchTrial(RESEARCH_TECHS.find(row => row.id === "carpentry")));
assert.ok(!("earlyResearch" in JSON.parse(plain.exportSave()).configuration), "only an early research run saves the flag");
console.log(`research-early-techs ok: learned ${learned.slice(2).join(", ")} by day ${(colony.tick / day).toFixed(0)}`);
