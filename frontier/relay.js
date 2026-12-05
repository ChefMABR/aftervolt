"use strict";

// M6.5 Relay ticket 3 `relay-site` (docs/context/relay.md). With `relay: true` (which counts only with process on):
// - An old relay tower lies in ruins once per map, placed when the run starts (`relaySite`; the same map and flags always
//   give the same place): open land 30 to 45 tiles from camp (else the farthest open spot), clear of the camp plan's
//   sites, deposits and finds, outside the starting sight. Its pad is 3 x 3; the station on it takes the middle-north
//   2 x 2 like any other, with its loading tile on the pad's south row.
// - Once the radio mast stands it hears the relay's beacon (`advanceRelay`): the ground round it comes into sight and
//   the site shows on the map. `relay.heard` keeps the tick.
// - Stage 1 Footing (RELAY_STAGES[0]): once Relay survey is known and the beacon heard, the crew marks the footing, an
//   industry station (`industry.relay`) whose bill is the stage's bill. Once built, the crew shores it up in shifts
//   (its batches, INDUSTRY.relay.work each, four a crew-day); a worker still standing on the pad keeps at it. The last shift
//   finishes the stage: the rubble left over is a cache of scrap at the loading tile (`relay-rubble`), carried in like
//   any cache, for the salvage bench.
// Saved as `save.relay` (schema 28, relay runs only): `{ heard, done, charge }`, the tick the beacon was heard (or null), the
// tick each stage finished, in order, the cell rack's charge (schema 29, frontier/relay-grid.js) and stage 4's hold and
// last keeper's shift (schema 31, frontier/relay-signal.js). Art: finds-art.js
// (`relayObjects`, `drawRelaySite`).
const RELAY_NEAR = 30;
const RELAY_FAR = 45;
// How far round the relay the beacon shows the ground.
const RELAY_SIGHT = 4;
const RELAY_SHIFTS_A_DAY = 4;
const RELAY_FOOTING_SHIFTS = RELAY_STAGES[0].work * RELAY_SHIFTS_A_DAY;
const RELAY_RUBBLE = "relay-rubble";
const RELAY_KEYS = "heard,done,charge,held,kept,filled,ended";

frontierMixin(FrontierColony, class {
  // Where the relay lies: { tile, entrance, orientation: 0, pad } (`tile` is the station's 2 x 2 corner, `pad` the 3 x 3
  // ruin's), or null in runs without the relay. Found once from the fresh map (kept off the colony's own keys).
  relaySite() {
    if (this.relayCache === undefined) {
      Object.defineProperty(this, "relayCache", { value: this.relayOn() ? this.placeRelay() : null, writable: true, configurable: true, enumerable: false });
    }
    return this.relayCache;
  }

  placeRelay() {
    const { width, height, camp } = this.map;
    const start = this.fogOn() ? this.fogStart() : null;
    const taken = new Set(this.nodes.map(node => frontierKey(node.tile)));
    for (const sites of Object.values(this.map.sites)) {
      for (const [x, y] of sites) for (const point of frontierFootprint([x, y], 3, 3, 0)) taken.add(frontierKey(point));
    }
    const finds = this.fogOn() ? [...this.findSites().ruins, ...this.findSites().caches].map(find => find.tile) : [];
    const seed = this.configuration.seed >>> 0;
    const mix = (x, y) => {
      let value = (Math.imul(x + 7, 0x85ebca6b) ^ Math.imul(y + 3, 0xc2b2ae35) ^ seed) >>> 0;
      value = Math.imul(value ^ value >>> 15, 0x2c1b3c6d) >>> 0;
      return (value ^ value >>> 12) >>> 0;
    };
    const spots = [];
    for (let y = 1; y + 3 < height; y++) for (let x = 1; x + 3 < width; x++) {
      const pad = frontierFootprint([x, y], 3, 3, 0);
      const centre = [x + 1, y + 1];
      if (pad.some(([px, py]) => start?.[py * width + px] || taken.has(frontierKey([px, py])) || this.surface(px, py) !== "land" || !this.walkable([px, py]))
        || finds.some(tile => Math.hypot(tile[0] - centre[0], tile[1] - centre[1]) < FIND_SPACING)) continue;
      spots.push({ pad: [x, y], distance: Math.hypot(centre[0] - camp[0], centre[1] - camp[1]), order: mix(x, y) });
    }
    const inReach = spots.filter(spot => spot.distance >= RELAY_NEAR && spot.distance <= RELAY_FAR).sort((a, b) => a.order - b.order);
    const farthest = spots.filter(spot => spot.distance < RELAY_NEAR).sort((a, b) => b.distance - a.distance || a.order - b.order);
    // The footing may not cut the camp off from any ground it reaches now (its own door, deposits, finds): with its 2 x 2
    // blocked, the camp still reaches every tile it did but those four.
    const reach = this.relayReach();
    for (const { pad } of [...inReach, ...farthest]) {
      const tile = [pad[0] + 1, pad[1]];
      const entrance = frontierEntrance(tile, 2, 2, 0);
      const footprint = frontierFootprint(tile, 2, 2, 0);
      if (footprint.every(point => reach.has(frontierKey(point))) && this.relayReach([tile, 2, 2, 0]).size === reach.size - footprint.length) {
        return { tile, entrance, orientation: 0, pad };
      }
    }
    return null;
  }

  // Tiles the camp reaches on foot (with `footprint` blocked), as keys.
  relayReach(footprint) {
    const blocked = this.blockedTiles();
    const seen = new Set([frontierKey(this.map.camp)]);
    const queue = [this.map.camp];
    for (let i = 0; i < queue.length; i++) {
      for (const [dx, dy] of frontierSteps) {
        const next = [queue[i][0] + dx, queue[i][1] + dy];
        const id = frontierKey(next);
        if (!seen.has(id) && this.walkable(next, footprint, blocked)) {
          seen.add(id);
          queue.push(next);
        }
      }
    }
    return seen;
  }

  relayState() {
    this.relay ??= { heard: null, done: [], charge: 0, held: 0, kept: null, filled: 0, ended: null };
    return this.relay;
  }

  relayHeard() { return this.relayOn() && this.relayState().heard !== null; }

  // Stages finished (0 to 4).
  relayStage() { return this.relayOn() ? this.relayState().done.length : 0; }

  // End of every step: once the mast stands, it hears the beacon and the site comes into sight.
  advanceRelay() {
    this.advanceRelayPower();
    this.advanceRelayParts();
    this.advanceRelaySignal();
    if (this.tick % 60 !== 0 || !this.relayOn() || this.relayHeard() || !this.mastLive()) return;
    const site = this.relaySite();
    if (!site) return;
    this.relayState().heard = this.tick;
    if (this.fogOn()) this.reveal([site.pad[0] + 1, site.pad[1] + 1], RELAY_SIGHT);
    this.note("relay-heard", null, { tile: [...site.tile] });
    this.say("Camp", `The mast picked up a beacon from the fog at ${site.tile.join(",")}: an old relay tower, still calling. Relay survey would tell us how to shore it up.`);
  }

  // M6.5 Relay ticket 10 (the gate): with the beacon heard, the crew puts the relay's techs ahead of side techs (research
  // picks, researchNeeds): Relay survey answers the beacon (2), and every tech Signal work still waits on is on the way (1).
  relayResearchNeed(row) {
    if (!this.relayHeard()) return null;
    if (row.id === "relay-survey") return { score: 2, why: "The relay's beacon is calling. Relay survey would tell us how to shore up its footing." };
    const path = new Set();
    const walk = id => {
      if (path.has(id) || this.knows(id)) return;
      path.add(id);
      this.researchTechs().find(entry => entry.id === id)?.needs.forEach(walk);
    };
    walk("signal-work");
    return path.has(row.id) ? { score: 1, why: `The relay waits on Signal work, and Signal work on this. ${row.why}` } : null;
  }

  // The footing is marked once the beacon is heard and Relay survey is known, while its pad is still clear.
  relayWanted() {
    return !this.industry.relay && this.relayHeard() && this.knows("relay-survey") && this.relayFootingSite() !== null;
  }

  // The footing's spot while its pad is clear and the way in goes round it; looked up at most once a 60-tick check (an
  // uncached route), so a blocked pad costs nothing per worker.
  relayFootingSite() {
    const site = this.relaySite();
    if (!site) return null;
    const check = this.tick - this.tick % 60;
    if (this.relayFootingCheck?.tick !== check) {
      const blocked = this.blockedTiles();
      const open = frontierFootprint(site.tile, 2, 2, 0).every(point => this.walkable(point, undefined, blocked)) && this.walkable(site.entrance, undefined, blocked)
        && this.route(this.map.camp, site.entrance, [site.tile, 2, 2, 0], false) !== null;
      Object.defineProperty(this, "relayFootingCheck", { value: { tick: check, open }, writable: true, configurable: true, enumerable: false });
    }
    // Nobody may be standing on or stepping onto it (checked every call: workers move each tick).
    const draft = [site.tile, 2, 2, 0];
    if (this.workers.some(worker => !this.walkable(worker.tile, draft) || worker.nextTile && !this.walkable(worker.nextTile, draft))) return null;
    return this.relayFootingCheck.open ? { tile: [...site.tile], entrance: [...site.entrance], orientation: 0 } : null;
  }

  // What the footing's and the cell rack's bills still need of an item while supplied (the bench and kiln make it, the
  // caravan keeps it).
  relayBillOwed(item) {
    return RELAY_KINDS.reduce((sum, kind) => {
      const site = this.industry[kind];
      const need = INDUSTRY[kind].cost[item];
      return !need || site?.status !== "supplying" ? sum : sum + Math.max(0, need - site.staged[item] - this.industryClaims(kind, "industry-supply", item));
    }, 0);
  }

  relayReason() { return "The relay's beacon is heard and Relay survey is known. Its footing must be shored up before anything stands on it."; }

  // Shoring shifts: every shift of the footing until it is done (its batches).
  relayBatchTarget() { return this.industry.relay?.status === "commissioned" ? RELAY_FOOTING_SHIFTS : 0; }

  // A worker standing on the pad keeps shoring (the walk out is long).
  relayHolds(worker) {
    const site = this.industry.relay;
    return site?.status === "commissioned" && site.batches < RELAY_FOOTING_SHIFTS && frontierSameTile(worker.tile, site.entrance);
  }

  // A shift is done (crew.js): the last one finishes stage 1, and the rubble left over is a cache of scrap.
  relayShift(worker) {
    const site = this.industry.relay;
    if (site.batches < RELAY_FOOTING_SHIFTS || this.relayStage() > 0) return;
    this.relayState().done.push(this.tick);
    this.nodes.push(this.relayRubble());
    this.cache.clear();
    this.note("relay-footing", worker, { tile: [...site.tile] });
    this.say(worker.name, `The relay's footing is shored up. We cleared ${RELAY_STAGES[0].scrap} scrap from the rubble; it can go to the salvage bench. Next the relay needs power.`);
  }

  relayRubble() {
    const { scrap } = RELAY_STAGES[0];
    return { id: RELAY_RUBBLE, item: "Scrap", tile: [...this.industry.relay.entrance], capacity: scrap, remaining: scrap, recovery: 0, recoveryTick: null, gathered: 0, cache: true };
  }

  relayWaiting() {
    if (!this.relayOn()) return "The relay is off in this run.";
    if (!this.relaySite()) return "No relay on this map.";
    if (!this.relayHeard()) return "Somewhere in the fog. The radio mast would hear its beacon.";
    if (!this.knows("relay-survey")) return "Beacon heard. Needs Relay survey.";
    return "Waiting for its pad to be clear and a route out to it.";
  }

  relayStatus() {
    const site = this.industry.relay;
    if (this.relayStage() > 0) return this.relayPowerStatus();
    const operator = this.industryOperator("relay");
    const shift = `shift ${site.batches + (operator ? 1 : 0)} of ${RELAY_FOOTING_SHIFTS}`;
    return operator ? `${operator.name} is shoring the footing: ${shift}.` : `Shoring the footing: ${site.batches} of ${RELAY_FOOTING_SHIFTS} shifts. Waiting for a hand with tools.`;
  }
});

// Early, before the industry: a relay run's block. A relay save from before schema 28 has none and loads as nothing heard;
// one from before 29 has no charge, one from before 31 no hold or keeper (ticket 6 checks those, saveRelaySignal), one from
// before 32 no contract count or ending (ticket 8, saveRelayEnding): it counts the filled contracts its log still holds.
function saveRelayBlock(ctx) {
  const { record, run, save, tick, valid, whole } = ctx;
  if (!run.relayOn()) {
    valid(save.relay === undefined, "relay");
    return;
  }
  if (save.schemaVersion < 28) valid(save.relay === undefined, "legacy relay");
  const log = save.market?.contracts?.log;
  const filled = Array.isArray(log) ? log.filter(entry => entry?.status === "filled").length : 0;
  const fresh = { heard: null, done: [], charge: 0, held: 0, kept: null, filled, ended: null };
  const block = save.schemaVersion < 28 ? fresh : save.schemaVersion >= 32 || !record(save.relay) ? save.relay
    : { ...save.relay, ...(save.schemaVersion === 28 ? { charge: 0 } : {}), ...(save.schemaVersion < 31 ? { held: 0, kept: null } : {}), filled, ended: null };
  valid(record(block) && Object.keys(block).join() === RELAY_KEYS && whole(block.charge) && block.charge <= RACK_WT && (block.heard === null || whole(block.heard) && block.heard > 0
    && block.heard <= tick && block.heard % 60 === 0 && run.relaySite() !== null)
    && Array.isArray(block.done) && block.done.length <= 4 && (block.heard !== null || !block.done.length)
    && block.done.every((at, index) => whole(at) && at >= (block.done[index - 1] ?? block.heard) && at <= tick), "relay");
  run.relay = { heard: block.heard, done: [...block.done], charge: block.charge, held: block.held, kept: block.kept, filled: block.filled, ended: block.ended };
}

// Save check for the footing (saveIndustry): a relay run that heard the beacon and knows Relay survey, on the relay's own
// tile, no input, output or fuel, and the stage done exactly when every shift is.
function validRelaySite(run, site, save) {
  const relay = run.relaySite();
  const { heard, done } = run.relayState();
  return run.relayOn() && heard !== null && Boolean(save.research?.known?.includes?.("relay-survey")) && frontierSameTile(site.tile, relay.tile)
    && site.orientation === 0 && site.input === 0 && site.output === 0 && site.fuel === 0 && site.batches <= RELAY_FOOTING_SHIFTS
    && site.proposedTick >= heard && (done.length > 0) === (site.batches === RELAY_FOOTING_SHIFTS)
    && (!done.length || done[0] >= site.commissionedTick);
}

// The rubble's cache (saveNodes, made later): once, at the footing's loading tile, after stage 1.
function validRelayRubble(run, saved, valid, whole) {
  const site = run.industry.relay;
  valid(run.relayStage() > 0 && site && !run.nodes.some(node => node.id === RELAY_RUBBLE) && Array.isArray(saved.tile)
    && frontierSameTile(saved.tile, site.entrance) && saved.item === "Scrap" && saved.capacity === RELAY_STAGES[0].scrap
    && saved.recovery === 0 && saved.recoveryTick === null && saved.cache === true && whole(saved.remaining)
    && saved.remaining <= saved.capacity && saved.gathered === saved.capacity - saved.remaining, "relay rubble");
  run.nodes.push({ ...run.relayRubble(), remaining: saved.remaining, gathered: saved.gathered });
}
