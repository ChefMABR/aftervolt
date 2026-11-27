"use strict";

// P1 ticket 3 `blueprint-orders`: the Build menu under the map, the ghost that follows the cursor and the
// outlines of placed blueprints (display only). Pick a building and a ghost follows the pointer: green
// where it fits, red with the reason where it does not. Click places a blueprint (the crew builds it when
// it can), R turns it, Esc or right-click puts the tool away. A touch screen taps once to set the ghost and
// again (or the Place button) to confirm. The rules are in frontier/blueprints.js; this file only reads them
// through colony.blueprintMenu(), blueprintFit(), blueprintList() and the operator commands.
//
// Drawing sits in one small layer, `buildPaint` and `drawBuildOverlay`, which uses only iso(), the shared
// pen and animPhase(): that is all a new renderer has to port. world.js calls drawBuildOverlay() from
// render(), refreshBuildMenu() from refresh(), and forwards the pointer and the keys.

const BUILD_EVERY = 15;
const BUILD_HINT = "Pick a building, then click the map. R turns it, Esc puts it away.";
const build = { root: null, colony: null, kind: null, orientation: 0, tile: null, fit: null, status: "", shown: "", tick: -Infinity,
  redraw: () => {}, changed: () => {}, touch: false };

function buildNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function startBuildMenu({ document: doc, redraw, changed, canvas }) {
  build.root = doc.getElementById("build-menu");
  build.redraw = redraw ?? build.redraw;
  build.changed = changed ?? build.changed;
  canvas?.addEventListener("contextmenu", event => {
    if (!build.kind) return;
    event.preventDefault();
    buildPutAway();
  });
  return build;
}

function buildPutAway() {
  if (!build.kind) return false;
  build.kind = null;
  build.tile = build.fit = null;
  build.status = "";
  build.shown = "";
  buildRender(true);
  build.redraw();
  return true;
}

function buildPick(kind) {
  const entry = build.colony?.blueprintMenu().find(option => option.kind === kind);
  if (!entry?.available) return;
  // An upgrade (a cabin, the carpentry shop) stands where its shelter or bench is: one click orders it.
  if (entry.upgrade) {
    const result = build.colony.placeBlueprint(kind, [0, 0], 0);
    build.kind = null;
    build.tile = build.fit = null;
    build.status = result.ok ? `${entry.label} ordered. The crew does it when it can.` : result.reason;
    if (result.ok) build.changed();
    buildRender(true);
    build.redraw();
    return;
  }
  build.kind = build.kind === kind ? null : kind;
  build.tile = build.fit = null;
  build.status = build.kind ? BUILD_HINT : "";
  buildRender(true);
  build.redraw();
}

function buildTurn() {
  if (!build.kind) return false;
  build.orientation = (build.orientation + 1) % 4;
  buildCheck();
  buildRender(true);
  build.redraw();
  return true;
}

// The ghost's top-left tile for a point on the map (the footprint is centred on the pointer).
function buildTileAt(mapXY) {
  const [x, y] = unproject(mapXY[0], mapXY[1]);
  return [Math.round(x - STOCKPILE_SIZE / 2), Math.round(y - STOCKPILE_SIZE / 2)];
}

function buildCheck() {
  build.fit = build.kind && build.tile ? build.colony.blueprintFit(build.kind, build.tile, build.orientation) : null;
  if (build.fit) build.status = build.fit.ok ? "Click to place the blueprint." : build.fit.reason;
}

function buildOnMove(mapXY) {
  if (!build.kind) return false;
  const tile = buildTileAt(mapXY);
  if (build.tile && tile[0] === build.tile[0] && tile[1] === build.tile[1]) return true;
  build.tile = tile;
  buildCheck();
  buildRender();
  build.redraw();
  return true;
}

function buildPlace() {
  if (!build.kind || !build.tile) return false;
  const result = build.colony.placeBlueprint(build.kind, build.tile, build.orientation);
  if (result.ok) {
    build.tile = build.fit = null;
    build.status = "Blueprint placed. The crew builds it when it can. Place another, or press Esc.";
    build.changed();
  } else build.status = result.reason;
  buildRender(true);
  build.redraw();
  return true;
}

// A click on the map. Returns true when the build tool used it.
function buildOnClick(mapXY, event) {
  if (!build.kind) return false;
  const tile = buildTileAt(mapXY);
  const sameTile = build.tile && tile[0] === build.tile[0] && tile[1] === build.tile[1];
  build.tile = tile;
  // A finger has no hover: the first tap sets the ghost, the second on the same tile places it.
  if (event?.pointerType === "touch" && !sameTile) {
    buildCheck();
    buildRender(true);
    build.redraw();
    return true;
  }
  return buildPlace();
}

function buildOnKey(event) {
  if (!build.kind) return false;
  if (event.key === "Escape") return buildPutAway();
  if (event.key.toLowerCase() === "r") return buildTurn();
  return false;
}

function buildOnLeave() {
  if (!build.kind || !build.tile) return;
  build.tile = build.fit = null;
  build.status = BUILD_HINT;
  buildRender(true);
  build.redraw();
}

function costHtml(cost) {
  return Object.entries(cost).map(([item, count]) => `<span class="build-cost">${typeof itemIconHtml === "function" ? itemIconHtml(item, 16) : ""}${count}<span class="build-cost-name"> ${item.toLowerCase()}</span></span>`).join("");
}

// Rebuild the bar only when what it shows has changed.
function buildRender(force = false) {
  const colony = build.colony;
  if (!build.root || !colony) return;
  const menu = colony.blueprintMenu();
  const orders = colony.blueprintList();
  const food = orders.length ? colony.foodReserve() : null;
  const why = new Map(orders.map(entry => [entry.id, colony.blueprintWhy(entry, food) ?? "Next: the crew builds it when it has a free pair of hands."]));
  const key = JSON.stringify([menu, orders.map(entry => [entry.id, entry.order, why.get(entry.id)]), build.kind, build.status, build.fit?.ok ?? null, build.tile !== null, build.orientation]);
  if (!force && key === build.shown) return;
  build.shown = key;
  const root = build.root;
  root.replaceChildren();
  // Shown whenever this run has buildings to order, greyed out (with the reason) until one can be.
  root.hidden = !menu.length;
  const heading = buildNode("span", "build-heading", "Build");
  const buttons = menu.map(entry => {
    const button = buildNode("button", "build-pick");
    button.type = "button";
    button.disabled = !entry.available;
    button.setAttribute("aria-pressed", String(build.kind === entry.kind));
    button.dataset.kind = entry.kind;
    button.dataset.stock = entry.affordable ? "ok" : "short";
    button.dataset.upgrade = String(entry.upgrade === true);
    button.title = entry.why ?? (entry.upgrade ? `Order the ${entry.label.toLowerCase()} upgrade.`
      : entry.affordable ? `Place a ${entry.label.toLowerCase()} blueprint.` : "Stock does not cover it yet; the crew gathers what it needs.");
    button.append(buildNode("strong", "", entry.label));
    const cost = buildNode("span", "build-costs");
    cost.innerHTML = costHtml(entry.cost);
    button.append(cost);
    button.onclick = () => buildPick(entry.kind);
    return button;
  });
  root.append(heading, ...buttons);
  if (build.kind) {
    const turn = buildNode("button", "build-aux", "Turn (R)");
    turn.type = "button";
    turn.onclick = buildTurn;
    const place = buildNode("button", "build-aux", "Place");
    place.type = "button";
    place.disabled = !build.fit?.ok;
    place.onclick = buildPlace;
    const away = buildNode("button", "build-aux", "Done (Esc)");
    away.type = "button";
    away.onclick = buildPutAway;
    root.append(turn, place, away);
  }
  const locked = !build.status && menu.length > 0 && !menu.some(entry => entry.available) ? `Nothing to order yet. ${menu[0].label}: ${menu[0].why}` : "";
  const status = buildNode("p", "build-status", build.status || locked);
  status.setAttribute("role", "status");
  status.dataset.fit = build.fit ? String(build.fit.ok) : "";
  root.append(status);
  if (orders.length) {
    const list = buildNode("ol", "build-orders");
    list.setAttribute("aria-label", "Blueprints waiting");
    for (const entry of orders) {
      const item = buildNode("li");
      item.title = why.get(entry.id);
      item.append(buildNode("span", "", `${entry.order}. ${BLUEPRINT_LABEL[entry.kind]} at ${entry.tile.join(",")}`));
      const drop = buildNode("button", "build-cancel", "✕");
      drop.type = "button";
      drop.setAttribute("aria-label", `Cancel blueprint ${entry.order}: ${BLUEPRINT_LABEL[entry.kind]}`);
      drop.onclick = () => {
        colony.cancelBlueprint(entry.id);
        build.changed();
        buildRender(true);
        build.redraw();
      };
      item.append(drop);
      list.append(item);
    }
    root.append(list);
  }
}

// Called from refresh(): follow the colony (a new game or a load puts the tool away) and keep the bar and the ghost current.
function refreshBuildMenu(colony) {
  if (!build.root) return;
  if (colony !== build.colony) {
    build.colony = colony;
    build.kind = build.tile = build.fit = null;
    build.status = "";
    build.tick = -Infinity;
  }
  if (!colony.frontier || typeof colony.blueprintMenu !== "function") {
    build.root.hidden = true;
    return;
  }
  if (colony.tick - build.tick < BUILD_EVERY && colony.tick >= build.tick) return;
  build.tick = colony.tick;
  if (build.kind && !colony.blueprintMenu().find(entry => entry.kind === build.kind)?.available) buildPutAway();
  if (build.kind && build.tile && !build.status.startsWith("Blueprint placed")) buildCheck();
  buildRender();
}

// ---- Draw layer: the only part that touches the canvas. ----

const buildPaint = {
  // A flat diamond under a footprint, lifted a little so it sits on top of the ground.
  footprint(tile, fill, stroke, dash, box) {
    // Most blueprints are 2 x 2 squares, so a turn changes only where the door is; the carpentry shop covers the bench.
    const [x, y, w, d] = box ?? [tile[0], tile[1], STOCKPILE_SIZE, STOCKPILE_SIZE];
    const corners = [iso(x, y, 1), iso(x + w, y, 1), iso(x + w, y + d, 1), iso(x, y + d, 1)];
    pen.save();
    pen.beginPath();
    corners.forEach(([cx, cy], index) => (index ? pen.lineTo(cx, cy) : pen.moveTo(cx, cy)));
    pen.closePath();
    pen.fillStyle = fill;
    pen.fill();
    pen.setLineDash(dash ?? []);
    pen.lineWidth = 2;
    pen.strokeStyle = stroke;
    pen.stroke();
    pen.restore();
  },
  // The doorway tile, so the player sees which way the building faces.
  door(tile, color) {
    const [x, y] = tile;
    pen.save();
    pen.beginPath();
    [iso(x + 0.25, y + 0.25, 1), iso(x + 0.75, y + 0.25, 1), iso(x + 0.75, y + 0.75, 1), iso(x + 0.25, y + 0.75, 1)]
      .forEach(([cx, cy], index) => (index ? pen.lineTo(cx, cy) : pen.moveTo(cx, cy)));
    pen.closePath();
    pen.fillStyle = color;
    pen.fill();
    pen.restore();
  },
  badge(tile, text, color, box) {
    const [x, y, w, d] = box ?? [tile[0], tile[1], STOCKPILE_SIZE, STOCKPILE_SIZE];
    const [cx, cy] = iso(x + w / 2, y + d / 2, 10);
    pen.save();
    pen.beginPath();
    pen.arc(cx, cy, 9, 0, Math.PI * 2);
    pen.fillStyle = "#0f1a21e6";
    pen.fill();
    pen.lineWidth = 1.5;
    pen.strokeStyle = color;
    pen.stroke();
    pen.fillStyle = "#f2fbff";
    pen.font = "bold 11px sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, cx, cy + 0.5);
    pen.restore();
  },
};

function drawBuildOverlay() {
  const colony = build.colony;
  if (!colony || typeof colony.blueprintList !== "function") return;
  for (const entry of colony.blueprintList()) {
    const points = colony.blueprintFootprint(entry);
    const xs = points.map(point => point[0]);
    const ys = points.map(point => point[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
    buildPaint.footprint(entry.tile, "#cfe8f526", "#cfe8f5cc", [6, 4], box);
    // An upgrade keeps its building's own door.
    if (!["cabin", "carpentry-shop"].includes(entry.kind)) buildPaint.door(frontierEntrance(entry.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, entry.orientation), "#cfe8f588");
    buildPaint.badge(entry.tile, String(entry.order), "#cfe8f5", box);
  }
  if (build.kind && build.tile) {
    const ok = build.fit?.ok === true;
    const beat = 0.5 + 0.5 * Math.sin(animPhase("build-ghost", 1.4) * Math.PI * 2);
    const alpha = Math.round(0x2a + beat * 0x24).toString(16).padStart(2, "0");
    buildPaint.footprint(build.tile, `${ok ? "#4fd18b" : "#e0614a"}${alpha}`, ok ? "#7dffb4" : "#ff8f7a");
    buildPaint.door(frontierEntrance(build.tile, STOCKPILE_SIZE, STOCKPILE_SIZE, build.orientation), ok ? "#7dffb4aa" : "#ff8f7aaa");
  }
}
