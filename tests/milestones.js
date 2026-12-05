"use strict";

// M6.5 Relay ticket 1 `milestones` (docs/context/relay.md): v8 seed 197 with the New Colony flags plays 5 days. The
// firsts it meets are recorded with the tick, on a MILESTONE_EVERY boundary, in list order of the day reached; a save
// made between checks and played on records the same ticks; a save from before the block marks what it meets as
// "before records" (null); forged blocks are refused; the Goals panel and alerts read them.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);

assert.deepEqual(colony.milestoneState(), {}, "a new colony has reached nothing");
assert.ok(colony.milestoneList().every(row => !row.reached && row.tick === null), "the list starts empty");

// A copy saved off a check boundary on day 2 plays on beside the original.
runTo(colony, 2 * day + 7);
const copy = roundTrip(colony, "day 2 save round-trips");
runTo(colony, 5 * day);
runTo(copy, 5 * day);
assert.equal(copy.exportSave(), colony.exportSave(), "a reloaded run records the same milestones");

const state = colony.milestoneState();
for (const id of ["workshop", "power", "harvest"]) {
  assert.ok(Number.isSafeInteger(state[id]) && state[id] % 600 === 0 && state[id] <= colony.tick, `${id} reached by day 5 on a check tick`);
}
const ticks = Object.values(state);
assert.deepEqual(ticks, [...ticks].sort((a, b) => a - b), "the block keeps the order they were reached in");
const list = colony.milestoneList();
assert.equal(list.length, 14, "fourteen milestones before the relay stages");
assert.ok(list.every(row => row.reached === Object.hasOwn(state, row.id)), "the list reads the saved block");
roundTrip(colony, "day 5 save round-trips");

// A reached milestone stays reached even when its test stops holding.
const generator = colony.power.generator;
colony.power.generator = null;
colony.tick += 600 - (colony.tick % 600);
colony.advanceMilestones();
assert.equal(colony.milestoneState().power, state.power, "a milestone is never unset");
colony.power.generator = generator;

// An older save (no block): what it already meets loads as reached before records.
const legacy = JSON.parse(colony.exportSave());
delete legacy.milestones;
const old = Colony.fromSave(JSON.stringify(legacy));
for (const id of Object.keys(state)) assert.equal(old.milestoneState()[id], null, `${id} was reached before records`);
assert.ok(!Object.hasOwn(old.milestoneState(), "battery"), "nothing it does not meet is marked");
assert.equal(Colony.fromSave(old.exportSave()).exportSave(), old.exportSave(), "a legacy load round-trips");

// Forged blocks are refused.
assert.throws(forge(colony, save => { save.milestones = []; }), /milestones/, "a list is refused");
assert.throws(forge(colony, save => { save.milestones.rocket = 600; }), /milestones/, "an unknown milestone is refused");
assert.throws(forge(colony, save => { save.milestones.battery = save.tick + 600 - (save.tick % 600); }), /milestones/, "a tick in the future is refused");
assert.throws(forge(colony, save => { save.milestones.battery = 601; }), /milestones/, "a tick off the check boundary is refused");
assert.throws(forge(colony, save => { save.milestones.battery = 0; }), /milestones/, "tick 0 is refused");

// Display: the Goals panel has a Milestones list and alerts raise a toast for a new one.
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.match(html, /id="frontier-milestones"/, "the Goals panel has a Milestones section");
const world = fs.readFileSync(path.join(root, "world.js"), "utf8");
assert.match(world, /refreshMilestones\(document, colony,/, "world.js refreshes the Milestones list");
assert.match(html, /<script src="milestones-pane.js"><\/script>/, "the page loads the Milestones list");
// The list, newest first, on a stand-in document.
const nodes = {};
const fakeDocument = {
  getElementById: id => (nodes[id] ??= { hidden: false, textContent: "", children: [], replaceChildren(...list) { this.children = list; } }),
  createElement: () => ({ textContent: "" }),
};
const { refreshMilestones } = new Function(`${fs.readFileSync(path.join(root, "milestones-pane.js"), "utf8")}; return { refreshMilestones };`)();
refreshMilestones(fakeDocument, colony, tick => Math.floor(tick / day) + 1);
const shown = nodes["frontier-milestones-rows"].children.map(item => item.textContent);
const newest = Object.entries(state).sort((a, b) => b[1] - a[1])[0];
assert.equal(shown.length, Object.keys(state).length, "one row per milestone reached");
assert.equal(shown[0], `Day ${Math.floor(newest[1] / day) + 1} · ${list.find(row => row.id === newest[0]).label}`, "newest first");
assert.equal(nodes["frontier-milestones-count"].textContent, `${shown.length} of 14`, "count of the list");
const alerts = fs.readFileSync(path.join(root, "alerts.js"), "utf8");
assert.match(alerts, /scanMilestones/, "alerts raise new milestones");

console.log("Milestones checks passed.", list.filter(row => row.reached).map(row => `${row.label} day ${(row.tick / day + 1).toFixed(1)}`).join(", "));
