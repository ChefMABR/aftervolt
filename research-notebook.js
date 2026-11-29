"use strict";

// Frontier Ledger PR 2: the research notebook (display only). Pressing Research on the menu bar opens a full-screen
// parchment map of the tech tree instead of the dock: each tech is a wax-seal medallion (green known, gold ready to
// start, a glowing ring while the lab works on it, faded while locked), inked branches join each tech to the ones it
// needs, and tiers read as eras across the top. Tapping a seal opens its note: benefit, what it unlocks, the cost
// (have and need), lab days, who is on it, what blocks it (Locate) and Pick. It reads colony.researchTree() and
// colony.researchTechs() and changes nothing; Pick calls colony.pickResearch like the dock's Research pane.
// ledger-hud.js opens it (ledgerDock.show) and refreshes it; the layout is laid out once per tree shape.

const NOTEBOOK_COL = 172;
const NOTEBOOK_ROW = 116;
const NOTEBOOK_PAD = { x: 96, top: 118, bottom: 96 };
const NOTEBOOK_EVERY = 15;
const NOTEBOOK_ERAS = ["By hand", "Fire and craft", "Power and people", "First finds", "Process"];
// The seal's picture: an item the tech is about, or a small inked glyph.
const NOTEBOOK_ITEM = {
  "hand-work": "Tools", farming: "Crops", carpentry: "Boards", charcoal: "Charcoal", smelting: "Alloy", "fired-clay": "Bricks",
  glass: "Glass", salvage: "Scrap", goods: "Furniture", "radio-repair": "Radio parts", "field-survey": "Paper", coppicing: "Wood",
  "wood-distilling": "Charcoal", "tar-works": "Roofing felt", "line-work": "Insulated wire", leaching: "Sand",
};
const NOTEBOOK_GLYPH = {
  power: '<path d="M13 2L5 14h6l-2 8 9-12h-6z"/>',
  belts: '<path d="M3 15l9-5 9 5-9 5z" opacity=".55"/><path d="M6 15.5l6-3.4M9 17.2l6-3.4M12 18.8l6-3.4" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  workshop: '<circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="3 2.2"/><circle cx="12" cy="12" r="2"/>',
  housing: '<path d="M3 11l9-7 9 7v10H3z"/><rect x="10" y="14" width="4" height="7" fill="#f1e5c8"/>',
  camp: '<path d="M6 3v19" stroke="currentColor" stroke-width="2"/><path d="M7 4h11l-3 4 3 4H7z"/>',
  drainage: '<path d="M3 16c3-3 5 3 9 0s6 3 9 0" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M12 3c3 4 4 6 4 8a4 4 0 01-8 0c0-2 1-4 4-8z"/>',
  "water-works": '<path d="M12 2c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"/>',
  "wash-house": '<circle cx="8" cy="9" r="3"/><circle cx="15" cy="7" r="2.2"/><circle cx="16" cy="13" r="1.6"/><path d="M4 15h16v5H4z"/>',
  "storage-cells": '<rect x="4" y="6" width="7" height="14" rx="1.5"/><rect x="13" y="6" width="7" height="14" rx="1.5"/><rect x="6" y="3.5" width="3" height="2.5"/><rect x="15" y="3.5" width="3" height="2.5"/>',
};

const notebook = { root: null, canvas: null, note: null, status: null, colony: null, layoutKey: "", shown: "", tick: -Infinity,
  pos: new Map(), selected: null, seals: new Map(), say: "" };

function notebookNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function notebookOpen() { return Boolean(notebook.root && !notebook.root.hidden); }

function openResearchNotebook(colony) {
  if (typeof document === "undefined") return;
  notebook.root ??= document.getElementById("research-notebook");
  if (!notebook.root) return;
  notebook.canvas = document.getElementById("notebook-canvas");
  notebook.note = document.getElementById("notebook-note");
  notebook.status = document.getElementById("notebook-status");
  const close = document.getElementById("notebook-close");
  if (close) close.onclick = () => closeResearchNotebook();
  notebook.root.hidden = false;
  document.body.classList.add("notebook-open");
  notebook.colony = colony ?? notebook.colony;
  notebook.tick = -Infinity;
  notebook.shown = "";
  notebook.root.classList.remove("inked");
  refreshResearchNotebook(notebook.colony, true);
  // Ink the branches after the first paint so they draw in.
  requestAnimationFrame?.(() => requestAnimationFrame?.(() => notebook.root?.classList.add("inked")));
  // Open on the lab's project (with its note) or, with nothing picked, scroll to the first tech that can start.
  const id = notebook.selected ?? notebookActiveId(false);
  if (id) notebookFocus(id);
  else notebook.seals.get(notebookActiveId(true))?.scrollIntoView?.({ block: "center", inline: "center" });
}

function closeResearchNotebook() {
  if (!notebook.root || notebook.root.hidden) return;
  notebook.root.hidden = true;
  document.body.classList.remove("notebook-open");
  if (typeof ledgerDock !== "undefined") ledgerDock.sync();
}

// The tech the lab is on or has picked; with `open`, else the first that can start.
function notebookActiveId(open) {
  const nodes = notebook.colony?.researchTree?.().columns.flatMap(column => column.nodes) ?? [];
  const found = nodes.find(node => node.active) ?? nodes.find(node => node.picked) ?? (open ? nodes.find(node => node.state === "open") : null);
  return found?.id ?? null;
}

// What the crew already knows folds into one small grid at the left ("Already known"), so the page is about
// what comes next. The rest: columns by tier, and inside a tier by how many same-tier techs come first. Rows
// follow each tech's unknown parents (their mean height), spaced at least a row apart, so branches cross little.
const NOTEBOOK_KNOWN = { cols: 2, w: 84, h: 74 };
function notebookLayout(techs, known = new Set()) {
  const pos = new Map();
  const eras = [];
  const done = techs.filter(row => known.has(row.id));
  const rest = techs.filter(row => !known.has(row.id));
  done.forEach((row, k) => pos.set(row.id, {
    x: NOTEBOOK_PAD.x - 20 + (k % NOTEBOOK_KNOWN.cols) * NOTEBOOK_KNOWN.w,
    y: NOTEBOOK_PAD.top + Math.floor(k / NOTEBOOK_KNOWN.cols) * NOTEBOOK_KNOWN.h,
    small: true,
  }));
  const knownWidth = done.length ? NOTEBOOK_KNOWN.cols * NOTEBOOK_KNOWN.w + 40 : 0;
  if (done.length) eras.push({ tier: "known", x: NOTEBOOK_PAD.x - 60, width: knownWidth });
  const left = NOTEBOOK_PAD.x + knownWidth;
  const byId = new Map(rest.map(row => [row.id, row]));
  const depth = new Map();
  const inTier = row => {
    if (depth.has(row.id)) return depth.get(row.id);
    const same = row.needs.map(id => byId.get(id)).filter(need => need && need.tier === row.tier);
    const value = same.length ? 1 + Math.max(...same.map(inTier)) : 0;
    depth.set(row.id, value);
    return value;
  };
  const columns = [];
  for (const tier of [...new Set(rest.map(row => row.tier))].sort((a, b) => a - b)) {
    const rows = rest.filter(row => row.tier === tier);
    const width = 1 + Math.max(...rows.map(inTier));
    eras.push({ tier, x: left - 60 + columns.length * NOTEBOOK_COL, width: width * NOTEBOOK_COL });
    for (let d = 0; d < width; d++) columns.push(rows.filter(row => inTier(row) === d));
  }
  const tallest = Math.max(0, ...columns.map(column => column.length));
  const middle = NOTEBOOK_PAD.top + ((tallest - 1) * NOTEBOOK_ROW) / 2;
  columns.forEach((column, index) => {
    const x = left + index * NOTEBOOK_COL;
    const want = column.map((row, k) => {
      const parents = row.needs.filter(id => !known.has(id)).map(id => pos.get(id)).filter(Boolean);
      const y = parents.length ? parents.reduce((sum, p) => sum + p.y, 0) / parents.length : middle + (k - (column.length - 1) / 2) * NOTEBOOK_ROW;
      return { row, y };
    }).sort((a, b) => a.y - b.y);
    const ys = [];
    want.forEach((entry, k) => { ys.push(k ? Math.max(entry.y, ys[k - 1] + NOTEBOOK_ROW) : entry.y); });
    const shift = want.reduce((sum, entry, k) => sum + entry.y - ys[k], 0) / Math.max(1, want.length);
    want.forEach((entry, k) => pos.set(entry.row.id, { x, y: ys[k] + shift }));
  });
  const top = Math.min(...[...pos.values()].map(p => p.y));
  for (const p of pos.values()) p.y += NOTEBOOK_PAD.top - top;
  const height = Math.max(...[...pos.values()].map(p => p.y)) + NOTEBOOK_PAD.bottom;
  const width = Math.max(left + (columns.length - 1) * NOTEBOOK_COL, NOTEBOOK_PAD.x + knownWidth - 40) + NOTEBOOK_PAD.x;
  return { pos, eras, width, height, knownRight: done.length ? NOTEBOOK_PAD.x - 20 + knownWidth - 40 : null };
}

function notebookSealArt(id) {
  const item = NOTEBOOK_ITEM[id];
  const html = item && typeof itemIconHtml === "function" ? itemIconHtml(item, 38) : "";
  if (html) return html;
  const glyph = NOTEBOOK_GLYPH[id];
  return glyph ? `<svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true">${glyph}</svg>` : "";
}

function notebookBranch(from, to) {
  const x1 = from.x + 34, x2 = to.x - 34;
  const mid = (x1 + x2) / 2;
  return `M${x1} ${from.y}C${mid} ${from.y},${mid} ${to.y},${x2} ${to.y}`;
}

function notebookDraw(tree, techs) {
  const known = new Set(tree.columns.flatMap(column => column.nodes).filter(node => node.state === "known").map(node => node.id));
  const layout = notebookLayout(techs, known);
  notebook.pos = layout.pos;
  notebook.seals.clear();
  const canvas = notebook.canvas;
  canvas.style.width = `${layout.width}px`;
  canvas.style.height = `${layout.height}px`;
  const nodes = new Map(tree.columns.flatMap(column => column.nodes).map(node => [node.id, node]));
  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("class", "notebook-branches");
  svg.setAttribute("width", layout.width);
  svg.setAttribute("height", layout.height);
  svg.setAttribute("aria-hidden", "true");
  for (const row of techs) {
    if (known.has(row.id)) continue;
    for (const need of row.needs) {
      const from = layout.pos.get(need), to = layout.pos.get(row.id);
      // The "Already known" grid sits right beside what it opens, so it needs no branches of its own.
      if (!from || !to || known.has(need)) continue;
      const parent = nodes.get(need), child = nodes.get(row.id);
      const ink = parent?.state === "known" && child?.state === "known" ? "known" : parent?.state === "known" ? "lit" : "faint";
      const path = document.createElementNS(svgNs, "path");
      path.setAttribute("d", notebookBranch(from, to));
      path.setAttribute("class", `branch branch-${ink}`);
      path.setAttribute("pathLength", "1");
      path.dataset.from = need;
      path.dataset.to = row.id;
      svg.append(path);
    }
  }
  const eras = layout.eras.map(era => {
    const label = notebookNode("b", "notebook-era", era.tier === "known" ? "Already known" : NOTEBOOK_ERAS[era.tier] ?? `Tier ${era.tier}`);
    label.style.left = `${era.x}px`;
    label.style.width = `${era.width}px`;
    return label;
  });
  const seals = techs.map(row => {
    const node = nodes.get(row.id);
    const p = layout.pos.get(row.id);
    const seal = notebookNode("button", p.small ? "seal seal-small" : "seal");
    seal.type = "button";
    seal.style.left = `${p.x}px`;
    seal.style.top = `${p.y}px`;
    seal.dataset.tech = row.id;
    seal.innerHTML = `<span class="seal-disc"><i class="seal-ring"></i>${notebookSealArt(row.id)}</span><span class="seal-name"></span>`;
    seal.querySelector(".seal-name").textContent = row.label;
    seal.onclick = () => notebookFocus(row.id);
    notebook.seals.set(row.id, seal);
    notebookStamp(seal, node);
    return seal;
  });
  canvas.replaceChildren(svg, ...eras, ...seals);
}

// A seal's state and the active ring's progress (the lab's four stages, a quarter each).
function notebookStamp(seal, node) {
  if (!node) return;
  const state = node.active ? "active" : node.state;
  seal.dataset.state = state;
  seal.dataset.picked = String(node.picked);
  seal.dataset.selected = String(notebook.selected === node.id);
  seal.setAttribute("aria-label", `${node.label}: ${node.active ? node.stage : node.picked ? "Picked" : node.stateLabel}`);
  const stage = ["Samples", "Bench test", "Write-up", "Review"].indexOf(node.stage);
  seal.style.setProperty("--progress", node.active ? `${Math.max(0.08, (stage + 0.5) / 4)}` : "0");
}

function notebookFocus(id) {
  if (!id) return;
  if (notebook.selected !== id) notebook.say = "";
  notebook.selected = id;
  for (const [tech, seal] of notebook.seals) seal.dataset.selected = String(tech === id);
  notebook.seals.get(id)?.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" });
  notebookWriteNote();
}

function notebookButton(parent, text, action, disabled = false) {
  const button = notebookNode("button", "notebook-button", text);
  button.type = "button";
  button.disabled = disabled;
  button.onclick = action;
  parent.append(button);
  return button;
}

function notebookWriteNote() {
  const note = notebook.note;
  const colony = notebook.colony;
  if (!note || !colony || !notebook.selected) return;
  const node = colony.researchTree().columns.flatMap(column => column.nodes).find(entry => entry.id === notebook.selected);
  if (!node) { note.hidden = true; return; }
  note.hidden = false;
  note.dataset.state = node.active ? "active" : node.state;
  const close = notebookNode("button", "notebook-note-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close note");
  close.onclick = () => { note.hidden = true; notebook.selected = null; for (const seal of notebook.seals.values()) seal.dataset.selected = "false"; };
  const parts = [close, notebookNode("h3", "", node.label),
    notebookNode("p", "note-state", node.active ? `At the lab: ${node.stage}` : node.picked ? "Picked: next at the lab" : node.stateLabel),
    notebookNode("p", "note-benefit", node.benefit)];
  if (node.unlocks) parts.push(notebookNode("p", "note-unlocks", node.unlocks));
  if (node.state !== "known") {
    const cost = notebookNode("ul", "note-cost");
    cost.setAttribute("aria-label", `${node.label} cost`);
    for (const entry of node.cost) {
      const chip = notebookNode("li", "");
      chip.dataset.short = String(entry.have < entry.need);
      chip.innerHTML = typeof itemIconHtml === "function" ? itemIconHtml(entry.item, 20) : "";
      chip.append(`${entry.have}/${entry.need}`);
      chip.title = entry.item;
      cost.append(chip);
    }
    cost.append(notebookNode("li", "note-days", `${node.days} lab day${node.days === 1 ? "" : "s"}`));
    parts.push(cost);
    if (node.contributors.length) parts.push(notebookNode("p", "note-crew", node.contributors.map(entry => entry.name).join(", ")));
    for (const block of node.blocks) {
      const line = notebookNode("p", "note-block");
      line.append(notebookNode("span", "", block.text));
      if (block.tile || block.tech) notebookButton(line, "Locate", () => {
        if (block.tech) { notebookFocus(block.tech); return; }
        closeResearchNotebook();
        if (typeof researchPane !== "undefined") researchPane.locate({ tile: [...block.tile] });
      });
      parts.push(line);
    }
    const pick = notebookNode("div", "note-actions");
    notebookButton(pick, node.active ? "At the lab" : node.picked ? "Picked" : "Pick", () => {
      const result = colony.pickResearch(node.id);
      notebook.say = result.ok ? "" : result.reason;
      if (typeof researchPane !== "undefined") researchPane.changed();
      refreshResearchNotebook(colony, true);
    }, !node.pickable);
    parts.push(pick);
    if (node.pickWhy) parts.push(notebookNode("p", "note-why", node.pickWhy));
    if (notebook.say) parts.push(notebookNode("p", "note-why", notebook.say));
  }
  note.replaceChildren(...parts);
}

// From refreshLedgerHud(): keep an open notebook current. The layout is rebuilt only when the tree's shape changes.
function refreshResearchNotebook(colony, force = false) {
  if (!notebookOpen() || !colony?.researchOn?.()) {
    if (notebookOpen() && !colony?.researchOn?.()) closeResearchNotebook();
    return;
  }
  if (colony !== notebook.colony) { notebook.colony = colony; notebook.layoutKey = ""; notebook.selected = null; }
  if (!force && colony.tick - notebook.tick < NOTEBOOK_EVERY && colony.tick >= notebook.tick) return;
  notebook.tick = colony.tick;
  const tree = colony.researchTree();
  const key = JSON.stringify(tree);
  if (!force && key === notebook.shown) return;
  notebook.shown = key;
  if (notebook.status) notebook.status.textContent = tree.note;
  const techs = colony.researchTechs();
  const layoutKey = techs.map(row => `${row.id}<${row.needs.join("+")}`).join(",")
    + tree.columns.flatMap(column => column.nodes).filter(node => node.state === "known").map(node => `|${node.id}`).join("");
  if (layoutKey !== notebook.layoutKey) {
    notebook.layoutKey = layoutKey;
    notebookDraw(tree, techs);
  } else {
    const nodes = tree.columns.flatMap(column => column.nodes);
    for (const node of nodes) { const seal = notebook.seals.get(node.id); if (seal) notebookStamp(seal, node); }
    const state = new Map(nodes.map(node => [node.id, node.state]));
    for (const path of notebook.canvas.querySelectorAll("path.branch")) {
      const a = state.get(path.dataset.from), b = state.get(path.dataset.to);
      path.setAttribute("class", `branch branch-${a === "known" && b === "known" ? "known" : a === "known" ? "lit" : "faint"}`);
    }
  }
  notebookWriteNote();
}

if (typeof document !== "undefined") {
  document.addEventListener?.("keydown", event => { if (event.key === "Escape" && notebookOpen()) closeResearchNotebook(); });
}

if (typeof module !== "undefined") module.exports = { notebookLayout, NOTEBOOK_COL, NOTEBOOK_ROW, NOTEBOOK_ERAS };
