"use strict";

// M6.5 Relay ticket 9 `scenarios` (docs/context/relay.md): the scenario list and its New Colony configurations; a
// scenario run's target, day limit and result (checked with the milestones), saved and reloaded the same; forged
// blocks refused; the result screen and the New Colony picker on a stand-in document.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip, forge } = require("./helpers");
const { SCENARIOS, scenarioConfiguration, mapgenPreset, mapCode } = require("../frontier");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true };
const base = frontierConfig({ version: 8, seed: 197, preset: "standard", flags });

// The list and the configurations each pick makes.
assert.deepEqual(SCENARIOS.map(row => [row.id, row.label, row.days]),
  [["relay", "Relay run", null], ["dry-valley", "Dry valley", 35], ["caravan-camp", "Caravan camp", 30]]);
assert.equal(scenarioConfiguration(base, ""), base, "free play is the New Colony as it was");
assert.equal(scenarioConfiguration(base, "nope"), base);
const relayRun = scenarioConfiguration(base, "relay");
assert.equal(mapCode(scenarioConfiguration(base, "caravan-camp").mapSettings), mapCode(mapgenPreset("rich", 197)), "Caravan camp is the rich start");
assert.equal(relayRun.relay, true, "the Relay run plays with the relay");
const dry = scenarioConfiguration({ ...base, seed: 4242, size: "compact" }, "dry-valley");
assert.equal(dry.generatorVersion, 8);
assert.equal(mapCode(dry.mapSettings), mapCode({ ...mapgenPreset("dry", 4242), size: "compact" }), "Dry valley is the dry world, same seed and size");
assert.equal(dry.size, "compact");
assert.deepEqual(dry.patchSettings, dry.mapSettings.patchSettings);
assert.equal(new Colony({ ...base, scenarioId: "nope" }).configuration.scenarioId, undefined, "an unknown pick is free play");

// Free play keeps no scenario block, and refuses one.
const free = new Colony(base);
assert.equal(free.scenario(), null);
assert.equal(JSON.parse(free.exportSave()).scenarioRun, undefined);
assert.equal(free.closeScenario(), false);
assert.throws(forge(free, save => { save.scenarioRun = { filled: 0, result: null, closed: null }; }), /scenario/);

// Caravan camp: two days of play round-trip and record nothing yet.
const camp = new Colony(scenarioConfiguration(base, "caravan-camp"));
const day = dayTicks(camp);
assert.equal(camp.scenario().id, "caravan-camp");
runTo(camp, 2 * day + 7);
assert.deepEqual(camp.scenarioState(), { filled: 0, result: null, closed: null });
const copy = roundTrip(camp, "a scenario run round-trips");
assert.equal(copy.configuration.scenarioId, "caravan-camp", "the save keeps the pick");
assert.equal(camp.scenarioResultDue(), false);

// Filled contracts count toward the target; checked only on a milestone tick. (Stand-in: four contracts offered.)
camp.market.contracts ??= { nextId: 1, current: null, log: [] };
camp.market.contracts.nextId = 5;
camp.scenarioContractFilled();
assert.equal(camp.scenarioState().filled, 1);
const check = colony => { colony.tick += 600 - (colony.tick % 600); colony.advanceScenario(); };
camp.scenarioState().filled = 3;
camp.advanceScenario();
assert.equal(camp.scenarioState().result, null, "between checks nothing is recorded");
check(camp);
assert.deepEqual(camp.scenarioState().result, { passed: true, tick: camp.tick }, "3 contracts pass");
assert.equal(camp.scenarioResult().progress, "3 of 3");
const passedTick = camp.tick;
camp.scenarioState().filled = 2;
check(camp);
assert.equal(camp.scenarioState().result.tick, passedTick, "a result stays as it was");
camp.scenarioState().filled = 3;

// Saved checks: a forged block is refused.
assert.throws(forge(camp, save => { save.scenarioRun.result.tick = save.tick + 1; }), /scenario/, "no result from the future");
assert.throws(forge(camp, save => { save.scenarioRun.result.passed = "yes"; }), /scenario/);
assert.throws(forge(camp, save => { save.scenarioRun.filled = 1.5; }), /scenario/);
assert.throws(forge(camp, save => { save.scenarioRun.filled = save.market.contracts.nextId; }), /scenario/, "no more filled than offered");
assert.throws(forge(camp, save => { save.scenarioRun.closed = save.scenarioRun.result.tick - 1; }), /scenario/, "closed after the result");
assert.throws(forge(camp, save => { save.scenarioRun.result = null; save.scenarioRun.closed = 600; }), /scenario/, "nothing to close");
assert.throws(forge(camp, save => { delete save.scenarioRun; }), /scenario/, "a scenario run carries its block");

// The result screen on a stand-in document: the day, the target, three numbers and the charts; Keep playing once.
{
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /<dialog id="scenario-result"/);
  assert.match(html, /<select id="colony-scenario">/);
  assert.match(html, /<script src="scenario-pane.js"><\/script>/);
  const world = fs.readFileSync(path.join(root, "world.js"), "utf8");
  assert.match(world, /refreshScenarioResult\(document, colony/);
  assert.match(world, /scenarioConfiguration\(draftConfiguration\(\), byId\("colony-scenario"\)\.value\)/);
  const element = tag => ({
    tag, attributes: {}, children: [], dataset: {}, hidden: false, textContent: "", className: "", open: false, value: "",
    classList: { names: new Set(), toggle(name, on) { if (on) this.names.add(name); else this.names.delete(name); } },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    append(...list) { this.children.push(...list); },
    replaceChildren(...list) { this.children = list; },
    showModal() { this.open = true; }, close() { this.open = false; }, click() { this.clicked = true; },
  });
  const nodes = {};
  const preset = element("button");
  const page = { getElementById: id => (nodes[id] ??= element("div")), createElement: element, createElementNS: (ns, tag) => element(tag),
    querySelector: selector => (selector === '#setup-presets [data-preset="dry"]' ? preset : null),
    querySelectorAll: () => [preset, nodes["setup-code"], nodes["setup-code-copy"], nodes["setup-patch-size"]] };
  for (const id of ["setup-code", "setup-code-copy", "setup-patch-size"]) Object.assign(page.getElementById(id), { id });
  const pane = new Function("SCENARIOS", `${fs.readFileSync(path.join(root, "charts-pane.js"), "utf8")}
${fs.readFileSync(path.join(root, "relay-ending-pane.js"), "utf8")}
${fs.readFileSync(path.join(root, "scenario-pane.js"), "utf8")}; return { refreshScenarioResult, wireScenarioPicker, finishScreenHolds };`)(SCENARIOS);

  const shown = Colony.fromSave(camp.exportSave());
  pane.refreshScenarioResult(page, shown, tick => Math.floor(tick / day) + 1);
  assert.equal(nodes["scenario-result"].open, true, "the result screen opens");
  assert.equal(pane.finishScreenHolds(page), true, "and holds the map playing alone");
  assert.equal(nodes["scenario-result-day"].textContent, `Day ${Math.floor(passedTick / day) + 1}`);
  assert.equal(nodes["scenario-result-title"].textContent, "Caravan camp passed");
  assert.equal(nodes["scenario-result-target"].textContent, "3 contracts filled by day 30");
  assert.deepEqual(nodes["scenario-result-stats"].children.map(row => row.children.map(cell => cell.textContent)),
    [["Result", "Passed"], ["People", String(shown.peopleCount())], ["Contracts", "3 of 3"]]);
  assert.equal(nodes["scenario-result-charts"].children.length, 7, "six charts and a table");
  nodes["scenario-result-keep"].onclick();
  assert.equal(nodes["scenario-result"].open, false, "Keep playing closes it");
  assert.equal(shown.scenarioResultDue(), false);
  assert.equal(shown.scenarioState().closed, shown.tick);
  pane.refreshScenarioResult(page, shown, tick => tick);
  assert.equal(nodes["scenario-result"].open, false, "and it stays closed");
  assert.equal(shown.closeScenario(), false, "the result shows once");
  roundTrip(shown, "a closed result round-trips");

  // Dry valley out of time: day 35 over, no water. The end of day 35 is checked on its own tick, between milestone checks.
  const end = 35 * day;
  assert.notEqual(end % 600, 0, "the deadline falls between checks");
  const valley = new Colony(scenarioConfiguration(base, "dry-valley"));
  valley.tick = end - (end % 600);
  valley.advanceScenario();
  assert.equal(valley.scenarioState().result, null, "day 35 still counts");
  valley.tick = end;
  valley.advanceScenario();
  assert.deepEqual(valley.scenarioState().result, { passed: false, tick: end }, "out of time the tick day 35 ends");
  roundTrip(valley, "a result off a check tick round-trips");
  valley.fluids.made.Water = 1;
  check(valley);
  assert.equal(valley.scenarioState().result.passed, false, "water after the deadline does not pass");
  assert.equal(valley.scenarioResult().progress, null);
  pane.refreshScenarioResult(page, valley, tick => Math.floor(tick / day) + 1);
  assert.equal(nodes["scenario-result-title"].textContent, "Out of time");
  assert.equal(nodes["scenario-result"].classList.names.has("scenario-missed"), true);
  assert.deepEqual(nodes["scenario-result-stats"].children[2].children.map(cell => cell.textContent), ["Limit", "Day 35"]);

  // Water flowing in time passes Dry valley.
  const wet = new Colony(scenarioConfiguration(base, "dry-valley"));
  wet.tick = end;
  wet.fluids.made.Water = 1;
  wet.advanceScenario();
  assert.deepEqual(wet.scenarioState().result, { passed: true, tick: end }, "water on the last tick passes");
  // A longer Day length that leaves the end behind the clock: out of time, even with water.
  const late = new Colony(scenarioConfiguration(base, "dry-valley"));
  late.tick = end + 600 - (end % 600);
  late.fluids.made.Water = 1;
  late.advanceScenario();
  assert.equal(late.scenarioState().result.passed, false, "past the end is out of time");

  // The picker: Free play, then the list; Dry valley shows the New world dry preset.
  const generator = page.getElementById("setup-generator");
  generator.value = "7";
  let generatorChanged = 0;
  generator.onchange = () => generatorChanged++;
  let changed = 0;
  pane.wireScenarioPicker(page, () => changed++);
  const picker = nodes["colony-scenario"];
  assert.deepEqual(picker.children.map(option => [option.value, option.textContent]),
    [["", "Free play"], ["relay", "Relay run"], ["dry-valley", "Dry valley"], ["caravan-camp", "Caravan camp"]]);
  picker.value = "dry-valley";
  picker.onchange();
  assert.equal(generator.value, "8");
  assert.equal(generatorChanged, 1);
  assert.equal(preset.clicked, true);
  assert.equal(changed, 1);
  assert.deepEqual([generator.disabled, preset.disabled, nodes["setup-patch-size"].disabled, nodes["setup-code"].readOnly], [true, true, true, true],
    "the scenario's world is locked");
  assert.equal(nodes["setup-code-copy"].disabled, undefined, "its map code can still be copied");
  picker.value = "relay";
  picker.onchange();
  assert.deepEqual([generator.disabled, preset.disabled, nodes["setup-patch-size"].disabled, nodes["setup-code"].readOnly], [false, false, false, false],
    "a scenario on any world unlocks it");
}

// The Relay run's result is the relay's ending: no result screen of its own and no limit.
const relay = new Colony(relayRun);
assert.equal(relay.scenario().id, "relay");
relay.tick = 200 * day;
check(relay);
assert.equal(relay.scenarioState().result, null, "no limit");
assert.equal(relay.scenarioResultDue(), false);

console.log("scenarios: ok");
