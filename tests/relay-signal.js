"use strict";

// M6.5 Relay ticket 6 `relay-signal` (frontier/relay-signal.js).
// - Stage 4 waits for stage 3 (the transmitter) and a camp of 8 or more people.
// - Then the relay draws its watts from the grid (lit) and keepers walk out for shifts at the transmitter (kept); every
//   tick lit and kept holds, and 3 days held finish stage 4. A dark or unkept relay pauses and keeps what it held.
// - Every step round-trips through saves; forged holds and shifts are refused; a schema 30 relay save loads with nothing
//   held and no keeper yet. Stages 1 to 3 run as in relay-parts (techs taught, the treasury topped up once).
// - Ticket 8 `relay-ending` (frontier/relay-ending.js): the finish screen is due until Keep playing; the answered relay
//   keeps drawing, one keeper shift a day keeps it, and answering it calls the caravan sooner and its contracts pay a
//   quarter more; the finish screen draws its numbers and the charts.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RELAY_STAGES, RELAY_SIGNAL, RELAY_ENDING } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, process: true, relay: true, crewPicks: false };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
const teach = (...techs) => {
  const ids = colony.researchTechs().map(row => row.id);
  const state = colony.researchState();
  state.known = ids.filter(id => state.known.includes(id) || techs.includes(id));
};
const started = Date.now();
const stamp = label => console.log(`  ${label}: day ${(colony.tick / day).toFixed(1)}, ${colony.peopleCount()} people (${Math.round((Date.now() - started) / 1000)} s)`);

assert.equal(RELAY_SIGNAL, RELAY_STAGES[3]);
assert.deepEqual([RELAY_SIGNAL.people, RELAY_SIGNAL.watts, RELAY_SIGNAL.hold], [8, 30, 3]);

// Stages 1 to 3, taught early.
teach("radio-repair");
assert.ok(runUntil(colony, run => run.industry.kitchen?.status === "commissioned" && run.workshopElectrified(), 20 * day));
teach("drainage", "water-works", "leaching", "coppicing", "wood-distilling", "tar-works");
assert.ok(runUntil(colony, run => run.relayHeard(), 30 * day));
teach("field-survey", "relay-survey", "storage-cells", "line-work", "signal-work");
colony.market.treasury += 60;
colony.market.earned += 60;
assert.ok(runUntil(colony, run => run.relayStage() >= 3, colony.tick + 80 * day), "the transmitter is built");
stamp("stage 3");
assert.match(colony.industryView("relay").waiting, /Signal: /);

// A relay save from before this ticket (schema 30: no hold, no keeper) loads with nothing held.
{
  const legacy = JSON.parse(colony.exportSave());
  assert.equal(legacy.schemaVersion, 32);
  legacy.schemaVersion = 30;
  assert.equal(legacy.industry.transmitter.batches, 0);
  delete legacy.relay.held;
  delete legacy.relay.kept;
  delete legacy.relay.filled;
  delete legacy.relay.ended;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.equal(loaded.relayState().held, 0);
  assert.equal(loaded.relayState().kept, null);
  roundTrip(loaded, "a schema 30 relay save loads");
}

// A small camp keeps nothing: no draw, no keeper.
if (colony.peopleCount() < RELAY_SIGNAL.people) {
  assert.equal(colony.relaySignalOn(), false, "keepers need 8 people");
  assert.equal(colony.relayDrawW(), 0);
  assert.equal(colony.keeperBatchTarget(), 0);
  assert.match(colony.relaySignalStatus(), /camp of 8 people/);
  assert.ok(runUntil(colony, run => run.peopleCount() >= RELAY_SIGNAL.people, colony.tick + 40 * day), "the camp grows to 8");
  assert.equal(colony.relayState().held, 0, "nothing held while the camp was small");
  stamp("8 people");
}

// The relay draws its watts and the first keeper walks out.
assert.ok(colony.relaySignalOn(), "stage 4 is under way");
assert.ok(runUntil(colony, run => run.relayLit(), colony.tick + day), "the relay is lit");
assert.equal(colony.power.reading.relayW, RELAY_SIGNAL.watts);
assert.equal(colony.power.reading.loadsW.relay, RELAY_SIGNAL.watts);
assert.ok(runUntil(colony, run => run.relayKeeper() !== null, colony.tick + 2 * day), "a keeper takes a shift");
stamp("first keeper");
roundTrip(colony, "a keeper on shift round-trips");
assert.ok(runUntil(colony, run => run.relayState().kept !== null, colony.tick + day), "the first shift ends");
assert.equal(colony.industry.transmitter.batches, 1);
assert.ok(colony.relayKept() && colony.relayState().held > 0, "lit and kept, the relay holds");
roundTrip(colony, "a kept relay round-trips");
assert.throws(forge(colony, save => { save.relay.kept = null; }), /relay signal/, "a finished shift kept the relay");
assert.throws(forge(colony, save => { save.relay.held = save.tick; }), /relay signal/, "the hold fits the time since stage 3");
assert.throws(forge(colony, save => { save.relay.done.push(save.tick); }), /relay signal/, "stage 4 needs the full hold");

// Dark, the relay pauses and keeps what it held.
{
  const dark = Colony.fromSave(colony.exportSave());
  dark.relayDrawW = () => 0;
  const held = dark.relayState().held;
  runTo(dark, dark.tick + 600);
  assert.equal(dark.relayLit(), false);
  assert.equal(dark.relayState().held, held, "a dark relay pauses");
}

// Keepers come back each quarter day until the relay has held 3 days.
let unkept = 0;
let checked = 0;
while (colony.relayStage() < 4 && checked++ < 20) {
  runUntil(colony, run => {
    if (run.relaySignalOn() && !run.relayKept()) unkept++;
    return run.relayStage() >= 4;
  }, colony.tick + day / 2);
  if (checked % 3 === 0) roundTrip(colony, `the hold round-trips (day ${(colony.tick / day).toFixed(1)}, ${colony.relayHeldDays().toFixed(2)} days held)`);
}
stamp("stage 4");
console.log(`  shifts ${colony.industry.transmitter.batches}, unkept ${(unkept / day).toFixed(2)} days`);
assert.equal(colony.relayStage(), 4, "the relay holds its signal for 3 days");
assert.equal(colony.relayState().held, colony.relayHoldTicks());
assert.ok(colony.industry.transmitter.batches >= 8, "keepers came back each quarter day");
assert.ok(colony.events.some(event => event.type === "relay-signal"));
assert.match(colony.industryView("relay").waiting, /^Answered: /);
assert.equal(colony.relayDrawW(), RELAY_SIGNAL.watts, "the answered relay still draws its watts");
roundTrip(colony, "stage 4 round-trips");
assert.throws(forge(colony, save => { save.relay.done.pop(); }), /relay signal/, "a full hold finished the stage");
assert.ok(runUntil(colony, run => run.milestoneState()["relay-signal"] !== undefined, colony.tick + 601), "the milestone is recorded");

// Ticket 8: the finish screen waits for Keep playing, once.
assert.ok(colony.relayFinishDue(), "the finish screen is due");
const finish = colony.relayFinish();
assert.equal(finish.tick, colony.relayState().done[3]);
assert.equal(finish.people, colony.peopleCount());
assert.equal(finish.techs, colony.research.known.length);
assert.ok(finish.contracts >= colony.market.contracts.log.filter(entry => entry.status === "filled").length, "every filled contract counted");
assert.ok(finish.chronicle.days.length > 0, "the charts have days");
assert.throws(forge(colony, save => { save.relay.ended = save.relay.done[3] - 1; }), /relay ending/, "the ending follows stage 4");
assert.throws(forge(colony, save => { save.relay.filled = save.market.contracts.nextId; }), /relay ending/, "no more filled than offered");
{
  const legacy = JSON.parse(colony.exportSave());
  legacy.schemaVersion = 31;
  delete legacy.relay.filled;
  delete legacy.relay.ended;
  const loaded = Colony.fromSave(JSON.stringify(legacy));
  assert.ok(loaded.relayFinishDue(), "a schema 31 save that held stage 4 shows the finish screen");
  assert.equal(loaded.relayState().filled, legacy.market.contracts.log.filter(entry => entry.status === "filled").length);
}

// The finish screen on a stand-in document: the day, three numbers, the perks and a chart per number.
{
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /<dialog id="relay-ending"/);
  assert.match(html, /<script src="relay-ending-pane.js"><\/script>/);
  assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /refreshRelayEnding\(document, colony/);
  const element = tag => ({
    tag, attributes: {}, children: [], dataset: {}, hidden: false, textContent: "", className: "", open: false,
    setAttribute(name, value) { this.attributes[name] = String(value); },
    append(...list) { this.children.push(...list); },
    replaceChildren(...list) { this.children = list; },
    showModal() { this.open = true; }, close() { this.open = false; },
  });
  const nodes = {};
  const page = { getElementById: id => (nodes[id] ??= element("div")), createElement: element, createElementNS: (ns, tag) => element(tag) };
  const pane = new Function("RELAY_ENDING", `${fs.readFileSync(path.join(root, "charts-pane.js"), "utf8")}
${fs.readFileSync(path.join(root, "relay-ending-pane.js"), "utf8")}; return { refreshRelayEnding };`)(RELAY_ENDING);
  const shown = Colony.fromSave(colony.exportSave());
  pane.refreshRelayEnding(page, shown, tick => Math.floor(tick / day) + 1);
  assert.equal(nodes["relay-ending"].open, true, "the finish screen opens");
  assert.equal(nodes["relay-ending-day"].textContent, `Day ${Math.floor(finish.tick / day) + 1}`);
  assert.deepEqual(nodes["relay-ending-stats"].children.map(row => row.children.map(cell => cell.textContent)),
    [["People", String(finish.people)], ["Techs", String(finish.techs)], ["Contracts", String(finish.contracts)]]);
  assert.deepEqual(nodes["relay-ending-perks"].children.map(item => item.textContent), ["Caravan 2 days sooner", "Contracts +25%", "1 keeper a day"]);
  assert.equal(nodes["relay-ending-charts"].children.length, 7, "six charts and a table");
  nodes["relay-ending-keep"].onclick();
  assert.equal(nodes["relay-ending"].open, false, "Keep playing closes it");
  assert.equal(shown.relayFinishDue(), false);
  pane.refreshRelayEnding(page, shown, tick => tick);
  assert.equal(nodes["relay-ending"].open, false, "and it stays closed");
}

// Keep playing, then endless play: one keeper shift a day keeps the answered relay lit.
assert.equal(colony.keepPlaying(), true);
assert.equal(colony.keepPlaying(), false, "the ending shows once");
assert.equal(colony.relayState().ended, colony.tick);
roundTrip(colony, "the ended relay round-trips");
const shifts = colony.industry.transmitter.batches;
let answering = 0;
let bonus = null;
let sooner = null;
const endless = colony.tick;
runTo(colony, colony.tick + 4 * day, run => {
  if (run.relayAnswering()) answering++;
  bonus ??= run.market.contracts.current?.bonus ? { ...run.market.contracts.current } : null;
  if (sooner === null && run.events.some(event => event.type === "caravan-left" && event.tick === run.tick)) sooner = (run.market.caravan.nextTick - run.tick) / day;
});
const kept = colony.industry.transmitter.batches - shifts;
console.log(`  endless: ${kept} shifts in 4 days, answering ${(answering / day).toFixed(2)} days, caravan back in ${sooner} days, bonus contract ${bonus?.reward ?? "none"}`);
assert.ok(kept >= 3 && kept <= 5, "about one keeper shift a day");
assert.ok(answering > 3 * day, "the answered relay stays lit and kept");
assert.equal(colony.relayStage(), 4);
assert.equal(colony.relayState().held, colony.relayHoldTicks(), "the hold stays full");
assert.ok(sooner !== null && Math.abs(sooner - (3 - RELAY_ENDING.sooner)) < 0.01, "the lit relay calls the caravan 2 days sooner");
assert.ok(bonus, "a contract was offered while the relay answered");
assert.equal(bonus.reward, bonus.quantity * Math.ceil(bonus.unit * 15 / 8), "a quarter more than the usual 3/2, whole credits a unit");
assert.ok(bonus.offeredTick >= endless);
roundTrip(colony, "endless play round-trips");
// A bonus contract, accepted, is handed over at whole credits a unit and counted once filled.
if (colony.market.contracts.current?.bonus && colony.market.contracts.current.status === "offered") {
  const id = colony.market.contracts.current.id;
  const filledBefore = colony.relayState().filled;
  assert.ok(colony.acceptContract(), "the bonus contract is accepted");
  assert.ok(runUntil(colony, run => run.market.contracts.current?.id !== id, colony.tick + 3 * day), "the bonus contract closes");
  const closed = colony.market.contracts.log.find(entry => entry.id === id);
  console.log(`  bonus contract ${closed.status}: ${closed.outcome}`);
  if (closed.status === "filled") assert.equal(colony.relayState().filled, filledBefore + 1, "a filled contract is counted");
  roundTrip(colony, "after the bonus contract");
}
const offered = JSON.parse(colony.exportSave()).market.contracts;
const withBonus = [offered.current, ...offered.log].find(entry => entry?.bonus);
if (withBonus) {
  assert.throws(forge(colony, save => {
    const entry = [save.market.contracts.current, ...save.market.contracts.log].find(row => row?.id === withBonus.id);
    delete entry.bonus;
  }), /contracts/, "a bonus contract's reward needs its mark");
}

console.log(`relay-signal ok: stage 4 day ${(colony.relayState().done[3] / day).toFixed(1)}`);
