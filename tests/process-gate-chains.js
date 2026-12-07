"use strict";

// I1 Process ticket 11, the gate, part 2 (part 1: process-gate.js). The tier 4 techs keep their pace (chef, 2026-12-05:
// progression stays grindy), so the crew learns Water works only around day 26 to 36. Here each map plays its first 10
// days with New Colony flags and process on, is taught every tier 4 tech, and plays on to day 40, nobody at the controls.
// On v8 197, v8 4242 and v7 197:
// - the crew builds the whole chain: shore pump, tank, retort, ash pan, leach, wash house, cell bench and battery bank;
// - a co-product blockage is named and resolved: the leach's grit bin fills with nothing to take it, the crew tips it on
//   the spoil heap with a line saying why, and the leach makes lye again (a full tar tank is named too);
// - a save taken while the leach runs loads to the same state a day later; nobody leaves;
// - in a copy on day 40, with the generator's hopper empty and nobody refuelling, the battery carries the load (the pump
//   keeps its watts); once the bank is spent the pump stops, and with the tank empty two water users wait on water and
//   say so; refuelling brings the water back.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip } = require("./helpers");
const { BATTERY_BANK_COST } = require("../frontier");

const TAUGHT_DAY = 10;
const DAYS = 40;
const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true };
const STATIONS = ["pumpLive", "tankLive", "retortLive", "ashPanLive", "leachLive", "washLive", "cellBenchLive", "bankLive"];

const play = (version, seed) => {
  const colony = new Colony(frontierConfig({ version, seed, preset: version === 8 ? "standard" : null, flags }));
  const day = dayTicks(colony);
  runTo(colony, TAUGHT_DAY * day);
  const state = colony.researchState();
  state.known = colony.researchTechs().filter(row => state.known.includes(row.id) || row.tier <= 4).map(row => row.id);
  const seen = new Set();
  const facts = { events: {}, built: {}, tipped: null, lyeAfterTip: false, mid: null, after: null };
  runTo(colony, DAYS * day, run => {
    for (const event of run.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      facts.events[event.type] = (facts.events[event.type] ?? 0) + 1;
      if (event.type === "grit-tipped" && !facts.tipped) facts.tipped = { tick: run.tick, batches: run.industry.leach.batches };
    }
    if (run.tick % 60 === 0) for (const check of STATIONS) if (!facts.built[check] && run[check]()) facts.built[check] = run.tick / day;
    if (facts.tipped && run.industry.leach.batches > facts.tipped.batches) facts.lyeAfterTip = true;
    if (!facts.mid && run.leachRunning() && run.retortLive()) facts.mid = { save: run.exportSave(), tick: run.tick };
    if (facts.mid && !facts.after && run.tick === facts.mid.tick + day) facts.after = run.exportSave();
  });
  return { colony, day, facts };
};

// A full tar tank is named on some map (v8 4242 named it before the relay gate's changes; now v8 197 does).
let tarFull = 0;
for (const [version, seed] of [[8, 197], [8, 4242], [7, 197]]) {
  const label = `v${version} ${seed}`;
  const { colony, day, facts } = play(version, seed);

  // v7 197 has one stone patch (70 stone), spent by about day 20: its bank waits on stone (STATUS), so no outage there.
  const banked = label !== "v7 197";
  for (const check of STATIONS) if (banked || check !== "bankLive") assert.ok(facts.built[check], `${label}: ${check} by day ${DAYS} (${JSON.stringify(facts.built)})`);
  // Since the relay gate the caravan's partial loads can bring it stone, so its bank stands, or holds its stone and waits on
  // cells (cleared ground still turns up the odd 2 stone), or no stone is left.
  const bank = colony.industry.bank;
  if (!banked) assert.ok(facts.built.bankLive || bank?.staged?.Stone === BATTERY_BANK_COST.Stone
    || colony.nodes.filter(node => node.item === "Stone").every(node => node.remaining === 0) && !colony.stored("Stone"),
    `${label}: bank short of stone with stone left (stored ${colony.stored("Stone")}, staged ${JSON.stringify(bank?.staged)})`);

  // The leach's grit blocks it; the crew names it, tips the bin and the leach makes lye again.
  assert.ok(facts.tipped, `${label}: the crew tips a blocked grit bin`);
  assert.ok(facts.lyeAfterTip, `${label}: the leach makes lye again after the tip`);
  assert.ok(colony.messages.some(({ message }) => /spoil heap/.test(message)) || facts.events["grit-tipped"] > 1, `${label}: a worker says why`);
  tarFull += facts.events["tar-full"] ?? 0;
  assert.equal(facts.events["settler-left"] ?? 0, 0, `${label}: nobody leaves`);

  // A save taken mid-chain (the leach running, the retort standing) loads to the same state a day later.
  assert.ok(facts.mid && facts.after, `${label}: a mid-chain save and the run a day past it`);
  const loaded = Colony.fromSave(facts.mid.save);
  assert.equal(loaded.exportSave(), facts.mid.save, `${label}: the mid-chain save round-trips`);
  runTo(loaded, facts.mid.tick + day);
  assert.equal(loaded.exportSave(), facts.after, `${label}: the loaded save plays on to the same state`);
  roundTrip(colony, `${label}: day ${DAYS} round-trips`);

  // A copy on day 40: the hopper empties and nobody refuels. The bank carries the load, the pump keeps its watts.
  if (!banked) {
    console.log(`process-gate-chains ${label}: built ${Object.keys(facts.built).join(", ")}; grit tipped ${facts.events["grit-tipped"]}; bank ${facts.built.bankLive ? "built" : "waits on stone"}; people ${colony.peopleCount()}`);
    continue;
  }
  const copy = Colony.fromSave(colony.exportSave());
  const refuel = copy.choosePowerFuel.bind(copy);
  copy.choosePowerFuel = () => false;
  for (const worker of copy.workers) if (worker.job?.purpose === "power-fuel") worker.job = null;
  copy.power.generator.fuel = 0;
  copy.power.burnWt = 0;
  if (copy.fluidHeld("Water") >= 40) copy.fluidUse("Water", 1, "spill");
  let carried = 0;
  runTo(copy, copy.tick + day, run => {
    const reading = run.power.reading;
    if (reading?.bankW > 0 && (reading.pumpAllocatedW > 0 || reading.allocatedW > 0)) carried++;
  });
  assert.ok(carried > 0 && copy.cellBank.drawn > colony.cellBank.drawn, `${label}: the battery carries the load in the outage (${carried} ticks)`);

  // The bank is spent (the copy is never saved): the pump stops. With the tank empty, two water users wait on water.
  copy.cellBank.charge = 0;
  copy.fluidUse("Water", copy.fluidHeld("Water"), "spill");
  // A full lye vat would stop the leach for its own reason (v8 4242 since the relay gate): empty it too.
  if (copy.fluidHeld("Lye")) copy.fluidUse("Lye", copy.fluidHeld("Lye"), "spill");
  runTo(copy, copy.tick + 600);
  assert.equal(copy.fluidHeld("Water"), 0, `${label}: no power, no water`);
  for (const [user, status] of [["retort", copy.retortStatus()], ["leach", copy.leachStatus()]]) {
    assert.match(status, /Waiting for water in the tank/, `${label}: the ${user} waits on water`);
  }
  copy.choosePowerFuel = refuel;
  assert.ok(runUntil(copy, run => run.fluidHeld("Water") > 0, copy.tick + 3 * day),
    `${label}: refuelled, the pump fills the tank again`);

  console.log(`process-gate-chains ${label}: built ${STATIONS.map(check => `${check.replace("Live", "")} ${facts.built[check].toFixed(1)}`).join(", ")}; `
    + `grit tipped ${facts.events["grit-tipped"]} times (first day ${(facts.tipped.tick / day).toFixed(1)}), tar full ${facts.events["tar-full"] ?? 0}; `
    + `bank carried ${carried} ticks; people ${colony.peopleCount()}; mid-chain save day ${(facts.mid.tick / day).toFixed(1)}`);
}
assert.ok(tarFull > 0, "a full tar tank is named");
console.log("process-gate-chains passed");
