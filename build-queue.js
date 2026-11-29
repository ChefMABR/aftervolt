"use strict";

// P1 ticket 4 `blueprint-queue`: the Build pane in the dock (display only). One list of what is going up,
// read from colony.buildQueue(): the operator's waiting blueprints in line (move up or down, cancel), then
// every site under way with its state ("Staging 3 of 6 items", "Building 40%"), the operator's own and the
// crew's proposals (marked "Crew"; Veto cancels it and the crew leaves that kind alone for a day). Cancelling
// puts staged materials back in storage (rules: frontier/blueprint-queue.js). Locate centres the map on it.
// world.js calls refreshBuildQueue() from refresh() and passes `locate` and `changed`.

const QUEUE_EVERY = 15;
const QUEUE_STATE_LABEL = { waiting: "Waiting", skipped: "Skipped", staging: "Staging", building: "Building" };
const queue = { doc: null, root: null, list: null, empty: null, note: null, count: null, colony: null, tick: -Infinity, shown: "", locate: () => {}, changed: () => {} };

function queueNode(tag, className, text) {
  const node = queue.doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function startBuildQueue({ document: doc, locate, changed }) {
  queue.doc = doc;
  queue.root = doc.getElementById("dock-build-panel");
  queue.list = doc.getElementById("build-queue-list");
  queue.empty = doc.getElementById("build-queue-empty");
  queue.note = doc.getElementById("build-queue-note");
  queue.count = doc.getElementById("dock-build");
  queue.locate = locate ?? queue.locate;
  queue.changed = changed ?? queue.changed;
  return queue;
}

function queueSay(text) {
  if (queue.note) queue.note.textContent = text;
}

function queueRow(row) {
  const colony = queue.colony;
  const item = queueNode("li", "queue-row");
  item.dataset.state = row.state;
  item.dataset.source = row.source;
  const head = queueNode("div", "queue-head");
  head.append(queueNode("span", "queue-badge", row.order ? String(row.order) : "•"),
    queueNode("strong", "queue-name", row.label),
    queueNode("span", "queue-source", row.source === "crew" ? "Crew" : "You"),
    queueNode("span", "queue-state", QUEUE_STATE_LABEL[row.state]));
  item.append(head, queueNode("p", "queue-text", row.text));
  if (row.progress !== null) {
    const bar = queueNode("div", "queue-bar");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuenow", String(Math.round(row.progress * 100)));
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    const fill = queueNode("span");
    fill.style.width = `${Math.round(row.progress * 100)}%`;
    bar.append(fill);
    item.append(bar);
  }
  const tools = queueNode("div", "queue-tools");
  const button = (text, label, action, disabled = false) => {
    const node = queueNode("button", "queue-button", text);
    node.type = "button";
    node.setAttribute("aria-label", `${label}: ${row.label} at ${row.tile.join(",")}`);
    node.title = label;
    node.disabled = disabled;
    node.onclick = action;
    tools.append(node);
  };
  button("Locate", "Locate", () => queue.locate({ tile: row.tile }));
  if (row.movable) {
    const lines = colony.blueprintList();
    const index = lines.findIndex(entry => entry.id === row.id);
    const move = step => () => { colony.moveBlueprint(row.id, step); queue.changed(); queueRender(true); };
    button("▲", "Move earlier", move(-1), index <= 0);
    button("▼", "Move later", move(1), index < 0 || index >= lines.length - 1);
  }
  button(row.source === "crew" ? "Veto" : "Cancel", row.source === "crew" ? "Veto, and the crew waits a day" : "Cancel",
    () => {
      const result = row.order ? { ok: colony.cancelBlueprint(row.id) } : colony.cancelBuild(row.id);
      queueSay(result.ok ? `${row.label} cancelled.${result.refunded ? ` ${result.refunded} item${result.refunded === 1 ? "" : "s"} went back to storage.` : ""}${row.source === "crew" ? " The crew will not propose another for a day." : ""}`
        : result.reason ?? "That could not be cancelled.");
      queue.changed();
      queueRender(true);
    });
  item.append(tools);
  return item;
}

function queueRender(force = false) {
  const colony = queue.colony;
  if (!queue.list || !colony) return;
  const rows = colony.buildQueue();
  const key = JSON.stringify(rows);
  // The Ledger menu bar keeps an icon in the tab, so the label goes in its span when there is one.
  if (queue.count) (queue.count.querySelector?.("span") ?? queue.count).textContent = rows.length ? `Build (${rows.length})` : "Build";
  if (!force && key === queue.shown) return;
  queue.shown = key;
  queue.empty.hidden = rows.length > 0;
  queue.list.replaceChildren(...rows.map(queueRow));
}

// Called from refresh(): follow the colony and keep the list current.
function refreshBuildQueue(colony) {
  if (!queue.list) return;
  if (colony !== queue.colony) {
    queue.colony = colony;
    queue.tick = -Infinity;
    queue.shown = "";
    queueSay("");
  }
  if (!colony.frontier || typeof colony.buildQueue !== "function") return;
  if (colony.tick - queue.tick < QUEUE_EVERY && colony.tick >= queue.tick) return;
  queue.tick = colony.tick;
  queueRender();
}

if (typeof module !== "undefined") module.exports = { startBuildQueue, refreshBuildQueue, queue };
