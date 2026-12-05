"use strict";

// Look 2 B3 `art-machines-working`: running machines move. Display only: it reads the colony and
// draws into `pen`; the rules never see it, so saves and ticks are untouched.
//
// Every motion is a loop of MACHINE_FRAMES whole frames from the animation clock (anim-clock.js),
// so the Pixi renderer bakes each frame once and then swaps textures (`look` on the object entry).
// A machine is in one of four motion states:
//   running  fire flickers, sparks fly, smoke billows, wheels turn, arms swing
//   slow     the same at half speed (a generator or workshop short of power)
//   stalled  it holds work but cannot go on (output full, out of fuel, paused for power):
//            the fire is banked to embers and every part rests in its still pose
//   idle     cold and still
// Under prefers-reduced-motion the clock returns frame 0: running machines stay lit but still.
const MACHINE_FPS = 8;
const MACHINE_FRAMES = 8;
const FIRE = ["#ffe08a", "#f09a3a", "#c45a22"];
const FIRE_HOT = ["#fff1b8", "#ffc15a", "#d98a38"];
const EMBERS = ["#b0643a", "#7e3c20", "#5a2a16"];
const SMOKE = ["#d8d6cf", "#bdbab2", "#a29f98"];
const SOOT = ["#9a958c", "#7d786f", "#625e57"];
const SPARK = ["#fff3c4", "#ffd36a", "#f2a33a"];
const SAWDUST = ["#f0dcae", "#d9bf88", "#b89a62"];
const STEAM = ["#ffffff", "#eef3f4", "#d6dee0"];

// One step of a back-and-forth stroke: 0 at frame 0, 1 at frame 4, back to 0.
const machineStroke = beat => (beat < MACHINE_FRAMES / 2 ? beat : MACHINE_FRAMES - beat) / (MACHINE_FRAMES / 2);
const isMoving = motion => motion === "running" || motion === "slow";

function industryMotion(site) {
  if (site?.status !== "commissioned") return "idle";
  // M6 Research ticket 4: the field lab's wind gauge always turns once it stands.
  if (site.kind === "lab") return "running";
  // I1 Process ticket 9: the battery bank lights up while it charges or gives (frontier/storage-cells.js).
  if (site.kind === "bank") return colony.power?.reading?.chargeW || colony.power?.reading?.bankW ? "running" : "idle";
  // M6.5 Relay ticket 4: so does the relay's cell rack (frontier/relay-grid.js).
  if (site.kind === "rack") return colony.power?.reading?.rackW ? "running" : "idle";
  // Ticket 5: the transmitter's valves glow once stage 3 is done and the line is live (frontier/relay-parts.js).
  if (site.kind === "transmitter") return colony.relayStage() >= 3 && colony.relayPowered() ? "running" : "idle";
  if (colony.industryOperator(site.kind)?.job.started) return "running";
  // An auto-fed pit cooks on pole power; advanceCharcoalPit (frontier/belts.js) holds it for the same reasons.
  if (site.kind === "charcoal" && site.autoFed) {
    const held = (colony.power?.reading?.pitAllocatedW ?? 0) < PIT_MIN_WATTS || site.output + 2 > INDUSTRY_OUTPUT
      || colony.pitCovered?.() === false || colony.pitOnFire?.() === true;
    return held ? "stalled" : "running";
  }
  if (site.kind === "kitchen" ? site.output + industryBatchOut(site.kind) > industryOutputCap(site.kind) : site.output >= INDUSTRY_OUTPUT) return "stalled";
  // Loaded with input but out of fuel: the fire is banked, waiting for charcoal (the kitchen's, for wood).
  const fuel = INDUSTRY[site.kind]?.fuel ?? 0;
  return fuel && site.input >= industryBatchIn(site.kind) && (site.fuel ?? 0) < fuel ? "stalled" : "idle";
}

function generatorMotion(generator) {
  if (generator?.status !== "commissioned") return "idle";
  const connection = colony.power?.reading?.connection;
  return connection === "burning" ? "running" : connection === "underpowered" ? "slow" : connection === "fuel-starved" ? "stalled" : "idle";
}

function workshopMotion(workshop) {
  if (workshop?.status !== "commissioned" || !colony.fabricationOperator("workshop")?.job.started) return "idle";
  if (!colony.workshopElectrified()) return "running";
  const allocated = colony.power?.reading?.allocatedW ?? 0;
  if (allocated < WORKSHOP_MIN_WATTS) return "stalled";
  // The workshop's own share, not the grid throttle (which also counts the pit).
  return allocated < (colony.power?.reading?.loadsW?.workshop ?? WORKSHOP_WATTS) ? "slow" : "running";
}

function benchMotion(bench) {
  if (bench?.status !== "commissioned") return "idle";
  const job = colony.benchOperator?.()?.job;
  return job?.started && (job.stage === "craft" || job.stage === "fabricate") ? "running" : "idle";
}

// The frame a machine shows: its own beat while it moves, the still pose (0) otherwise and in the far view.
function machineBeat(key, motion) {
  if (!isMoving(motion) || farView() || typeof animFrame !== "function") return 0;
  return animFrame(`machine:${key}`, motion === "slow" ? MACHINE_FPS / 2 : MACHINE_FPS, MACHINE_FRAMES);
}

// The mouth of a fire: lit and flickering while running, banked embers when stalled, dark when cold.
function machineMouthColors(motion, beat) {
  if (isMoving(motion)) return beat === 2 || beat === 5 ? FIRE_HOT : FIRE;
  return motion === "stalled" ? EMBERS : [LOOK.ink, LOOK.ink, LOOK.ink];
}

// What a machine's paint() reads, as a string, for the Pixi frame cache. Equal strings must paint alike.
function machineLook(state, key, motion) {
  return `${state}|${motion}|${machineBeat(key, motion)}`;
}

// --- Shared parts ---------------------------------------------------------------------------

// Puffs that rise from (u, v, z), drift down-right with the wind, swell and fade; one loop per cycle.
function drawMachinePuffs(frame, u, v, z, beat, { count = 3, rise = 16, size = 0.18, grow = 0.16, alpha = 0.6, colors = SMOKE } = {}) {
  pen.save();
  for (let i = 0; i < count; i++) {
    const t = (beat / MACHINE_FRAMES + i / count) % 1;
    const s = size + grow * t;
    pen.globalAlpha = alpha * (1 - t * 0.85);
    frameBlock(frame, u + t * 0.14 - s / 2, v + t * 0.14 - s / 2, s, s, z + t * rise, 3 + 2 * t, colors);
  }
  pen.restore();
}

// Sparks that leap from (u, v, z) and fade, each on its own beat and drift.
function drawMachineSparks(frame, u, v, z, beat, { count = 3, spread = 0.3, rise = 14, colors = SPARK } = {}) {
  pen.save();
  for (let i = 0; i < count; i++) {
    const t = ((beat + i * 3) % MACHINE_FRAMES) / MACHINE_FRAMES;
    const side = ((i * 5) % 7 / 6 - 0.5) * spread;
    pen.globalAlpha = 1 - t;
    frameBlock(frame, u + side * t, v - side * t * 0.6, 0.07, 0.07, z + rise * t - 6 * t * t, 3, colors);
  }
  pen.restore();
}

// A flame tongue licking up inside a fire mouth on the front face.
const FLAME_LICK = [2, 4, 6, 3, 5, 7, 4, 3];
function drawMachineFlame(frame, u, v, uw, z, beat) {
  frameBlock(frame, u, v, uw, 0.03, z, FLAME_LICK[beat], FIRE_HOT);
}

// A local point of a structure on screen.
function machinePoint(frame, u, v, z) {
  const r = frame.rect(u, v, 0, 0);
  return iso(r.x, r.y, z);
}

// --- Per machine ----------------------------------------------------------------------------

const GLOW_PULSE = [1, 0.8, 0.6, 0.85, 1, 0.9, 0.65, 0.8];

// The working parts of a 2 by 2 industry building, drawn after its body (frontier-art.js).
function drawMachineWork(frame, kind, motion, beat) {
  const moving = isMoving(motion);
  if (kind === "furnace") {
    if (!moving) return;
    drawMachineFlame(frame, 0.78, 1.6, 0.24, 4, beat);
    pen.save();
    pen.globalAlpha = GLOW_PULSE[beat];
    frameBlock(frame, 0.56, 0.56, 0.38, 0.38, 52, 3, FIRE_HOT);
    pen.restore();
    drawMachineSparks(frame, 0.75, 0.75, 55, beat, { count: 3, rise: 18 });
    drawMachinePuffs(frame, 0.72, 0.72, 58, beat, { count: 2, size: 0.14, alpha: 0.4, rise: 14 });
  } else if (kind === "kiln") {
    if (!moving) return;
    drawMachineFlame(frame, 0.76, 1.52, 0.24, 7, beat);
    drawMachinePuffs(frame, 0.96, 0.88, 39, beat, { count: 3, rise: 18 });
    drawMachineSparks(frame, 0.96, 0.88, 39, beat, { count: 1, rise: 10 });
  } else if (kind === "glassworks") {
    if (!moving) return;
    drawMachineFlame(frame, 0.72, 1.52, 0.24, 7, beat);
    // The hood's front lip glows with the melt and the pane by the door catches the light.
    pen.save();
    pen.globalAlpha = GLOW_PULSE[beat];
    frameBlock(frame, 0.42, 1.38, 1.06, 0.05, 17, 3, FIRE_HOT);
    pen.restore();
    if (beat === 4) frameBlock(frame, 1.26, 1.45, 0.08, 0.06, 9, 4, ["#ffffff", "#f4fbff", "#dcefff"]);
    drawMachinePuffs(frame, 0.9, 0.82, 35, beat, { count: 3, rise: 18 });
  } else if (kind === "joinery") {
    if (!moving) return;
    // A saw strokes along the bench and throws sawdust.
    const stroke = machineStroke(beat);
    frameBlock(frame, 0.4 + stroke * 0.4, 0.5, 0.34, 0.04, 13, 6, LOOK.metal);
    drawMachineSparks(frame, 0.95, 0.52, 13, beat, { count: 2, rise: 8, spread: 0.4, colors: SAWDUST });
  } else if (kind === "loom") {
    // The beater bar rocks and the shuttle runs across the warp while it weaves.
    const stroke = moving ? machineStroke(beat) : 0;
    frameBlock(frame, 0.45, 0.85, 0.85, 0.06, moving && beat % 4 < 2 ? 22 : 20, 2, LOOK.plank);
    if (moving) frameBlock(frame, 0.52 + stroke * 0.6, 0.95, 0.14, 0.1, 18, 3, frontierItemColor.Furniture);
  } else if (kind === "press") {
    // The beam presses down into the vat and lifts; amber oil wells up on the down stroke.
    const press = moving ? [0, 2, 4, 6, 4, 2, 0, 0][beat] : 0;
    frameBlock(frame, 0.3, 0.8, 1.3, 0.15, 20 - press, 4, frontierItemColor.Furniture);
    if (moving && press >= 4) frameBlock(frame, 0.8, 0.8, 0.14, 0.14, 18, 2, FIRE_HOT);
  } else if (kind === "kitchen") {
    // M5.8 Households ticket 3: the cook fire flickers under the pot, steam rolls off the stew and smoke leaves the chimney.
    if (!moving) return;
    drawMachineFlame(frame, 0.66, 1.34, 0.36, 6, beat);
    pen.save();
    pen.globalAlpha = GLOW_PULSE[beat];
    frameBlock(frame, 0.66, 1.02, 0.38, 0.3, 21, 1, FIRE_HOT);
    pen.restore();
    drawMachinePuffs(frame, 0.85, 1.17, 23, beat, { count: 3, rise: 14, size: 0.13, alpha: 0.55, colors: STEAM });
    drawMachinePuffs(frame, 1.48, 0.53, 41, beat, { count: 3, rise: 20, colors: beat % 2 ? SMOKE : SOOT });
  } else if (kind === "jetty") {
    // No working parts: fish are caught at the grounds, not on the deck (and nobody operates it).
    return;
  } else if (kind === "lab") {
    // The wind gauge on the roof: three arms with cups turn about the mast, one arm a frame further each beat.
    const hub = [1.31, 0.45];
    const top = 39;
    for (let arm = 0; arm < 3; arm++) {
      const angle = (beat / MACHINE_FRAMES + arm / 3) * Math.PI * 2;
      const end = [hub[0] + 0.24 * Math.cos(angle), hub[1] + 0.24 * Math.sin(angle)];
      line([machinePoint(frame, hub[0], hub[1], top), machinePoint(frame, end[0], end[1], top)], LOOK.metal[2], 1.4);
      frameBlock(frame, end[0] - 0.04, end[1] - 0.04, 0.08, 0.08, top - 1, 3, arm === 0 ? LOOK.brick : LOOK.metal);
    }
  } else if (kind === "salvage") {
    // A grinder arm swings over the scrap heap; sparks spray where it bites.
    const swing = moving ? [0, 0.35, 0.7, 0.9, 0.7, 0.35, 0, -0.2][beat] : -0.2;
    const pivot = [0.38, 1.2];
    const reach = 0.6;
    const end = [pivot[0] + reach * Math.cos(swing), pivot[1] - reach * Math.sin(swing + 0.9)];
    line([machinePoint(frame, pivot[0], pivot[1], 17), machinePoint(frame, pivot[0], pivot[1], 27), machinePoint(frame, end[0], end[1], 27)], LOOK.metal[2], 2.4);
    frameBlock(frame, end[0] - 0.07, end[1] - 0.07, 0.14, 0.14, 22, 5, LOOK.metal);
    if (moving && beat >= 2 && beat <= 5) drawMachineSparks(frame, end[0], end[1], 22, beat, { count: 3, rise: 10, spread: 0.6 });
  } else {
    // Charcoal pit: smoke billows from the vent in thick swelling puffs, embers flicker at the door.
    if (!moving) return;
    drawMachineFlame(frame, 0.82, 1.57, 0.26, 3, beat);
    drawMachinePuffs(frame, 0.95, 0.87, 24, beat, { count: 4, rise: 26, size: 0.24, grow: 0.3, alpha: 0.65, colors: beat % 2 ? SMOKE : SOOT });
  }
}

// The generator's flywheel on the side the camera sees, and exhaust puffs from the flue.
function drawGeneratorWork(frame, motion, beat) {
  const moving = isMoving(motion);
  // The wheel stands on the visible side wall: local u grows towards the camera only facing south or west.
  const u = frame.orientation >= 2 ? 0.2 : 1.74;
  const v = 0.86;
  const z = 14;
  const rim = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    rim.push(machinePoint(frame, u, v + Math.cos(a) * 0.34, z + Math.sin(a) * 9));
  }
  polygon(rim, LOOK.metal[2], LOOK.metal[0]);
  // Two spokes: half a turn per loop, so the loop meets itself without a jump.
  const turn = beat / MACHINE_FRAMES * Math.PI;
  const spoke = a => machinePoint(frame, u, v + Math.cos(a) * 0.3, z + Math.sin(a) * 8);
  line([spoke(turn), spoke(turn + Math.PI)], LOOK.metal[0], 1.6);
  line([spoke(turn + Math.PI / 2), spoke(turn + Math.PI * 1.5)], LOOK.metal[0], 1.6);
  const hub = machinePoint(frame, u, v, z);
  polygon([[hub[0] - 1.6, hub[1]], [hub[0], hub[1] - 1.6], [hub[0] + 1.6, hub[1]], [hub[0], hub[1] + 1.6]], LOOK.copper[0]);
  if (moving) drawMachinePuffs(frame, 1.41, 0.57, 38, beat, { count: 2, rise: 14, size: 0.14, grow: 0.14, alpha: 0.55 });
}

// The workshop's chimney smoke and the weld flash through its windows. Returns the window colour.
function workshopWindow(motion, beat, base) {
  return motion === "running" && (beat === 1 || beat === 5) ? "#fff6d8" : base;
}
function drawWorkshopWork(frame, motion, beat, front) {
  if (!isMoving(motion)) return;
  drawMachinePuffs(frame, 2.48, 0.43, 40, beat, { count: 3, rise: 16 });
  if (motion === "running" && beat >= 1 && beat <= 3) drawMachineSparks(frame, 1.5, front + 0.04, 14, beat, { count: 3, rise: 8, spread: 0.5 });
}

// The carpentry bench's saw strokes across the plank while a batch is cut.
function drawBenchWork(frame, motion, beat) {
  if (!isMoving(motion)) return;
  frameBlock(frame, 0.45 + machineStroke(beat) * 0.6, 0.34, 0.3, 0.04, 11, 5, LOOK.metal);
  drawMachineSparks(frame, 1.0, 0.4, 11, beat, { count: 2, rise: 6, spread: 0.4, colors: SAWDUST });
}

// --- Looks for the Pixi frame cache (pixi-renderer.js): everything each paint() reads ------------

function industryLook(site) {
  const motion = industryMotion(site);
  // The field lab's window and lamp light up after dark (station-art.js).
  const lit = site.kind === "lab" && nightDepth() > 0.5 ? "|lit" : "";
  // I1 Process ticket 8: the wash house's lit windows, soap bars and suds (station-art.js).
  const wash = site.kind === "wash" ? `|${nightDepth() > 0.5 ? 1 : 0}${Math.min(Math.ceil(site.output / 2), 3)}${washed() ? 1 : 0}` : "";
  // Ticket 9: the cell bench's plates and jars, the battery bank's fill.
  const cells = site.kind === "cell" ? `|${site.input}${site.output}${nightDepth() > 0.5 ? 1 : 0}` : site.kind === "bank" || site.kind === "rack" ? `|${site.kind === "bank" ? colony.bankPercent() : colony.rackPercent()}` : "";
  // M6.5 Relay ticket 3: the footing's shifts, its rubble and the beacon; ticket 4: whether its line is live (finds-art.js).
  const relay = site.kind === "relay" ? `|${site.batches}|${colony.nodes.find(node => node.id === "relay-rubble")?.remaining ?? 0}|${relayBeaconLit() ? 1 : 0}${colony.relayPowered() ? 1 : 0}` : "";
  return machineLook(`${site.status}|${site.orientation}|${JSON.stringify(site.staged)}|${site.output ? 1 : 0}${lit}${wash}${cells}${relay}`, site.kind, motion);
}

// Its paint also draws the camp's cables, so their ends and liveness are part of the look. The cable
// list is rebuilt only when the poles change (tile, status, liveness), not every frame.
let generatorCables = { key: null, text: "" };
function generatorCableText() {
  const live = new Set(colony.livePoles().map(pole => pole.id));
  const key = (colony.power?.poles ?? []).map(pole => `${pole.id}:${pole.tile}:${pole.status}:${live.has(pole.id) ? 1 : 0}`).join(";");
  if (generatorCables.key !== key) {
    const text = frontierCables().map(({ a, b, live: on }) => `${a[0] | 0},${a[1] | 0},${b[0] | 0},${b[1] | 0},${on ? 1 : 0}`).join(";");
    generatorCables = { key, text };
  }
  return generatorCables.text;
}

function generatorLook(generator) {
  const motion = generatorMotion(generator);
  const cables = `${generator.tile}|${generatorCableText()}`;
  const state = `${generator.status}|${generator.orientation}|${JSON.stringify(generator.staged)}|${colony.power?.reading?.connection}|${cables}`;
  return machineLook(state, "generator", motion);
}

function workshopLook(workshop) {
  const motion = workshopMotion(workshop);
  const reading = colony.power?.reading;
  const batch = Boolean(colony.fabricationOperator("workshop")?.job.started);
  // The windows read the power only as none, under the minimum, short of full, or full.
  const allocated = reading?.allocatedW ?? 0;
  const power = !allocated ? 0 : allocated < WORKSHOP_MIN_WATTS ? 1 : allocated < WORKSHOP_WATTS ? 2 : 3;
  const state = `${workshop.status}|${workshop.orientation}|${JSON.stringify(workshop.staged)}|${batch ? 1 : 0}|${colony.workshopElectrified() ? 1 : 0}|${power}`;
  return machineLook(state, "workshop", motion);
}

function benchLook(bench) {
  const motion = benchMotion(bench);
  const state = `${bench.status}|${bench.orientation}|${JSON.stringify(bench.staged)}|${bench.input ? 1 : 0}|${bench.output ? 1 : 0}|${colony.upkeep?.shop ? 1 : 0}`;
  return machineLook(state, "bench", motion);
}
