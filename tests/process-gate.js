"use strict";

// I1 Process ticket 11, the gate, part 1 (part 2, the chains taught on day 10: process-gate-chains.js). v8 seed 197
// (Standard, the New Colony default), v8 4242 (Standard) and v7 197, New Colony flags with process on, 40 sim days,
// nobody at the controls. The tier 4 techs keep their pace (chef, 2026-12-05: progression stays grindy).
// On each map: the crew learns Water works and builds its shore pump (v7 197 marks it); nobody leaves and the camp is no smaller than with
// process off. v7 197 idle on days 21 to 30 is at most 54% (it was 53.9% with research and nothing left to learn). The
// day 40 save round-trips. New Colony (world.js) plays with process on.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip } = require("./helpers");

const DAYS = 40;
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true };
// People on day 40 with process off, measured 2026-12-05.
const PEOPLE_OFF = { "v8 197": 12, "v8 4242": 12, "v7 197": 12 };
const IDLE_CAP = 0.54;

const world = fs.readFileSync(path.join(__dirname, "..", "world.js"), "utf8");
assert.match(world, /const MORE_TO_BUILD = \{[^}]*process: true[^}]*\}/, "New Colony plays with process on");

for (const [version, seed] of [[8, 197], [8, 4242], [7, 197]]) {
  const label = `v${version} ${seed}`;
  const colony = new Colony(frontierConfig({ version, seed, preset: version === 8 ? "standard" : null, flags }));
  const day = dayTicks(colony);
  const seen = new Set();
  const events = {};
  let idle = 0;
  let samples = 0;
  let learned = null;
  let pumped = null;
  runTo(colony, DAYS * day, run => {
    for (const event of run.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      events[event.type] = (events[event.type] ?? 0) + 1;
    }
    if (run.tick % 60 === 0) {
      if (learned === null && run.researchState().known.includes("water-works")) learned = run.tick / day;
      if (pumped === null && run.pumpLive()) pumped = run.tick / day;
    }
    if (run.tick >= 20 * day && run.tick < 30 * day && run.tick % 10 === 0) {
      for (const worker of run.workers) { samples++; if (!worker.job) idle++; }
    }
  });

  // v7 197 has spent its one stone patch by about day 20, so its pump is marked and waits on stone (STATUS).
  assert.ok(learned !== null && (pumped !== null || label === "v7 197" && colony.industry.pump?.status === "supplying"),
    `${label}: Water works learned (day ${learned?.toFixed(1)}) and the pump stands (day ${pumped?.toFixed(1)})`);
  assert.equal(events["settler-left"] ?? 0, 0, `${label}: nobody leaves`);
  assert.ok(colony.peopleCount() >= PEOPLE_OFF[label], `${label}: ${colony.peopleCount()} people vs ${PEOPLE_OFF[label]} with process off`);
  const share = idle / samples;
  if (label === "v7 197") assert.ok(share <= IDLE_CAP, `${label}: idle days 21-30 ${(share * 100).toFixed(1)}% vs ${IDLE_CAP * 100}%`);
  roundTrip(colony, `${label}: day ${DAYS} round-trips`);
  console.log(`process-gate ${label}: Water works day ${learned.toFixed(1)}, pump ${pumped === null ? "waits on stone" : `day ${pumped.toFixed(1)}`}; known ${colony.researchState().known.length} techs; `
    + `people ${colony.peopleCount()}; idle 21-30 ${(share * 100).toFixed(1)}%`);
}
console.log("process-gate passed");
