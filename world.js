"use strict";

const FRONTIER_GENERATOR_VERSION = 8; // map generator v8 is the default since the gate (2026-11-27); saves keep their own version
// M5.6 ticket 7: New Colony plays with the More to build chains on; M5.8 ticket 12 adds Households, M6 ticket 11 Research and fog,
// I1 ticket 11 Process, M6.5 ticket 10 Relay.
// Saves keep their own configuration.
const MORE_TO_BUILD = { bricks: true, glass: true, salvage: true, comforts: true, upkeep: true, households: true, research: true, fog: true, earlyResearch: true, process: true, relay: true, freight: true };
let colony = new FrontierColony({
  scenario: "frontier", terrain: "frontier-generated", generatorVersion: FRONTIER_GENERATOR_VERSION,
  seed: 197, size: FRONTIER_MAP_DEFAULTS.size, patchSettings: FRONTIER_PATCH_DEFAULTS,
  mapSettings: mapgenPreset("standard", 197), // the same world the New Colony dialog offers first
  stakes: true, // M5.5 ticket 6: New Colony plays with morale and events. Saves keep their own setting.
  ...MORE_TO_BUILD,
  contracts: true, // M5.7 ticket 3: the caravan offers contracts. Saves keep their own setting.
});
const frameClock = new ColonyFrameClock(colony);
// Observer-only charcoal counts for the fuel-line strip. Never saved; it restarts on load.
const fuelLedger = new FuelLineLedger();
frameClock.onStep = stepped => { fuelLedger.observe(stepped); foodLedger.observe(stepped); };
const byId = id => document.getElementById(id);
const canvas = byId("map");
const ctx = canvas.getContext("2d");
// The map is laid out on a fixed 1120 by 740 grid ("view" units). The pixel buffer is a multiple
// of that grid (see fitCanvas), so lines stay sharp on high-density and scaled-down screens.
canvas.viewW = 1120;
canvas.viewH = 740;
const view = { scale: 1 };
const MAX_VIEW_SCALE = 2;
let pen = ctx;
const iso = (x, y, z = 0) => [500 + (x - y) * 31, 145 + (x + y) * 16 - z];

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let selected = 0;
// False after the operator deselects the worker: the card closes and the map stops highlighting one.
let crewSelected = true;
let paused = false;
let dockView = "crew";
let frontierSite = "farm";
let frontierSiteSignature = "";
const dockViews = { crew: "Crew", site: "Sites", goals: "Colony goals", build: "Build queue", research: "Research", radio: "District radio" };
const frontierPanels = {
  farm: "frontier-farm-panel", bench: "frontier-bench-panel", charcoal: "frontier-charcoal-panel",
  furnace: "frontier-furnace-panel", kiln: "frontier-kiln-panel", glassworks: "frontier-glassworks-panel", salvage: "frontier-salvage-panel", joinery: "frontier-joinery-panel", loom: "frontier-loom-panel", press: "frontier-press-panel", kitchen: "frontier-kitchen-panel", jetty: "frontier-jetty-panel", lab: "frontier-lab-panel", mast: "frontier-mast-panel", scout: "frontier-scout-panel", pump: "frontier-pump-panel", tank: "frontier-tank-panel", retort: "frontier-retort-panel", tar: "frontier-tar-panel", ash: "frontier-ash-panel", leach: "frontier-leach-panel", wash: "frontier-wash-panel", cell: "frontier-cell-panel", bank: "frontier-bank-panel", relay: "frontier-relay-panel", rack: "frontier-rack-panel", transmitter: "frontier-transmitter-panel", workshop: "frontier-workshop-section", resources: "frontier-resources-panel",
  generator: "frontier-power-panel",
};

function showInspector(view, focus = true) {
  dockView = view;
  for (const name of Object.keys(dockViews)) {
    byId(`dock-${name}-panel`).hidden = name !== view;
    byId(`dock-${name}`).setAttribute("aria-pressed", String(name === view));
  }
  refreshInspectorHeading();
  globalThis.ledgerDock?.show(view, focus);
  if (focus) byId("inspector-heading").focus();
}
for (const view of Object.keys(dockViews)) byId(`dock-${view}`).onclick = () => {
  // The Ledger menu bar: pressing the open tab again closes the dock.
  if (dockView === view && globalThis.ledgerDock?.isOpen()) { globalThis.ledgerDock.close(); return; }
  showInspector(view);
  if (view === "site" && colony.frontier) refreshFrontierBuffers();
  if (view === "radio") fitRadioFeed();
};

function refreshInspectorHeading() {
  byId("inspector-heading").textContent = dockViews[dockView];
  byId("inspector-context").textContent = dockView === "crew" ? (crewSelected ? colony.workers[selected].name : "None selected")
    : dockView === "site" ? frontierLocations().find(([key]) => key === frontierSite)?.[1] ?? "Frontier" : "";
}

function frontierLocations() {
  return [
    ["farm", "Farm"], ...colony.piles().map(pile => [pile.id, pileLabel(pile.id)]),
    ...(colony.bench ? [["bench", colony.upkeep?.shop ? "Carpentry shop" : "Workbench"]] : []),
    ...Object.values(colony.industry).filter(Boolean).map(site => [site.kind, INDUSTRY[site.kind].label]),
    ...(colony.workshop ? [["workshop", "Workshop"]] : []),
    ...(colony.power?.generator ? [["generator", "Generator"]] : []),
    ...(colony.power?.poles ?? []).map(pole => [pole.id, poleName(pole)]),
    ["resources", "Resource nodes"],
  ];
}

function inspectFrontierSite(key, locate = false) {
  frontierSite = key;
  if (key.startsWith("stockpile-")) selectedPile = key;
  showInspector("site");
  refreshFrontier();
  if (locate) {
    // The generator and camp stakes live under colony.power, not colony.industry, so looking
    // them up as industry sites found nothing and the Locate button left the camera still.
    const site = key.startsWith("stockpile-") ? colony.pile(key)
      : key === "generator" ? colony.power?.generator
        : key.startsWith("pole-") ? colony.power?.poles.find(pole => pole.id === key)
          : colony.industry[key] ?? colony[key];
    // A camp stake sits on a tile rather than having a footprint entrance.
    const point = site?.entrance ?? site?.tile;
    if (point) moveCamera(...iso(point[0] + 0.5, point[1] + 0.5));
  }
}

// Clicking the selected worker again (map or crew list) deselects them.
function selectCrew(index, locate = false) {
  if (!locate && crewSelected && index === selected) { deselectCrew(); return; }
  crewSelected = true;
  selected = index;
  showInspector("crew");
  refresh();
  if (locate) moveCamera(...iso(...drawnPosition(colony.workers[index])));
  else render();
}

function deselectCrew() {
  if (!crewSelected) return;
  crewSelected = false;
  refresh();
  render();
}
byId("deselect-worker").onclick = deselectCrew;

const camera = { x: 560, y: 370, zoom: 1 };
const terrainLayer = document.createElement("canvas");
const terrainCtx = terrainLayer.getContext("2d");
let terrainView;
let structureSprites;
const minZoom = 0.18;
const maxZoom = 3;

function unproject(sx, sy) {
  const horizontal = (sx - 500) / 31;
  const vertical = (sy - 145) / 16;
  return [(vertical + horizontal) / 2, (vertical - horizontal) / 2];
}

// Where a worker is drawn: the campfire may show an idle worker away from its real tile.
function drawnPosition(worker) {
  const shown = colony.frontier ? campfireView(worker) : worker;
  return [shown.x, shown.y];
}

function moveCamera(x, y) {
  hoveredSite = undefined;
  mapHover = null;
  if (typeof mapTip !== "undefined") mapTip.hidden = true;
  const [cx, cy] = unproject(x, y);
  [camera.x, camera.y] = iso(Math.max(0, Math.min(colony.map.width, cx)), Math.max(0, Math.min(colony.map.height, cy)));
  render();
}

function zoomAt(factor, x = canvas.viewW / 2, y = canvas.viewH / 2) {
  const previous = camera.zoom;
  camera.zoom = Math.min(maxZoom, Math.max(minZoom, previous * factor));
  const shift = 1 / previous - 1 / camera.zoom;
  moveCamera(camera.x + (x - canvas.viewW / 2) * shift, camera.y + (y - canvas.viewH / 2) * shift);
}

function home() {
  camera.zoom = 1;
  moveCamera(...iso(colony.map.camp[0] + 1, colony.map.camp[1]));
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return [(event.clientX - rect.left) * canvas.viewW / rect.width,
    (event.clientY - rect.top) * canvas.viewH / rect.height];
}

function mapPoint([x, y]) {
  return [camera.x + (x - canvas.viewW / 2) / camera.zoom, camera.y + (y - canvas.viewH / 2) / camera.zoom];
}

function screenPoint([x, y]) {
  return [canvas.viewW / 2 + (x - camera.x) * camera.zoom, canvas.viewH / 2 + (y - camera.y) * camera.zoom];
}

// The map is drawn at a fixed 1120 x 740 backing size and scaled by CSS. On a narrow window
// the canvas is shown much smaller than that, so dividing by the display width inflated every
// label by the same ratio (2.4x at 465 px) and the labels crowded each other and the title.
// Labels only need to grow when the map is zoomed in, and only a little, so keep them at the
// backing size and cap the growth.
function mapLabelScale() {
  return Math.min(1.6, Math.max(1, camera.zoom));
}

// What the pointer is over: a worker first (they stand in front), then a site.
function siteAt(x, y) {
  const worker = colony.workers.find(candidate => {
    if (colony.workerAway(candidate)) return false;
    const shown = campfireView(candidate);
    const [sx, sy] = iso(shown.x, shown.y, 13);
    return Math.hypot(x - sx, y - sy) < 12;
  });
  if (worker) return { key: `worker-${colony.workers.indexOf(worker)}`, worker };
  return colony.frontier ? frontierSiteAt(x, y) ?? undefined : undefined;
}

let drag;
let hoveredSite;
let hoverPointer;

function setHoveredSite(site, pointer) {
  hoverPointer = pointer;
  if (site?.key === hoveredSite?.key) {
    placeMapTip();
    return;
  }
  hoveredSite = site;
  mapHover = site?.worker ? null : site ?? null;
  refreshMapTip();
  render();
}
// Look-power: the hover card and the view panel. The card explains the one thing under the
// pointer; the panel's switches (also keys N, P, M, R, G) turn map layers on and off and are
// remembered in this browser only.
const mapTip = byId("map-tip");
const LAYER_KEYS = { n: "names", p: "power", m: "machines", r: "routes", g: "grid", i: "stats" };

function storedView() {
  try {
    return JSON.parse(localStorage.getItem("aftervolt-map-view") ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function setLayer(layer, on) {
  mapView[layer] = on;
  const input = document.querySelector(`#map-view input[data-layer="${layer}"]`);
  if (input) input.checked = on;
  byId("map-legend").hidden = !mapView.machines;
  document.body?.classList.toggle("show-stats", mapView.stats);
  try {
    localStorage.setItem("aftervolt-map-view", JSON.stringify(mapView));
  } catch {
    // Private windows can refuse storage; the switches still work for this visit.
  }
  render();
}

for (const [layer, on] of Object.entries(storedView())) {
  if (Object.hasOwn(mapView, layer) && typeof on === "boolean") mapView[layer] = on;
}
for (const input of document.querySelectorAll("#map-view input[data-layer]")) {
  input.checked = mapView[input.dataset.layer];
  input.onchange = () => setLayer(input.dataset.layer, input.checked);
}
byId("map-legend").hidden = !mapView.machines;
// Steward `clean-screen`: Stats off (the default) leaves only the goal, crew faces, a few resources and the menu bar.
document.body?.classList.toggle("show-stats", mapView.stats);
if (matchMedia("(max-width: 520px)").matches) byId("map-view").open = false;
document.addEventListener("keydown", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (event.target.closest?.("input, select, textarea, dialog[open]")) return;
  if (typeof buildOnKey === "function" && buildOnKey(event)) {
    event.preventDefault();
    return;
  }
  if (event.key === "Escape" && crewSelected) {
    deselectCrew();
    event.preventDefault();
    return;
  }
  const layer = LAYER_KEYS[event.key.toLowerCase()];
  if (!layer) return;
  setLayer(layer, !mapView[layer]);
  event.preventDefault();
});

const POWER_WORDS = { disconnected: "No load", idle: "Idle", "fuel-starved": "Out of fuel", underpowered: "Underpowered", burning: "Burning" };

// Title and rows for the card: each row is [dot colour or null, text].
function mapTipContent(target) {
  if (target.worker) {
    const carried = Object.entries(target.worker.cargo).filter(([, count]) => count);
    return { title: target.worker.name, rows: [[target.worker.color, frontierJobLabel(target.worker)], ...carried.map(([item, count]) => [`item:${item}`, `${count} ${item === "Tools" ? "hand-tool kit" : item}`])] };
  }
  const { key, site } = target;
  const reading = colony.power?.reading;
  const built = site.status === "commissioned";
  const status = built ? null : [null, `Being built · ${site.status}`];
  if (key.startsWith("pole-")) {
    const fault = poleFault(site);
    const rows = [];
    if (!built) rows.push(status);
    else if (fault) rows.push([MACHINE_STATE_COLORS.blocked, fault.replace(`${poleName(site)} not connected: `, "Not connected · ")]);
    else {
      const onGenerator = colony.generatorTiles().some(tile => colony.poleCovers(site, tile));
      const neighbours = colony.livePoles().filter(other => other !== site && colony.polesLink(other, site))
        .map(other => ({ other, tiles: colony.kingDistance(other.tile, site.tile) })).sort((a, b) => a.tiles - b.tiles);
      rows.push([MACHINE_STATE_COLORS.running, onGenerator ? "Live · on the generator"
        : `Live · chained to ${poleName(neighbours[0].other).toLowerCase()} (${neighbours[0].tiles} tiles)`]);
    }
    const { supply, reach } = POLE_TIERS[site.tier];
    const loads = built ? poleLoads(site) : [];
    if (supply < 0) rows.push([null, "Links poles only: powers nothing below it"]);
    else {
      rows.push([null, loads.length ? `Powers ${loads.map(load => `${load.name} (${load.watts} W, ${load.starved ? "no power" : load.running ? "running" : "idle"})`).join(", ")}`
        : "Powers nothing yet: no workshop, belt, pit or pump in its square"]);
      rows.push([null, `Supply area ${supply * 2 + 1} × ${supply * 2 + 1} tiles`]);
    }
    rows.push([null, `Wire reach ${reach} tiles`]);
    return { title: poleName(site), rows };
  }
  const state = machineStates().find(entry => entry.key === key);
  const stateRow = state ? [state.state === "none" ? "#1a2129" : MACHINE_STATE_COLORS[state.state], `${MACHINE_STATE_LABELS[state.state]} · ${state.reason}`] : null;
  const feeders = () => {
    const poles = colony.livePoles().filter(pole => hoverPoles().includes(pole));
    return poles.length ? `Powered by ${poles.map(pole => poleName(pole).toLowerCase()).join(", ")}` : "No live pole covers it";
  };
  if (key === "generator") {
    const rows = built ? [stateRow, [null, `${POWER_WORDS[reading?.connection] ?? "Idle"} · ${reading?.supplyW ?? 0} of ${GENERATOR_WATTS} W, ${reading?.demandW ?? 0} W asked`],
      [null, `Fuel ${reading?.fuel ?? 0} of ${reading?.fuelBuffer ?? 0} charcoal`],
      [null, `Feeds ${colony.livePoles().length} live pole${colony.livePoles().length === 1 ? "" : "s"}`]] : [status];
    return { title: "Generator", rows };
  }
  if (key === "workshop") {
    return { title: "Workshop", rows: built ? [stateRow, [null, colony.workshopElectrified()
      ? `${feeders()} · ${reading?.loadsW?.workshop ?? 0} of ${WORKSHOP_WATTS} W` : "Hand work: no live pole covers it"]] : [status] };
  }
  if (key === "leg") return { title: "Fuel belt", rows: built ? [stateRow, [null, feeders()], [null, `${LEG_WATTS} W while it moves`]] : [status] };
  if (key === "charcoal" || key === "furnace" || key === "kiln" || key === "glassworks" || key === "salvage" || COMFORT_KINDS.includes(key) || KITCHEN_KINDS.includes(key) || key === "lab" || key === "mast" || key === "scout" || PROCESS_KINDS.includes(key) || RELAY_KINDS.includes(key)) {
    const rows = built ? [stateRow, [null, key === "jetty" || key === "lab" || key === "mast" || key === "scout" || PROCESS_KINDS.includes(key) || RELAY_KINDS.includes(key) ? colony.industryView(key).waiting
      : `Holds ${site.input} ${colony.industryInput(key).toLowerCase()}, ${site.output} ${colony.industryOutput(key).toLowerCase()}`]] : [status];
    if (built && key === "charcoal" && colony.logistics?.leg?.status === "commissioned") rows.push([null, colony.pitCovered() ? `${feeders()} · runs on its own when fed` : "Needs one pole over all four tiles to run on its own"]);
    return { title: INDUSTRY[key].label, rows };
  }
  if (key.startsWith("stockpile-")) {
    const goods = built ? Object.entries(site.inventory ?? {}).filter(([, count]) => count).sort((a, b) => b[1] - a[1]).slice(0, 6) : [];
    return { title: pileLabel(key), rows: [built ? [null, `${countSlots(site.inventory ?? {})} of ${STOCKPILE_CAPACITY} slots used`] : status,
      ...goods.map(([item, count]) => [`item:${item}`, `${count} ${item}`])] };
  }
  if (key.startsWith("shelter-") || key.startsWith("bunkhouse-")) {
    const cabin = key.startsWith("shelter-") && colony.cabins?.[Number(key.split("-")[1]) - 1]?.status === "commissioned";
    return { title: homeName(site), rows: [status ?? [null, site.kind === "bunkhouse" ? "Brick bunkhouse: four bunks" : cabin ? "Brick cabin: warmer and dry" : "Sleeps settlers"]] };
  }
  if (key.startsWith("cabin-")) return { title: `Cabin ${key.split("-")[1]}`, rows: [status ?? [null, "Brick cabin: warmer and dry"]] };
  if (key.startsWith("field-")) return { title: `Field ${key.split("-")[1]}`, rows: [status ?? [null, `Growing ${colony.farm?.crop ?? "crops"}`]] };
  if (key === "farm") return { title: "Farm", rows: [status ?? [null, `Crop ${site.crop}`]] };
  if (key === "bench") return { title: colony.upkeep?.shop ? "Carpentry shop" : "Workbench", rows: [status ?? [null, colony.upkeep?.shop ? "Saws wood into boards; cheap repairs" : "Saws wood into boards"]] };
  if (key === "post") return { title: "Trade post", rows: [status ?? [null, colony.market?.caravan?.status === "camped" ? "Caravan here" : "Waiting for the caravan"]] };
  return { title: key, rows: [] };
}

function refreshMapTip() {
  if (!hoveredSite || drag) {
    mapTip.hidden = true;
    return;
  }
  // Some sites are fresh copies on every read (the first stockpile is), so look the hovered
  // one up again by key: a card left open keeps up with construction and stock.
  if (!hoveredSite.worker) {
    const entry = frontierSites().find(([key]) => key === hoveredSite.key);
    if (!entry) {
      hoveredSite = mapHover = null;
      mapTip.hidden = true;
      return;
    }
    hoveredSite.site = entry[1];
  }
  const { title, rows } = mapTipContent(hoveredSite);
  const heading = document.createElement("strong");
  heading.textContent = title;
  mapTip.replaceChildren(heading, ...rows.filter(Boolean).map(([dot, text]) => {
    const row = document.createElement("span");
    if (typeof dot === "string" && dot.startsWith("item:")) {
      const icon = itemIconImage(dot.slice(5), 18);
      if (icon) row.append(icon);
    } else if (dot) {
      const mark = document.createElement("i");
      mark.style.background = dot;
      row.append(mark);
    }
    row.append(text);
    return row;
  }));
  mapTip.hidden = false;
  placeMapTip();
}

function placeMapTip() {
  if (mapTip.hidden || !hoverPointer) return;
  const box = mapTip.parentElement.getBoundingClientRect();
  const width = mapTip.offsetWidth;
  const height = mapTip.offsetHeight;
  let left = hoverPointer[0] - box.left + 16;
  let top = hoverPointer[1] - box.top + 16;
  if (left + width > box.width - 8) left = hoverPointer[0] - box.left - width - 16;
  if (top + height > box.height - 8) top = hoverPointer[1] - box.top - height - 16;
  mapTip.style.left = `${Math.max(8, left)}px`;
  mapTip.style.top = `${Math.max(8, top)}px`;
}

// Two fingers pinch to zoom and pan together; a pinch never counts as a tap.
const touches = new Map();
let pinch;
const pinchShape = () => {
  const [a, b] = [...touches.values()];
  return { distance: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
};
const endTouch = event => {
  if (!touches.delete(event.pointerId) || touches.size >= 2) return;
  pinch = undefined;
  if (drag && touches.has(drag.id)) drag.point = touches.get(drag.id);
};
canvas.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch") {
    // Every finger is captured, so its lift or cancel always reaches the canvas and leaves no stale point.
    touches.set(event.pointerId, pointerPosition(event));
    canvas.setPointerCapture(event.pointerId);
    if (touches.size === 2) {
      pinch = pinchShape();
      if (drag) drag.moved = true;
      return;
    }
  }
  if (event.button !== 0 || drag) return;
  canvas.setPointerCapture(event.pointerId);
  const point = pointerPosition(event);
  drag = { id: event.pointerId, point, start: point, moved: false };
  setHoveredSite(undefined);
});
canvas.addEventListener("pointermove", event => {
  const point = pointerPosition(event);
  if (touches.has(event.pointerId)) touches.set(event.pointerId, point);
  if (pinch && touches.size >= 2) {
    const shape = pinchShape();
    zoomAt(shape.distance / pinch.distance, ...shape.middle);
    moveCamera(camera.x + (pinch.middle[0] - shape.middle[0]) / camera.zoom, camera.y + (pinch.middle[1] - shape.middle[1]) / camera.zoom);
    pinch = shape;
    return;
  }
  if (!drag) {
    if (typeof buildOnMove === "function" && buildOnMove(mapPoint(point))) return;
    setHoveredSite(siteAt(...mapPoint(point)), [event.clientX, event.clientY]);
    return;
  }
  if (drag.id !== event.pointerId) return;
  drag.moved ||= Math.hypot(point[0] - drag.start[0], point[1] - drag.start[1]) > 5;
  if (!drag.moved) return;
  moveCamera(camera.x + (drag.point[0] - point[0]) / camera.zoom,
    camera.y + (drag.point[1] - point[1]) / camera.zoom);
  drag.point = point;
});
canvas.addEventListener("pointercancel", event => {
  endTouch(event);
  if (drag?.id === event.pointerId) drag = undefined;
});
canvas.addEventListener("pointerup", event => {
  endTouch(event);
  if (drag?.id !== event.pointerId || drag.moved) return;
  const [x, y] = mapPoint(pointerPosition(event));
  if (typeof buildOnClick === "function" && buildOnClick([x, y], event)) return;
  const hit = colony.workers.map((candidate, index) => {
    const [sx, sy] = iso(...drawnPosition(candidate), 13);
    return { index, distance: Math.hypot(x - sx, y - sy) };
  }).sort((a, b) => a.distance - b.distance)[0];
  // A fingertip is less exact than a mouse, so a tap reaches a little further.
  if (hit.distance < (event.pointerType === "touch" ? 26 : 17)) {
    rows[hit.index].onclick();
  } else if (colony.frontier) {
    const [tx, ty] = unproject(x, y).map(Math.floor);
    const pile = colony.piles().find(({ tile: [px, py], entrance }) =>
      (tx >= px && tx < px + STOCKPILE_SIZE && ty >= py && ty < py + STOCKPILE_SIZE) || frontierSameTile(entrance, [tx, ty]));
    if (pile) {
      inspectFrontierSite(pile.id);
      return;
    }
    const site = [["farm", colony.farm, 2, 2], ["bench", colony.bench, 2, 1], ["workshop", colony.workshop, 3, 2],
      ["generator", colony.power?.generator, 2, 2],
      ...(colony.power?.poles ?? []).map(pole => [pole.id, pole, 1, 1]),
      ...Object.entries(colony.industry).map(([key, machine]) => [key, machine, 2, 2])]
      .find(([, structure, width, depth]) => structure && (frontierSameTile(structure.entrance, [tx, ty])
        || tx >= structure.tile[0] && tx < structure.tile[0] + width && ty >= structure.tile[1] && ty < structure.tile[1] + depth));
    if (site) {
      inspectFrontierSite(site[0]);
      return;
    }
    const node = colony.nodes.find(entry => frontierSameTile(entry.tile, [tx, ty]));
    if (node) {
      inspectFrontierSite("resources");
      byId("frontier-resources").children[colony.nodes.indexOf(node)]?.focus();
      return;
    }
    deselectCrew();
  } else deselectCrew();
});
canvas.addEventListener("lostpointercapture", event => {
  endTouch(event);
  if (drag?.id === event.pointerId) drag = undefined;
});
canvas.addEventListener("pointerleave", () => {
  setHoveredSite(undefined);
  if (typeof buildOnLeave === "function") buildOnLeave();
});
canvas.addEventListener("wheel", event => {
  event.preventDefault();
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 350 : 1;
  zoomAt(Math.exp(-event.deltaY * scale * 0.0015), ...pointerPosition(event));
}, { passive: false });
canvas.addEventListener("keydown", event => {
  const offset = 55 / camera.zoom;
  switch (event.key) {
    case "ArrowLeft": moveCamera(camera.x - offset, camera.y); break;
    case "ArrowRight": moveCamera(camera.x + offset, camera.y); break;
    case "ArrowUp": moveCamera(camera.x, camera.y - offset); break;
    case "ArrowDown": moveCamera(camera.x, camera.y + offset); break;
    case "+": case "=": zoomAt(1.25); break;
    case "-": zoomAt(0.8); break;
    case "Home": home(); break;
    default: return;
  }
  event.preventDefault();
});
byId("zoom-out").onclick = () => zoomAt(0.8);
byId("zoom-in").onclick = () => zoomAt(1.25);
byId("home").onclick = home;

function applyCamera(context) {
  context.translate(canvas.viewW / 2, canvas.viewH / 2);
  context.scale(camera.zoom, camera.zoom);
  context.translate(-camera.x, -camera.y);
}

function refreshTerrain() {
  if (terrainView?.x === camera.x && terrainView.y === camera.y && terrainView.zoom === camera.zoom) return;
  terrainCtx.setTransform(1, 0, 0, 1, 0, 0);
  terrainCtx.clearRect(0, 0, terrainLayer.width, terrainLayer.height);
  terrainCtx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  terrainCtx.save();
  applyCamera(terrainCtx);
  pen = terrainCtx;
  drawFrontierGround();
  terrainCtx.restore();
  terrainView = { ...camera };
}

// Renderer seam (R1, docs/context/renderer.md): mapBase draws what sits under everything else.
// Canvas 2D copies the terrain layer onto #map; pixi-renderer.js swaps in a WebGL base drawn on
// its own canvas under #map, and #map keeps the overlays, night and labels either way.
function canvasMapBase() {
  refreshTerrain();
  ctx.drawImage(terrainLayer, 0, 0, canvas.viewW, canvas.viewH);
}
let mapBase = canvasMapBase;
// R3: the same for the objects layer (shadows, structures, workers). Canvas draws them here in
// order; the Pixi renderer draws them as sprites in mapBase and only the campfire bubbles here.
let mapObjects = drawFrontierObjects;
// R4: the same for the underlay (closed tiles, grid, routes, supply squares): Canvas draws it
// here; Pixi draws it into its own layer under the sprites. The selected worker's route line is
// not part of it: it changes every step, so it stays on #map (above the sprites under Pixi).
function canvasMapUnderlay(worker) {
  drawRoads(); // I2 Freight ticket 2: gravel under the pipes (station-art.js)
  drawBridges(); // Ticket 4: timber bridges over the water (station-art.js)
  drawWaterPipes(); // I1 Process ticket 3: buried clay pipe (station-art.js)
  drawFog(); // M6 Research ticket 9: unknown ground under the haze (fog-art.js)
  for (const key of colony.closedTiles) {
    const [x, y] = key.split(",").map(Number);
    floor(x + 0.08, y + 0.08, 0.84, 0.84, 2, "#c35e4870", "#f29d72");
  }
  drawMapUnderlay(worker);
}
let mapUnderlay = canvasMapUnderlay;

function render() {
  animClock.tick();
  pen = ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  mapBase();
  pen = ctx;
  ctx.save();
  applyCamera(ctx);
  const worker = crewSelected ? colony.workers[selected] : undefined;
  mapUnderlay(worker);
  const path = worker ? colony.workerRoute(worker) : [];
  if (worker && path.length) line([iso(worker.x, worker.y, 1), ...path.map(([x, y]) => iso(x + 0.5, y + 0.5, 1))], "#c2edc6", 2);
  drawWaterGlints(Date.now());
  mapObjects(worker);
  drawMapEffects(); // Look 2 C1 (effect-art.js), both renderers
  if (typeof drawBuildOverlay === "function") drawBuildOverlay();
  drawPowerOverlay(Date.now());
  ctx.restore();
  mapNight();
  drawFrontierLabels();
}

// Night dims the map through dusk, stays dark 20:00 to 04:00 (dayClock()); lit places (camp,
// generator, pit, furnace) cut warm pools out of it. Labels are drawn after, so they stay readable.
const nightLayer = document.createElement("canvas");
const nightCtx = nightLayer.getContext("2d");

// Size the pixel buffers to the screen: view units on screen times the display's pixel ratio,
// in half steps between 1 and MAX_VIEW_SCALE (the cap keeps fill cost in check). Layers rebuild
// only when the step changes.
function viewScaleFor(cssWidth, ratio) {
  const wanted = (cssWidth / canvas.viewW) * ratio;
  return Math.min(MAX_VIEW_SCALE, Math.max(1, Math.ceil(wanted * 2 - 0.05) / 2));
}

function fitCanvas(redraw = true) {
  const scale = viewScaleFor(canvas.getBoundingClientRect().width || canvas.viewW, globalThis.devicePixelRatio || 1);
  const wide = Math.round(canvas.viewW * scale);
  if (scale === view.scale && canvas.width === wide && terrainLayer.width === wide && nightLayer.width === wide) return;
  view.scale = scale;
  for (const layer of [canvas, terrainLayer, nightLayer]) {
    layer.width = Math.round(canvas.viewW * scale);
    layer.height = Math.round(canvas.viewH * scale);
  }
  ctx.imageSmoothingQuality = terrainCtx.imageSmoothingQuality = nightCtx.imageSmoothingQuality = "high";
  terrainView = undefined;
  if (redraw) render();
}
fitCanvas(false);
globalThis.addEventListener?.("resize", () => fitCanvas());

// The night's look, shared by both renderers: a blue-black wash, light pools cut out of it
// (destination-out), then a warm glow added on top (lighter).
const NIGHT_WASH = [8, 14, 34, 0.58];
const NIGHT_POOL_STOPS = [[0, 0.9], [0.5, 0.55], [1, 0]];
const NIGHT_GLOW = [255, 170, 80, 0.22];
const NIGHT_GLOW_REACH = 0.7;

// Lights in view units on screen (screenPoint), radius scaled by the zoom.
function nightLightsOnScreen() {
  return nightLights().map(light => ({ ...light, at: screenPoint(light.at), radius: light.radius * camera.zoom }));
}

function paintNightMask() { // the dark minus each light's pool, on nightLayer; null by day
  const depth = nightDepth();
  if (!depth) return null;
  const [r, g, b, a] = NIGHT_WASH;
  nightCtx.globalCompositeOperation = "source-over";
  nightCtx.setTransform(1, 0, 0, 1, 0, 0);
  nightCtx.clearRect(0, 0, nightLayer.width, nightLayer.height);
  nightCtx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  nightCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a * depth})`;
  nightCtx.fillRect(0, 0, canvas.viewW, canvas.viewH);
  const lights = nightLightsOnScreen();
  nightCtx.globalCompositeOperation = "destination-out";
  for (const { at: [x, y], radius } of lights) {
    const pool = nightCtx.createRadialGradient(x, y, 0, x, y, radius);
    for (const [stop, alpha] of NIGHT_POOL_STOPS) pool.addColorStop(stop, `rgba(0, 0, 0, ${alpha})`);
    nightCtx.fillStyle = pool;
    nightCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return { depth, lights };
}
function drawNight() {
  const { depth, lights } = paintNightMask() ?? {};
  if (!lights) return;
  ctx.drawImage(nightLayer, 0, 0, canvas.viewW, canvas.viewH);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const [gr, gg, gb, ga] = NIGHT_GLOW;
  for (const { at: [x, y], radius, warmth } of lights) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * NIGHT_GLOW_REACH);
    glow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${ga * warmth * depth})`);
    glow.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.restore();
}
let mapNight = drawNight; // R5 seam; Pixi swaps in drawOverlayNight (pixi-renderer.js)

// Labels used to stack straight upward whenever they overlapped, so the camp grew a tower of
// badges that no longer pointed at anything. Now each badge tries its own spot first, then a
// nudge sideways, below, or one step up, and draws a short leader line back to its anchor when
// it moved. A minor badge (camp stakes, the fuel belt) is dropped rather than pushed away, so
// the important names keep their place. Callers draw the most important badges first.
function createMapBadges() {
  const occupied = [];
  const scale = mapLabelScale();
  const height = 22 * scale;
  ctx.font = `600 ${15 * scale}px Segoe UI`;
  const gap = 4 * scale;
  const clashes = (left, top, width) => occupied.some(box => left < box.left + box.width + gap
    && left + width + gap > box.left && top < box.top + height + gap && top + height + gap > box.top);
  return (value, anchor, ink, accent, minor = false) => {
    const [ax, ay] = screenPoint(anchor);
    if (ax < 0 || ax > canvas.viewW || ay < 12 || ay > canvas.viewH - 6) return;
    const width = ctx.measureText(value).width + 18 * scale;
    if (width > canvas.viewW - 8) return;
    const clampLeft = x => Math.max(4, Math.min(canvas.viewW - width - 4, x));
    const left = clampLeft(ax - width / 2);
    const top = ay - 15 * scale;
    const step = height + gap;
    const side = width / 2 + 10 * scale;
    const spots = [[left, top], [clampLeft(ax + 10 * scale), top], [clampLeft(ax - width - 10 * scale), top],
      [left, top - step], [clampLeft(ax + 10 * scale), top - step], [clampLeft(ax - width - 10 * scale), top - step]];
    if (!minor) spots.push([left, ay + 8 * scale], [clampLeft(ax - side), top - 2 * step], [clampLeft(ax + side - width), top - 2 * step]);
    let spot = spots.find(([x, y]) => y >= 3 && y + height <= canvas.viewH - 2 && !clashes(x, y, width));
    if (!spot && minor) return;
    if (!spot) {
      let y = top;
      while (clashes(left, y, width)) y -= step;
      if (y < 3) return;
      spot = [left, y];
    }
    const [x, y] = spot;
    occupied.push({ left: x, top: y, width });
    if (Math.abs(x - left) > 1 || Math.abs(y - top) > 1) {
      const edgeY = y > ay ? y : y + height;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.max(x + 6 * scale, Math.min(x + width - 6 * scale, ax)), edgeY);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(ax - 2 * scale, ay - 2 * scale, 4 * scale, 4 * scale);
    }
    ctx.fillStyle = "#111a23f4";
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, 2 * scale, height);
    ctx.textAlign = "center";
    ctx.fillStyle = ink;
    ctx.fillText(value, x + width / 2, y + 16 * scale);
  };
}

// One row per worker. Settlers join as shelters go up (camp growth part 2), and a loaded run
// can have a different crew, so syncCrewRows() adds or drops rows to match the colony.
const rows = [];
function syncCrewRows() {
  while (rows.length > colony.workers.length) rows.pop().remove();
  rows.forEach((row, index) => {
    row.style.setProperty("--worker", colony.workers[index].color);
    row.children[1].textContent = colony.workers[index].name;
  });
  while (rows.length < colony.workers.length) {
    const index = rows.length;
    const worker = colony.workers[index];
    const button = document.createElement("button");
    button.className = "worker";
    button.style.setProperty("--worker", worker.color);
    button.innerHTML = '<span class="dot"></span><b></b><span class="energy"></span><span class="task"></span>';
    button.children[1].textContent = worker.name;
    button.onclick = () => selectCrew(index);
    byId("crew").append(button);
    rows.push(button);
  }
  if (selected >= colony.workers.length) selected = 0;
}
syncCrewRows();

let lastMessage;
// Sound and the first-run tour live in sound.js and tour.js. Both stay null where those scripts are
// absent (the node test harness), so nothing here may assume them.
let sound = null;
let tour = null;

function showInventory() {
  inspectFrontierSite(colony.pile(selectedPile) ? selectedPile : "farm");
}

byId("map-inventory").onclick = () => showInventory();
byId("map-plan").onclick = () => {
  crewSelected = true;
  showInspector("crew");
  setPlanTab(true);
  byId("plan-diagram").focus();
};
byId("inspect-destination").onclick = () => {
  const worker = colony.workers[selected];
  if (!worker.job) return;
  const job = worker.job;
  if (INTO_PILE.includes(job.purpose)) inspectFrontierSite(job.pileId ?? PRIMARY_PILE, true);
  else if (job.targetPile) inspectFrontierSite(job.targetPile, true);
  else if (job.station || job.machine) inspectFrontierSite(job.station ?? job.machine, true);
  else if (job.purpose.startsWith("farm")) inspectFrontierSite("farm", true);
  else if (job.purpose.startsWith("bench")) inspectFrontierSite("bench", true);
  else if (job.purpose === "project") inspectFrontierSite(PRIMARY_PILE, true);
};

// One clock for every player-facing time. dayTicks() is in sim seconds and follows the
// day-length pace, so the hour and the day roll over together at any pace.
function dayClock(tick = colony.tick) {
  const seconds = tick / 60;
  const length = colony.dayTicks();
  const day = Math.floor(seconds / length) + 1;
  const hour = (6 + Math.floor((seconds % length) / length * 24)) % 24;
  return { day, hour, label: `Day ${day} ${String(hour).padStart(2, "0")}:00` };
}

function refresh() {
  const { day, hour } = dayClock();
  byId("clock").textContent = `Day ${day} / ${String(hour).padStart(2, "0")}:00`;
  byId("district-title").textContent = "Frontier";
  byId("frontier-inspector").hidden = false;
  byId("worker-activity").hidden = true;
  byId("relay-plan-controls").hidden = true;
  byId("map-condition").textContent = `Seed ${colony.configuration.seed ?? "fixed"} · ${hour >= 6 && hour < 18 ? "Daylight" : "Night shift"}`;
  refreshHud(); refreshResourceBar(colony); if (typeof refreshAlerts === "function") refreshAlerts(colony);
  if (typeof refreshBuildMenu === "function") refreshBuildMenu(colony);
  if (typeof refreshBuildQueue === "function") refreshBuildQueue(colony); if (typeof refreshResearchPane === "function") refreshResearchPane(colony); if (typeof refreshCrewCard === "function") refreshCrewCard(document, colony, selected, crewSelected, (name, family) => colony.frontier && colony.setFocus(name, family) && refresh());
  refreshFrontier();
  refreshInspectorHeading();
  if (typeof refreshLedgerHud === "function") refreshLedgerHud(colony, { selected, crewSelected, hour, select: selectCrew });
  refreshRadio();
  refreshSound(hour);
}

// Ambient sound follows the colony: night or day, how many machines are running, and the
// generator. Display only; it reads the colony and changes nothing.
function refreshSound(hour) {
  if (!sound) return;
  const running = ["charcoal", "furnace"].filter(kind => colony.industryOperator?.(kind)?.job?.started).length
    + Number(Boolean(colony.fabricationOperator?.("workshop")?.job?.started));
  sound.update({
    night: hour < 6 || hour >= 18, machines: running,
    powered: colony.power?.reading?.connection === "burning", paused: paused || setupDialog.open || typeof finishScreenHolds === "function" && finishScreenHolds(document),
  });
}

function refreshRadio() {
  // A repeated line updates the top entry in place, so compare the count too or the feed would
  // never show "x2, x3…" while the same message keeps arriving.
  const top = colony.messages[0];
  const stamp = top ? `${top.tick}|${top.count ?? 1}` : null;
  if (lastMessage !== stamp) {
    if (lastMessage !== undefined) sound?.blip();
    lastMessage = stamp;
    byId("feed").replaceChildren(...colony.messages.map(({ from, message, tick, count }) => {
      const li = document.createElement("li");
      const author = document.createElement("b");
      author.textContent = from + " ";
      const day = tick === undefined ? "" : ` [${dayClock(tick).label.toLowerCase()}]`;
      li.append(author, message + (count > 1 ? ` (×${count})` : "") + day);
      return li;
    }));
    fitRadioFeed();
  }
}

// The feed used to be a fixed 169 px box, so whichever message straddled the bottom edge was
// shown cut in half. Size the box to the room the dock has, then trim it back to the bottom of
// the last message that fits whole. Older messages are still a scroll away.
function fitRadioFeed() {
  const feed = byId("feed");
  const panel = byId("dock-radio-panel");
  if (panel.hidden || !feed.children.length) return;
  feed.style.maxHeight = "none";
  const limit = parseFloat(globalThis.getComputedStyle?.(panel).maxHeight);
  const room = (Number.isFinite(limit) ? limit : Math.max(220, (globalThis.innerHeight ?? 800) * 0.55)) - 28;
  let fit = 0;
  for (const li of feed.children) {
    const bottom = li.offsetTop + li.offsetHeight;
    if (bottom > room) break;
    fit = bottom;
  }
  feed.style.maxHeight = `${Math.max(fit, feed.children[0].offsetHeight)}px`;
}
globalThis.addEventListener?.("resize", fitRadioFeed);

function pileLabel(id = PRIMARY_PILE) {
  return `Stockpile ${id.split("-").at(-1)}`;
}

function frontierDeliveryDestination(job) {
  if (job.purpose === "power-fuel") return "the generator";
  if (job.purpose === "logistics-supply") return "the fuel belt";
  if (job.purpose === "power-supply") return job.powerSite === "generator" ? "generator staging" : "power pole staging";
  if (job.purpose === "workshop-supply") return "workshop staging";
  if (job.purpose === "fabrication-input") return job.station === "bench" ? "workbench input" : "workshop input";
  if (job.purpose === "industry-supply") return INDUSTRY[job.machine].label + " staging";
  if (job.purpose === "industry-input") return INDUSTRY[job.machine].label + " input";
  if (job.purpose === "industry-sample") return "the field lab's project";
  if (job.purpose === "industry-fuel") return "furnace fuel buffer";
  if (job.purpose === "pile-supply") return `${pileLabel(job.targetPile)} staging`;
  if (job.purpose === "farm-supply") return "farm staging";
  if (job.purpose === "farm-seed") return "farm seed reserve";
  if (job.purpose === "bench-supply") return "workbench staging";
  if (job.purpose === "bench-input") return "workbench input";
  return job.purpose === "project" ? `${pileLabel()} staging` : pileLabel(job.pileId);
}

function progressBar(work, target) {
  const pct = target > 0 ? Math.min(100, Math.floor(100 * work / target)) : 0;
  const active = work > 0 && work < target;
  return `<span class="progress${active ? " active" : ""}" title="${pct}%"><span class="progress-track"><span class="progress-fill" style="width:${pct}%"></span></span></span><span class="progress-label">${pct}%</span>`;
}

function jobProgressBar(worker) {
  const job = worker.job;
  if (!job) return "";
  if (job.stage === "fabricate") {
    const recipe = FABRICATION[job.recipe];
    const scale = job.station === "workshop" ? colony.workshopEffortScale() : 1;
    return ` ${progressBar(job.work * scale, colony.workTicks(colony.fabricationWork(job)))}`;
  }
  if (job.stage === "process") {
    const recipe = INDUSTRY[job.machine];
    return ` ${progressBar(job.work, colony.workTicks(recipe.work))}`;
  }
  if (job.stage === "craft") return ` ${progressBar(job.work, colony.workTicks(CRAFT_WORK))}`;
  if (job.stage === "gather") return ` ${progressBar(job.work, colony.workTicks(105))}`;
  if (job.stage === "survey") return ` ${progressBar(job.work, colony.workTicks(60))}`;
  if (job.stage === "replant") return ` ${progressBar(job.work, colony.workTicks(TREE_PLANT_WORK))}`;
  if (job.stage === "scout") return ` ${progressBar(job.work, colony.workTicks(SCOUT_WORK))}`;
  if (job.stage === "extinguish") return ` ${progressBar(job.work, colony.workTicks(FIRE_OUT_WORK))}`;
  if (["plant", "water", "harvest"].includes(job.stage)) return ` ${progressBar(job.work, colony.workTicks(120))}`;
  if (job.stage === "build") {
    let site;
    if (job.purpose === "power-build") site = colony.powerSite(job.powerSite);
    else if (job.purpose === "logistics-build") site = colony.logistics.leg;
    else if (job.purpose === "wood-build") site = colony.logistics.wood;
    else if (job.purpose === "post-build") site = colony.market.post;
    else if (job.station === "workshop") site = colony.workshop;
    else if (job.machine) site = colony.industry[job.machine];
    else if (job.purpose === "farm") site = colony.farm;
    else if (job.purpose === "bench") site = colony.bench;
    else if (job.purpose === "pile") site = colony.pile(job.targetPile);
    else site = colony.project;
    if (site) return ` ${progressBar(site.work, colony.workTicks(180))}`;
  }
  return "";
}

function frontierJobLabel(worker) {
  const job = worker.job;
  const waiting = colony.farmWait(worker);
  if (waiting && job?.stage === "deliver" && (job.machine || job.station || INTO_PILE.includes(job.purpose) || job.purpose === "pile-supply"))
    return `${waiting}. Holding ${job.count} ${job.item} for ${frontierDeliveryDestination(job)}`;
  if (waiting) return waiting;
  if (job.purpose === "power-build") return job.powerSite === "generator" ? "Commissioning the generator" : "Commissioning a power pole";
  if (job.purpose === "logistics-build") return "Commissioning the fuel belt";
  if (job.purpose === "logistics-supply" && job.stage === "pickup") return `Collecting ${job.count} fittings for the fuel belt`;
  if (job.purpose === "logistics-supply") return `Carrying ${job.count} fittings to the fuel belt`;
  if (job.purpose === "power-fuel" && job.stage === "pickup") return `Collecting ${job.count} charcoal from the pit`;
  if (job.purpose === "power-fuel") return `Carrying ${job.count} charcoal to the generator`;
  if (job.purpose === "power-supply" && job.stage !== "gather") {
    const place = job.powerSite === "generator" ? "the generator" : "a power pole";
    return job.stage === "pickup" ? `Collecting ${job.count} ${job.item.toLowerCase()} for ${place}` : `Carrying ${job.count} ${job.item.toLowerCase()} to ${place}`;
  }
  // Trade post and caravan shipments (M5 ticket 2).
  if (job.purpose === "post-build") return "Building the trade post";
  if (job.purpose === "post-supply") return job.stage === "pickup" ? `Collecting ${job.count} ${job.item.toLowerCase()} for the trade post`
    : `Carrying ${job.count} ${job.item.toLowerCase()} to the trade post`;
  if (job.purpose === "trade-out") return job.stage === "pickup" ? `Collecting ${job.count} ${job.item.toLowerCase()} sold to the caravan`
    : `Carrying ${job.count} ${job.item.toLowerCase()} to the caravan`;
  if (job.purpose === "trade-in" && job.stage === "pickup") return `Collecting ${job.count} ${job.item.toLowerCase()} bought from the caravan`;
  if (job.purpose === "trade-return") return `Bringing ${job.count} ${job.item.toLowerCase()} back from a failed shipment`;
  if (job.stage === "fabricate") return job.started ? `Making ${FABRICATION[job.recipe].output.toLowerCase()}`
    : `Taking the ${job.station === "bench" ? "workbench" : "workshop"} operator slot`;
  if (job.stage === "build" && job.station === "workshop") return "Commissioning workshop";
  if (job.stage === "pickup" && job.purpose === "fabrication-store")
    return `Collecting ${job.count} ${job.item.toLowerCase()} from ${job.station === "bench" ? "the workbench" : "the workshop"}`;
  if (job.stage === "process") return job.started ? `Making ${colony.industryOutput(job.machine).toLowerCase()}`
    : `Taking the ${INDUSTRY[job.machine].label.toLowerCase()} operator slot`;
  if (job.stage === "build" && job.machine) return `Commissioning ${INDUSTRY[job.machine].label.toLowerCase()}`;
  if (job.stage === "pickup" && job.purpose === "industry-fuel") return `Collecting ${job.count} charcoal from the pit`;
  if (job.stage === "pickup" && job.purpose === "industry-store") return `Collecting ${job.count} alloy from the furnace`;
  if (job.stage === "build") return `Commissioning ${{ bench: "workbench", farm: "farm", project: pileLabel(), pile: pileLabel(job.targetPile) }[job.purpose]}`;
  if (job.stage === "plant") return "Planting the protected seed";
  if (job.stage === "replant") return `Planting a tree seed at (${job.tile.join(", ")})`;
  if (job.stage === "extinguish") return "Putting out the fire at the charcoal pit";
  if (job.stage === "arrive" || job.stage === "care" || job.stage === "roof") return job.stage === "care" ? colony.careLabel(job) : job.stage === "roof" ? colony.roofLabel(job) : "Walking in from the map edge to a free bed";
  if (job.stage === "lab") return colony.labJobLabel(job);
  if (job.stage === "scout") return colony.scoutLabel(job);
  if (job.stage === "road") return colony.roadLabel(job);
  if (job.stage === "cart") return colony.cartLabel(job);
  if (job.stage === "bridge") return colony.bridgeLabel(job);
  if (job.stage === "outpost" || job.purpose === "outpost" || job.purpose === "outpost-haul") return colony.outpostLabel(job);
  if (job.stage === "depot" || job.stage === "distil") return colony.motorLabel(job);
  if (job.stage === "wagon") return colony.wagonLabel(job);
  if (job.stage === "can") return colony.canLabel(job);
  if (job.purpose === "canal") return colony.canalLabel(job);
  if (job.stage === "water") return "Watering from the bank";
  if (job.stage === "harvest") return "Harvesting crops and next-cycle seed";
  if (job.stage === "craft") return job.started ? "Crafting boards" : "Taking the workbench operator slot";
  if (job.stage === "pickup") return `Collecting ${job.count} ${job.item} from ${job.purpose === "board-store"
    ? "workbench output" : ["farm-stock", "farm-meal"].includes(job.purpose) ? "farm output" : pileLabel(job.pileId)}`;
  if (job.stage === "deliver") return `Carrying ${job.count} ${job.item} to ${frontierDeliveryDestination(job)}`;
  const node = colony.nodes.find(source => source.id === job.node);
  if (job.stage === "survey") return `Surveying ${node.item} for the workshop`;
  return `Gathering ${job.count} ${job.item} at (${node.tile.join(", ")})`;
}

let frontierNodeButtons = [];
let selectedPile = PRIMARY_PILE;
let listedPiles = "";
const pilePicker = byId("frontier-pile");
pilePicker.onchange = () => {
  inspectFrontierSite(pilePicker.value);
};

function refreshFrontier() {
  if (rows.length !== colony.workers.length) syncCrewRows();
  rows.forEach((row, index) => {
    const worker = colony.workers[index];
    row.setAttribute("aria-pressed", String(crewSelected && index === selected));
    row.children[2].textContent = `${Math.round(worker.energy)}% energy`;
    // The job line gets its own block and the bar a line under it, so a long job name cannot
    // push the bar sideways over the neighbouring worker.
    // The bar goes in its own block after the job name, so the flex column puts it on a
    // second line. The name stays plain text, which keeps the cell readable to tests and
    // screen readers alike.
    // The bar sits in a block of its own, so in the narrow crew row it takes a second line
    // under the job name instead of wrapping sideways over the next worker.
    const label = frontierJobLabel(worker).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    row.children[3].innerHTML = `${label}<span class="bar">${jobProgressBar(worker)}</span>`;
  });
  const worker = colony.workers[selected];
  byId("worker-inspector-tabs").hidden = !crewSelected;
  byId("deselect-worker").hidden = !crewSelected;
  byId("worker-plan").hidden = !crewSelected || !planTabOpen;
  const goods = Object.entries(worker.cargo).filter(([, count]) => count)
    .map(([item, count]) => `${count} ${item === "Tools" ? "hand-tool kit" : item}`).join(", ");
  const household = colony.householdLabel(worker);
  byId("detail").textContent = crewSelected
    ? `${worker.name} · ${countSlots(worker.cargo)}/${FRONTIER_CAPACITY} carry slots · ${goods}${household ? ` · ${household}` : ""}`
    : "No worker selected. Click a crew member to inspect them.";
  const mood = colony.moraleLedger()[selected];
  byId("worker-morale").textContent = crewSelected ? `Morale ${mood.score} (${mood.stateLabel}): ${mood.reasons.map(reason => reason.text).join(", ")}.` : "";
  byId("access-status").textContent = "";
  byId("last-cargo-event").textContent = "";
  const job = worker.job;
  byId("inspect-destination").hidden = !crewSelected || !job || !(INTO_PILE.includes(job.purpose) || job.targetPile || job.station || job.machine
    || job.purpose.startsWith("farm") || job.purpose.startsWith("bench") || job.purpose === "project");
  const { bench, farm } = colony;
  const piles = colony.piles();
  const pile = colony.pile(selectedPile);
  const storage = pile?.inventory;
  const signature = piles.map(site => site.id).join(",");
  if (signature !== listedPiles) {
    listedPiles = signature;
    pilePicker.replaceChildren(...piles.map(site => {
      const option = document.createElement("option");
      option.value = site.id;
      option.textContent = `${pileLabel(site.id)} (${site.tile.join(", ")})`;
      return option;
    }));
  }
  pilePicker.value = selectedPile;
  byId("stockpile-picker").hidden = !piles.length;
  byId("locate-stockpile").hidden = !pile;
  byId("frontier-project").textContent = pile
    ? `${pileLabel(pile.id)} · ${pile.status} · 2 × 2 at (${pile.tile.join(", ")}), entrance (${pile.entrance.join(", ")}). ${pile.sponsor}: ${pile.reason} ${Object.entries(pile.id === PRIMARY_PILE ? STOCKPILE_COST : EXTRA_COST).map(([item, required]) => {
      const committed = pile.id === PRIMARY_PILE ? colony.projectClaims(item) : colony.stagingClaims(pile, item);
      return `${pile.staged[item]}/${required} ${item} delivered, ${committed} committed, ${required - pile.staged[item] - committed} missing`;
    }).join("; ")}. ${pile.trips} material trips.`
    : "Camp marker only. The crew has no shared storage.";
  const incoming = storage ? colony.pileClaims(pile.id, INTO_PILE) : 0;
  byId("frontier-stock").textContent = storage
    ? `${pileLabel(pile.id)} · ${countSlots(storage)}/${STOCKPILE_CAPACITY} occupied · ${incoming} incoming · ${colony.stockpileFree(pile.id)} free after reservations. ${["Wood", "Stone", "Clay", "Ore", "Boards", "Crops", "Alloy", "Fittings", "Tool kits", "Drive assemblies"].map(item =>
      `${item} ${storage[item]} on hand, ${colony.pileClaims(pile.id, OUT_OF_PILE, item, "pickup")} reserved, ${colony.pileClaims(pile.id, INTO_PILE, item)} incoming`).join(" / ")}.`
    : "Inventory opens after commissioning.";
  const commissioned = piles.filter(site => site.inventory);
  byId("stock").textContent = commissioned.length
    ? `${commissioned.length} ${commissioned.length === 1 ? "stockpile" : "stockpiles"} · ${commissioned.reduce((sum, site) => sum + countSlots(site.inventory), 0)}/${commissioned.length * STOCKPILE_CAPACITY} occupied`
    : "Campsite · no shared inventory";
  const goal = colony.boardGoalView();
  byId("frontier-board-goal").textContent = `${goal.stored}/${BOARD_GOAL} boards stored · ${goal.food.portions} carried food portions. ${goal.blocker}`;
  byId("locate-workbench").hidden = !bench;
  byId("frontier-bench").textContent = bench ? `Workbench · ${bench.status} · 2 × 1 at (${bench.tile.join(", ")}). ${bench.sponsor}: ${bench.reason} ${Object.entries(BENCH_COST).map(([item, cost]) => {
    const committed = colony.claimed("bench-supply", item);
    return `${bench.staged[item]}/${cost} ${item} staged, ${committed} committed, ${cost - bench.staged[item] - committed} missing`;
  }).join("; ")}.` : "";
  const benchOwner = colony.benchOperator();
  const operator = benchOwner?.job.stage === "craft" ? benchOwner : null;
  byId("frontier-bench-buffers").textContent = bench?.status === "commissioned"
    ? `Input ${bench.input}/${BENCH_INPUT} wood · ${colony.claimed("bench-input")} due. Output ${bench.output}/${BENCH_OUTPUT} boards · ${colony.claimed("board-store")} reserved for storage.${operator
      ? ` ${operator.name} · ${operator.job.started ? `${Math.floor(100 * operator.job.work / CRAFT_WORK)}% crafted, 2 wood in work` : "en route, 2 wood reserved"}. ${BOARDS_PER_BATCH} output slots held.` : ""}`
    : "";
  refreshIndustry();
  refreshWorkshop();
  refreshColonyGoals();
  const { forecast, need } = colony.farmView();
  byId("frontier-food").textContent = `Next 150 sim s: about ${forecast.demand} meals needed. ${forecast.portions} carried, ${forecast.berries} reachable berries, ${forecast.stock} in storage, ${forecast.farmFood} at the farm, ${forecast.expected} expected from the next harvest. Margin ${forecast.margin}.`;
  byId("frontier-farm").textContent = farm
    ? `Farm · ${farm.status === "commissioned" ? farm.crop : farm.status} · 2 × 2 at (${farm.tile.join(", ")}). ${farm.sponsor}: ${farm.reason} ${farm.staged.Wood}/${FARM_COST.Wood} wood staged, ${colony.claimed("farm-supply")} committed. Water bank at (${farm.entrance.join(", ")}). ${farm.food}/${FARM_YIELD + colony.fieldYield()} crop portions in output, ${farm.seed} protected seed${farm.plantedTick !== null ? " plus one planted" : ""}. ${farm.harvests} harvests. ${colony.fields.map(field => `Field ${field.id.split("-")[1]} at (${field.tile.join(", ")}) · ${field.status === "commissioned" ? `${field.harvests} harvests, +${FIELD_YIELD} crops each` : `${field.status}, ${Object.entries(FIELD_COST).map(([item, cost]) => `${field.staged[item]}/${cost} ${item.toLowerCase()}`).join(", ")}`}. ${field.sponsor}: ${field.reason}`).join(" ")}${colony.fields.length ? " " : ""}${need}`
    : need;
  byId("locate-farm").hidden = !farm;
  // Clearing land adds deposits, so the list is rebuilt when the count changes.
  if (frontierNodeButtons.length !== colony.nodes.length) {
    frontierNodeButtons = colony.nodes.map((node, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.onclick = () => moveCamera(...iso(...colony.nodes[index].tile));
      return button;
    });
    byId("frontier-resources").replaceChildren(...frontierNodeButtons);
  }
  const forestry = colony.forestryLine();
  byId("frontier-forestry").hidden = !forestry;
  if (byId("frontier-forestry").textContent !== forestry) byId("frontier-forestry").textContent = forestry;
  colony.nodes.forEach((node, index) => {
    const stage = node.planted !== undefined && node.readyTick !== null ? colony.groveStage(node) : null;
    const status = stage ? `${stage[0].toUpperCase()}${stage.slice(1)} · grown in ${Math.ceil((node.readyTick - colony.tick) / 60)} sim s`
      : node.remaining ? `${node.remaining}/${node.capacity} remaining`
      : node.recoveryTick === null ? "Depleted · finite" : `Depleted · recovers in ${Math.ceil((node.recoveryTick - colony.tick) / 60)} sim s`;
    const reserved = colony.nodeClaims(node);
    const label = `${node.cache ? `Cache of ${node.item.toLowerCase()}` : node.item === "Seed" ? "Wild seed" : node.item} (${node.tile.join(", ")}) · ${status}${reserved ? ` · ${reserved} claimed` : ""}${node.remaining && node.recovery ? " · renewable" : ""}${Object.hasOwn(colony.surveys, node.id) ? " · surveyed for workshop" : ""}${node.cleared !== undefined ? " · cleared land" : ""}${node.planted !== undefined ? " · planted from seed" : ""}${node.district ? ` · past the ${node.district} edge` : ""}`;
    if (frontierNodeButtons[index].textContent !== label) frontierNodeButtons[index].textContent = label;
    frontierNodeButtons[index].hidden = !node.district && !fogSeen(node.tile); // M6 Research ticket 9: none in the fog
  });
  refreshFrontierLocations();
  refreshPower();
  if (dockView === "site") refreshFrontierBuffers();
  refreshPlanDiagram(worker);
}

function refreshFrontierLocations() {
  const locations = frontierLocations();
  const picker = byId("frontier-site");
  const signature = locations.map(([key]) => key).join(",");
  if (signature !== frontierSiteSignature) {
    frontierSiteSignature = signature;
    picker.replaceChildren(...locations.map(([key, label]) => {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = label;
      return option;
    }));
  }
  if (!locations.some(([key]) => key === frontierSite)) frontierSite = "farm";
  picker.value = frontierSite;
  byId("frontier-pile-panel").hidden = !frontierSite.startsWith("stockpile-");
  for (const [key, panel] of Object.entries(frontierPanels)) byId(panel).hidden = frontierSite !== key;
  if (String(frontierSite).startsWith("pole-")) byId("frontier-power-panel").hidden = false;
  byId("frontier-industry").hidden = !["furnace", "charcoal", "kiln", "glassworks", "salvage", ...COMFORT_KINDS, ...KITCHEN_KINDS, "lab", "mast", "scout", ...PROCESS_KINDS, ...RELAY_KINDS].includes(frontierSite);
}
byId("frontier-site").onchange = () => inspectFrontierSite(byId("frontier-site").value, true);

function observerCountTable(id, label, columns, rows) {
  byId(id).innerHTML = `<table aria-label="${label}"><thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([name, ...counts]) => `<tr><th scope="row">${itemIconHtml(name, 20)}${name}</th>${counts.map(count => `<td>${count}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

const entityLinkSignatures = new Map();
function showEntityLinks(id, links) {
  const signature = JSON.stringify(links);
  if (entityLinkSignatures.get(id) === signature) return;
  entityLinkSignatures.set(id, signature);
  byId(id).replaceChildren(...links.map(({ label, site, worker, goal }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = () => {
      if (worker !== undefined) selectCrew(worker, true);
      else if (goal) showInspector("goals");
      else inspectFrontierSite(site, true);
    };
    return button;
  }));
}

function farmStorage() {
  return colony.piles().filter(pile => pile.inventory).map(pile => ({
    id: pile.id, free: colony.stockpileFree(pile.id),
    distance: colony.farm ? colony.route(colony.farm.entrance, pile.entrance)?.length ?? Infinity : Infinity,
  })).sort((a, b) => a.distance - b.distance);
}

function refreshFrontierBuffers() {
  if (frontierSite === "farm") {
    const farm = colony.farm;
    const pickups = colony.claimed("farm-stock", "Crops", "pickup") + colony.claimed("farm-meal", "Crops", "pickup");
    const transit = colony.claimed("farm-stock", "Crops", "deliver");
    observerCountTable("frontier-farm-counts", "Farm output and seed", ["Item", "Stock", "Held", "Free", "In transit"],
      [["Crops", farm?.food ?? 0, pickups, (farm?.food ?? 0) - pickups, transit],
        ["Seed", farm?.seed ?? 0, farm?.seed ?? 0, 0, colony.claimed("farm-seed", "Seed", "deliver")]]);
    const links = [];
    const destinations = new Set();
    colony.workers.forEach(({ name, job }, worker) => {
      if (job?.purpose !== "farm-stock") return;
      const destination = job.pileId ?? PRIMARY_PILE;
      destinations.add(destination);
      links.push({ label: `${name} · ${job.stage === "deliver" ? "carrying" : "collecting"} ${job.count} crops to ${pileLabel(destination)}`, worker });
    });
    if (colony.continuity.active?.targetPile) destinations.add(colony.continuity.active.targetPile);
    const storage = farmStorage();
    if (!destinations.size && storage.length) destinations.add(storage[0].id);
    for (const site of destinations) {
      const option = storage.find(entry => entry.id === site);
      links.push({ label: `${pileLabel(site)} · ${!option ? "under construction" : !Number.isFinite(option.distance)
        ? "route blocked" : `${option.free} free slots`}`, site });
    }
    if (colony.continuity.decision) links.push({ label: "Open colony goal", goal: true });
    showEntityLinks("frontier-farm-links", links);
  } else if (frontierSite.startsWith("stockpile-")) {
    const pile = colony.pile(selectedPile);
    const inventory = pile?.inventory;
    byId("frontier-stock-status").textContent = inventory
      ? `${countSlots(inventory)}/${STOCKPILE_CAPACITY} occupied · ${colony.stockpileFree(pile.id)} free after reservations` : "Inventory opens after commissioning.";
    if (inventory) observerCountTable("frontier-stock-counts", pileLabel(pile.id), ["Item", "Stock", "Held", "Free", "Due"],
      Object.keys(inventory).filter(item => !["Tools", "Rations", "Berries", "Seed", "Charcoal"].includes(item)).map(item => {
        const held = colony.pileClaims(pile.id, OUT_OF_PILE, item, "pickup");
        return [item, inventory[item], held, inventory[item] - held, colony.pileClaims(pile.id, INTO_PILE, item)];
      }));
    else byId("frontier-stock-counts").innerHTML = "";
    const links = colony.workers.flatMap(({ name, job }, worker) => {
      if (!job || (job.pileId ?? PRIMARY_PILE) !== pile?.id) return [];
      if (INTO_PILE.includes(job.purpose)) return [{ label: `${name} · ${job.count} ${job.item} incoming`, worker }];
      if (job.stage === "pickup" && OUT_OF_PILE.includes(job.purpose)) return [{ label: `${name} · ${job.count} ${job.item} reserved`, worker }];
      return [];
    });
    if (colony.continuity.active?.targetPile === pile?.id) links.push({ label: "Open colony goal", goal: true });
    showEntityLinks("frontier-stock-carriers", links);
  }
}

function refreshHud() {
  const forecast = colony.foodReserve();
  const work = colony.workers.filter(worker => worker.job);
  const routeBlocker = colony.workers.findIndex(worker =>
    worker.job && !colony.route(worker.nextTile || worker.tile, colony.jobTile(worker)));
  const backedUp = colony.farm?.food > 0 && !farmStorage().some(pile =>
    Number.isFinite(pile.distance) && pile.free > 0);
  const shortage = forecast.margin < 0;
  const blocker = shortage ? "Food at risk" : backedUp ? "Crop output backed up" : routeBlocker >= 0
    ? `${colony.workers[routeBlocker].name} · route blocked` : "No urgent blockers";
  const supply = forecast.portions + forecast.stock + forecast.farmFood + forecast.berries;
  const horizon = forecast.demand ? Math.floor(150 * supply / forecast.demand) : 150;
  const runway = horizon >= 150 ? "150+ sim s" : `≈${horizon} sim s`;
  byId("hud-food-value").textContent = runway;
  // Steward ticket 1: the plaque is the player's goal (steward-pane.js); the crew's goal is in the Goals panel.
  if (typeof refreshSteward === "function") refreshSteward(document, colony, { onStamp: () => sound?.chime?.() });
  // Workers with no haul or craft job are not idle when a goal is holding them, but with no
  // goal open they rest on routine upkeep. Say which, so the header never contradicts the crew
  // rows (it used to claim "waiting on the colony goal" while every row read "Routine upkeep").
  // The decision is always set (it falls back to "wait"), so an open goal means an active
  // follow-on goal, not just any recorded decision.
  const resting = colony.workers.filter(worker => !worker.job).length;
  const goalHeld = resting && !work.length && Boolean(colony.continuity?.active);
  byId("hud-work-value").textContent = work.length
    ? `${work.length}/${colony.workers.length} workers on a job`
    : goalHeld ? `${resting}/${colony.workers.length} waiting on the colony goal`
      : `${resting}/${colony.workers.length} on routine upkeep`;
  byId("hud-blocker-value").textContent = blocker;
  byId("hud-blocker").setAttribute("data-urgent", String(blocker !== "No urgent blockers"));
  byId("hud-food").onclick = () => inspectFrontierSite("farm", true);
  byId("hud-goal").onclick = () => {
    const where = byId("hud-goal").dataset.where;
    const target = colony.stewardGoal?.();
    if (where === "site" && target?.tile) {
      moveCamera(...iso(target.tile[0] + 0.5, target.tile[1] + 0.5));
      if (target.site) inspectFrontierSite(target.site);
    } else showInspector(where === "site" || !where ? "goals" : where);
  };
  // The operator's only input, Request spare hand-tool kit, sits inside the Workshop site view.
  // Show it on the work indicator once the crew can accept it, so it is findable without
  // hunting through locations.
  const canRequestKit = Boolean(colony.workshop) && !colony.fabrication.spareRequested && !colony.stored("Tool kits");
  if (canRequestKit) byId("hud-work-value").textContent += " · Request a spare kit";
  byId("hud-work").onclick = () => {
    if (canRequestKit) inspectFrontierSite("workshop", true);
    else showInspector("crew");
  };
  byId("hud-blocker").onclick = () => {
    if (shortage) byId("hud-food").onclick();
    else if (backedUp) inspectFrontierSite("farm", true);
    else if (routeBlocker >= 0) selectCrew(routeBlocker, true);
    else showInspector("goals");
  };
  const power = colony.previewPower();
  const link = { disconnected: "Disconnected", idle: "Idle", "fuel-starved": "Fuel starved", underpowered: "Underpowered", burning: "Burning" }[power.connection];
  // Supplied first, then demanded, matching the generator panel's wording. An idle generator
  // with no load reads "100 W of 0 W needed", not the backwards "100/0 W".
  byId("hud-power-value").textContent = colony.power.generator
    ? `${power.fuel} charcoal · ${power.supplyW} W of ${power.demandW} W needed · ${link}${power.connection === "underpowered" ? ` · work at ${power.throttle}%` : ""} · ${Math.floor(power.runwaySeconds)} sim s`
    : "No generator yet · all work by hand";
  // The strip is one thin line, so a long value is clipped on screen; the full text rides in the title.
  for (const [id, label] of [["food", "Food runway"], ["goal", "Colony goal"], ["work", "Active work"], ["blocker", "Blockers"], ["power", "Fuel and power"]]) {
    byId(`hud-${id}`).title = `${label}: ${byId(`hud-${id}-value`).textContent}`;
  }
  refreshFuelLine();
  byId("hud-power").onclick = () => {
    if (colony.power.generator) inspectFrontierSite("generator", true);
    else if (colony.workshop) inspectFrontierSite("workshop", true);
    else inspectFrontierSite("farm");
  };
}

// M4.1 fuel-line diagnostics: one chip per automated stage, plus charcoal moved per day.
// Read-only: it calls colony.fuelLineStages() and the observer-side ledger, nothing else.
const fuelStageSites = { pit: "charcoal", belt: "generator", splitter: "furnace", generator: "generator", furnace: "furnace" };
function refreshFuelLine() {
  const strip = byId("fuel-line");
  const stages = colony.fuelLineStages();
  strip.hidden = stages.every(stage => stage.state === "absent");
  if (strip.hidden) return;
  for (const stage of stages) {
    const chip = byId(`fuel-stage-${stage.id}`);
    byId(`fuel-stage-${stage.id}-state`).textContent = stage.stateLabel;
    byId(`fuel-stage-${stage.id}-detail`).textContent = stage.detail;
    chip.setAttribute("data-state", stage.state);
    chip.setAttribute("aria-label", `${stage.label}: ${stage.stateLabel}. ${stage.detail}`);
    chip.title = `${stage.label}: ${stage.stateLabel}. ${stage.detail}`;
    chip.onclick = () => inspectFrontierSite(fuelStageSites[stage.id], true);
  }
  const { today, yesterday, sinceDay } = fuelLedger.report(colony);
  const moved = count => `${count.generator + count.furnace} delivered (${count.generator} generator, ${count.furnace} furnace), ${count.pulled} loaded`;
  byId("fuel-line-moved").textContent = `Charcoal moved · day ${today.day}: ${moved(today)}`
    + (yesterday ? ` · day ${yesterday.day}: ${moved(yesterday)}` : "")
    + (sinceDay === null ? " · counting starts on the next tick" : sinceDay > 1 ? ` · counted since day ${sinceDay}` : "");
  byId("fuel-line").title = byId("fuel-line-title").title = byId("fuel-line-moved").textContent;
}

function refreshPressure() {
  byId("frontier-pressure-rows").replaceChildren(...colony.pressureLedger().map(row => {
    const item = document.createElement("li");
    item.setAttribute("data-state", row.state);
    item.textContent = `${row.label} · ${row.stateLabel}. ${row.detail}`;
    return item;
  }));
}

// The market (M5) shows once the colony has traded or holds an order. The operator can cancel
// any colony order; its escrow comes back at once.
// One line on the trade post and where the caravan is.
function marketPostLine(view) {
  const post = view.post;
  if (!post) return "No trade post yet.";
  if (post.status !== "commissioned") {
    const staged = Object.entries(post.staged).map(([item, count]) => `${count} ${item.toLowerCase()}`).join(" and ");
    return `Trade post at (${post.tile.join(", ")}) is ${post.status === "building" ? "being built" : `waiting on materials (${staged} staged)`}.`;
  }
  const caravan = view.caravan;
  return caravan.status === "camped"
    ? `The caravan is camped at the post until ${dayClock(caravan.leaveTick).label.toLowerCase()} (visit ${caravan.visits}).`
    : `Trade post open. The caravan is due ${dayClock(caravan.nextTick).label.toLowerCase()}.`;
}

function refreshMarket() {
  const view = colony.marketView();
  byId("frontier-market").hidden = !view.active;
  if (!view.active) return;
  const held = Object.entries(view.crate).filter(([, count]) => count).map(([item, count]) => `${count} ${item.toLowerCase()}`);
  byId("frontier-market-summary").textContent = `Treasury ${view.treasury} credits, ${view.escrow} held for buy orders.`
    + ` Earned ${view.earned}, spent ${view.spent}.${held.length ? ` Set aside to sell: ${held.join(", ")}.` : ""}`
    + `${view.goods.length ? ` Spare hands are making ${view.goods.map(item => item.toLowerCase()).join(" and ")} to sell.` : ""}`;
  byId("frontier-market-post").textContent = marketPostLine(view);
  // Open loads, then the last few that failed with what went wrong and who recovers it (M5 ticket 4).
  const failed = view.shipped.filter(entry => entry.status === "failed").slice(-3);
  byId("frontier-market-shipments").replaceChildren(...view.shipments.map(entry => {
    const row = document.createElement("li");
    const goods = `${entry.quantity} ${entry.item.toLowerCase()} at ${entry.price}`;
    const who = entry.status === "in-transit" ? `${entry.carrier} is carrying it` : "waiting for a carrier";
    row.textContent = `${entry.direction === "out" ? "Shipping" : "Fetching"} ${goods} ${entry.direction === "out" ? "to" : "from"} the post: ${who}.`;
    return row;
  }), ...failed.map(entry => {
    const row = document.createElement("li");
    row.setAttribute("data-status", "failed");
    row.textContent = `Failed ${dayClock(entry.failedTick).label.toLowerCase()}: ${entry.quantity} ${entry.item.toLowerCase()} `
      + `${entry.direction === "out" ? "to" : "from"} the caravan. ${entry.reason} Recovery (${entry.recoveredBy}): ${entry.recovery}`;
    return row;
  }));
  byId("frontier-market-orders").replaceChildren(...view.orders.map(order => {
    const row = document.createElement("li");
    const who = order.owner === "colony" ? "Colony" : "Caravan";
    row.textContent = `${who} ${order.side}s ${order.left} of ${order.quantity} ${order.item.toLowerCase()} at ${order.price} each`
      + `${order.minFill > 1 ? `, at least ${order.minFill} a fill` : ""}${order.expires !== null ? `, until ${dayClock(order.expires).label.toLowerCase()}` : ""}.`
      + `${order.why ? ` ${order.why}` : ""} `;
    if (order.owner === "colony") {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.textContent = "Cancel order";
      cancel.onclick = () => {
        colony.cancelOrder(order.id);
        refresh();
      };
      row.append(cancel);
    }
    return row;
  }));
  byId("frontier-market-fills").replaceChildren(...view.fills.slice().reverse().map(fill => {
    const row = document.createElement("li");
    row.textContent = `${dayClock(fill.tick).label} · ${fill.quantity} ${fill.item.toLowerCase()} at ${fill.price} (${fill.quantity * fill.price} credits), order ${fill.sell} to order ${fill.buy}.`;
    return row;
  }));
}

// The space survey shows only while the crew waits on new land.
function refreshSpace() {
  const survey = colony.spaceSurvey();
  byId("frontier-space").hidden = !survey.active;
  if (!survey.active) return;
  byId("frontier-space-summary").textContent = survey.summary;
  byId("frontier-space-options").replaceChildren(...survey.options.map(option => {
    const item = document.createElement("li");
    item.setAttribute("data-verdict", option.verdict);
    item.textContent = `${option.label} · ${option.verdictLabel}${option.needsOperator ? " (needs your approval)" : ""}. ${option.reason}`;
    return item;
  }));
}

// The expansion readiness card (space ticket 3): the crew's proposal, and the operator's choice.
function refreshDistrict() {
  const card = colony.districtCard();
  byId("frontier-district").hidden = !card;
  if (!card) return;
  const status = card.status === "declined" ? `Declined. The crew may ask again in ${card.restDays} sim day${card.restDays === 1 ? "" : "s"}.`
    : card.status === "open" ? "Open. Workers make timed trips past the edge from the waystation."
    : card.status === "approved" ? "Approved. The crew is building the waystation." : card.status === "awaiting" ? "Ready. Waiting for your approval."
      : `Not ready yet: ${card.missing.join(" and ")}.`;
  byId("frontier-district-card").textContent = `Proposal: open a new district past the ${card.edge} edge. ${card.reason} `
    + `Waystation kit at (${card.tile.join(", ")}): ${card.kit}. ${status}`;
  byId("approve-district").disabled = !card.canDecide;
  byId("decline-district").disabled = !card.canDecide;
}

// The caravan's contract (M5.7 ticket 1): the offer, and the operator's answer.
function refreshContract() {
  const card = colony.contractCard?.();
  byId("frontier-contract").hidden = !card;
  if (!card) return;
  byId("frontier-contract-card").textContent = card.history ? `${card.text} ${card.history}` : card.text;
  byId("accept-contract").disabled = !card.canDecide;
  byId("decline-contract").disabled = !card.canDecide;
}

const GOAL_KIND_LABELS = { food: "Replenish food", logistics: "Clear delivery backlog", workshop: "Build the workshop",
  "wood-yield": "Move to the next wood stand", pressure: "Relieve resource pressure", space: "Clear land",
  district: "Propose a new district", ambition: "Set a growth target", camp: "Grow the camp", trade: "Trade with the caravan",
  replant: "Replant felled stands", spirits: "Lift spirits" };

// "Day 3 14:00 · Relieve resource pressure, 0.6 days. Why: 2 tool kits owed ... Resources then: ... Result: ..."
function goalHistoryLine(goal) {
  const days = (goal.finishedTick - goal.startedTick) / 60 / colony.dayTicks();
  const head = `${dayClock(goal.finishedTick).label} · ${GOAL_KIND_LABELS[goal.kind] ?? goal.kind}, ${days < 0.05 ? "under an hour" : `${days.toFixed(1)} days`}.`;
  if (goal.why === undefined) return `${head} ${goal.outcome}`;
  return `${head} Why: ${goal.why}${goal.answer ? ` Answer: ${goal.answer}` : ""}${goal.basis ? ` Resources then: ${goal.basis}` : ""} Result: ${goal.outcome}`;
}

// Operator voice ticket 1: the crew's open question, with one button per answer.
let shownQuestion = null;
function refreshQuestion() {
  const card = colony.questionCard?.();
  const open = card?.open;
  byId("dock-goals").setAttribute("data-question", String(Boolean(open)));
  byId("frontier-question").hidden = !card || !open && !card.steer && !card.last;
  if (!card) return;
  byId("frontier-question-text").textContent = open ? `${open.from} asks: ${open.text}`
    : card.steer ? `You asked for ${card.steer.goal} first. The crew starts it when it can, until ${dayClock(card.steer.until).label.toLowerCase()}.`
      : card.last ? `Last question, ${dayClock(card.last.answeredTick).label.toLowerCase()}: ${card.last.choice}${card.last.by === "operator" ? " (your answer)." : " (no answer, so the crew went with its own pick)."}` : "";
  byId("frontier-question-status").textContent = open
    ? `Answer by ${dayClock(open.deadline).label.toLowerCase()}, or the crew goes with its recommendation.` : "";
  // Rebuild the buttons only for a new question, so a click is never lost to a redraw.
  const key = open ? JSON.stringify([open.id, open.from, open.options]) : null;
  if (shownQuestion === key) return;
  shownQuestion = key;
  byId("frontier-question-options").replaceChildren(...(open?.options ?? []).map((label, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = index === open.recommended ? `${label} (recommended)` : label;
    button.setAttribute("data-recommended", String(index === open.recommended));
    button.onclick = () => {
      if (colony.frontier && colony.answerQuestion(index)) refresh();
    };
    return button;
  }));
}

// Operator voice ticket 2: pin a priority. One button per priority; pressing the pinned one clears it.
let shownPin = null;
function refreshPin() {
  const card = colony.pinCard?.();
  byId("frontier-pin").hidden = !card || colony.continuity.startedTick === null;
  if (byId("frontier-pin").hidden) return;
  const pinned = card.pinned;
  byId("frontier-pin-text").textContent = pinned
    ? `${pinned.label} first until ${dayClock(pinned.until).label.toLowerCase()}. ${pinned.working ? "The crew is on it." : "Shortages come first, and the crew starts when there is work for it."}`
    : "Name what the camp puts first. Shortages still come before it, and it lapses after two days.";
  const key = JSON.stringify(pinned?.id ?? null);
  if (shownPin === key) return;
  shownPin = key;
  byId("frontier-pin-options").replaceChildren(...card.options.map(({ id, label }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(pinned?.id === id));
    button.onclick = () => {
      if (colony.frontier && colony.pinPriority(pinned?.id === id ? null : id)) refresh();
    };
    return button;
  }));
}

function refreshColonyGoals() {
  refreshPin();
  refreshQuestion();
  if (typeof refreshMilestones === "function") refreshMilestones(document, colony, tick => dayClock(tick).day);
  if (typeof refreshCharts === "function") refreshCharts(document, colony);
  if (typeof refreshFreight === "function") refreshFreight(document, colony, locateAlert);
  if (typeof refreshRelayEnding === "function") refreshRelayEnding(document, colony, tick => dayClock(tick).day);
  if (typeof refreshScenarioResult === "function") refreshScenarioResult(document, colony, tick => dayClock(tick).day);
  refreshPressure();
  refreshMarket();
  refreshSpace();
  refreshDistrict();
  refreshContract();
  const { active, decision, history } = colony.continuity;
  byId("frontier-continuity").hidden = !decision;
  if (!decision) return;
  const label = decision.chosen === "food" ? "Replenish food" : decision.chosen === "expand" ? "Add storage"
    : decision.chosen === "clear" ? "Clear delivery backlog" : decision.chosen === "ambition" ? "Set a growth target"
    : decision.chosen === "wood-yield" ? "Move to the next wood stand"
    : decision.chosen === "pressure" ? "Relieve resource pressure"
    : decision.chosen === "space" ? "Clear land"
    : decision.chosen === "district" ? "Propose a new district"
    : decision.chosen === "camp" ? "Grow the camp"
    : decision.chosen === "trade" ? "Trade with the caravan"
    : decision.chosen === "replant" ? "Replant felled stands"
    : decision.chosen === "spirits" ? "Lift spirits" : "Routine upkeep";
  byId("frontier-goal-current").textContent = `${label}. ${decision.why}`;
  const facts = decision.evidence;
  // A growth choice rests on wood, ore and power, not on meals and storage slots.
  const growth = GROWTH_GOALS.includes(decision.chosen) || decision.chosen === "wait" && colony.pressureLedger().some(row => row.state === "dry");
  byId("frontier-goal-evidence").textContent = growth ? `${dayClock(decision.tick).label} · ${decision.trigger}. ${colony.growthBasis()}`
    : `${dayClock(decision.tick).label} · ${decision.trigger}. ${facts.carried} meals carried, ${facts.reachableFood} at reachable facilities, ${facts.berries} forage, forecast margin ${facts.margin}. ${facts.pending} items awaiting a pickup, ${facts.free} reachable storage slots.${facts.blockedFor ? ` Capacity blocked for ${Math.floor(facts.blockedFor / 60)} sim s.` : ""}${facts.harvestTick !== null ? ` Next crop due ${dayClock(facts.harvestTick).label.toLowerCase()}.` : ""}${active?.targetPile ? ` Project ${pileLabel(active.targetPile)}.` : ""}`;
  const opened = active && `Opened ${dayClock(active.startedTick).label.toLowerCase()}${active.why !== undefined ? ` because: ${active.why}` : "."}${active.answer ? ` Answer: ${active.answer}` : ""}`;
  byId("frontier-goal-start").textContent = !active ? "" : active.basis ? `${opened} Resources then: ${active.basis}`
    : `${opened} At the start: ${active.evidence.carried} meals carried, ${active.evidence.pending} items waiting and ${active.evidence.free} reachable storage slots.`;
  const rows = lines => lines.map(line => {
    const row = document.createElement("li");
    row.textContent = line;
    return row;
  });
  byId("frontier-goal-choices").replaceChildren(...rows(decision.choices.map(choice =>
    `${choice.action} · ${choice.feasible ? "Available" : "Blocked"}. ${choice.reason}`)));
  byId("frontier-goal-history").replaceChildren(...rows(history.slice().reverse().map(goalHistoryLine)));
}

function refreshWorkshop() {
  const visible = Boolean(colony.map.sites.workshop);
  byId("frontier-workshop-section").hidden = !visible;
  if (!visible) return;
  const { site, bills, operator, waiting } = colony.workshopView();
  const drives = colony.stored("Drive assemblies");
  const forecast = site && !drives ? ` Production plan: ${colony.industryBatchTarget("furnace") * 2} alloy and ${FITTINGS_BATCH_TARGET * FABRICATION.fittings.count} fittings across the build and first drive.` : "";
  const kits = colony.stored("Tool kits");
  byId("frontier-workshop-goal").textContent = `${drives}/1 drive assembly stored. The workshop makes drive assemblies for future machinery.${forecast} ${waiting}`;
  byId("locate-workshop").hidden = !site;
  const materials = bills.map(({ item, needed, staged, committed, stock }) =>
    `${item} ${staged}/${needed} staged, ${committed} committed, ${stock} available in storage`).join(" · ");
  const workshopProgress = operator ? ` ${operator.name} · ${Math.floor(operator.job.work / FABRICATION.drive.work * 100)}% · 1 output slot held.` : "";
  const buffers = site?.status === "commissioned"
    ? ` Drive recipe 2 alloy + 2 fittings. ${Object.entries(site.input).map(([item, amount]) =>
      `${item} ${amount}, ${colony.fabricationClaims("workshop", "fabrication-input", item)} incoming`).join(" · ")}.
      Output ${site.output["Drive assemblies"]}/${WORKSHOP_OUTPUT}, ${colony.fabricationClaims("workshop", "fabrication-store", "Drive assemblies", "pickup")} reserved.${workshopProgress}` : "";
  byId("frontier-workshop").textContent = `${site ? `3 × 2 at (${site.tile.join(", ")}) · ${site.status}. Proposed by ${site.sponsor}. ${site.reason} ` : ""}${materials}.${buffers}`;
  const benchOperator = colony.benchOperator();
  const job = benchOperator?.job;
  const advanced = job?.stage === "fabricate" ? FABRICATION[job.recipe] : null;
  const benchProgress = advanced
    ? ` ${benchOperator.name} · ${Math.floor(job.work / advanced.work * 100)}% · ${advanced.count} output slots held.`
    : benchOperator ? ` ${benchOperator.name} holds the workbench slot for boards.` : "";
  const benchInput = Object.entries(colony.fabrication.input).map(([item, amount]) =>
    `${item} ${amount}, ${colony.fabricationClaims("bench", "fabrication-input", item)} incoming`).join(" · ");
  const benchOutput = Object.entries(colony.fabrication.output).map(([item, amount]) =>
    `${item} ${amount}, ${colony.fabricationClaims("bench", "fabrication-store", item, "pickup")} reserved`).join(" · ");
  byId("frontier-fabrication").textContent = `Workbench recipes use 2 alloy → 4 fittings · 1 alloy + 1 board → 1 hand-tool kit.
    Input ${benchInput}. Output ${benchOutput}.${benchProgress} ${kits ? "Spare hand-tool kit stored."
      : colony.fabrication.kitsUsed ? `${colony.fabrication.kitsUsed} kit${colony.fabrication.kitsUsed === 1 ? "" : "s"} fitted to replace worn tools.`
      : colony.fabrication.spareRequested ? "Spare kit requested." : "No spare kit requested."}${colony.kitShortfall()
      ? ` ${colony.kitShortfall()} more kit${colony.kitShortfall() === 1 ? "" : "s"} needed for worn tools.` : ""}`;
  byId("request-tool-kit").disabled = colony.fabrication.spareRequested || kits > 0;
}

byId("approve-district").onclick = () => {
  if (colony.frontier && colony.approveDistrict()) refresh();
};
byId("decline-district").onclick = () => {
  if (colony.frontier && colony.declineDistrict()) refresh();
};
byId("accept-contract").onclick = () => {
  if (colony.frontier && colony.acceptContract()) refresh();
};
byId("decline-contract").onclick = () => {
  if (colony.frontier && colony.declineContract()) refresh();
};
byId("locate-district").onclick = () => {
  if (colony.frontier && colony.district) moveCamera(...iso(...colony.district.site.entrance));
};
byId("request-tool-kit").onclick = () => {
  if (colony.frontier && colony.requestSpareTool()) refresh();
};
byId("locate-workshop").onclick = () => {
  if (colony.frontier && colony.workshop) moveCamera(...iso(...colony.workshop.entrance));
};
byId("locate-generator").onclick = () => {
  const site = colony.power?.generator;
  if (site) {
    inspectFrontierSite("generator", true);
  }
};
byId("locate-pole").onclick = () => {
  const pole = colony.power?.poles.find(site => site.id === frontierSite) ?? colony.power?.poles[0];
  if (pole) inspectFrontierSite(pole.id, true);
};

function frontierLegText() {
  const leg = colony.logistics?.leg;
  if (!leg) return colony.logistics?.skipped ? " No fuel-belt path inside a pole square." : "";
  if (leg.status !== "commissioned") return ` Fuel belt ${leg.status}, fittings ${leg.staged.Fittings}/2.`;
  const cargo = leg.belt.filter(Boolean).length + (leg.inserter.cargo ? 1 : 0);
  const word = { idle: "idle", picking: "picking", carrying: "carrying", dropping: "dropping", blocked: "blocked", unpowered: "unpowered" }[leg.inserter.state];
  return ` Fuel belt ${word}, ${cargo} charcoal held. ${LEG_WATTS} W while it moves.`;
}

// M4 brownout: what a shortfall does to each load, and whether the pit owes the generator a refill batch.
function powerBrownoutText(reading) {
  const refill = colony.generatorRefillBatches() ? ` Under ${GENERATOR_REFILL} charcoal in or on the way: the pit owes a refill batch.` : "";
  if (reading.connection !== "underpowered" && reading.connection !== "fuel-starved") return refill;
  const loads = [["workshop", reading.allocatedW, WORKSHOP_WATTS], ["fuel belt", reading.legAllocatedW, LEG_WATTS],
    ["pit", reading.pitAllocatedW, PIT_WATTS], ["splitter", reading.splitterAllocatedW, SPLITTER_WATTS]];
  const asked = { workshop: reading.loadsW.workshop, "fuel belt": reading.loadsW.leg, pit: reading.loadsW.pit, splitter: reading.loadsW.splitter };
  const shares = loads.filter(([id]) => asked[id] > 0)
    .map(([id, watts, full]) => `${id} ${watts}/${full} W`).join(", ");
  return ` Brownout: work runs at ${reading.throttle}% (${shares}).${refill}`;
}

function refreshPower() {
  const reading = colony.previewPower();
  const generator = colony.power.generator;
  const link = { disconnected: "Disconnected", idle: "Idle", "fuel-starved": "Fuel starved", underpowered: "Underpowered", burning: "Burning" }[reading.connection];
  const poles = colony.power.poles.length;
  byId("frontier-power").textContent = generator
    ? `Generator at (${generator.tile.join(", ")}) · ${generator.status}. Fuel ${reading.fuel}/${reading.fuelBuffer}. Burn remainder ${reading.burnWt} watt-ticks. ${reading.supplyW} W supplied, ${reading.demandW} W demanded, ${reading.spareW} W spare when the workshop draws. ${link}.${powerBrownoutText(reading)} Runway ${Math.floor(reading.runwaySeconds)} sim s at 60 W.${reading.warn ? " Low fuel, under 6000 J." : ""} ${poles} power pole${poles === 1 ? "" : "s"}.${frontierLegText()}`
    : "No generator yet. The workshop stays on hand work until a power pole covers it.";
  byId("locate-generator").hidden = !generator;
  byId("locate-pole").hidden = !poles;
}

function refreshIndustry() {
  const visible = Boolean(colony.map.sites.furnace);
  byId("frontier-industry").hidden = !visible;
  if (!visible) return;
  byId("frontier-alloy").textContent = `${colony.stored("Alloy")} alloy in storage · ${colony.industry.furnace?.batches ?? 0}/${colony.industryBatchTarget("furnace")} smelting batches for current demand.`;
  for (const kind of Object.keys(INDUSTRY)) {
    const { site, recipe, operator, waiting } = colony.industryView(kind);
    byId(`locate-${kind}`).hidden = !site;
    const panel = byId(`frontier-${kind}`);
    if (!site) {
      panel.textContent = waiting;
      continue;
    }
    const location = `2 × 2 at (${site.tile.join(", ")}) · Loading (${site.entrance.join(", ")})`;
    if (site.status !== "commissioned") {
      const materials = Object.entries(recipe.cost).map(([item, cost]) => {
        const claimed = colony.industryClaims(kind, "industry-supply", item);
        return `${site.staged[item]}/${cost} ${item} staged, ${claimed} committed, ${cost - site.staged[item] - claimed} missing`;
      }).join(" · ");
      panel.textContent = `${location}. ${site.sponsor}: ${site.reason} ${materials}. ${waiting}`;
      continue;
    }
    if (kind === "jetty" || kind === "lab" || kind === "mast" || kind === "scout" || PROCESS_KINDS.includes(kind) || RELAY_KINDS.includes(kind)) {
      panel.textContent = `${location}. ${waiting}`;
      continue;
    }
    const input = colony.industryInput(kind);
    const incoming = colony.industryClaims(kind, "industry-input", input);
    const fuelItem = industryFuelItem(kind);
    const fuelDue = colony.industryClaims(kind, "industry-fuel", fuelItem);
    const outgoing = kind === "charcoal" ? colony.industryClaims("furnace", "industry-fuel", "Charcoal", "pickup")
      : colony.industryClaims(kind, "industry-store", colony.industryOutput(kind), "pickup");
    const fuel = recipe.fuel ? ` · ${fuelItem} fuel ${site.fuel}/${FURNACE_FUEL}, ${fuelDue} incoming` : "";
    const pct = operator ? Math.floor(100 * operator.job.work / recipe.work) : 0;
    const made = industryBatchOut(kind);
    const progressText = operator ? `${operator.name} · ${pct}% · ${made} output slots held` : "No operator";
    const progressHTML = operator ? `${operator.name}${jobProgressBar(operator)} · ${made} output slots held` : "No operator";
    const baseText = `${location}. ${industryBatchIn(kind)} ${input}${recipe.fuel ? ` + ${recipe.fuel} ${fuelItem}` : ""} → ${made} ${colony.industryOutput(kind)}. Input ${site.input}/${INDUSTRY_INPUT}, ${incoming} incoming${fuel}. Output ${site.output}/${industryOutputCap(kind)}, ${outgoing} reserved.`;
    panel.textContent = `${baseText} ${progressText}. ${waiting}`;
    panel.innerHTML = `${baseText} ${progressHTML}. ${waiting}`;
  }
}

for (const kind of Object.keys(INDUSTRY)) byId(`locate-${kind}`).onclick = () => {
  const site = colony.frontier && colony.industry[kind];
  if (site) moveCamera(...iso(...site.entrance));
};

byId("locate-stockpile").onclick = () => {
  const pile = colony.frontier && colony.pile(selectedPile);
  if (pile) moveCamera(...iso(...pile.entrance));
};
byId("locate-workbench").onclick = () => {
  if (colony.frontier && colony.bench) moveCamera(...iso(...colony.bench.entrance));
};
byId("locate-farm").onclick = () => {
  if (colony.frontier && colony.farm) moveCamera(...iso(...colony.farm.entrance));
};

const planHistory = byId("plan-history");
const planPanel = byId("worker-plan");
const pinnedPlans = new Map();
let planTabOpen = false;
let planTextMode = false;
let diagramSignature = "";
let historySignature = "";

function setPlanTab(open) {
  planTabOpen = open;
  planPanel.hidden = !open;
  byId("worker-activity").hidden = Boolean(open || colony.frontier);
  byId("worker-plan-tab").setAttribute("aria-pressed", String(open));
  byId("worker-activity-tab").setAttribute("aria-pressed", String(!open));
  refreshPlanDiagram(colony.workers[selected]);
}

byId("worker-plan-tab").onclick = () => setPlanTab(true);
byId("worker-activity-tab").onclick = () => setPlanTab(false);
byId("plan-text-view").onclick = () => {
  planTextMode = !planTextMode;
  byId("plan-text-view").setAttribute("aria-pressed", String(planTextMode));
  refreshPlanDiagram(colony.workers[selected]);
};
planHistory.onchange = () => {
  const worker = colony.workers[selected];
  pinnedPlans.set(worker.name, planHistory.value);
  refreshPlanDiagram(worker);
};

function refreshPlanDiagram(worker) {
  if (!planTabOpen) return;
  if (colony.frontier) {
    diagramSignature = "";
    const wait = colony.waitStatus(worker);
    if (!worker.job && ["routine-upkeep", "follow-on-goal", "resource-pressure"].includes(wait?.reason)) {
      byId("plan-diagram").textContent = colony.continuity.decision?.why ?? wait.label;
      return;
    }
    const farmWork = worker.job?.purpose.startsWith("farm") || (!worker.job && colony.farm);
    if (worker.job?.station && ["bench", "workshop"].includes(worker.job.station)) {
      byId("plan-diagram").textContent = `${frontierJobLabel(worker)}. ${colony.workshopView().waiting}`;
      return;
    }
    if (worker.job?.machine) {
      const { site, waiting } = colony.industryView(worker.job.machine);
      byId("plan-diagram").textContent = `${frontierJobLabel(worker)}. ${site.reason} ${waiting}`;
      return;
    }
    const targetPile = worker.job?.targetPile && colony.pile(worker.job.targetPile);
    if (targetPile) {
      byId("plan-diagram").textContent = `${frontierJobLabel(worker)}. ${targetPile.reason}`;
      return;
    }
    const reason = (farmWork ? colony.farm?.reason : colony.bench?.reason) ?? colony.project?.reason ?? "Assess supplies near the camp.";
    byId("plan-diagram").textContent = `${frontierJobLabel(worker)}. ${reason} ${farmWork ? colony.farmView().need : colony.boardGoalView().blocker}`;
    return;
  }
}

const speedControl = byId("speed");
const paceDayControl = byId("pace-day");
const paceBatchControl = byId("pace-batch");
const paceUrgencyControl = byId("pace-urgency");
const lagStatus = byId("simulation-lag");
let lastFrame;
let lagUntil = 0;
let nextRefresh = 0;
let speed = Number(speedControl.value);

byId("pause").onclick = () => {
  paused = !paused;
  lastFrame = undefined;
  byId("pause").textContent = paused ? "Resume" : "Pause";
  if (paused) lagStatus.hidden = true;
};

speedControl.onchange = () => {
  speed = Number(speedControl.value);
  lastFrame = undefined;
};
// Keep the controls and the colony in step. A reload or a load restores the run's own pace.
function showPace() {
  const code = colony.configuration.mapSettings ? ` / map code ${mapCode(colony.configuration.mapSettings)}` : "";
  const { dayLength, batchDuration, urgency } = colony.pace;
  paceDayControl.value = String(dayLength);
  paceBatchControl.value = String(batchDuration);
  paceUrgencyControl.value = String(urgency);
}
paceDayControl.onchange = () => {
  colony.setPace({ dayLength: Number(paceDayControl.value) });
  showConfiguration();
};
paceBatchControl.onchange = () => {
  colony.setPace({ batchDuration: Number(paceBatchControl.value) });
  showConfiguration();
};
paceUrgencyControl.onchange = () => {
  colony.setPace({ urgency: Number(paceUrgencyControl.value) });
  showConfiguration();
};

function resetFrameTiming() {
  lastFrame = undefined;
  frameClock.reset();
  lagUntil = 0;
  lagStatus.hidden = true;
}

document.addEventListener("visibilitychange", resetFrameTiming);

const saveStatus = byId("save-status");
const importButton = byId("import-save");
const importFile = byId("save-file");
const setupDialog = byId("colony-setup");
const setupSeed = byId("setup-seed");
const setupStatus = byId("setup-status");
const activeSetup = byId("active-setup");
let setupAction;
let previewColony;
let previewKey;
let lastFrontierSize = "standard";
let lastPatchSettings = FRONTIER_PATCH_DEFAULTS;
let draftPatches;
const setupSize = byId("setup-size");
const setupResource = byId("setup-resource");
const patchInputs = Object.fromEntries(Object.keys(FRONTIER_PATCH_AXES).map(axis => [axis, byId(`setup-patch-${axis}`)]));

// Map generator v8 setup (ticket 5): presets, grouped sliders and a map code over mapgenSettings.
const setupGenerator = byId("setup-generator");
let draftWorld;
const WORLD_GROUPS = [["Land and water", ["water", "lakeSize", "roughness"]], ["The wilds", ["trees", "cliffs"]], ["Your start", ["start"]]];
const worldInputs = {};
const worldMode = () => setupGenerator.value === "8";

function buildWorldControls() {
  byId("setup-presets").replaceChildren(...Object.entries(MAPGEN_PRESETS).map(([name, preset]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.preset = name;
    button.textContent = preset.label;
    button.onclick = () => {
      draftWorld = mapgenPreset(name, setupSeed.valueAsNumber >= 0 ? setupSeed.valueAsNumber : 197);
      draftWorld = mapgenSettings({ ...draftWorld, size: setupSize.value });
      syncWorldControls();
      updateSetup();
    };
    return button;
  }));
  byId("setup-world-sliders").replaceChildren(...WORLD_GROUPS.map(([title, keys]) => {
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = title;
    group.append(legend, ...keys.map(key => {
      const [label, min, max] = MAPGEN_SLIDERS[key];
      const row = document.createElement("label");
      const text = document.createElement("span");
      const value = document.createElement("span");
      const input = document.createElement("input");
      text.append(label + " ", value);
      Object.assign(input, { type: "range", min: String(min), max: String(max), step: "1" });
      input.oninput = () => {
        draftWorld = mapgenSettings({ ...draftWorld, [key]: input.valueAsNumber });
        syncWorldControls();
        updateSetup();
      };
      row.append(text, input);
      worldInputs[key] = { input, value };
      return row;
    }));
    return group;
  }));
}

function worldPresetName() {
  const code = mapCode(draftWorld);
  return Object.keys(MAPGEN_PRESETS).find(name => mapCode(mapgenSettings({ ...mapgenPreset(name), seed: draftWorld.seed, size: draftWorld.size })) === code);
}

function syncWorldControls() {
  if (!draftWorld) return;
  const unit = key => key === "start" ? " tiles" : "%";
  for (const [key, { input, value }] of Object.entries(worldInputs)) {
    input.value = String(draftWorld[key]);
    value.textContent = `${draftWorld[key]}${unit(key)}`;
  }
  const active = worldPresetName();
  for (const button of byId("setup-presets").children) button.setAttribute("aria-pressed", String(button.dataset.preset === active));
  byId("setup-preset-why").textContent = active ? MAPGEN_PRESETS[active].why : "Custom world: your own mix of presets and sliders.";
  // The per-resource sliders below belong to the same world, so they follow the settings.
  draftPatches = Object.fromEntries(Object.entries(draftWorld.patchSettings).map(([item, settings]) => [item, { ...settings }]));
  syncPatchControls();
  byId("setup-code").value = mapCode(draftWorld);
}

function showWorldMode() {
  const on = worldMode();
  byId("setup-world").hidden = !on;
  // Large and Huge are New world (v8) sizes; Classic keeps its three.
  for (const id of ["setup-size-large", "setup-size-huge"]) byId(id).disabled = !on;
  if (!on && ["large", "huge"].includes(setupSize.value)) setupSize.value = "expansive";
  if (on && !draftWorld) draftWorld = mapgenPreset("standard", setupSeed.valueAsNumber >= 0 ? setupSeed.valueAsNumber : 197);
  if (on) syncWorldControls();
}

function syncPatchControls() {
  for (const [axis, input] of Object.entries(patchInputs)) {
    input.value = String(draftPatches[setupResource.value][axis]);
    byId(`setup-patch-${axis}-value`).textContent = `${input.value}%`;
  }
}

function exportCurrentSave() {
  const blob = new Blob([colony.exportSave()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `aftervolt-tick-${colony.tick}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  saveStatus.textContent = `Exported colony at tick ${colony.tick}.`;
  return saveStatus.textContent;
}
byId("export-save").onclick = exportCurrentSave;
byId("setup-export").onclick = () => { setupStatus.textContent = exportCurrentSave(); };

function showConfiguration() {
  const { seed, generatorVersion, scenario } = colony.configuration;
  const generated = colony.configuration.terrain === "frontier-generated";
  const terrainLabel = generated ? `generated ${colony.map.width} × ${colony.map.height} tiles` : "fixed terrain";
  byId("session-map").textContent = `Frontier · ${generated ? terrainLabel : "Fixed terrain"}`;
  byId("map-help").textContent = "Drag to pan, scroll to zoom. Select a worker, stockpile, or resource node.";
  const abundance = colony.configuration.patchSettings ? Object.entries(colony.configuration.patchSettings)
    .map(([item, { frequency, size, richness }]) => ` / ${item} ${frequency}% frequency, ${size}% size, ${richness}% richness`).join("")
    : generated ? Object.entries(FRONTIER_SLIDERS)
    .filter(([key]) => Object.hasOwn(colony.configuration, key))
    .map(([key, [item]]) => ` / ${item.toLowerCase()} ${colony.configuration[key]}`).join("") : "";
  const code = colony.configuration.mapSettings ? ` / map code ${mapCode(colony.configuration.mapSettings)}` : "";
  const { dayLength, batchDuration, urgency } = colony.pace;
  const paceLabel = [`day ${dayLength}`, `batch ${batchDuration}`, `urgency ${urgency}`].join(", ");
  activeSetup.value = `Frontier / ${terrainLabel} / seed ${seed} / version ${generatorVersion} / ${SCENARIO_NAMES[scenario]}${colony.scenario() ? ` / ${colony.scenario().label}` : ""}${abundance}${code} / pace ${paceLabel}`;
}

function replaceColony(replacement) {
  colony = replacement;
  if (selected >= colony.workers.length) selected = 0;
  if (colony.configuration.terrain === "frontier-generated") {
    lastFrontierSize = colony.configuration.size;
    if (colony.configuration.patchSettings) lastPatchSettings = colony.configuration.patchSettings;
  }
  frameClock.colony = colony;
  terrainView = undefined;
  structureSprites = undefined;
  hoveredSite = undefined;
  mapHover = null;
  frontierNodeButtons = [];
  selectedPile = PRIMARY_PILE;
  listedPiles = "";
  frontierSiteSignature = "";
  frontierSite = "farm";
  showInspector("crew", false);
  home();
  pinnedPlans.clear();
  resetFrameTiming();
  // The pace and crew panels do not exist yet while the page is still loading, when a saved
  // run is resumed. The first refresh() after load paints them.
  if (typeof showPace === "function" && byId("pace-batch")) showPace();
  if (typeof showConfiguration === "function") showConfiguration();
  if (typeof refresh === "function") refresh();
  if (typeof render === "function") render();
}

function openSetup(action) {
  setupAction = action;
  byId("session-menu").open = false;
  setupSeed.value = String(colony.configuration.seed);
  setupSize.value = lastFrontierSize;
  setupResource.value = "Wood";
  draftPatches = Object.fromEntries(Object.entries(lastPatchSettings).map(([item, settings]) => [item, { ...settings }]));
  setupGenerator.value = "8";
  draftWorld = undefined;
  if (!worldInputs.water) buildWorldControls();
  showWorldMode();
  syncPatchControls();
  const restart = action === "restart";
  byId("setup-fields").hidden = action !== "new";
  byId("setup-seed-help").hidden = action !== "new";
  setupSeed.readOnly = restart;
  const title = restart ? "Restart colony" : "New Colony";
  byId("setup-title").textContent = title;
  byId("setup-confirm").textContent = restart ? title : "Start colony";
  setupStatus.textContent = "";
  (byId("colony-scenario").onchange ?? refreshSetup)(); // a picked scenario re-applies its world (scenario-pane.js)
  setupDialog.showModal();
  resetFrameTiming();
}

function draftConfiguration() {
  if (worldMode()) {
    // The seed and size boxes win, as in every other version; the rest comes from the world settings.
    const mapSettings = { ...draftWorld, seed: setupSeed.valueAsNumber, size: setupSize.value, patchSettings: draftPatches };
    return { scenario: "frontier", terrain: "frontier-generated", generatorVersion: 8, seed: mapSettings.seed, size: mapSettings.size,
      patchSettings: draftPatches, mapSettings, stakes: true, contracts: true, ...MORE_TO_BUILD };
  }
  return {
    scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
    seed: setupSeed.valueAsNumber, size: setupSize.value, patchSettings: draftPatches, stakes: true, contracts: true, ...MORE_TO_BUILD,
  };
}

function drawSetupPreview(map) {
  const view = byId("setup-preview-map");
  view.height = Math.ceil(view.width * map.height / map.width);
  paintFrontierPreview(view.getContext("2d"), map, view.width, { resources: byId("setup-overlay").checked });
  const [x, y] = map.camp;
  const summary = `${map.width} × ${map.height} playable tiles`;
  byId("setup-totals").textContent = map.biomeLegend ? `${summary}. ${map.biomeLegend.join(", ")}.` : summary;
  const limits = [];
  byId("setup-yields").replaceChildren(...Object.entries(map.patchStats).map(([item, result]) => {
    const label = document.createElement("li");
    label.textContent = `${item} · ${result.patches} patches · ${result.sites} sites · ${result.yield} ${item === "Forage" ? "portions" : "units"}`;
    if (result.limitedPatches) limits.push(`${item} placed ${result.patches} of ${result.requestedPatches} patches`);
    if (result.clippedFootprints) limits.push(`${item} has ${result.clippedFootprints} smaller patches`);
    return label;
  }));
  byId("setup-patch-limits").textContent = limits.length
    ? `Reachable land, patch spacing, and reserved build space limited placement. ${limits.join("; ")}.` : "";
  view.setAttribute("aria-label", `Frontier map preview. ${summary}. Camp at ${x}, ${y}.`);
}

function refreshSetup() {
  const restart = setupAction === "restart";
  const confirm = byId("setup-confirm");
  byId("setup-preview").hidden = true;
  confirm.disabled = false;
  if (restart) {
    byId("setup-map").textContent = activeSetup.value;
    return;
  }
  byId("setup-map").textContent = "Frontier";
  byId("setup-seed-help").textContent = "Reroll changes the camp, shoreline, and deposits at the selected size.";
  const config = scenarioConfiguration(draftConfiguration(), byId("colony-scenario").value);
  const key = JSON.stringify(config);
  if (key !== previewKey) {
    previewKey = key;
    previewColony = null;
    try {
      if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 0xffffffff)
        throw new Error("Enter a seed from 0 to 4294967295.");
      const map = frontierMap(config);
      drawSetupPreview(map);
      setupStatus.textContent = map.error;
      if (!map.error) previewColony = new FrontierColony(config, map);
    } catch (error) {
      setupStatus.textContent = error.message;
      byId("setup-totals").textContent = "";
    }
  }
  byId("setup-preview").hidden = !byId("setup-totals").textContent;
  confirm.disabled = !previewColony;
}

byId("restart-colony").onclick = () => openSetup("restart");
byId("new-colony").onclick = () => openSetup("new");
byId("setup-cancel").onclick = () => setupDialog.close();
setupDialog.oncancel = event => {
  event.preventDefault();
  setupDialog.close();
};
setupDialog.onclose = () => {
  previewColony = undefined;
  previewKey = undefined;
  resetFrameTiming();
};
const updateSetup = () => {
  if (worldMode() && draftWorld && Number.isInteger(setupSeed.valueAsNumber) && setupSeed.valueAsNumber >= 0 && setupSeed.valueAsNumber <= 0xffffffff) {
    draftWorld = mapgenSettings({ ...draftWorld, seed: setupSeed.valueAsNumber, size: setupSize.value });
    byId("setup-code").value = mapCode(draftWorld);
  }
  if (setupAction !== "restart") setupStatus.textContent = "";
  previewKey = undefined;
  refreshSetup();
};
setupSeed.oninput = updateSetup;
setupSize.onchange = updateSetup;
setupGenerator.onchange = () => { showWorldMode(); updateSetup(); };
if (typeof wireScenarioPicker === "function") wireScenarioPicker(document, updateSetup);
byId("setup-overlay").onchange = updateSetup;
setupResource.onchange = syncPatchControls;
for (const [axis, input] of Object.entries(patchInputs)) input.oninput = () => {
  draftPatches[setupResource.value][axis] = input.valueAsNumber;
  byId(`setup-patch-${axis}-value`).textContent = `${input.value}%`;
  if (worldMode()) { draftWorld = mapgenSettings({ ...draftWorld, patchSettings: draftPatches }); syncWorldControls(); }
  updateSetup();
};
// Pasting a map code loads the whole world; a bad code says why and changes nothing.
byId("setup-code").onchange = () => {
  try {
    draftWorld = parseMapCode(byId("setup-code").value);
    setupSeed.value = String(draftWorld.seed);
    setupSize.value = draftWorld.size;
    syncWorldControls();
    updateSetup();
    setupStatus.textContent = "";
  } catch (error) {
    setupStatus.textContent = error.message;
  }
};
byId("setup-code-copy").onclick = async () => {
  const code = byId("setup-code");
  try {
    await navigator.clipboard.writeText(code.value);
    setupStatus.textContent = "Copied the map code.";
  } catch {
    code.focus();
    code.select();
    setupStatus.textContent = "Code selected. Press Ctrl+C to copy.";
  }
};
byId("reroll-seed").onclick = () => {
  const next = crypto.getRandomValues(new Uint32Array(1))[0];
  setupSeed.value = String(next === setupSeed.valueAsNumber ? (next + 1) >>> 0 : next);
  updateSetup();
};
byId("copy-setup").onclick = async () => {
  try {
    await navigator.clipboard.writeText(activeSetup.value);
    saveStatus.textContent = "Copied active settings.";
  } catch {
    activeSetup.focus();
    activeSetup.select();
    saveStatus.textContent = "Settings selected. Press Ctrl+C to copy.";
  }
};

byId("setup-form").onsubmit = event => {
  event.preventDefault();
  let replacement;
  try {
    if (setupAction === "new") {
      refreshSetup();
      if (!previewColony) return;
      replacement = previewColony;
    } else {
      replacement = new Colony(colony.configuration);
    }
  } catch (error) {
    setupStatus.textContent = error.message;
    return;
  }
  replaceColony(replacement);
  home();
  setupDialog.close();
  saveStatus.textContent = setupAction === "restart" ? "Colony restarted." : "New colony started.";
};

// A run used to live only in the tab: closing or reloading the page threw it away and started a
// fresh seed 197 colony. Keep the latest run in this browser and offer it back on the next load.
const AUTOSAVE_KEY = "aftervolt:autosave";
let autosaveAt = 0;
let autosaveOffer = null;
const storage = (() => {
  try {
    const probe = "aftervolt:probe";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch { return null; }
})();

let gameReady = false;

function writeAutosave() {
  if (!storage || !gameReady) return;
  try {
    storage.setItem(AUTOSAVE_KEY, colony.exportSave());
    autosaveAt = Date.now();
    autosaveOffer = null;
  } catch { /* A full or blocked store just means no autosave; the game keeps running. */ }
}

function readAutosave() {
  if (!storage) return null;
  try {
    // Colony.fromSave parses the saved JSON text itself, and throws if it is not valid.
    const text = storage.getItem(AUTOSAVE_KEY);
    return text ? Colony.fromSave(text) : null;
  } catch { return null; }
}

function offerAutosave() {
  const restored = readAutosave();
  if (!restored) {
    saveStatus.textContent = "No saved colony in this browser yet.";
    return;
  }
  replaceColony(restored);
  saveStatus.textContent = `Resumed the saved colony at tick ${restored.tick}.`;
}

// Declared before the autosave resume below, whose refresh() reaches refreshAlerts().
let alerts = null;
function refreshAlerts(current) { alerts?.refresh(current); }

// Offer the saved run once, before the crew does anything in the fresh default colony.
// replaceColony paints through refresh() and render(), which need the crew rows: when they
// are not ready yet, the resumed colony is swapped in and the load-time refresh paints it.
const resumed = readAutosave();
let resumedTick = null;
if (resumed) {
  resumedTick = resumed.tick;
  replaceColony(resumed);
  saveStatus.textContent = `Resumed the saved colony at tick ${resumed.tick}.`;
}
byId("load-autosave").onclick = offerAutosave;
byId("clear-autosave").onclick = () => {
  if (storage) storage.removeItem(AUTOSAVE_KEY);
  saveStatus.textContent = "Saved colony cleared from this browser.";
};

// A test harness has no window; the run simply is not autosaved there.
const pageWindow = typeof window === "undefined" ? null : window;
pageWindow?.addEventListener("pagehide", writeAutosave);
pageWindow?.addEventListener("beforeunload", writeAutosave);

importButton.onclick = () => importFile.click();
importFile.onchange = async () => {
  const file = importFile.files[0];
  importFile.value = "";
  if (!file) return;
  importButton.disabled = true;
  byId("restart-colony").disabled = true;
  byId("new-colony").disabled = true;
  try {
    const restored = Colony.fromSave(await file.text());
    replaceColony(restored);
    saveStatus.textContent = `Restored colony at tick ${restored.tick}.`;
  } catch (error) {
    saveStatus.textContent = `Could not import save. ${error.message}`;
  } finally {
    importButton.disabled = false;
    byId("restart-colony").disabled = false;
    byId("new-colony").disabled = false;
  }
};

function frame(now) {
  // frame's clock counts from page load, autosaveAt is a wall-clock time, so compare wall clock.
  if (Date.now() - autosaveAt > 5000) writeAutosave();
  if (!paused && !document.hidden && !setupDialog.open && !(typeof finishScreenHolds === "function" && finishScreenHolds(document))) {
    if (lastFrame !== undefined && frameClock.advance(now - lastFrame, speed)) {
      lagUntil = now + 1500;
    }
    lastFrame = now;
    lagStatus.hidden = now >= lagUntil;
    render();
  }
  if (now >= nextRefresh) {
    refresh();
    if (hoveredSite) refreshMapTip();
    nextRefresh = now + 220;
  }
  requestAnimationFrame(frame);
}
// Alerts (P1 ticket 2): toasts and the Radio feed. Locate moves the camera to what the alert is about.
function locateAlert(target) {
  if (target.worker) {
    const index = colony.workers.findIndex(worker => worker.name === target.worker);
    if (index >= 0) { selectCrew(index, true); return; }
  }
  if (target.site && (target.site === "farm" || colony.industry[target.site] || colony.power?.[target.site])) { inspectFrontierSite(target.site, true); return; }
  if (target.tile) { moveCamera(...iso(target.tile[0] + 0.5, target.tile[1] + 0.5)); return; }
  home();
}
const alertOpen = {
  goals: () => showInspector("goals"),
  contract: () => { showInspector("goals"); byId("frontier-contract").scrollIntoView?.({ block: "nearest" }); },
  site: () => showInspector("site"),
  crew: () => showInspector("crew"),
  radio: () => showInspector("radio"),
};
if (typeof startAlerts === "function") alerts = startAlerts({ document, clock: tick => dayClock(tick), locate: locateAlert, open: alertOpen });
if (typeof startBuildMenu === "function") startBuildMenu({ document, redraw: render, changed: refresh, canvas });
if (typeof startBuildQueue === "function") startBuildQueue({ document, locate: locateAlert, changed: refresh }); if (typeof startResearchPane === "function") startResearchPane({ document, locate: locateAlert, changed: refresh, leave: () => dockView === "research" && showInspector("crew", false) });
if (typeof startSound === "function") {
  sound = startSound({
    document, storage, AudioContextClass: globalThis.AudioContext ?? globalThis.webkitAudioContext,
    setTimer: (callback, ms) => setTimeout(callback, ms), clearTimer: id => clearTimeout(id),
  });
}
if (typeof startTour === "function") {
  tour = startTour({
    document, storage, view: () => ({ width: innerWidth, height: innerHeight }),
    setTimer: (callback, ms) => setTimeout(callback, ms),
  });
  byId("replay-tour").onclick = () => {
    byId("session-menu").open = false;
    tour.replay();
  };
}
showConfiguration();
// Every run starts framed on its camp, fresh or resumed.
home();
refresh();
render();
gameReady = true;
if (resumedTick !== null) saveStatus.textContent = `Resumed the saved colony at tick ${resumedTick}.`;
requestAnimationFrame(frame);



