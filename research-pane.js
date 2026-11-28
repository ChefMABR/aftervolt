"use strict";

// M6 Research ticket 6 `research-pane`: the Research tab in the dock (display only). It draws colony.researchTree():
// one column per tier, each tech a card with its state (Known, Can start, Locked), its cost (have and need), the lab
// days, who is working on it, what blocks it with Locate (a tile on the map, or the tech it needs in the tree), its
// benefit in one sentence and a Pick button that calls colony.pickResearch. The tab shows only in a research run and
// carries a dot while nothing is picked. Columns scroll sideways; at phone width they stack (world.css).
// world.js calls startResearchPane() once and refreshResearchPane() from refresh().

const RESEARCH_PANE_EVERY = 15;
const researchPane = { doc: null, tree: null, status: null, note: null, tab: null, colony: null, tick: -Infinity, shown: "",
  locate: () => {}, changed: () => {}, leave: () => {} };

function paneNode(tag, className, text) {
  const node = researchPane.doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function startResearchPane({ document: doc, locate, changed, leave }) {
  researchPane.doc = doc;
  researchPane.tree = doc.getElementById("research-tree");
  researchPane.status = doc.getElementById("research-status");
  researchPane.note = doc.getElementById("research-note");
  researchPane.tab = doc.getElementById("dock-research");
  researchPane.locate = locate ?? researchPane.locate;
  researchPane.changed = changed ?? researchPane.changed;
  researchPane.leave = leave ?? researchPane.leave;
  return researchPane;
}

function researchSay(text) {
  if (researchPane.note) researchPane.note.textContent = text;
}

// Locate a tech in the tree: bring its card into view and focus it.
function researchShowTech(id) {
  const cards = Array.from(researchPane.tree?.children ?? []).flatMap(column => Array.from(Array.from(column.children).at(-1)?.children ?? []));
  const card = cards.find(entry => entry.dataset.tech === id);
  card?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  card?.focus?.();
}

function researchButton(parent, text, label, action, disabled = false) {
  const node = paneNode("button", "queue-button", text);
  node.type = "button";
  node.setAttribute("aria-label", label);
  node.title = label;
  node.disabled = disabled;
  node.onclick = action;
  parent.append(node);
  return node;
}

function researchCard(node) {
  const card = paneNode("li", "research-node");
  card.dataset.tech = node.id;
  card.dataset.state = node.state;
  card.dataset.picked = String(node.picked);
  card.tabIndex = -1;
  const head = paneNode("div", "queue-head");
  head.append(paneNode("strong", "queue-name", node.label),
    paneNode("span", "research-chip", node.active ? node.stage : node.picked ? "Picked" : node.stateLabel));
  card.append(head, paneNode("p", "research-benefit", node.benefit));
  if (node.state === "known") return card;
  if (node.unlocks) card.append(paneNode("p", "research-unlocks", node.unlocks));
  const cost = paneNode("ul", "research-cost");
  cost.setAttribute("aria-label", `${node.label} cost`);
  for (const entry of node.cost) {
    const chip = paneNode("li", "research-cost-item", `${entry.item} ${entry.have}/${entry.need}`);
    chip.dataset.short = String(entry.have < entry.need);
    cost.append(chip);
  }
  cost.append(paneNode("li", "research-cost-item", `${node.days} lab day${node.days === 1 ? "" : "s"}`));
  card.append(cost);
  if (node.contributors.length) {
    card.append(paneNode("p", "research-crew", `Working on it: ${node.contributors.map(entry => `${entry.name} (${entry.role})`).join(", ")}.`));
  }
  for (const block of node.blocks) {
    const line = paneNode("p", "research-block");
    line.append(paneNode("span", "", block.text));
    if (block.tile || block.tech) {
      researchButton(line, "Locate", `Locate: ${block.text}`, () => block.tile ? researchPane.locate({ tile: [...block.tile] }) : researchShowTech(block.tech));
    }
    card.append(line);
  }
  const tools = paneNode("div", "queue-tools");
  researchButton(tools, node.picked ? "Picked" : "Pick", `Pick ${node.label} as the next project`, () => {
    const result = researchPane.colony.pickResearch(node.id);
    researchSay(result.ok ? `${node.label} is the next project.` : result.reason);
    researchPane.changed();
    researchRender(true);
  }, !node.pickable);
  card.append(tools);
  if (node.pickWhy) card.append(paneNode("p", "queue-text", node.pickWhy));
  return card;
}

function researchColumn(column) {
  const section = paneNode("section", "research-tier");
  section.dataset.tier = String(column.tier);
  section.setAttribute("aria-label", column.label);
  const list = paneNode("ol", "research-list");
  list.append(...column.nodes.map(researchCard));
  section.append(paneNode("h4", "research-tier-label", column.label), list);
  return section;
}

function researchRender(force = false) {
  const colony = researchPane.colony;
  if (!researchPane.tree || !colony) return;
  const tree = colony.researchTree();
  const picked = tree.columns.some(column => column.nodes.some(node => node.picked));
  researchPane.tab?.setAttribute("data-question", String(!picked && tree.columns.some(column => column.nodes.some(node => node.pickable))));
  const key = JSON.stringify(tree);
  if (!force && key === researchPane.shown) return;
  researchPane.shown = key;
  researchPane.status.textContent = tree.note;
  researchPane.tree.replaceChildren(...tree.columns.map(researchColumn));
}

// Called from refresh(): show the tab only in a research run, follow the colony and keep the tree current.
function refreshResearchPane(colony) {
  if (!researchPane.tree) return;
  if (colony !== researchPane.colony) {
    researchPane.colony = colony;
    researchPane.tick = -Infinity;
    researchPane.shown = "";
    researchSay("");
  }
  const on = Boolean(colony.frontier && typeof colony.researchTree === "function" && colony.researchOn());
  if (researchPane.tab) researchPane.tab.hidden = !on;
  if (!on) {
    researchPane.leave();
    return;
  }
  if (colony.tick - researchPane.tick < RESEARCH_PANE_EVERY && colony.tick >= researchPane.tick) return;
  researchPane.tick = colony.tick;
  researchRender();
}

if (typeof module !== "undefined") module.exports = { startResearchPane, refreshResearchPane, researchPane };
