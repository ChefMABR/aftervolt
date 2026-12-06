"use strict";

// I1 Process ticket 3 `water-works` (with `process: true`; plan in docs/context/process.md). Once Water works is known
// and the workshop has power, the crew builds a shore pump on the bank near camp (a lake first: a pond can run dry),
// raises a camp stake over it if no live pole covers it, then builds a water tank near the kitchen and fields. When the
// tank stands the crew lays a buried clay pipe from the pump's door to the tank's door (the clay is in the tank's
// bill), and spurs from the line to the kitchen's and each field's door (up to PIPE_TILES in all; a field dug later
// gets its spur once it stands). The pump draws PUMP_WATTS while the tank has room and the source has water, and fills the tank one unit every
// PUMP_WORK ticks of work. Two things use the water (frontier/fluids.js counts every unit):
// - Irrigated fields (Water works' `irrigate` ability): a camp field whose door is within WATER_REACH of a pipe or the
//   tank takes IRRIGATE_WATER at harvest and gives IRRIGATED_YIELD more crops.
// - The kitchen: a pot whose door is in reach takes STEW_WATER and makes one more stew (2 crops feed 4).
// The pump and the tank are industry stations with no batch (target 0), saved with the others.
const PUMP_WATTS = 15;
const PUMP_WORK = 90;
const TANK_CAPACITY = 40;
const PIPE_RUN = 16;
const SPUR_RUN = 10;
const PIPE_TILES = 40;
// I1 gate: shore sites the pump weighs, nearest the campfire first (each is a route search per worker).
const PUMP_CANDIDATES = 24;
const WATER_REACH = 1;
const IRRIGATE_WATER = 3;
const IRRIGATED_YIELD = 2;
const STEW_WATER = 2;
const WATER_USES = Object.freeze(["field", "stew", "retort", "leach", "wash"]);

frontierMixin(FrontierColony, class {
  waterWorksOn() { return this.processOn() && this.researchOn() && this.available("shore-pump"); }

  pumpLive() { return this.industry.pump?.status === "commissioned"; }

  tankLive() { return this.industry.tank?.status === "commissioned"; }

  // The pump once the workshop has power (its pole links to that grid), the tank once the pump stands.
  pumpWanted() { return !this.industry.pump && this.waterWorksOn() && this.workshopElectrified() && this.power.generator?.status === "commissioned"; }

  tankWanted() { return !this.industry.tank && this.pumpLive() && this.available("water-tank"); }

  pumpFootprint() { return this.industry.pump ? this.footprintTiles(this.industry.pump.tile, 2, 2) : []; }

  // The water the pump stands beside, or null.
  pumpSource() { return this.industry.pump ? this.waterBody(this.pumpFootprint()) : null; }

  // A live pole covers one of the pump's tiles.
  pumpPowered() {
    const tiles = this.pumpFootprint();
    return tiles.length > 0 && this.livePoles().some(pole => tiles.some(tile => this.poleCovers(pole, tile)));
  }

  // A pole could reach a footprint: one already covers it, or a free camp stake could stand on open land (not water, a
  // door or a deposit) within POLE_SUPPLY of it and POLE_REACH of a live pole. Never a line pole: its wire needs tar, and
  // tar needs this pump's water (I1 gate: v8 4242's pump took a shore whose stake would stand in the water, then waited
  // for a line pole for good).
  pumpPoleReach(footprint) {
    const live = this.livePoles();
    if (live.some(pole => footprint.some(tile => this.poleCovers(pole, tile)))) return true;
    if (this.stakesLeft() <= 0) return false;
    return this.pumpStakeTiles(footprint).some(tile => live.some(pole => this.polesLink(pole, { tile, tier: "short" })))
      || this.pumpRelay(footprint) !== null;
  }

  // Open land (not water, a door, a deposit or the fuel belt's tiles) a stake could stand on to power a pump footprint.
  pumpStakeTiles(footprint, reserved = this.blockedTiles()) {
    const tiles = [];
    for (const [px, py] of footprint) {
      for (let y = py - POLE_SUPPLY; y <= py + POLE_SUPPLY; y++) {
        for (let x = px - POLE_SUPPLY; x <= px + POLE_SUPPLY; x++) {
          const tile = [x, y];
          if (this.stakeOpen(tile, footprint, reserved) && !tiles.some(seen => frontierSameTile(seen, tile))) tiles.push(tile);
        }
      }
    }
    return tiles;
  }

  stakeOpen(tile, footprint, reserved) {
    return !footprint.some(foot => frontierSameTile(foot, tile)) && !reserved.has(frontierKey(tile)) && this.walkable(tile)
      && !this.powerDoor(tile) && !this.nodes.some(node => frontierSameTile(node.tile, tile));
  }

  // I1 gate: a camp stake between the grid and a pump out of one stake's reach (v7 197's water lies 14 to 16 tiles from
  // its pole), when two stakes are left: the open tile a live pole reaches, nearest the pump, from which a last stake over
  // the pump would link. With `raise` the stake the crew would build (poleSpot's route checks); without, open land will do.
  pumpRelay(footprint, raise = false) {
    const live = this.livePoles();
    if (this.stakesLeft() < 2 || !live.length) return null;
    const reserved = raise ? this.processBlocked() : this.blockedTiles();
    const lasts = this.pumpStakeTiles(footprint, reserved);
    if (!lasts.length) return null;
    const seen = new Set();
    let best = null;
    for (const pole of live) {
      for (let y = pole.tile[1] - POLE_REACH; y <= pole.tile[1] + POLE_REACH; y++) {
        for (let x = pole.tile[0] - POLE_REACH; x <= pole.tile[0] + POLE_REACH; x++) {
          const tile = [x, y];
          const key = frontierKey(tile);
          if (seen.has(key)) continue;
          seen.add(key);
          if (!this.stakeOpen(tile, footprint, reserved) || !this.polesLink(pole, { tile, tier: "short" })
            || !lasts.some(last => this.kingDistance(last, tile) <= POLE_REACH)) continue;
          const score = Math.min(...footprint.map(foot => this.kingDistance(foot, tile)));
          if (best && score >= best.score) continue;
          const found = raise ? this.poleSpot(tile, live) : { tile };
          if (found) best = { ...found, score };
        }
      }
    }
    return best;
  }

  // 2 x 2 land near camp beside water that a pole can power, on a lake when one is in reach. I1 gate: near the camp or
  // anything it has built (growth.js campReachTiles), the PUMP_CANDIDATES nearest the campfire (v8 197's camp had
  // covered every shore within KILN_RADIUS of the campfire by day 20).
  pumpSite() {
    const blocked = this.blockedTiles();
    const shore = { lake: [], pond: [] };
    for (const [x, y] of this.campReachTiles(KILN_RADIUS)) {
      const footprint = frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0);
      if (!footprint.every(point => this.walkable(point, undefined, blocked))) continue;
      const body = this.waterBody(footprint);
      if (body && this.pumpPoleReach(footprint)) shore[body.pond ? "pond" : "lake"].push([x, y]);
    }
    const nearest = list => list.sort((a, b) => this.kingDistance(a, this.map.camp) - this.kingDistance(b, this.map.camp)).slice(0, PUMP_CANDIDATES);
    const site = shore.lake.length ? this.chooseFootprint("pump", [this.map.camp], nearest(shore.lake)) : null;
    return site ?? (shore.pond.length ? this.chooseFootprint("pump", [this.map.camp], nearest(shore.pond)) : null);
  }

  // 2 x 2 land near camp (or what it has built) whose door a pipe from the pump's door reaches in PIPE_RUN tiles, nearest
  // the kitchen and fields.
  tankSite() {
    const pump = this.industry.pump;
    const blocked = this.blockedTiles();
    // I1 gate: only where some door of the tank is a pipe run from the pump (v8 4242 chose a site across a bay, as the
    // crow flies, and never asked again).
    const piped = new Set();
    this.pipePath([pump.entrance], tile => { piped.add(frontierKey(tile)); return false; }, PIPE_RUN);
    const candidates = [];
    for (const [x, y] of this.campReachTiles(KILN_RADIUS)) {
      if (this.kingDistance([x, y], pump.entrance) > PIPE_RUN
        || ![0, 1, 2, 3].some(turn => piped.has(frontierKey(frontierEntrance([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, turn))))) continue;
      if (frontierFootprint([x, y], STOCKPILE_SIZE, STOCKPILE_SIZE, 0).every(point => this.walkable(point, undefined, blocked))) candidates.push([x, y]);
    }
    const users = this.waterUsers().map(site => site.entrance);
    const site = candidates.length ? this.chooseFootprint("tank", [pump.entrance, ...users], candidates) : null;
    return site && this.tankRun(site.entrance) ? site : null;
  }

  // The main pipe from the pump's door to a tank door, within PIPE_RUN, or null.
  tankRun(door) {
    const pump = this.industry.pump;
    return this.pipePath([pump.entrance], tile => frontierSameTile(tile, door), PIPE_RUN);
  }

  pumpReason() {
    const source = this.waterBody(this.footprintTiles(this.industry.pump?.tile ?? this.map.camp, 2, 2));
    return `Water works is known. A shore pump on ${source?.pond ? "the pond" : "the lake"} can fill a tank for the fields and the kitchen.`;
  }

  tankReason() { return "The shore pump stands. A water tank near the kitchen and fields, piped from the pump, holds what it draws."; }

  // The pipe is laid: the tank stands and a pipe runs from the pump's door to the tank's.
  pipeLaid() {
    const pump = this.industry.pump;
    const tank = this.industry.tank;
    if (!pump || !this.tankLive() || !this.fluids.pipes.length) return false;
    const byKey = this.pipeTiles();
    return byKey.has(frontierKey(pump.entrance)) && byKey.has(frontierKey(tank.entrance));
  }

  // Lay the pipe when the tank is commissioned (crew.js), or later once a route opens (advanceFluids).
  layTankPipe(worker = null) {
    const pump = this.industry.pump;
    const tank = this.industry.tank;
    if (!this.tankLive() || this.pipeLaid()) return;
    const run = this.tankRun(tank.entrance);
    if (!run) return;
    if (this.layPipe([pump.entrance, ...run], "Water")) return;
    this.note("pipe-laid", worker, { tiles: run.length + 1 });
    this.say(worker?.name ?? "Camp", `The clay pipe is laid: ${run.length + 1} tiles from the shore pump to the water tank.`);
    this.layWaterSpurs(worker);
  }

  // What takes water: the commissioned kitchen, fields, retort (frontier/retort.js), leach (frontier/leaching.js) and wash
  // house (frontier/wash-house.js).
  waterUsers() { return [this.industry.kitchen, this.industry.retort, this.industry.leach, this.industry.wash, ...this.fields].filter(site => site?.status === "commissioned"); }

  // A spur from the pipe to a tile beside each user out of reach, within the PIPE_TILES budget. Sites stand within SPUR_RUN
  // king steps of the pipe, so a 4-way spur may need twice that (v8 197's retort needed 11). Asked once
  // a minute; the same users and pipe are not searched again (pipe paths cross only land, which never changes).
  layWaterSpurs(worker = null) {
    if (!this.pipeLaid()) return;
    const users = this.waterUsers().filter(site => !this.waterReach(site));
    const key = `${users.map(site => frontierKey(site.tile)).join(";")}|${this.fluids.pipes.length}`;
    if (!users.length || this.spurCheck === key) return;
    this.spurCheck = key;
    for (const site of users) {
      const tiles = this.siteTiles(site);
      const run = this.pipePath(this.fluids.pipes.map(pipe => pipe.tile), tile => tiles.some(point => this.kingDistance(point, tile) <= WATER_REACH), SPUR_RUN * 2);
      if (!run?.length || this.fluids.pipes.length + run.length > PIPE_TILES || this.layPipe(run, "Water")) continue;
      const label = site.kind === "kitchen" ? "the kitchen" : site.kind === "retort" ? "the retort" : site.kind === "leach" ? "the leach" : site.kind === "wash" ? "the wash house" : `field ${site.id.split("-")[1]}`;
      this.note("pipe-laid", worker, { tiles: run.length });
      this.say(worker?.name ?? "Camp", `A spur of clay pipe now runs to ${label}: ${run.length} tiles.`);
    }
  }

  // The pump runs while the pipe is laid, the tank has room and the source has water.
  pumpRunning() {
    return this.pumpLive() && this.pipeLaid() && this.fluidHeld("Water") < TANK_CAPACITY && (this.fluids.pond?.level ?? 1) > 0;
  }

  pumpPowerDemand() { return this.processOn() && this.pumpRunning() && this.pumpPowered() ? PUMP_WATTS : 0; }

  // Each tick after power is settled (step): the pond refills, and a fully powered pump works toward its next unit.
  advanceFluids() {
    if (!this.processOn() || !this.pumpLive()) return;
    if (this.fluids.pond) this.refillPond(this.pumpSource());
    this.tipGrit();
    if (this.tankLive() && this.tick % 60 === 0) {
      if (!this.pipeLaid()) this.layTankPipe();
      else this.layWaterSpurs();
    }
    if (!this.pumpRunning() || (this.power.reading?.pumpAllocatedW ?? 0) < PUMP_WATTS) return;
    this.fluids.pumpWork++;
    if (this.fluids.pumpWork < this.workTicks(PUMP_WORK)) return;
    this.fluids.pumpWork = 0;
    this.fluidMake("Water", 1);
    if (!this.fluids.pond) return;
    this.fluids.pond.level--;
    if (!this.fluids.pond.level) {
      this.note("pond-dry", null, {});
      this.say("Camp", "The pond is dry. The shore pump waits for it to fill again.");
    }
  }

  // The pump is commissioned (crew.js): a pond's level starts full.
  pumpCommissioned() {
    const source = this.pumpSource();
    if (source?.pond) this.fluids.pond = { level: this.pondCapacity(source) };
  }

  // A 2 x 2 site's tiles, turned to its orientation.
  siteTiles(site) { return frontierFootprint(site.tile, 2, 2, frontierOrientation(site)); }

  // A site the pipe or the tank reaches: one of its tiles within WATER_REACH of either.
  waterReach(site) {
    if (!this.pipeLaid()) return false;
    const reach = [...this.siteTiles(this.industry.tank), ...this.fluids.pipes.map(pipe => pipe.tile)];
    return this.siteTiles(site).some(tile => reach.some(point => this.kingDistance(point, tile) <= WATER_REACH));
  }

  irrigateOn() { return this.processOn() && this.researchOn() && this.available("irrigate", "ability"); }

  fieldIrrigable(field) { return this.irrigateOn() && field.status === "commissioned" && this.waterReach(field); }

  // At harvest (crew.js): each field in reach takes its water and gives more crops. Returns the extra crops.
  irrigateHarvest(fields) {
    if (!this.irrigateOn()) return 0;
    const watered = fields.filter(field => this.fieldIrrigable(field) && this.fluidUse("Water", IRRIGATE_WATER, "field")).length;
    if (watered) this.note("fields-irrigated", null, { fields: watered });
    return watered * IRRIGATED_YIELD;
  }

  // Extra crops irrigation has given (cropsGrown, growth.js).
  irrigatedCrops() { return Math.floor((this.fluids.used.field ?? 0) / IRRIGATE_WATER) * IRRIGATED_YIELD; }

  // What irrigation adds to a harvest now (planning, growth.js fieldYield).
  irrigatedYield() {
    return this.irrigateOn() ? this.fields.filter(field => this.fieldIrrigable(field)).length * IRRIGATED_YIELD : 0;
  }

  // The kitchen's pot goes on (kitchen.js): with its door in reach and room in its buffer for the extra stew, it takes water.
  waterPot(site) {
    if (!this.processOn() || !this.waterReach(site) || site.output + industryBatchOut("kitchen") + 1 > industryOutputCap("kitchen")) return false;
    return this.fluidUse("Water", STEW_WATER, "stew");
  }

  // Pots that took water and are cooked or cooking.
  wateredPots() { return Math.floor((this.fluids.used.stew ?? 0) / STEW_WATER); }

  // The extra stew of watered pots already off the fire (one each; a wet pot still cooking is not made yet).
  wateredStew() { return this.wateredPots() - Number(this.industry.kitchen?.wet === true); }

  // The extra stew of the pot now coming off the fire: 1 when the running pot took water (it is the last one counted).
  potWater(site) {
    if (site.kind !== "kitchen" || !this.processOn() || !site.wet) return 0;
    site.wet = false;
    return 1;
  }

  pumpStatus() {
    if (!this.pumpPowered()) return this.poleWaiting();
    if (!this.industry.tank) return "Waiting for a water tank.";
    if (!this.pipeLaid()) return this.tankLive() ? "Waiting for a route for the pipe." : "Waiting for the water tank.";
    if (this.fluids.pond && !this.fluids.pond.level) return "The pond is dry. Waiting for it to fill.";
    if (this.fluidHeld("Water") >= TANK_CAPACITY) return "The tank is full. Idle.";
    return (this.power.reading?.pumpAllocatedW ?? 0) >= PUMP_WATTS ? `Pumping at ${PUMP_WATTS} W.` : "Waiting for power.";
  }

  tankStatus() {
    const users = this.waterUsers().filter(site => this.waterReach(site)).length;
    const pond = this.fluids.pond ? ` The pond holds ${this.fluids.pond.level} of ${this.pondCapacity(this.pumpSource())}.` : "";
    return `Holds ${this.fluidHeld("Water")} of ${TANK_CAPACITY} water for ${users} in reach.${pond}`;
  }

  waterWaiting(kind) {
    if (!this.processOn()) return "Process is off in this run.";
    if (!this.waterWorksOn()) return "Needs Water works.";
    return kind === "pump" ? "Waiting for the workshop's power, then a site on the bank a pole can reach." : "Waiting for the shore pump, then a site the pipe reaches.";
  }

  // A camp stake over the pump (choosePowerWork, after the workshop's own): the unfinished pole first. With no stake
  // left or none in reach, a line pole or a pylon once Line work is known (frontier/pole-tiers.js).
  choosePumpPole(worker) {
    if (!this.processOn() || !this.industry.pump || this.pumpPowered()) return false;
    // M6.5 Relay ticket 4: never a relay pylon, whose wire may wait on the tar this pump's water makes.
    const unfinished = this.power.poles.find(pole => pole.status !== "commissioned" && pole.tier !== "relay");
    if (unfinished) return this.advancePowerBuild(worker, unfinished, unfinished.id);
    const best = this.stakesLeft() > 0 ? this.pumpStakeSpot() ?? this.pumpRelay(this.pumpFootprint(), true) : null;
    if (!best) return this.chooseLinePole(worker, this.pumpFootprint());
    const pole = this.makePole(worker, best.tile, best.entrance);
    return this.advancePowerBuild(worker, pole, pole.id);
  }

  // I1 gate: never on the fuel belt's tiles, laid or to come (retort.js processBlocked).
  pumpStakeSpot() {
    const live = this.livePoles();
    const reserved = this.processBlocked();
    let best = null;
    for (const [px, py] of this.pumpFootprint()) {
      for (let y = py - POLE_SUPPLY; y <= py + POLE_SUPPLY; y++) {
        for (let x = px - POLE_SUPPLY; x <= px + POLE_SUPPLY; x++) {
          if (reserved.has(frontierKey([x, y]))) continue;
          const spot = this.poleSpot([x, y], live);
          if (!spot) continue;
          const score = Math.min(...live.map(pole => this.kingDistance(pole.tile, spot.tile)));
          if (!best || score < best.score) best = { ...spot, score };
        }
      }
    }
    return best;
  }
});

// Save checks (saveIndustry): the pump and the tank stand only in a process research run that knows Water works; the
// pump beside water. Neither holds or makes anything; the kitchen's `wet` flag only with process on.
function validWaterSite(run, site, save) {
  const known = run.processOn() && run.researchOn() && Boolean(save.research?.known?.includes?.("water-works"));
  return known && site.input === 0 && site.output === 0 && site.fuel === 0 && site.batches === 0
    && (site.kind !== "pump" || run.waterBody(run.footprintTiles(site.tile, 2, 2)) !== null)
    && (site.kind !== "tank" || save.industry?.pump?.status === "commissioned");
}

// Load `save.fluids` after every site and the crew (saveFluids runs before the item accounting): a process run has the
// block from schema 21 (older ones start empty); the pipe runs from the pump's door to the tank's once the tank stands;
// the pond only beside a commissioned pump on a pond, within its capacity; the tank within TANK_CAPACITY; irrigation
// only once `irrigate` is known; the kitchen's wet pot is a running pot that took water.
function saveFluids(ctx) {
  const { run, save, valid } = ctx;
  if (!run.processOn()) {
    valid(save.fluids === undefined && run.industry.kitchen?.wet === undefined, "fluids");
    return;
  }
  if (save.schemaVersion < 21) valid(save.fluids === undefined, "fluids");
  else valid(validFluidBlock(run, save.fluids), "fluids");
  const block = save.fluids ?? frontierFluids();
  run.fluids = block;
  const source = run.pumpSource();
  const kitchen = run.industry.kitchen;
  const cooking = run.industryOperator("kitchen")?.job.started === true;
  valid(block.pipes.every(pipe => pipe.fluid === "Water") && (!block.pipes.length || run.pipeLaid() && block.pipes.length <= PIPE_TILES
    && run.fluidNetworks().length === 1)
    && (block.pond === null ? !run.pumpLive() || !source?.pond : run.pumpLive() && source?.pond && block.pond.level <= run.pondCapacity(source))
    && run.fluidHeld("Water") <= TANK_CAPACITY && (run.fluidHeld("Water") === 0 && !block.made.Water || run.pipeLaid())
    && block.pumpWork < run.workTicks(PUMP_WORK) * 4
    && (!(block.used.field ?? 0) || save.research?.known?.includes?.("water-works")) && (block.used.field ?? 0) % IRRIGATE_WATER === 0
    && (block.used.stew ?? 0) % STEW_WATER === 0 && run.wateredPots() <= (kitchen ? kitchen.cooked.Crops + kitchen.cooked.Fish : 0)
    && (kitchen?.wet === undefined || typeof kitchen.wet === "boolean" && (!kitchen.wet || cooking && run.wateredPots() > 0)), "fluid network");
}
