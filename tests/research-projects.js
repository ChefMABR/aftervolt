"use strict";

// M6 Research ticket 5 `projects`: with research on and Drainage picked, the field lab runs its four stages with
// different workers: haulers bring the samples, a tester runs the bench test, someone else writes it up on paper, and
// the review on the radio teaches the tech once (event `tech-learned`). Taking a sample's deposits away pauses Samples
// with a named reason and Locate; they resume when the deposits come back. Saves round-trip mid-project, a save taken
// mid-project replays the same, forged projects are refused and a schema 16 save loads.
const assert = require("node:assert/strict");
const { LAB_PAPER } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, roundTrip, forge, runUntil } = require("./helpers");
const { AlertLog } = require("../alerts");

const LIMIT = 300000;
const colony = new Colony(frontierConfig({ flags: { ...NEW_COLONY, research: true } }));
assert.equal(colony.pickResearch("drainage").ok, true);

// A save from before the lab (no project yet) loads as schema 16.
runUntil(colony, run => run.tick >= 20000, LIMIT);
const legacy = JSON.parse(colony.exportSave());
assert.equal(legacy.schemaVersion, 27);
assert.deepEqual(Object.keys(legacy.research), ["known", "pick", "project", "used"]);
legacy.schemaVersion = 16;
delete legacy.research.project;
delete legacy.research.used;
assert.equal(Colony.fromSave(JSON.stringify(legacy)).exportSave(), colony.exportSave(), "a schema 16 save upgrades");

// The lab stands and the project starts: paper is asked for, and a second pick is refused while it runs.
assert.ok(runUntil(colony, run => run.research.project, LIMIT), "the project starts once the lab stands");
const project = () => colony.research.project;
assert.equal(project().stage, "samples");
assert.equal(colony.labAsks().Paper, LAB_PAPER);
assert.match(colony.pickResearch("coppicing").reason, /busy with Drainage/);
const startedAt = colony.tick;

// Take a sample's deposits away: Samples pause with the item named and Locate on its nearest deposit.
const item = Object.keys(colony.projectRow().samples).find(name => !colony.freeStock(name));
assert.ok(item, "a sample with no stock in hand");
const tiles = colony.nodes.filter(node => node.item === item).map(node => node.tile);
for (const tile of tiles) colony.setTileClosed(...tile, true);
assert.ok(runUntil(colony, () => project().paused === item, colony.tick + 600), `samples pause for ${item}`);
const card = colony.projectCard();
assert.equal(card.item, item);
assert.match(card.text, new RegExp(`Drainage samples are paused. No ${item.toLowerCase()} the crew can reach`));
assert.ok(tiles.some(tile => tile[0] === card.tile[0] && tile[1] === card.tile[1]), "Locate points at a deposit");
assert.match(colony.industryView("lab").waiting, /samples paused/);
assert.ok(colony.messages.some(entry => /Drainage: samples paused/.test(entry.message)));
// The alert feed raises it once, with Locate on the deposit, and drops it when Samples resume.
const alerts = new AlertLog();
const paused = alerts.scan(colony).raised.filter(alert => alert.kind === "research");
assert.equal(paused.length, 1);
assert.deepEqual(paused[0].locate, { tile: card.tile });
assert.equal(alerts.scan(colony).raised.length, 0, "raised once");
roundTrip(colony, "round trip while paused");
for (const tile of tiles) colony.setTileClosed(...tile, false);
assert.ok(runUntil(colony, () => project().paused === null, colony.tick + 600), "samples resume");
assert.ok(alerts.scan(colony).cleared.includes(paused[0].key), "the paused alert clears");
assert.ok(colony.messages.some(entry => entry.message === `Drainage: samples resume. ${item} is in reach again.`));

// Run to the end, noting who works each stage and a save in the bench test.
const haulers = new Set();
let benchSave = null;
let review = null;
let stage = project().stage;
const stages = [stage];
while (colony.tick < LIMIT && colony.research.project) {
  colony.step();
  for (const worker of colony.workers) if (worker.job?.purpose === "industry-sample" && worker.job.item !== "Paper") haulers.add(worker.name);
  const now = colony.research.project?.stage ?? "learned";
  if (now !== stage) stages.push(stage = now);
  if (!benchSave && now === "bench" && colony.research.project.bench > 0) benchSave = colony.exportSave();
  if (!review && now === "review") review = structuredClone(colony.research.project);
  if (colony.tick % 10000 === 0) roundTrip(colony, `round trip at ${colony.tick}`);
  if (colony.tick % 600 === 0) alerts.scan(colony);
}
const done = alerts.scan(colony).raised.filter(alert => alert.kind === "research");
assert.equal(done.length, 1);
assert.match(done[0].text, /^Research done: Drainage\./);
assert.deepEqual(done[0].locate, { site: "lab" });
assert.deepEqual(stages, ["samples", "bench", "write-up", "review", "learned"]);
assert.ok(colony.knows("drainage"), "Drainage is learned");
assert.equal(colony.research.pick, null);
assert.deepEqual(colony.research.used, { Clay: 4, Sand: 4, Reeds: 4, Paper: LAB_PAPER });
const learned = colony.events.find(event => event.type === "tech-learned");
assert.equal(learned?.tech, "drainage");
assert.equal(learned.worker, null);
assert.match(colony.messages[0].message, /^Research done: Drainage\./);
assert.match(colony.industryView("lab").waiting, /Waiting for a research project/);
assert.equal(colony.labAsks().Paper, 0);
roundTrip(colony, "round trip once learned");
console.log(`projects: started at ${startedAt}, learned at ${learned.tick}; haulers ${[...haulers]}, testers ${review.testers}, writers ${review.writers}`);

// The bench test and the write-up are done by different workers, and haulers brought the samples.
const { testers, writers } = review;
assert.ok(testers.length >= 1 && testers.length <= 2, `testers ${testers}`);
assert.ok(writers.length >= 1 && writers.every(name => !testers.includes(name)), `writers ${writers} are not testers ${testers}`);
assert.ok(haulers.size >= 1);
assert.ok(new Set([...haulers, ...testers, ...writers]).size >= 3, "at least three workers take part");

// A save taken in the bench test replays the same.
assert.ok(benchSave, "a save during the bench test");
const replay = Colony.fromSave(benchSave);
const reference = Colony.fromSave(benchSave);
for (let index = 0; index < 3000; index++) { replay.step(); reference.step(); }
assert.equal(replay.exportSave(), reference.exportSave());

// Forged projects are refused.
const mid = Colony.fromSave(benchSave);

// A worker walled off on the way to the lab gives up the bench, so a reachable worker can take it.
const walled = Colony.fromSave(benchSave);
const lab = walled.industry.lab.entrance;
const far = other => !other.nextTile && Math.abs(other.tile[0] - lab[0]) + Math.abs(other.tile[1] - lab[1]) >= 4;
// Two testers can be at the bench at once (I1 ticket 1): step on until some worker stands still away from the lab.
for (let index = 0; index < 600 && !walled.workers.some(far); index++) walled.step();
for (const other of walled.workers) if (other.job?.stage === "lab") other.job = null;
const close = tile => { try { walled.setTileClosed(...tile, true); } catch { /* occupied or impassable already */ } };
const away = walled.workers.find(other => {
  if (!far(other)) return false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) close([other.tile[0] + dx, other.tile[1] + dy]);
  return walled.route(other.tile, lab) === null;
});
assert.ok(away && walled.takeLabShift(away, "bench-test"), "a walled-off worker takes a bench shift");
walled.step();
assert.notEqual(away.job?.stage, "lab", "the walled-off worker releases the bench");
const refused = (change, label, reason = /Invalid Frontier save/) => assert.throws(forge(mid, change), reason, label);
refused(save => { save.research.project.held.Clay -= 1; }, "a sample lost", /research project|accounting/);
refused(save => { save.research.project.stage = "review"; }, "a review with no write-up", /research project/);
refused(save => { save.research.project.tech = "coppicing"; }, "a project that is not the pick", /research project/);
refused(save => { save.research.project.bench = 1e9; }, "bench work past its stage", /research project/);
refused(save => { save.research.used = { Clay: -1 }; }, "negative samples used", /research project/);
refused(save => { delete save.research.used; }, "a research block without used");
refused(save => { save.events.push({ ...save.events.at(-1), id: save.sequence, type: "tech-learned", worker: "Kite" }); save.sequence++; },
  "a tech learned by a worker", /event history/);
console.log("research-projects ok");
