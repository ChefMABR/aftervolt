"use strict";

// M6.5 Relay ticket 7 `colony-charts` (docs/context/relay.md): v8 seed 197 with the New Colony flags plays 5 days and
// keeps one row a day (people, food days, power made, credits, techs, morale); a save made mid-day and played on
// keeps the same rows; a save from before the block starts its rows at the next day; forged blocks are refused;
// the Goals panel draws one chart per number.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);

assert.deepEqual(colony.chronicleState(), { from: 1, burned: 0, rows: [] }, "a new colony has no rows");

runTo(colony, 2 * day + 7);
const copy = roundTrip(colony, "day 2 save round-trips");
runTo(colony, 5 * day);
runTo(copy, 5 * day);
assert.equal(copy.exportSave(), colony.exportSave(), "a reloaded run keeps the same rows");

const { fields, days } = colony.chronicleDays();
assert.deepEqual(fields.map(field => field.id), ["people", "food", "power", "credits", "techs", "morale"], "six numbers a day");
assert.deepEqual(days.map(entry => entry.day), [1, 2, 3, 4, 5], "one row per whole day");
const last = days.at(-1).values;
assert.equal(last.people, colony.peopleCount(), "people at the day's end");
assert.equal(last.credits, colony.market.treasury + colony.market.escrow, "credits held");
assert.equal(last.techs, colony.research.known.length, "techs known");
assert.ok(days.every(entry => entry.values.food >= 0 && entry.values.food <= 99 && entry.values.morale >= 0 && entry.values.morale <= 100), "food days and morale in range");
const made = days.reduce((sum, entry) => sum + entry.values.power, 0);
assert.equal(made, colony.power.burned * 6, "power made adds up to the charcoal burned (6 kJ each)");
assert.ok(made > 0, "the generator ran by day 5");
roundTrip(colony, "day 5 save round-trips");

// An older save (no block): rows start at the next day and the power difference starts from what has burned.
runTo(colony, 5 * day + 11);
const legacy = JSON.parse(colony.exportSave());
delete legacy.chronicle;
const old = Colony.fromSave(JSON.stringify(legacy));
assert.deepEqual(old.chronicleState(), { from: 6, burned: colony.power.burned, rows: [] }, "a legacy load starts empty at day 6");
runTo(old, 6 * day);
assert.deepEqual(old.chronicleDays().days.map(entry => entry.day), [6], "its first row is day 6");
assert.equal(Colony.fromSave(old.exportSave()).exportSave(), old.exportSave(), "a legacy load round-trips");

// Forged blocks are refused.
assert.throws(forge(colony, save => { save.chronicle = []; }), /chronicle/, "a list is refused");
assert.throws(forge(colony, save => { save.chronicle.rows.reverse(); }), /chronicle/, "rows out of order are refused");
assert.throws(forge(colony, save => { save.chronicle.rows.at(-1)[0] = 9999; }), /chronicle/, "a day past the clock is refused");
assert.throws(forge(colony, save => { save.chronicle.rows[0].push(1); }), /chronicle/, "a long row is refused");
assert.throws(forge(colony, save => { save.chronicle.rows[0][6] = 101; }), /chronicle/, "morale over 100 is refused");
assert.throws(forge(colony, save => { save.chronicle.burned += 1; }), /chronicle/, "more charcoal than burned is refused");

// A Day length change keeps the rows: longer days wait for the next later day, and the save still loads.
const paced = roundTrip(colony, "day 5 save before a pace change");
paced.setPace({ dayLength: 2 });
roundTrip(paced, "a save after a longer Day length loads");
runTo(paced, paced.tick + 3 * day);
assert.deepEqual(paced.chronicleDays().days.map(entry => entry.day), [1, 2, 3, 4, 5], "longer days record nothing until day 6");
roundTrip(paced, "a later save loads");
paced.setPace({ dayLength: 0.5 });
runTo(paced, paced.tick + day / 2);
assert.equal(paced.chronicleDays().days.at(-1).day, Math.floor(paced.tick / (day / 2)), "shorter days skip ahead to the current day");
roundTrip(paced, "a save after a shorter Day length loads");

// Display: the Goals panel draws a chart per number on a stand-in document.
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.match(html, /id="frontier-charts"/, "the Goals panel has a Charts section");
assert.match(html, /<script src="charts-pane.js"><\/script>/, "the page loads the charts");
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /refreshCharts\(document, colony\)/, "world.js refreshes the charts");
const element = tag => ({
  tag, attributes: {}, children: [], dataset: {}, hidden: false, textContent: "", className: "",
  setAttribute(name, value) { this.attributes[name] = String(value); },
  append(...list) { this.children.push(...list); },
  replaceChildren(...list) { this.children = list; },
});
const nodes = {};
const fakeDocument = {
  getElementById: id => (nodes[id] ??= element("div")),
  createElement: element,
  createElementNS: (ns, tag) => element(tag),
};
const { refreshCharts } = new Function(`${fs.readFileSync(path.join(root, "charts-pane.js"), "utf8")}; return { refreshCharts };`)();
refreshCharts(fakeDocument, colony);
const drawn = nodes["frontier-charts-grid"].children;
assert.equal(nodes["frontier-charts"].hidden, false, "the section shows once a day has passed");
assert.equal(drawn.length, 7, "six charts and a table");
const people = drawn[0];
assert.equal(people.children[0].children[1].textContent, String(last.people), "the latest value beside the name");
const svg = people.children[1];
assert.equal(svg.children.find(node => node.tag === "polyline").attributes.points.split(" ").length, 5, "one point a day");
assert.match(svg.attributes["aria-label"], /^People, day 1 to 5: /, "the chart reads as text");
assert.ok(svg.children.some(node => node.tag === "rect" && node.children[0].textContent === `Day 5: ${last.people}`), "hovering a day shows its value");
drawn.length = 0;
refreshCharts(fakeDocument, colony);
assert.equal(nodes["frontier-charts-grid"].children.length, 0, "no redraw until a new row lands");
refreshCharts(fakeDocument, copy);
assert.equal(nodes["frontier-charts-grid"].children.length, 7, "another colony with as many rows redraws");

console.log("Colony charts checks passed.", days.map(entry => `day ${entry.day}: ${fields.map(field => `${field.id} ${entry.values[field.id]}`).join(", ")}`).join("; "));
