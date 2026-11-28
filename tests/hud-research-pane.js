"use strict";

// M6 Research ticket 6 `research-pane`: the Research tab (research-pane.js, display only) over colony.researchTree()
// (frontier/research-tree.js). Tiers are columns; each tech is known, can start or locked; an unknown tech shows its
// cost (have and need), lab days, contributors, blocks with Locate (a map tile, or the needed tech in the tree), its
// benefit and Pick. Pick sets the project, a second pick switches it until the lab starts, and a running project
// refuses others with the reason. The tab shows only in a research run, and watching changes nothing in the save.
const assert = require("node:assert/strict");
const { startResearchPane, refreshResearchPane } = require("../research-pane");
const { FrontierColony, RESEARCH_TECHS } = require("../frontier");
const { Colony, NEW_COLONY, frontierConfig } = require("./helpers");

function node(tag) {
  const self = {
    tag, children: [], className: "", dataset: {}, attributes: {}, hidden: false, textContent: "", style: {}, disabled: false, onclick: null, focused: false,
    append(...kids) { self.children.push(...kids); },
    replaceChildren(...kids) { self.children = [...kids]; },
    setAttribute(name, value) { self.attributes[name] = String(value); },
    focus() { self.focused = true; },
    all() { return [self, ...self.children.flatMap(kid => kid.all())]; },
  };
  return self;
}
const ids = Object.fromEntries(["research-tree", "research-status", "research-note", "dock-research"].map(id => [id, node("div")]));
const doc = { createElement: node, getElementById: id => ids[id] };
const located = [];
let changes = 0;
let left = 0;
startResearchPane({ document: doc, locate: target => located.push(target), changed: () => { changes++; }, leave: () => { left++; } });

// Research off: the tab hides and the dock leaves the pane.
const plain = new Colony(frontierConfig({ flags: NEW_COLONY }));
refreshResearchPane(plain);
assert.equal(ids["dock-research"].hidden, true);
assert.equal(left, 1);
assert.deepEqual(plain.researchTree(), { on: false, note: "Research is off in this run.", columns: [] });

// A forged tier 4 tech that needs Drainage, so the tree has a locked node.
const original = FrontierColony.prototype.researchTechs;
const forged = [...RESEARCH_TECHS, Object.freeze({ id: "water-works", label: "Water works", tier: 4, needs: ["drainage"], samples: { Bricks: 6 },
  work: 3, unlocks: { abilities: ["drain"] }, why: "Pumps lift water from the drained ground." })];
FrontierColony.prototype.researchTechs = () => forged;

const colony = new Colony(frontierConfig({ flags: { ...NEW_COLONY, research: true } }));
const before = colony.exportSave();
const columns = () => ids["research-tree"].children;
const cards = () => columns().flatMap(column => column.children[1].children);
const card = id => cards().find(entry => entry.dataset.tech === id);
const button = (entry, label) => entry.all().find(kid => kid.tag === "button" && kid.textContent === label);
const text = entry => entry.all().map(kid => kid.textContent).join(" | ");

refreshResearchPane(colony);
assert.equal(ids["dock-research"].hidden, false, "a research run shows the tab");
assert.equal(ids["dock-research"].attributes["data-question"], "true", "the tab has a dot while nothing is picked");
assert.deepEqual(columns().map(column => column.dataset.tier), ["0", "1", "2", "3", "4"], "one column per tier, in order");
assert.equal(columns()[3].children[0].textContent, "Tier 3: learn at the lab");
assert.equal(ids["research-status"].textContent, "Waiting for a research project to be picked.");

// Known, can start and locked.
assert.equal(card("smelting").dataset.state, "known");
assert.ok(!button(card("smelting"), "Pick"), "a known tech has no Pick");
const drainage = card("drainage");
assert.equal(drainage.dataset.state, "open");
assert.match(text(drainage), /Can start/);
assert.match(text(drainage), /Marsh and sand beside camp become field ground\./, "the benefit in one sentence");
assert.match(text(drainage), /Unlocks: drain marsh and level sand\./);
assert.ok(text(drainage).includes("Clay 0/4") && text(drainage).includes("Paper 0/2") && text(drainage).includes("1.5 lab days"), "cost shows have and need");
assert.equal(button(drainage, "Pick").disabled, false);
assert.equal(card("radio-repair").all().find(kid => kid.className === "research-unlocks").textContent, "Unlocks: Radio mast.");
const water = card("water-works");
assert.equal(water.dataset.state, "locked");
assert.equal(button(water, "Pick").disabled, true);
assert.match(text(water), /Needs Drainage first\./);
// Locate on a missing tech brings its card into view.
const needs = water.all().find(kid => kid.className === "research-block" && /Needs Drainage\./.test(text(kid)));
button(needs, "Locate").onclick();
assert.equal(card("drainage").focused, true, "Locate on a needed tech focuses it in the tree");
// A sample the camp cannot reach names itself with Locate on the map.
const short = colony.researchTree().columns[3].nodes.find(entry => entry.id === "radio-repair");
assert.ok(short.blocks.some(entry => /Only 0 of 2 radio parts in storage; a salvage bench makes them\./.test(entry.text)), "a sample the camp has too few of is a block");
assert.equal(JSON.stringify(colony.researchTree()), JSON.stringify(colony.researchTree()), "the tree is a stable read");
assert.equal(colony.exportSave(), before, "watching the pane changes nothing in the save");

// Pick sets the project; a second pick switches it while the lab has not started.
button(drainage, "Pick").onclick();
assert.equal(colony.research.pick, "drainage");
assert.equal(changes, 1);
assert.equal(ids["research-note"].textContent, "Drainage is the next project.");
assert.equal(ids["dock-research"].attributes["data-question"], "false");
assert.equal(card("drainage").dataset.picked, "true");
assert.equal(button(card("drainage"), "Picked").disabled, true);
assert.match(text(card("drainage")), /Waiting for the workshop, brick kiln and glassworks/, "the lab is the block until it stands");
button(card("coppicing"), "Pick").onclick();
assert.equal(colony.research.pick, "coppicing");
button(card("drainage"), "Pick").onclick();

// A project under way: its stage, held samples, contributors and pause with Locate; other picks wait with the reason.
colony.research.project = { tech: "drainage", stage: "bench", held: { Clay: 4, Sand: 4, Reeds: 4, Paper: 0 }, bench: 0, write: 0,
  testers: [colony.workers[0].name], writers: [], paused: null, reviewAt: null };
colony.industry.lab = { kind: "lab", status: "commissioned", entrance: [...colony.map.camp] };
colony.projectWaiting = () => "Drainage: bench test 0%.";
colony.tick += 20;
refreshResearchPane(colony);
assert.match(text(card("drainage")), /Bench test/);
assert.ok(text(card("drainage")).includes("Clay 4/4"), "an active project shows what the lab holds");
assert.match(text(card("drainage")), new RegExp(`Working on it: ${colony.workers[0].name} \\(bench test\\)\\.`));
assert.equal(ids["research-status"].textContent, "Drainage: bench test 0%.");
assert.equal(button(card("coppicing"), "Pick").disabled, true);
assert.match(text(card("coppicing")), /The field lab is busy with Drainage; it finishes first\./);
colony.projectCard = () => ({ item: "Clay", tile: [3, 4], text: "Research: Drainage samples are paused. No clay the crew can reach." });
colony.tick += 20;
refreshResearchPane(colony);
const pause = card("drainage").all().find(kid => kid.className === "research-block");
assert.match(text(pause), /samples are paused/);
button(pause, "Locate").onclick();
assert.deepEqual(located.at(-1), { tile: [3, 4] });

FrontierColony.prototype.researchTechs = original;
console.log("hud-research-pane: research pane tiers, states, cost, blocks with Locate and Pick pass");
