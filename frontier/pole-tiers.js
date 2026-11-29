"use strict";

// I1 Process ticket 6 `pole-tiers` (with `process: true`; plan in docs/context/process.md). Line work adds two pole
// tiers (POLE_TIERS in constants): a line pole (5 x 5 square, wire reach 12) and a pylon (no square, reach 24) that
// links poles only. Both carry insulated wire and have their own cap (MAX_LINE_POLES), apart from the camp stakes.
// Two poles link when either one's wire reaches the other (`polesLink`, frontier/power.js).
// The crew builds them only where a camp stake cannot power the shore pump (no stake left, or none in reach): one line
// pole when it links to the live grid from beside the pump, else a pylon first and then a line pole off the pylon. The
// retort draws no power, so it needs no pole. The tar tank dips wire only while a pole's bill owes it (`wireOwed`).
const POLE_WIRE = "Insulated wire";

frontierMixin(FrontierColony, class {
  lineWorkOn() { return this.processOn() && this.researchOn() && this.available("line-pole"); }

  linePolesLeft() { return MAX_LINE_POLES - this.power.poles.filter(pole => pole.tier !== "short").length; }

  // Could line poles (with a pylon when two are left) power this footprint from the live grid? A rough reach, like
  // pumpPoleReach's: the spots themselves are found when the pole is placed.
  lineReachable(footprint) {
    const left = this.lineWorkOn() ? this.linePolesLeft() : 0;
    if (left <= 0) return false;
    const reach = pole => left >= 2 ? 2 * POLE_TIERS.pylon.reach : Math.max(POLE_TIERS.line.reach, POLE_TIERS[pole.tier].reach);
    return this.livePoles().some(pole => footprint.some(tile => this.kingDistance(pole.tile, tile) <= reach(pole) + POLE_SUPPLY));
  }

  // A line pole over the footprint, or a pylon toward it (choosePumpPole once no camp stake can).
  chooseLinePole(worker, footprint) {
    if (!footprint.length || !this.lineWorkOn() || this.linePolesLeft() <= 0) return false;
    const live = this.livePoles();
    if (!live.length) return false;
    const line = this.lineSpot(footprint, live);
    const spot = line ?? (this.linePolesLeft() >= 2 ? this.pylonSpot(footprint, live) : null);
    if (!spot) return false;
    const pole = this.makePole(worker, spot.tile, spot.entrance, line ? "line" : "pylon");
    return this.advancePowerBuild(worker, pole, pole.id);
  }

  // poleSpot routes, so candidates are ranked first and checked best first.
  firstPoleSpot(candidates, live, tier) {
    for (const { tile } of candidates.sort((a, b) => a.score - b.score)) {
      const spot = this.poleSpot(tile, live, tier);
      if (spot) return spot;
    }
    return null;
  }

  // A line pole whose square covers the footprint and whose wire links a live pole, nearest the grid.
  lineSpot(footprint, live) {
    const seen = new Set();
    const candidates = [];
    for (const [fx, fy] of footprint) {
      for (let y = fy - POLE_SUPPLY; y <= fy + POLE_SUPPLY; y++) {
        for (let x = fx - POLE_SUPPLY; x <= fx + POLE_SUPPLY; x++) {
          const tile = [x, y];
          const key = frontierKey(tile);
          if (seen.has(key)) continue;
          seen.add(key);
          const links = live.filter(pole => this.polesLink(pole, { tile, tier: "line" }));
          if (links.length) candidates.push({ tile, score: Math.min(...links.map(pole => this.kingDistance(pole.tile, tile))) });
        }
      }
    }
    return this.firstPoleSpot(candidates, live, "line");
  }

  // A pylon a live pole links, near enough to the footprint that a line pole beside it links the pylon: nearest the
  // footprint, so the long span runs from the grid.
  pylonSpot(footprint, live) {
    const [fx, fy] = footprint[0];
    const span = POLE_TIERS.pylon.reach - POLE_SUPPLY;
    const candidates = [];
    for (let y = fy - span; y <= fy + span; y++) {
      for (let x = fx - span; x <= fx + span; x++) {
        const tile = [x, y];
        if (!this.walkable(tile) || !live.some(pole => this.polesLink(pole, { tile, tier: "pylon" }))) continue;
        candidates.push({ tile, score: this.kingDistance(tile, footprint[0]) });
      }
    }
    return this.firstPoleSpot(candidates, live, "pylon");
  }

  // Why the pump has no power yet (pumpStatus).
  poleWaiting() {
    const pending = this.power.poles.find(pole => pole.status !== "commissioned" && pole.tier !== "short");
    if (pending) {
      const label = POLE_TIERS[pending.tier].label.toLowerCase();
      return pending.status === "supplying" && pending.staged[POLE_WIRE] < POLE_TIERS[pending.tier].cost[POLE_WIRE]
        ? `Waiting for insulated wire for a ${label}.` : `Waiting for a ${label} toward it.`;
    }
    if (this.stakesLeft() > 0) return "Waiting for a camp stake over it.";
    return this.lineWorkOn() ? "Waiting for a line pole over it." : "No pole covers it and the grid has no stake left.";
  }

  // Wire the unfinished poles' bills still lack, less what is in hand (tarOwes, frontier/tar-goods.js). Tests patch it.
  wireOwed() {
    const billed = this.power.poles.reduce((sum, pole) => pole.status !== "supplying" ? sum
      : sum + (POLE_TIERS[pole.tier].cost[POLE_WIRE] ?? 0) - (pole.staged[POLE_WIRE] ?? 0), 0);
    return Math.max(0, billed - this.tarGoodsHeld(POLE_WIRE));
  }
});
