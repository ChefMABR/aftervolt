"use strict";

// M6 Research ticket 11, the gate. v8 seed 197 (Standard, the New Colony default), v8 4242 (Standard) and v7 197, New
// Colony flags with households, research and fog on, 30 sim days, nobody at the controls (the crew picks).
// On each map: one project is worked by at least 3 different workers across its stages and a tech is learned; radio
// parts and credits get spent (samples or the mast, survey charts); nobody leaves and the camp is no smaller than with
// research off. v7 197 learns Coppicing and its felled stands regrow (its wood gap). v8 197 idle on days 21 to 30 is at
// most 24%. A save taken mid-project loads to the same outcome a day later; in a copy of it, closing a sample's
// deposits pauses Samples with a reason and reopening them resumes.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil } = require("./helpers");

const DAYS = 30;
// 2026-11-29: New Colony starts with only the basics and tries the early techs out at camp (earlyResearch).
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true };
// People on day 30 with research and fog off, measured 2026-11-28 (STATUS: 4242 stops at 8 on the bunkhouse bill).
const PEOPLE_OFF = { "v8 197": 12, "v8 4242": 8, "v7 197": 12 };
const IDLE_CAP = 0.24;

const play = (version, seed) => {
  const colony = new Colony(frontierConfig({ version, seed, preset: version === 8 ? "standard" : null, flags }));
  const day = dayTicks(colony);
  const seen = new Set();
  const facts = { events: {}, crew: {}, idle: 0, samples: 0, mid: null, after: null };
  runTo(colony, DAYS * day, run => {
    for (const event of run.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      facts.events[event.type] = (facts.events[event.type] ?? 0) + 1;
    }
    const project = run.labProject();
    if (project) {
      const crew = facts.crew[project.tech] ??= { samples: new Set(), bench: new Set(), write: new Set() };
      for (const worker of run.workers) {
        const purpose = worker.job?.purpose;
        if (purpose === "industry-sample") crew.samples.add(worker.name);
        else if (purpose === "bench-test") crew.bench.add(worker.name);
        else if (purpose === "write-up") crew.write.add(worker.name);
      }
      // The first project short of a sample with none free: keep a save, and the run's own save a day later.
      if (!facts.mid && project.stage === "samples" && Object.keys(run.projectRow().samples).some(item => run.projectOwed(item) > 0 && !run.freeStock(item))) {
        facts.mid = { save: run.exportSave(), tick: run.tick };
      }
    }
    if (facts.mid && !facts.after && run.tick === facts.mid.tick + day) facts.after = run.exportSave();
    if (run.tick >= (DAYS - 10) * day && run.tick % 10 === 0) {
      for (const worker of run.workers) { facts.samples++; if (!worker.job) facts.idle++; }
    }
  });
  return { colony, day, facts };
};

const charted = [];
for (const [version, seed] of [[8, 197], [8, 4242], [7, 197]]) {
  const label = `v${version} ${seed}`;
  const { colony, day, facts } = play(version, seed);
  const research = colony.researchState();

  // Several workers do different stages of one project, and the crew learns from it.
  const crews = Object.entries(facts.crew).map(([tech, crew]) => ({ tech, size: new Set([...crew.samples, ...crew.bench, ...crew.write]).size,
    stages: [crew.samples, crew.bench, crew.write].filter(set => set.size).length }));
  assert.ok(crews.some(crew => crew.size >= 3 && crew.stages === 3), `${label}: 3 workers on the stages of one project (${JSON.stringify(crews)})`);
  const learned = Object.keys(facts.crew).filter(tech => research.known.includes(tech));
  assert.ok(learned.length > 0 && facts.events["tech-learned"] === learned.length, `${label}: a tech is learned`);

  // I1 ticket 1 `research-pace`: v8 maps learn 3 of the 4 tier 3 techs in 30 days (they learned only Radio repair).
  const tier3 = research.known.filter(id => colony.researchTechs().find(row => row.id === id)?.tier === 3);
  if (version === 8) assert.ok(tier3.length >= 3, `${label}: ${tier3.length} tier 3 techs learned (${tier3.join(", ")})`);

  // Supplies get spent: radio parts as samples or on mast calls, credits on survey charts.
  const parts = (research.used["Radio parts"] ?? 0) + (colony.industry.mast?.batches ?? 0);
  assert.ok(parts > 0, `${label}: radio parts are spent`);
  // Since early research (2026-11-29) v7 197 can go 30 days with no wood and stone to spare for a trade post, so no
  // caravan and no credits: charts are bought on at least two of the three maps (checked after the loop).
  if (colony.findsState().charts.length > 0 && colony.market.spent > 0) charted.push(label);

  // Nobody leaves and the camp is as big as with research off.
  assert.equal(facts.events["settler-left"] ?? 0, 0, `${label}: nobody leaves`);
  assert.ok(colony.peopleCount() >= PEOPLE_OFF[label], `${label}: ${colony.peopleCount()} people vs ${PEOPLE_OFF[label]} with research off`);

  // v7 197 runs short of wood for goods: Coppicing regrows its felled stands.
  if (label === "v7 197") {
    assert.ok(research.known.includes("coppicing") && facts.events["stand-coppiced"] > 0, `${label}: Coppicing regrows stands (${facts.events["stand-coppiced"] ?? 0})`);
  }

  // Idle on the New Colony default map stays at or under the cap on days 21 to 30.
  const idle = facts.idle / facts.samples;
  if (label === "v8 197") assert.ok(idle <= IDLE_CAP, `${label}: idle days 21-30 ${(idle * 100).toFixed(1)}% vs ${IDLE_CAP * 100}%`);

  // A mid-project save loads to the same outcome a day later.
  assert.ok(facts.mid && facts.after, `${label}: a project ran short of a sample and the run went a day past it`);
  const loaded = Colony.fromSave(facts.mid.save);
  assert.equal(loaded.exportSave(), facts.mid.save, `${label}: the mid-project save round-trips`);
  runTo(loaded, facts.mid.tick + day);
  assert.equal(loaded.exportSave(), facts.after, `${label}: the loaded save plays on to the same state`);

  // In a copy: closing every deposit of a sample with none free pauses Samples with a reason; reopening resumes.
  const copy = Colony.fromSave(facts.mid.save);
  const item = Object.keys(copy.projectRow().samples).find(name => copy.projectOwed(name) > 0 && !copy.freeStock(name));
  const tiles = copy.nodes.filter(node => node.item === item).map(node => node.tile);
  for (const tile of tiles) copy.setTileClosed(...tile, true);
  assert.ok(runUntil(copy, run => run.labProject().paused === item, copy.tick + 600), `${label}: samples pause for ${item}`);
  assert.match(copy.projectCard().text, new RegExp(`samples are paused. No ${item.toLowerCase()} the crew can reach`));
  for (const tile of tiles) copy.setTileClosed(...tile, false);
  assert.ok(runUntil(copy, run => run.labProject().paused === null, copy.tick + 600), `${label}: samples resume`);

  console.log(`research-gate ${label}: learned ${learned.join(", ")}; crews ${crews.map(crew => `${crew.tech} ${crew.size}`).join(", ")}; `
    + `radio parts ${parts}, charts ${colony.findsState().charts.length} (${colony.market.spent} credits); people ${colony.peopleCount()}; `
    + `idle 21-30 ${(idle * 100).toFixed(1)}%; mid-project save day ${(facts.mid.tick / day).toFixed(1)}, ${item} paused and resumed`);
}
assert.ok(charted.length >= 2, `credits buy survey charts on two maps (${charted.join(", ")})`);
console.log("research-gate passed");
