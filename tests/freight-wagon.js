"use strict";

// I2 Freight ticket 7 (frontier/wagon.js): with Motor works and Second camp known the crew pays and assembles the motor
// wagon, lays the haul road to the second camp (no site covers it), and the wagon fetches the depot on spirit; it saves
// mid-drive, loads and refuses forgeries.
const assert = require("node:assert/strict");
const { RESEARCH_TECHS, WAGON_LOAD, WAGON_TILES_PER_SPIRIT } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, runUntil, roundTrip, forge } = require("./helpers");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);
runTo(colony, 12 * day);
// Teach Motor works, Second camp and what they need, in registry order as saves require.
const byId = new Map(RESEARCH_TECHS.map(row => [row.id, row]));
const teach = new Set(colony.researchState().known);
const add = id => { if (!teach.has(id)) { teach.add(id); byId.get(id).needs.forEach(add); } };
add("motor-works");
add("second-camp");
const state = colony.researchState();
state.known = colony.researchTechs().map(row => row.id).filter(id => teach.has(id));
let midDrive = false;
let loaded = 0;
let road = null;
runUntil(colony, run => {
  if (!midDrive && run.wagon?.leg === "back" && run.wagon.progress > 2) {
    midDrive = true;
    loaded = Object.values(run.wagon.cargo).reduce((sum, count) => sum + count, 0);
    road = run.wagon.path.map(tile => [...tile]);
    roundTrip(run, "a save mid-drive round-trips");
  }
  return run.wagon?.loads >= 1 && midDrive;
}, 30 * day);
const { wagon } = colony;
assert.ok(wagon?.loads >= 1, `the wagon brought a load home (${wagon?.leg}, wait ${wagon?.wait})`);
assert.ok(loaded > 0 && loaded <= WAGON_LOAD, `it carried ${loaded}`);
// (The second camp may have moved on since: its cluster is small on this map.)
assert.ok(road.slice(1, -1).every(tile => colony.roadAt(tile) || colony.bridgeAt(tile)), "it drove the haul road");
assert.ok(colony.fluids.used.wagon === wagon.fuelled && wagon.fuelled >= 1, "it burned spirit from the tank");
assert.ok(colony.events.some(event => event.type === "wagon-unloaded"));
// A part-burnt unit can't fund another round trip: 20 tiles left need a fresh unit for 80 more.
const spent = colony.wagon.driven;
colony.wagon.driven = colony.wagon.fuelled * WAGON_TILES_PER_SPIRIT - 20;
assert.ok(colony.wagonTripSpirit({ length: 41 }) >= 1, "a part-burnt can is topped up");
colony.wagon.driven = spent;
roundTrip(colony, "the wagon round-trips");
assert.throws(forge(colony, save => { save.wagon.fuelled += 1; }), /wagon record/, "spirit from nowhere");
assert.throws(forge(colony, save => { save.wagon.cargo.Ore = WAGON_LOAD + 1; }), /wagon record/, "an overloaded wagon");
assert.throws(forge(colony, save => { save.wagon.cargo.Ore += 1; }), /material accounting|wagon record/, "ore from nowhere");
assert.throws(forge(colony, save => { save.wagon.alloy -= 1; }), /wagon record|alloy accounting/, "a wagon short of alloy");
assert.throws(forge(colony, save => { save.wagon.leg = "out"; }), /wagon record/, "driving with no road");
console.log("freight-wagon ok: loads", wagon.loads, "carried", loaded, "spirit", wagon.fuelled, "road", road.length, "by day", (colony.tick / day).toFixed(1));

// Ticket 9: the Goals panel's Freight list (freight-pane.js) on a stand-in document: a row each, Locate moves to the wagon.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
assert.match(fs.readFileSync(path.join(root, "index.html"), "utf8"), /id="frontier-freight"[^>]*hidden[\s\S]*<script src="freight-pane.js"><\/script>/, "the page has the Freight list");
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /refreshFreight\(document, colony, locateAlert\)/, "world.js refreshes it");
const nodes = {};
const element = () => ({ textContent: "", dataset: {}, children: [], listeners: {}, setAttribute() {}, append(...list) { this.children.push(...list); },
  addEventListener(type, fn) { this.listeners[type] = fn; }, replaceChildren(...list) { this.children = list; } });
const fakeDocument = { getElementById: id => (nodes[id] ??= { ...element(), hidden: true }), createElement: element };
const { refreshFreight } = new Function(`${fs.readFileSync(path.join(root, "freight-pane.js"), "utf8")}; return { refreshFreight };`)();
const located = [];
refreshFreight(fakeDocument, colony, target => located.push(target));
assert.equal(nodes["frontier-freight"].hidden, false, "shown once freight has started");
const rows = nodes["frontier-freight-rows"].children;
assert.deepEqual(rows.map(row => row.dataset.freight), ["roads", "carts", "bridges", "outpost", "depot", "wagon"].filter(id => colony.freightRows().some(row => row.id === id)));
const wagonRow = rows.find(row => row.dataset.freight === "wagon");
assert.match(wagonRow.children[1].textContent, /load/, `the wagon row (${wagonRow.children[1].textContent})`);
wagonRow.children[2].listeners.click();
assert.deepEqual(located[0], { tile: colony.wagonTile() }, "Locate goes to the wagon");
console.log("freight panel ok:", rows.map(row => `${row.children[0].textContent}: ${row.children[1].textContent}`).join(" | "));
