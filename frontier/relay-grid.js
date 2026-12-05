"use strict";

// M6.5 Relay ticket 4 `relay-power` (docs/context/relay.md). Stage 2 Power, in a relay run once the footing is shored up
// and Line work and Storage cells are known (`relayPowerOn`):
// - The relay line: relay pylons (POLE_TIERS.relay: no square, wire reach 24, a pylon's bill) carry the grid out to the
//   relay, apart from the line poles' cap (at most RELAY_PYLONS). The crew sets them one at a time (choosePowerWork, after
//   the pump's pole): each on known open ground a live pole links, nearest the footing's door. The line is live once a
//   live relay pylon stands within RELAY_HOOKUP of that door (`relayHookup`).
// - The cell rack (`industry.rack`, a 2 x 2 station within RACK_REACH of the footing's door): stage 2's bill (4 cells, 2
//   glass), so the cell bench makes RACK_CELLS more (`relayCells`) and the glassworks fires its glass (`relayRackGlass`).
// - Charging: once the rack stands and the line is live, it takes RACK_CHARGE_WATTS of the generator's spare watts (after
//   the battery bank, while the generator holds BANK_CHARGE_FUEL charcoal) until it holds RACK_WT. Charged, stage 2 is done.
// The rack's charge is saved in `save.relay.charge` (schema 29). Art: finds-art.js (`drawCellRack`), pole-art.js.
const RELAY_PYLONS = 4;
const RELAY_HOOKUP = 3;
const RACK_REACH = 4;
const RACK_CELLS = RELAY_STAGES[1].bill.Cells;
const RACK_WT = 2 * CHARCOAL_WT;
const RACK_CHARGE_WATTS = 40;

frontierMixin(FrontierColony, class {
  // Stage 2 is under way: the footing is done and its techs are known.
  relayPowerOn() { return this.relayStage() === 1 && RELAY_STAGES[1].needs.every(id => this.knows(id)); }

  relayPylons() { return this.polesOf("relay"); }

  // The live relay pylon beside the footing's door, or null.
  relayHookup() {
    const door = this.industry.relay?.entrance;
    return door ? this.livePoles().find(pole => pole.tier === "relay" && this.kingDistance(pole.tile, door) <= RELAY_HOOKUP) ?? null : null;
  }

  relayPowered() { return this.relayOn() && this.relayHookup() !== null; }

  // Power work: the unfinished relay pylon first, then the next one toward the relay.
  chooseRelayPylon(worker) {
    if (!this.relayPowerOn() || this.relayPowered()) return false;
    const pylons = this.relayPylons();
    const unfinished = pylons.find(pole => pole.status !== "commissioned");
    if (unfinished) return this.advancePowerBuild(worker, unfinished, unfinished.id);
    const spot = pylons.length < RELAY_PYLONS ? this.relayPylonSpot() : null;
    if (!spot) return false;
    this.relayPylonCheck = null;
    const pole = this.makePole(worker, spot.tile, spot.entrance, "relay");
    return this.advancePowerBuild(worker, pole, pole.id);
  }

  // The next pylon's spot, searched at most once a 60-tick check (it routes); nobody may stand on it (checked every call).
  relayPylonSpot() {
    const check = this.tick - this.tick % 60;
    if (this.relayPylonCheck?.tick !== check) {
      Object.defineProperty(this, "relayPylonCheck", { value: { tick: check, spot: this.findRelayPylonSpot() }, writable: true, configurable: true, enumerable: false });
    }
    const spot = this.relayPylonCheck.spot;
    return spot && !this.workers.some(worker => frontierSameTile(worker.tile, spot.tile) || worker.nextTile && frontierSameTile(worker.nextTile, spot.tile)) ? spot : null;
  }

  // Known open ground a live pole links, off the relay's pad, nearer the footing's door than any live pole (nearest
  // first, but not crowding the door; the last one where the tower does not hide it, `relayInView`).
  findRelayPylonSpot() {
    const door = this.industry.relay.entrance;
    const live = this.livePoles();
    if (!live.length) return null;
    const near = Math.min(...live.map(pole => this.kingDistance(pole.tile, door)));
    const pad = new Set(frontierFootprint(this.relaySite().pad, 3, 3, 0).map(frontierKey));
    const reserved = this.processBlocked();
    const candidates = [];
    for (let y = door[1] - near + 1; y < door[1] + near; y++) {
      for (let x = door[0] - near + 1; x < door[0] + near; x++) {
        const tile = [x, y];
        const key = frontierKey(tile);
        if (pad.has(key) || reserved.has(key) || !this.walkable(tile) || !this.tileKnown(tile)
          || !live.some(pole => this.polesLink(pole, { tile, tier: "relay" }))) continue;
        const distance = this.kingDistance(tile, door);
        candidates.push({ tile, score: Math.max(2, distance) + (distance <= RELAY_HOOKUP && !this.relayInView(tile) ? RELAY_HOOKUP : 0) });
      }
    }
    return this.firstPoleSpot(candidates, live, "relay");
  }

  // A tile the tower neither hides nor stands in front of on the map: off its screen column (x - y) by 3 or more.
  relayInView(tile) {
    const relay = this.relaySite().tile;
    return Math.abs(tile[0] - tile[1] - (relay[0] - relay[1])) >= 3;
  }

  rackWanted() { return !this.industry.rack && this.relayPowerOn(); }

  rackSite() { return this.relayBesideSite("rack"); }

  // A relay station's spot (the rack, ticket 5's transmitter): 2 x 2 known land within RACK_REACH of the footing's door,
  // off the relay's pad, in view if it can be (`relayInView`).
  relayBesideSite(kind) {
    const door = this.industry.relay.entrance;
    const pad = new Set(frontierFootprint(this.relaySite().pad, 3, 3, 0).map(frontierKey));
    const candidates = this.processCandidates(door, RACK_REACH, tile => frontierFootprint(tile, 2, 2, 0).every(point => !pad.has(frontierKey(point))));
    const seen = candidates.filter(tile => this.relayInView(tile));
    const site = seen.length ? this.chooseFootprint(kind, [door], seen) : null;
    return site ?? (candidates.length ? this.chooseFootprint(kind, [door], candidates) : null);
  }

  rackLive() { return this.industry.rack?.status === "commissioned"; }

  // Cells and glass the rack's bill adds to the cell bench's and the glassworks' targets once it is marked.
  relayCells() { return this.industry.rack ? RACK_CELLS : 0; }

  relayRackGlass() { return this.industry.rack ? INDUSTRY.rack.cost.Glass : 0; }

  // The rack stands on a live line and has room (ticket 10: the pit then keeps the generator at BANK_CHARGE_FUEL,
  // generatorRefillBatches; with no other load v8 197's rack sat at 12% for 40 days).
  rackWantsCharge() { return this.rackLive() && this.relayState().charge < RACK_WT && this.relayPowered(); }

  // What the rack asks of spare watts this tick (describePower): while the line is live and it has room.
  rackChargeW(fuel) {
    return this.rackWantsCharge() && fuel >= BANK_CHARGE_FUEL ? Math.min(RACK_CHARGE_WATTS, RACK_WT - this.relayState().charge) : 0;
  }

  rackRoom() { return this.rackLive() ? RACK_WT - this.relayState().charge : 0; }

  settleRack(chargedW) {
    if (chargedW) this.relayState().charge += chargedW;
  }

  rackPercent() { return this.relayOn() ? Math.floor(this.relayState().charge * 100 / RACK_WT) : 0; }

  // From advanceRelay, every step: the rack charged finishes stage 2.
  advanceRelayPower() {
    if (this.relayStage() !== 1 || this.relayState().charge < RACK_WT) return;
    this.relayState().done.push(this.tick);
    this.note("relay-power", null, { tile: [...this.industry.relay.tile] });
    this.say("Camp", "The relay's cell rack is charged and its line is live: the old tower hums again. Next it needs a transmitter (Signal work).");
  }

  rackReason() { return "The relay's footing stands. A rack of cells beside it holds the charge the old transmitter will need."; }

  // The footing's words once stage 1 is done (relayStatus).
  relayPowerStatus() {
    if (this.relayStage() >= 2) return this.relayPartsStatus();
    if (!this.relayPowerOn()) return "The footing is shored up. Power needs Line work and Storage cells.";
    const up = this.relayPylons().filter(pole => pole.status === "commissioned").length;
    const line = this.relayPowered() ? "the line is live" : `${up} relay pylon${up === 1 ? "" : "s"} up, the line is not live yet`;
    const rack = !this.industry.rack ? "the cell rack is not marked yet" : this.rackLive() ? `the cell rack is ${this.rackPercent()}% charged` : "the cell rack is being built";
    return `Power: ${line}; ${rack}.`;
  }

  rackStatus() {
    const charge = `Charge ${this.rackPercent()}%`;
    if (this.relayStage() >= 2) return `${charge}: charged.`;
    if (!this.relayPowered()) return `${charge}. Waiting for the relay line.`;
    const charging = this.power.reading?.rackW ?? 0;
    return charging ? `${charge} (charging at ${charging} W).` : `${charge}. Waiting for spare watts.`;
  }

  rackWaiting() {
    if (!this.relayOn()) return "The relay is off in this run.";
    if (this.relayStage() < 1) return "Waiting for the relay's footing.";
    if (!this.relayPowerOn()) return "Needs Line work and Storage cells.";
    return "Waiting for a site beside the relay.";
  }
});

// Save check for the rack (saveIndustry): a relay run past stage 1 that knows stage 2's techs; it takes no batch.
function validRackSite(run, site, save) {
  return run.relayOn() && run.relayStage() >= 1 && RELAY_STAGES[1].needs.every(id => Boolean(save.research?.known?.includes?.(id)))
    && site.fuel === 0 && site.input === 0 && site.output === 0 && site.batches === 0 && site.proposedTick >= run.relayState().done[0];
}

// Save check for a relay pylon's tier (savePower): the same run and techs, at most RELAY_PYLONS.
function validRelayPylons(run, save, tiers) {
  const count = tiers.filter(tier => tier === "relay").length;
  return !count || count <= RELAY_PYLONS && run.relayOn() && run.relayStage() >= 1
    && RELAY_STAGES[1].needs.every(id => Boolean(save.research?.known?.includes?.(id)));
}

// After the cells: the rack holds charge only once it stands, and stage 2 is done exactly when it is full.
function saveRelayPower(ctx) {
  const { run, valid } = ctx;
  if (!run.relayOn()) return;
  const { done, charge } = run.relayState();
  const rack = run.industry.rack;
  valid((charge === 0 || rack?.status === "commissioned") && (done.length >= 2) === (charge === RACK_WT)
    && (done.length < 2 || done[1] >= rack.commissionedTick), "relay power");
}
