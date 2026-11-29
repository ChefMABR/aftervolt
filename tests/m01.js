"use strict";

const assert = require("node:assert/strict");
const Colony = require("../simulation");
const { ColonyFrameClock } = Colony;

function replay(frameSchedule) {
  const colony = new Colony();
  const clock = new ColonyFrameClock(colony);
  assert.equal(clock.advance(1000 / 60, 1), false);
  assert.equal(colony.tick, 1);
  for (let second = 0; second < 8; second++) {
    for (const duration of frameSchedule) assert.equal(clock.advance(duration, 1), false);
  }
  assert.equal(colony.tick, 481);
  for (const duration of frameSchedule) assert.equal(clock.advance(duration, 4), false);
  assert.equal(colony.tick, 721);
  return colony.exportSave();
}

assert.equal(replay(Array(100).fill(10)), replay(Array(10).fill([17, 36, 11, 36]).flat()));

const colony = new Colony();
const clock = new ColonyFrameClock(colony);
assert.equal(clock.advance(5000, 4), true);
assert.equal(colony.tick, 30);
clock.advance(0, 4);
assert.equal(colony.tick, 30);
assert.throws(() => new Colony({ scenario: "steady", terrain: "relay-nine", generatorVersion: 1, seed: 197 }), /Relay Nine/);
console.log("M0.1 passed: frame schedule parity, catch-up cap, and Frontier-only launch.");

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const noop = () => {};
const mapLabels = [];
const canvasContext = new Proxy({
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: text => ({ width: text.length * 7.5 }),
  fillText: text => mapLabels.push(text),
}, { get: (target, key) => target[key] ?? noop });

function element() {
  return {
    style: { setProperty: noop },
    get valueAsNumber() { return this.value ? Number(this.value) : NaN; },
    set valueAsNumber(value) { this.value = String(value); },
    children: [],
    handlers: {},
    append(...children) { this.children.push(...children); },
    get innerHTML() { return this.html; },
    // The crew cell writes its job name and progress bar together as HTML. Keep the visible
    // text too, the way a browser would, so a test can read what the player sees.
    set innerHTML(html) {
      this.html = html;
      this.textContent = String(html).replace(/<[^>]*>/g, "");
      // Each child keeps the text a browser would show inside it, so a test can read the
      // crew cell's job name after the game writes the cell as HTML.
      const parts = [...String(html).matchAll(/<span class="([^"]*)">([\s\S]*?)<\/span>/g)];
      const text = part => String(part ?? "").replace(/<[^>]*>/g, "");
      this.children = this.html.includes("class=\"dot\"")
        ? [element(), element(), element(), element()]
        : parts.length ? parts.map(([, , body]) => ({ textContent: text(body) })) : [{}, {}, {}, {}];
    },
    setAttribute(name, value) { (this.attributes ??= {})[name] = String(value); },
    getAttribute(name) { return this.attributes?.[name] ?? null; },
    focus: noop,
    getBoundingClientRect() { return { left: 0, top: 0, width: 1120, height: 740 }; },
    setPointerCapture: noop,
    replaceChildren(...children) { this.children = children; },
    prepend(...children) { this.children.unshift(...children); },
    remove: noop,
    dataset: {},
    getContext: () => canvasContext,
    addEventListener(type, handler) { this.handlers[type] = handler; },
  };
}

const elements = new Map(["map", "pause", "speed", "simulation-lag"]
  .map(id => [id, element()]));
Object.assign(elements.get("map"), { width: 1120, height: 740, clientWidth: 1120 });
elements.get("speed").value = "1";

let nextFrame;
let visibilityChanged;
let layerKeys;
const document = {
  hidden: false,
  createElement: element,
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  },
  addEventListener(type, handler) {
    // The view panel's layer keys (N, P, M, R, G) listen on the page.
    if (type === "keydown") {
      layerKeys = handler;
      return;
    }
    assert.equal(type, "visibilitychange");
    visibilityChanged = handler;
  },
  querySelector: () => null,
  querySelectorAll: () => [],
};
const sandbox = vm.createContext({
  document,
  Blob,
  btoa,
  atob,
  crypto: { getRandomValues(values) { values[0] = 9001; return values; } },
  navigator: { clipboard: { async writeText(value) { sandbox.copiedSetup = value; } } },
  URL: {
    createObjectURL(blob) {
      sandbox.savedBlob = blob;
      return "blob:aftervolt-test";
    },
    revokeObjectURL: noop,
  },
  setTimeout: callback => callback(),
  matchMedia: () => ({ matches: true }),
  requestAnimationFrame: callback => { nextFrame = callback; },
});
const evaluate = source => vm.runInContext(source, sandbox);
// The page loads the rules as frontier/*.js script tags; keep that order in step with frontier.js.
const { FRONTIER_MODULES } = require("../frontier");
const pageScripts = [...fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(pageScripts.filter(file => file.startsWith("frontier/")), [...FRONTIER_MODULES]);
for (const file of ["simulation.js", ...FRONTIER_MODULES, "anim-clock.js", "sprite-sheets.js", "item-art.js", "canvas-art.js", "worker-art.js", "child-art.js", "stockpile-art.js", "belt-art.js", "machine-art.js", "deposit-art.js", "station-art.js", "fog-art.js", "finds-art.js", "badge-art.js", "effect-art.js", "coast-art.js", "life-art.js", "campfire-art.js", "pole-art.js", "frontier-art.js", "resource-bar.js", "alerts.js", "build-menu.js", "build-queue.js", "crew-card.js", "world.js"]) {
  evaluate(fs.readFileSync(path.join(__dirname, "..", file), "utf8"));
}
// Names are a view layer, off by default. The N key turns them on, as the player would, so the
// map-label checks below can read them.
assert.equal(evaluate("mapView.names"), false, "names are off until the player asks for them");
layerKeys({ key: "n", target: {}, preventDefault() {} });
assert.equal(evaluate("mapView.names"), true, "the N key turns names on");
// Crisp canvas: the layout stays 1120 by 740 view units while the pixel buffer follows the
// screen, in half steps between 1x and 2x.
assert.equal(evaluate("viewScaleFor(1120, 1)"), 1, "a 1x screen keeps the base buffer");
assert.equal(evaluate("viewScaleFor(1120, 2)"), 2, "a 2x screen doubles the buffer");
assert.equal(evaluate("viewScaleFor(560, 2)"), 1, "a half-size map on a 2x screen needs no extra pixels");
assert.equal(evaluate("viewScaleFor(1120, 1.5)"), 1.5, "a 1.5x screen takes a 1.5x buffer");
assert.equal(evaluate("viewScaleFor(3000, 3)"), 2, "the buffer is capped at 2x");
assert.equal(evaluate("canvasW()"), 1120, "the art reads view units, not buffer pixels");
assert.deepEqual(Array.from(evaluate("[terrainLayer.width, terrainLayer.height, nightLayer.width, nightLayer.height]")), [1120, 740, 1120, 740], "the offscreen layers are sized at 1x from the start");
evaluate("globalThis.devicePixelRatio = 2; fitCanvas()");
assert.deepEqual(
  [elements.get("map").width, elements.get("map").height, evaluate("canvasW()"), evaluate("canvasH()")],
  [2240, 1480, 1120, 740],
  "a 2x screen doubles the buffer and leaves the view size alone",
);
evaluate("globalThis.devicePixelRatio = 1; fitCanvas()");
assert.equal(elements.get("map").width, 1120, "the buffer returns to 1x with the screen");
const tick = () => evaluate("colony.tick");
const pause = elements.get("pause");
const speed = elements.get("speed");

assert.equal(evaluate("colony.configuration.terrain"), "frontier-generated");
assert.equal(evaluate("colony.configuration.generatorVersion"), 8, "the page opens on the new world generator (gate, 2026-11-27)");
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"), /food-pressure|Hydroponics|relay-power|setup-scenario/);
// Look-hud: the pace selects live in the Colony session menu, not the header row.
const pageHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
assert(pageHtml.indexOf("pace-day") > pageHtml.indexOf("session-menu"), "pace selects sit inside the session menu");
for (const id of ["sound-toggle", "pause", "speed"]) assert(pageHtml.indexOf(id) < pageHtml.indexOf("session-menu"), id + " stays in the header");
nextFrame(0);
nextFrame(250);
assert.equal(tick(), 15);
assert.equal(elements.get("fuel-line").hidden, true, "the fuel-line strip waits until a stage is built");
pause.onclick();
assert.equal(pause.textContent, "Resume");
nextFrame(1250);
assert.equal(tick(), 15);

speed.value = "4";
speed.onchange();
pause.onclick();
nextFrame(1500);
assert.equal(tick(), 15);
nextFrame(1600);
assert.equal(tick(), 39);
nextFrame(1750);
assert.equal(elements.get("simulation-lag").hidden, false);

document.hidden = true;
visibilityChanged();
const hiddenAt = tick();
nextFrame(5000);
assert.equal(tick(), hiddenAt);
document.hidden = false;
visibilityChanged();
nextFrame(10000);
assert.equal(tick(), hiddenAt);
nextFrame(10100);
assert.equal(tick(), hiddenAt + 24);
console.log("Browser-handler harness passed: pause, speed, lag, and hidden-tab resume.");

async function checkSaveControls() {
  pause.onclick();
  const before = evaluate("colony.exportSave()");
  let download;
  document.createElement = tag => tag === "a"
    ? { click() { download = this.download; } }
    : element();
  elements.get("export-save").onclick();
  assert.equal(download, `aftervolt-tick-${tick()}.json`);
  assert.equal(await sandbox.savedBlob.text(), before);

  const file = elements.get("save-file");
  let pickerOpened = false;
  file.click = () => { pickerOpened = true; };
  elements.get("import-save").onclick();
  assert(pickerOpened);
  file.files = [{ text: async () => "{" }];
  await file.onchange();
  assert.equal(evaluate("colony.exportSave()"), before);
  assert.match(elements.get("save-status").textContent, /Could not import/);

  const fresh = new Colony().exportSave();
  file.files = [{ text: async () => fresh }];
  await file.onchange();
  assert.equal(evaluate("colony.exportSave()"), fresh);
  assert(evaluate("frameClock.colony === colony"));
  assert.match(elements.get("save-status").textContent, /Restored colony at tick 0/);
  nextFrame(12000);
  assert.equal(tick(), 0);
  pause.onclick();
  nextFrame(13000);
  nextFrame(13100);
  assert.equal(tick(), 24);
  console.log("Save controls passed: export, failed import integrity, successful import, pause, and resumed ticks.");

  const dialog = elements.get("colony-setup");
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.onclose(); };
  const seed = elements.get("setup-seed");
  const changeSession = () => elements.get("setup-form").onsubmit({ preventDefault: noop });
  const progress = evaluate("colony.exportSave()");
  for (const action of ["restart-colony", "new-colony"]) {
    elements.get(action).onclick();
    assert.equal(seed.value, "197");
    nextFrame(30000);
    elements.get("setup-export").onclick();
    assert.equal(await sandbox.savedBlob.text(), progress);
    elements.get("setup-cancel").onclick();
    assert.equal(evaluate("colony.exportSave()"), progress);
  }

  elements.get("new-colony").onclick();
  elements.get("reroll-seed").onclick();
  assert.equal(seed.value, "9001");
  seed.valueAsNumber = -1;
  changeSession();
  assert(dialog.open);
  assert.equal(evaluate("colony.exportSave()"), progress);
  seed.valueAsNumber = 42;
  changeSession();
  assert(!dialog.open);
  assert.equal(tick(), 0);
  assert.match(elements.get("active-setup").value, /seed 42/);
  await elements.get("copy-setup").onclick();
  assert.match(sandbox.copiedSetup, /Frontier.*seed 42.*version 8.*Wood 100% frequency/);
  const initial = evaluate("colony.exportSave()");
  nextFrame(31000);
  nextFrame(31100);
  assert.equal(tick(), 24);
  const customProgress = evaluate("colony.exportSave()");
  elements.get("restart-colony").onclick();
  assert.equal(seed.value, "42");
  assert(seed.readOnly);
  changeSession();
  assert.equal(evaluate("colony.exportSave()"), initial);

  file.files = [{ text: async () => fresh }];
  await file.onchange();
  assert.match(elements.get("active-setup").value, /seed 197/);
  file.files = [{ text: async () => customProgress }];
  await file.onchange();
  assert.match(elements.get("active-setup").value, /seed 42/);
  assert.equal(evaluate("colony.exportSave()"), customProgress);
  assert.throws(() => Colony.fromSave(JSON.stringify({ schemaVersion: 9, configuration: { terrain: "relay-nine", scenario: "steady" } })), /Relay Nine/);
  const kept = evaluate("colony.exportSave()");
  file.files = [{ text: async () => '{"schemaVersion":9,"configuration":{"terrain":"relay-nine"}}' }];
  await file.onchange();
  assert.match(elements.get("save-status").textContent, /Relay Nine/);
  assert.equal(evaluate("colony.exportSave()"), kept);
  console.log("Session controls passed: cancel, export before replacement, seed validation, restart parity, and rejected Relay Nine saves.");

  file.files = [{ text: async () => evaluate('new Colony({ seed:197, scenario:"frontier", terrain:"frontier-fixed", generatorVersion:1 }).exportSave()') }];
  await file.onchange();
  assert.match(elements.get("session-map").textContent, /Frontier.*Fixed terrain/);
  assert.equal(evaluate("colony.configuration.scenario"), "frontier");
  assert.match(elements.get("detail").textContent, /5\/8 carry slots/);
  assert.match(elements.get("frontier-project").textContent, /no shared storage/);
  evaluate("while(colony.tick < 500) colony.step(); refresh(); render();");
  assert.match(elements.get("frontier-project").textContent, /2 × 2 at \(9, 8\).*missing/);
  assert(elements.get("frontier-resources").children.some(node => /Depleted.*finite/.test(node.textContent)));
  let frontierCheckpoint = evaluate("colony.exportSave()");
  file.files = [{ text: async () => frontierCheckpoint }];
  await file.onchange();
  assert.equal(evaluate("colony.exportSave()"), frontierCheckpoint);
  evaluate("while(colony.tick < 1800) colony.step(); refresh(); render();");
  assert.match(elements.get("frontier-project").textContent, /commissioned/);
  assert.match(elements.get("frontier-stock").textContent, /Stockpile 1.*[1-9]\d*\/24/);
  console.log("Frontier observer handlers passed: setup, carry slots, depletion, construction restore, and commissioned storage.");

  assert.match(elements.get("frontier-bench").textContent, /future workshop needs 6 boards.*4\/4 Wood staged.*2\/2 Stone staged/);
  assert.match(elements.get("frontier-board-goal").textContent, /0\/6 boards stored.*Commissioning/);
  evaluate("while(!colony.benchOperator()?.job.started && colony.tick < 3000) colony.step(); refresh(); render();");
  assert.match(elements.get("frontier-bench-buffers").textContent, /wood in work.*3 output slots held/);
  assert.match(elements.get("frontier-board-goal").textContent, /holds the operator slot/);
  evaluate("while(colony.storage.Boards < 6 && colony.tick < 4000) colony.step(); refresh(); render();");
  assert.match(elements.get("frontier-board-goal").textContent, /6\/6 boards stored.*Board goal met/);
  assert.match(elements.get("frontier-stock").textContent, /Boards 6/);
  elements.get("locate-workbench").onclick();
  assert.equal(evaluate("camera.x"), evaluate("iso(...colony.bench.entrance)[0]"));
  console.log("Workbench observer handlers passed: motive, staging, capacity held, operator blocker, stored boards, and map focus.");

  for (const phase of ["planting", "growing", "ready", "harvested"]) {
    evaluate(`while(colony.farm?.crop !== "${phase}" && colony.tick < 45000) colony.step(); refresh(); render();`);
    assert.match(elements.get("frontier-farm").textContent, new RegExp(`Farm.*${phase}.*Water bank`));
    assert(mapLabels.some(label => label.startsWith("Farm") && label.includes(phase)));
    if (phase === "growing") {
      assert.match(elements.get("frontier-farm").textContent, /Harvest ready in \d+ seconds/);
      assert(evaluate('rows.some(row => row.children[3].textContent.startsWith("Harvest ready"))'));
    }
    if (phase === "harvested") assert.match(elements.get("frontier-farm").textContent, /1 protected seed.*1 harvests/);
  }
  assert.match(elements.get("frontier-food").textContent, /reachable berries.*expected from the next harvest/);
  elements.get("locate-farm").onclick();
  assert.equal(evaluate("camera.x"), evaluate("iso(...colony.farm.entrance)[0]"));
  console.log("Farm observer handlers passed: crop phases on the map, wait countdown, forecast, protected seed, and map focus.");

  frontierCheckpoint = fs.readFileSync(path.join(__dirname, "fixtures", "frontier-m3a3-full.json"), "utf8");
  file.files = [{ text: async () => frontierCheckpoint }];
  await file.onchange();
  evaluate("while(!colony.extraPiles.length && colony.tick < 54000) colony.step(); refresh();");
  const map = elements.get("map");
  function selectPileOnMap(id) {
    const [clientX, clientY] = evaluate(`screenPoint(iso(...colony.pile("${id}").tile.map(axis => axis + 0.2)))`);
    const event = { button: 0, pointerId: 1, clientX, clientY };
    map.handlers.pointerdown(event);
    map.handlers.pointerup(event);
    map.handlers.lostpointercapture(event);
  }
  evaluate("home();");
  selectPileOnMap("stockpile-2");
  assert.match(elements.get("frontier-project").textContent, /Stockpile 2.*Supplies have waited.*committed.*missing/);
  assert.match(elements.get("frontier-stock").textContent, /after commissioning/);
  evaluate("while(!colony.extraPiles[0].inventory?.Ore && colony.tick < 55000) colony.step(); refresh(); render();");
  assert.match(elements.get("frontier-stock").textContent, /Stockpile 2.*incoming.*free after reservations.*Ore [1-9]/);
  assert(mapLabels.includes("Stockpile 2"));
  selectPileOnMap("stockpile-1");
  assert.match(elements.get("frontier-stock").textContent, /Stockpile 1.*Boards 6/);
  const picker = elements.get("frontier-pile");
  picker.value = "stockpile-2";
  picker.onchange();
  elements.get("locate-stockpile").onclick();
  assert.equal(evaluate("camera.x"), evaluate("iso(...colony.pile(selectedPile).entrance)[0]"));
  // P1 alerts: Locate on a toast moves the camera to the worker or tile the alert is about.
  evaluate("locateAlert({ worker: colony.workers[2].name })");
  assert.equal(evaluate("selected"), 2);
  assert.equal(evaluate("camera.x"), evaluate("iso(...drawnPosition(colony.workers[2]))[0]"));
  evaluate("locateAlert({ tile: [10, 12] })");
  assert.equal(evaluate("camera.x"), evaluate("iso(10.5, 12.5)[0]"));
  console.log("Stockpile observer handlers passed: map selection, project rationale and reservations, separate inventories, picker, and camera focus.");

  const startingProgress = evaluate("colony.exportSave()");
  for (const priorPaused of [true, false]) {
    evaluate(`paused = ${priorPaused};`);
    elements.get("new-colony").onclick();
    assert.match(elements.get("setup-totals").textContent, /64.*44 playable tiles/);
    assert.equal(elements.get("setup-preview").hidden, false);
    dialog.oncancel({ preventDefault: noop });
    assert.equal(dialog.open, false);
    assert.equal(evaluate("paused"), priorPaused);
    assert.equal(evaluate("colony.exportSave()"), startingProgress);
  }

  elements.get("new-colony").onclick();
  elements.get("setup-size").value = "expansive";
  elements.get("setup-size").onchange();
  const setupFrequency = elements.get("setup-patch-frequency");
  const setupResource = elements.get("setup-resource");
  const setupRichness = elements.get("setup-patch-richness");
  const originalWoodSites = evaluate("previewColony.map.patchStats.Wood.sites");
  setupFrequency.value = "600";
  setupFrequency.oninput();
  assert(evaluate("previewColony.map.patchStats.Wood.sites") > originalWoodSites);
  setupResource.value = "Stone";
  setupResource.onchange();
  assert.equal(setupFrequency.value, "100");
  setupRichness.value = "450";
  setupRichness.oninput();
  setupResource.value = "Wood";
  setupResource.onchange();
  assert.equal(setupFrequency.value, "600");
  const previousCampAndDeposits = evaluate("JSON.stringify([previewColony.map.camp, previewColony.nodes])");
  elements.get("reroll-seed").onclick();
  assert.notEqual(evaluate("JSON.stringify([previewColony.map.camp, previewColony.nodes])"), previousCampAndDeposits);
  assert.match(elements.get("setup-totals").textContent, /88.*60 playable tiles/);
  assert.equal(elements.get("setup-yields").children.length, 5);
  assert.match(elements.get("setup-yields").children[0].textContent, /Wood.*patches.*sites.*units/);
  assert.match(elements.get("setup-patch-limits").textContent, /limited placement/);
  const expectedPreview = evaluate("previewColony");
  changeSession();
  assert.equal(evaluate("colony"), expectedPreview);
  const generatedStart = evaluate("colony.exportSave()");
  evaluate("for(let i=0;i<500;i++) colony.step();");
  const generatedProgress = evaluate("colony.exportSave()");
  elements.get("restart-colony").onclick();
  assert.equal(elements.get("setup-fields").hidden, true);
  assert.match(elements.get("setup-map").textContent, /generated.*88.*60.*seed 9001.*Wood 600% frequency.*Stone 100% frequency, 100% size, 450% richness/);
  changeSession();
  assert.equal(evaluate("colony.exportSave()"), generatedStart);
  file.files = [{ text: async () => generatedProgress }];
  await file.onchange();
  assert.equal(evaluate("colony.exportSave()"), generatedProgress);
  // Map generator v8 ticket 5: the New World setup (presets, grouped sliders, map code, overlay).
  elements.get("new-colony").onclick();
  const generator = elements.get("setup-generator");
  assert.equal(generator.value, "8", "New Colony opens on the new world generator");
  assert.equal(elements.get("setup-world").hidden, false);
  generator.value = "7";
  generator.onchange();
  assert.equal(elements.get("setup-world").hidden, true);
  assert.equal(evaluate("previewColony.configuration.generatorVersion"), 7, "Classic stays available");
  generator.value = "8";
  generator.onchange();
  assert.equal(elements.get("setup-world").hidden, false);
  assert.equal(elements.get("setup-presets").children.length, 4);
  assert.match(elements.get("setup-code").value, /^AV8-/);
  assert.equal(evaluate("previewColony.configuration.generatorVersion"), 8);
  const sparse = elements.get("setup-presets").children.find(button => button.textContent === "Sparse and long");
  sparse.onclick();
  assert.equal(sparse.getAttribute("aria-pressed"), "true");
  assert.match(elements.get("setup-preset-why").textContent, /travel and haul/);
  assert.equal(evaluate("previewColony.configuration.mapSettings.start"), 9);
  const worldCode = elements.get("setup-code").value;
  assert.equal(worldCode, evaluate("mapCode(previewColony.configuration.mapSettings)"));
  const waterSlider = evaluate("worldInputs.water.input");
  waterSlider.value = "40";
  waterSlider.valueAsNumber = 40;
  waterSlider.oninput();
  assert.equal(evaluate("previewColony.configuration.mapSettings.water"), 40);
  assert.match(elements.get("setup-preset-why").textContent, /Custom world/);
  elements.get("setup-code").value = worldCode;
  elements.get("setup-code").onchange();
  assert.equal(evaluate("previewColony.configuration.mapSettings.water"), 18);
  elements.get("setup-code").value = "AV8-zzz";
  elements.get("setup-code").onchange();
  assert.match(elements.get("setup-status").textContent, /map code/);
  assert.equal(evaluate("previewColony.configuration.mapSettings.water"), 18);
  elements.get("setup-overlay").checked = false;
  elements.get("setup-overlay").onchange();
  elements.get("setup-cancel").onclick();
  elements.get("new-colony").onclick();
  assert.equal(generator.value, "8", "the dialog opens on the new world generator again");
  elements.get("setup-cancel").onclick();
  console.log("Generated Frontier handlers passed: draft and Escape isolation, independent patch controls, limit display, reroll, exact preview launch, restart, and load.");

  evaluate(`replaceColony(new Colony({ ...FRONTIER_MAP_DEFAULTS, terrain:"frontier-generated", scenario:"frontier", tradeGoods:false,
    generatorVersion:4, seed:9001, forageAbundance:100 }));
    while (!colony.industryOperator("furnace")?.job.started && colony.tick<10000) colony.step();
    refresh(); render();`);
  assert.match(elements.get("frontier-charcoal").textContent, /3 Wood.*2 Charcoal.*reserved/);
  assert.match(elements.get("frontier-furnace").textContent, /3 Ore.*1 Charcoal.*2 Alloy.*fuel.*output slots held/);
  assert.match(elements.get("frontier-furnace").textContent, /holds the operator slot/);
  elements.get("locate-furnace").onclick();
  assert.equal(evaluate("camera.x"), evaluate("iso(...colony.industry.furnace.entrance)[0]"));
  evaluate('while (colony.stored("Alloy")<4 && colony.tick<10000) colony.step(); refresh(); render();');
  assert.match(elements.get("frontier-alloy").textContent, /4 alloy in storage/);
  evaluate("while (!colony.goalComplete() && colony.tick < 20000) colony.step(); refresh(); render();");
  assert.match(elements.get("frontier-workshop-goal").textContent, /1\/1 drive assembly stored.*First workshop project complete/);
  assert.match(elements.get("frontier-workshop").textContent, /Boards 6\/6 staged.*Fittings 4\/4 staged/);
  assert(evaluate('document.getElementById("frontier-goal-choices").children.some(child => child.textContent.includes("Set a growth target"))'));
  assert(mapLabels.includes("Workshop"));
  // A growth goal only opens when it has work to stand behind. Once the line is satisfied the
  // crew honestly reports upkeep instead of holding a goal that does nothing.
  assert.match(elements.get("frontier-goal-current").textContent, /Raise food output|Routine upkeep|Replant felled stands/);
  // A growth goal shows the wood, ore and power behind it (pitch step 4); upkeep shows meals and slots.
  assert.match(elements.get("frontier-goal-evidence").textContent, /meals carried.*reachable storage slots|Wood .* in reach.*Ore .*Power /);
  // Six choices plus "Relieve resource pressure" (pressure ticket 3), "Clear land" (space ticket 2)
  // "Propose a new district" (space ticket 3), "Grow the camp" (camp growth), "Trade with
  // the caravan" (M5 ticket 3) and "Replant felled stands" (forestry).
  assert.equal(elements.get("frontier-goal-choices").children.length, 12);
  assert.equal(elements.get("frontier-district").hidden, true);
  assert(elements.get("frontier-goal-history").children.some(item => /first workshop/.test(item.textContent)));
  elements.get("request-tool-kit").onclick();
  assert.match(elements.get("frontier-fabrication").textContent, /Spare kit requested/);
  // Since tool wear, a worn-out worker may fit the spare as soon as it is stored.
  evaluate('while (!colony.stored("Tool kits") && !colony.fabrication.kitsUsed && colony.tick < 24000) colony.step(); refresh();');
  assert.match(elements.get("frontier-fabrication").textContent, /Spare hand-tool kit stored|kits? fitted to replace worn tools/);
  assert(mapLabels.includes("Stone furnace"));
  // M4.1 fuel-line strip: shows once the pit exists, names every stage, and opens its site.
  assert.equal(elements.get("fuel-line").hidden, false);
  assert.match(elements.get("fuel-stage-pit-state").textContent, /^(running|idle|output full|waiting for input)$/);
  assert.equal(elements.get("fuel-stage-belt-state").textContent, "not built");
  assert.match(elements.get("fuel-stage-furnace-detail").textContent, /\d\/4 charcoal/);
  assert.match(elements.get("fuel-line-moved").textContent, /^Charcoal moved · day \d+: 0 delivered/);
  // Look-hud: the strip stays one thin line, so the full text rides in titles.
  assert.match(elements.get("fuel-stage-pit").title, /^Charcoal pit: /);
  assert.match(elements.get("fuel-line-title").title, /^Charcoal moved/);
  assert.match(elements.get("fuel-line").title, /^Charcoal moved/);
  assert.match(elements.get("hud-power").title, /^.+: .+/);
  elements.get("fuel-stage-pit").onclick();
  assert.equal(evaluate("frontierSite"), "charcoal");
  // Pressure ledger rows in the Goals pane: wood, ore and power, each with its state.
  const pressureRows = elements.get("frontier-pressure-rows").children.map(item => item.textContent);
  assert.equal(pressureRows.length, 3);
  assert.match(pressureRows[0], /^Wood · (nothing owed|covered|needs gathering|runs dry)\. /);
  assert.match(pressureRows[1], /^Ore · (nothing owed|covered|needs gathering|runs dry)\. .* in reach\.$/);
  assert.match(pressureRows[2], /^Power · (no load|covered|under a day|no generator)\. /);
  // Space survey (space ticket 1): hidden until the crew waits on new land, then one line per response.
  assert.equal(elements.get("frontier-space").hidden, true);
  evaluate(`const kept = colony.continuity.decision;
    colony.continuity.decision = { ...kept, chosen: "wait", why: PRESSURE_DRY }; refresh();
    globalThis.spaceShown = [document.getElementById("frontier-space").hidden, document.getElementById("frontier-space-summary").textContent,
      document.getElementById("frontier-space-options").children.map(child => child.textContent)];
    colony.continuity.decision = kept; refresh();`);
  const [spaceHidden, spaceSummary, spaceLines] = evaluate("spaceShown");
  assert.equal(spaceHidden, false);
  assert.ok(spaceSummary.length > 0);
  assert.equal(spaceLines.length, 4);
  assert.match(spaceLines[0], /^Compact the layout · /);
  assert.match(spaceLines[1], /^Clear land · .*tiles within 20 of camp/);
  // M5 ticket 3: buying from the caravan sits between clearing land and a district.
  assert.match(spaceLines[2], /^Buy from the caravan · .*No trade post stands/);
  assert.match(spaceLines[3], /^Propose a new district · .*\(needs your approval\)/);
  assert.equal(elements.get("frontier-space").hidden, true);
  // Market (M5 ticket 1): hidden until the colony trades; a colony order has a Cancel button.
  assert.equal(elements.get("frontier-market").hidden, true);
  evaluate(`colony.market.treasury = 10; colony.market.earned = 10;
    colony.placeOrder({ side: "buy", item: "Ore", quantity: 2, price: 3, why: "Ore for the furnace." }); refresh();`);
  assert.equal(elements.get("frontier-market").hidden, false);
  assert.match(elements.get("frontier-market-summary").textContent, /^Treasury 4 credits, 6 held for buy orders\. Earned 10, spent 0\.$/);
  // Ticket 5: the summary says when spare hands are making goods to sell.
  evaluate(`colony.market.goods.open = { Boards: true, Alloy: false }; refresh();`);
  assert.match(elements.get("frontier-market-summary").textContent, / Spare hands are making boards to sell\.$/);
  evaluate(`colony.market.goods.open = { Boards: false, Alloy: false }; refresh();`);
  const marketRow = elements.get("frontier-market-orders").children[0];
  assert.match(marketRow.textContent, /^Colony buys 2 of 2 ore at 3 each\. Ore for the furnace\. $/);
  marketRow.children[0].onclick();
  assert.equal(evaluate("colony.market.treasury"), 10);
  assert.equal(elements.get("frontier-market-orders").children.length, 0);
  assert.equal(elements.get("frontier-market-post").textContent, "No trade post yet.");
  // Ticket 2: asking for a trade post shows its progress line.
  evaluate(`colony.requestTradePost(); refresh();`);
  assert.match(elements.get("frontier-market-post").textContent, /^Trade post at \(\d+, \d+\) is waiting on materials \(0 wood and 0 stone staged\)\.$/);
  assert.equal(elements.get("frontier-market-shipments").children.length, 0);
  // Crew questions (operator voice ticket 1): a card with one button per answer, the crew's pick
  // marked, and the answer on the open goal once given.
  evaluate('while (!colony.continuity.questions?.open && colony.tick < 80000) colony.step(); refresh();');
  assert.equal(elements.get("frontier-question").hidden, false);
  assert.equal(elements.get("dock-goals").getAttribute("data-question"), "true");
  assert.match(elements.get("frontier-question-text").textContent, /^\w+ asks: .+\?/);
  assert.match(elements.get("frontier-question-status").textContent, /^Answer by day \d+ \d\d:00, or the crew goes with its recommendation\.$/);
  const answers = elements.get("frontier-question-options").children;
  assert.ok(answers.length >= 2 && answers.length <= 3);
  assert.match(answers[0].textContent, / \(recommended\)$/);
  answers[0].onclick();
  assert.equal(elements.get("dock-goals").getAttribute("data-question"), "false");
  assert.match(elements.get("frontier-goal-start").textContent, /Answer: Operator chose: .+\(The crew's own pick\.\)/);
  assert.match(elements.get("frontier-question-text").textContent, /^Last question, day \d+ \d\d:00: .+ \(your answer\)\.$/);
  console.log("Industrial observer handlers passed: station recipes, fuel, reservations, active operator, map focus and alloy storage.");



  sandbox.fillPrimary = require("./fixtures/frontier-capacity");
  evaluate(`replaceColony(new Colony({ terrain:"frontier-generated", scenario:"frontier", tradeGoods:false, generatorVersion:5,
    size:"standard", seed:197, patchSettings:FRONTIER_PATCH_DEFAULTS }));
    while(colony.continuity.startedTick === null && colony.tick < 16000) colony.step();
    // This drill-down tests the storage jam, so start it on fresh tools (tool wear has its own suite).
    for (const worker of colony.workers) worker.toolWear = 0;
    fillPrimary(colony);
    // Camp growth would add a stockpile before the jam forms (frontier-camp-growth.js), so it rests here.
    colony.continuity.campCooldown = Number.MAX_SAFE_INTEGER;
    while(colony.continuity.active?.kind !== "logistics" && colony.tick < 22000) colony.step();
    refresh();`);
  const jammed = evaluate("colony.exportSave()");
  assert.match(elements.get("hud-blocker-value").textContent, /Crop output backed up/);
  elements.get("hud-blocker").onclick();
  assert.equal(evaluate("dockView"), "site");
  assert.equal(evaluate("frontierSite"), "farm");
  assert.equal(evaluate("camera.x"), evaluate("iso(colony.farm.entrance[0]+.5,colony.farm.entrance[1]+.5)[0]"));
  assert.match(elements.get("frontier-farm-counts").innerHTML, /Crops<\/th><td>6<\/td><td>0<\/td><td>6<\/td>/);
  const farmLinks = () => elements.get("frontier-farm-links").children;
  farmLinks().find(button => /Stockpile 1.*0 free slots/.test(button.textContent)).onclick();
  assert.equal(evaluate("frontierSite"), "stockpile-1");
  assert.match(elements.get("frontier-stock-status").textContent, /24\/24 occupied.*0 free/);
  assert.match(elements.get("frontier-stock-counts").innerHTML, /Held.*Free.*Due/s);
  elements.get("hud-blocker").onclick();
  farmLinks().find(button => button.textContent === "Open colony goal").onclick();
  assert.equal(evaluate("dockView"), "goals");
  assert.match(elements.get("frontier-goal-current").textContent, /Clear delivery backlog/);  assert.match(elements.get("frontier-goal-evidence").textContent, /6 items awaiting a pickup, 0 reachable storage slots/);
  assert(elements.get("frontier-goal-history").children.some(item => /first workshop/.test(item.textContent)));
  assert.equal(evaluate("colony.exportSave()"), jammed);
  evaluate(`while(!colony.workers.some(worker => worker.job?.purpose === "farm-stock" && worker.job.stage === "deliver")
    && colony.tick < 26000) colony.step(); refresh();`);
  elements.get("hud-food").onclick();
  const carrierButton = farmLinks().find(button => /carrying.*crops to Stockpile/.test(button.textContent));
  assert(carrierButton);
  const transit = evaluate("colony.exportSave()");
  carrierButton.onclick();
  assert.equal(evaluate("dockView"), "crew");
  assert.match(elements.get("detail").textContent, /Crops/);
  elements.get("map-plan").onclick();
  assert.match(elements.get("plan-diagram").textContent, /Carrying/);
  elements.get("inspect-destination").onclick();
  assert.equal(evaluate("dockView"), "site");
  assert.match(elements.get("frontier-stock-counts").innerHTML, /Crops/);
  assert(elements.get("frontier-stock-carriers").children.some(button => /Crops incoming/.test(button.textContent)));
  assert.equal(evaluate("colony.exportSave()"), transit);
  console.log("HUD drill-down passed: live crop blocker, farm buffer, full pile, goal, carrier Plan, receiving reservation, and read-only navigation.");
}

checkSaveControls().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
