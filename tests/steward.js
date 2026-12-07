"use strict";

// Steward ticket 1 `next-goal` (docs/context/steward.md): the player's goal. Every milestone sits in exactly one
// chapter; a new colony asks the player to order a build; the plaque moves on as the camp grows, shows a head count
// or site pips, stamps only on a change in play (not on a new or loaded colony), and the Goals panel lists chapters.
// The goal is read-only: asking for it changes no save.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runTo, roundTrip } = require("./helpers");
const { STEWARD_CHAPTERS } = require("../frontier");

const flags = { ...NEW_COLONY, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true };
const colony = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
const day = dayTicks(colony);

// Chapters cover the milestones once each, plus the player's own "order" goal.
const ids = STEWARD_CHAPTERS.flatMap(chapter => chapter.goals.map(goal => goal.id));
assert.equal(new Set(ids).size, ids.length, "no goal sits in two chapters");
assert.deepEqual([...ids].filter(id => id !== "order").sort(), colony.milestoneList().map(row => row.id).sort(), "every milestone is a goal");
assert.ok(STEWARD_CHAPTERS.flatMap(chapter => chapter.goals).every(goal => goal.label.split(" ").length <= 4), "goals read in four words or fewer");
const quiet = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: { ...flags, relay: false } }));
assert.ok(!quiet.stewardChapters().some(chapter => chapter.id === "relay"), "no Relay chapter without the relay");
// An older run without research, households, process or contracts never shows goals it cannot meet.
const plain = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags: {} }));
const plainIds = plain.stewardChapters().flatMap(chapter => chapter.goals.map(goal => goal.id));
for (const id of ["lab", "lab-tech", "child", "people-12", "water", "battery", "contract"]) assert.ok(!plainIds.includes(id), `${id} is left out without its feature`);
assert.ok(!plain.stewardChapters().some(chapter => chapter.id === "learn" || chapter.goals.length === 0), "a chapter with no goals left is dropped");

// A new colony: the first goal is the player's.
const before = colony.exportSave();
const first = colony.stewardGoal();
assert.equal(first.id, "order", "a new colony asks for an order");
assert.deepEqual([first.chapter, first.step, first.steps, first.stage, first.of], ["Landfall", 1, 4, null, null]);
assert.equal(colony.exportSave(), before, "reading the goal changes no save");

// Ordering any build meets it. The first stockpile stands by midday on day 1; then a second one can be ordered.
runTo(colony, Math.floor(day / 2));
assert.equal(colony.stewardGoal().id, "order", "the crew does not meet the player's goal");
const [cx, cy] = colony.map.camp;
let placed = null;
for (let r = 3; r < 12 && !placed; r += 1) {
  for (let dx = -r; dx <= r && !placed; dx += 1) {
    for (const dy of [-r, r]) if (!placed && colony.placeBlueprint("stockpile", [cx + dx, cy + dy], 0).ok) placed = [cx + dx, cy + dy];
  }
}
assert.ok(placed, "a stockpile order fits near camp");
const second = colony.stewardGoal();
assert.notEqual(second.id, "order", "an order meets the first goal");
assert.equal(second.chapter, "Landfall");
assert.equal(roundTrip(colony, "an ordered colony round-trips").stewardGoal().id, second.id, "a reloaded colony shows the same goal");

// Play on: Landfall is done by day 5 and the plaque moves to Settle.
runTo(colony, 5 * day);
const later = colony.stewardGoal();
const chapters = colony.stewardChapters();
assert.ok(chapters[0].done, `Landfall is done by day 5: ${JSON.stringify(chapters[0].goals)}`);
assert.equal(later.chapter, "Settle");
assert.ok(later && later.id !== second.id, `the goal moved on by day 5 (${later?.id})`);
const flat = chapters.flatMap(chapter => chapter.goals);
assert.equal(later.id, flat.find(goal => !goal.reached).id, "the goal is the first not met, in chapter order");
if (later.of) assert.ok(later.count >= 0 && later.count <= later.of, "a head count stays in range");
if (later.stage !== null) assert.ok([0, 1, 2].includes(later.stage) && (later.stage === 0) === (later.tile === null), "a site goal has pips and a tile once marked");

// Display: the plaque on a stand-in page.
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
for (const id of ["hud-goal-chapter", "hud-goal-progress", "steward-chapters-rows"]) assert.match(html, new RegExp(`id="${id}"`), `the page has #${id}`);
assert.match(html, /<script src="frontier\/steward.js"><\/script>/);
assert.match(html, /<script src="steward-pane.js"><\/script>/);
assert.match(fs.readFileSync(path.join(root, "world.js"), "utf8"), /refreshSteward\(document, colony,/, "world.js refreshes the plaque");
assert.match(fs.readFileSync(path.join(root, "sound.js"), "utf8"), /chime\(\)/, "sound.js has a chime");

const element = () => ({
  textContent: "", title: "", dataset: {}, children: [], offsetWidth: 0, className: "",
  classList: { set: new Set(), add(name) { this.set.add(name); }, remove(name) { this.set.delete(name); }, contains(name) { return this.set.has(name); } },
  replaceChildren(...list) { this.children = list; this.textContent = ""; },
  append(...list) { this.children.push(...list); },
});
const nodes = {};
const page = { getElementById: id => (nodes[id] ??= element()), createElement: () => element() };
const { refreshSteward, stewardGo } = require("../steward-pane.js");
let stamps = 0;
const onStamp = () => { stamps += 1; };
const fresh = new Colony(frontierConfig({ version: 8, seed: 197, preset: "standard", flags }));
refreshSteward(page, fresh, { onStamp });
assert.equal(nodes["hud-goal-value"].textContent, "Order a build");
assert.equal(nodes["hud-goal-chapter"].textContent, "Landfall 1/4");
assert.equal(nodes["hud-goal"].dataset.where, "build", "the plaque opens Build for an order");
const calls = [];
const hooks = { moveCamera: (...at) => calls.push(["camera", ...at]), iso: (x, y) => [x, y], inspectFrontierSite: key => calls.push(["site", key]), showInspector: view => calls.push(["view", view]) };
stewardGo(page, fresh, hooks);
assert.deepEqual(calls, [["view", "build"]], "tapping the plaque opens Build");
assert.equal(stamps, 0, "a new colony does not stamp");
refreshSteward(page, fresh, { onStamp });
assert.equal(stamps, 0, "no change, no stamp");
fresh.blueprintNext = 2; // as if the player placed an order
refreshSteward(page, fresh, { onStamp });
assert.equal(stamps, 1, "the goal moving on stamps once");
assert.ok(nodes["hud-goal"].classList.contains("stamped"));
refreshSteward(page, colony, { onStamp });
assert.equal(stamps, 1, "switching to another colony (a load) does not stamp");
assert.equal(nodes["hud-goal-value"].textContent, later.label);
if (later.of) assert.equal(nodes["hud-goal-progress"].textContent, `${later.count}/${later.of}`);
else if (later.stage !== null) assert.equal(nodes["hud-goal-progress"].children.filter(pip => pip.className === "on").length, later.stage);
const rows = nodes["steward-chapters-rows"].children;
assert.equal(rows.length, chapters.length, "one row per chapter");
assert.equal(rows[0].children[0].textContent, "Landfall");
const states = rows.flatMap(row => row.children[1].children.map(goal => goal.dataset.state));
assert.equal(states.filter(state => state === "now").length, 1, "exactly one goal is current");

console.log("Steward checks passed.", `Day 5 goal: ${later.chapter} ${later.step}/${later.steps} ${later.label}`, chapters.map(chapter => `${chapter.label} ${chapter.goals.filter(goal => goal.reached).length}/${chapter.goals.length}`).join(", "));
