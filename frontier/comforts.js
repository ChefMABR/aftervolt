"use strict";

// M5.6 ticket 5: goods the crew uses. With `comforts: true` (and glass on) reed beds grow on the shore
// near camp, and once the glassworks fires the crew builds a joinery (Wood in, Furniture out), a loom
// (Reeds in, Clothing out) and a lamp press (Wood in, Lamp oil out), then uses what they make:
//   furniture: one piece for each worker, once (a worker with a bed and a chair rests better);
//   clothing: a set lasts CLOTHES_DAYS sim days and then wears out, so the demand never ends;
//   lamps: one per two workers, each costs LAMP_GLASS glass and burns LAMP_OIL oil each night.
// Nothing here needs a job: goods are taken from a stockpile at once (like the cold night's charcoal),
// so every item stays counted by the save's accounting. With stakes on, each comfort lifts morale
// (`moraleComforts`). With comforts off (the page, every older suite) none of this runs.
frontierMixin(FrontierColony, class {
  comfortsOn() { return this.configuration.comforts === true && this.glassOn(); }

  // Reed beds: shore tiles near camp, nearest first, clear of every fixed site and deposit (sand bars and
  // scrap piles included, since they are already nodes), spread out and reachable from camp.
  reedBeds() {
    if (!this.comfortsOn()) return [];
    const [cx, cy] = this.map.camp;
    const taken = new Set(this.nodes.map(node => frontierKey(node.tile)));
    for (const sites of Object.values(this.map.sites)) {
      for (const [x, y] of sites) for (const point of frontierFootprint([x, y], 3, 3, 0)) taken.add(frontierKey(point));
    }
    const spots = [];
    for (let y = Math.max(0, cy - REED_RADIUS); y <= Math.min(this.map.height - 1, cy + REED_RADIUS); y++) {
      for (let x = Math.max(0, cx - REED_RADIUS); x <= Math.min(this.map.width - 1, cx + REED_RADIUS); x++) {
        const tile = [x, y];
        if (taken.has(frontierKey(tile)) || frontierSameTile(tile, this.map.camp) || !this.walkable(tile)
          || !frontierSteps.some(([dx, dy]) => this.map.water(x + dx, y + dy))) continue;
        spots.push({ tile, distance: Math.abs(x - cx) + Math.abs(y - cy) });
      }
    }
    spots.sort((a, b) => a.distance - b.distance || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
    const beds = [];
    for (const { tile } of spots) {
      if (beds.some(bed => Math.abs(bed[0] - tile[0]) + Math.abs(bed[1] - tile[1]) < 4)) continue;
      if (this.workers.some(worker => this.route(worker.tile, tile) === null)) continue;
      beds.push(tile);
      if (beds.length === REED_BEDS) break;
    }
    return beds;
  }

  reedNodes() {
    return this.reedBeds().map((tile, index) => ({ id: `reed-bed-${index + 1}`, item: "Reeds", tile: [...tile],
      capacity: REED_CAPACITY, remaining: REED_CAPACITY, recovery: REED_RECOVERY, recoveryTick: null, gathered: 0 }));
  }

  // Each station is wanted once the glassworks fires (the loom only if a reed bed can be reached).
  comfortWanted(kind) {
    return this.comfortsOn() && !this.industry[kind] && this.industry.glassworks?.status === "commissioned"
      && (kind !== "loom" || this.nodes.some(node => node.item === "Reeds" && this.route(this.map.camp, node.tile) !== null));
  }

  comfortSite(kind) { return this.landSite(kind, INDUSTRY[kind].input); }

  // Households ticket 11: lamps granted on request add to the count (frontier/people.js).
  lampCap() { return Math.ceil(this.workers.length / 2) + this.ownLamps(); }

  // Cumulative batches each station should have made (each batch is 2 goods). Furniture: one per worker, ever.
  // Clothing: a set for every worker without one, plus those already issued. Oil: what has burned, plus two
  // nights ahead for every lamp the camp could have.
  comfortBatchTarget(kind) {
    if (!this.comfortsOn()) return 0;
    const c = this.comforts;
    if (kind === "joinery") return Math.ceil(Math.max(this.workers.length, c.furnished) / 2);
    if (kind === "loom") return Math.ceil((c.issued + Math.max(0, this.workers.length - c.worn.length)) / 2);
    // I1 Process ticket 8: plus the oil the wash house boils into soap (frontier/wash-house.js).
    return Math.ceil((c.burned + this.lampCap() * LAMP_OIL * OIL_NIGHTS_AHEAD + this.washOil()) / 2);
  }

  // Take one item out of a stockpile nobody has claimed it from. False when there is none.
  takeStored(item) {
    const pile = this.piles().find(entry => this.freeStock(item, entry.id) > 0);
    if (!pile) return false;
    pile.inventory[item]--;
    return true;
  }

  // Once a tick: wear out old clothes, use what the stockpiles hold, burn oil at dusk.
  advanceComforts() {
    if (!this.comfortsOn()) return;
    const c = this.comforts;
    const day = this.dayTicks() * 60;
    if (this.tick % 30 !== 0) return;
    const keep = c.worn.filter(issued => this.tick - issued < CLOTHES_DAYS * day);
    if (keep.length !== c.worn.length) c.worn = keep;
    while (c.furnished < this.workers.length && this.takeStored("Furniture")) {
      if (!c.furnished++) this.say("Camp", "The first beds and chairs are in. The crew rests better.");
    }
    while (c.worn.length < this.workers.length && this.takeStored("Clothing")) {
      if (!c.issued++) this.say("Camp", "The first clothes are cut from reeds. They wear out, so the loom keeps working.");
      c.worn.push(this.tick);
    }
    // A lamp takes a pane of glass, but only once every cabin that is built has had its own.
    const cabinsDone = this.cabins.filter(cabin => cabin.status === "commissioned").length >= this.commissionedShelters();
    while (this.industry.press?.status === "commissioned" && cabinsDone && c.lamps < this.lampCap() && this.takeStored("Glass")) {
      if (!c.lamps++) this.say("Camp", "The first lamp is up. It needs oil from the press each night.");
    }
    const index = Math.floor(this.tick / day);
    const phase = (this.tick - index * day) / day;
    if (phase >= DUSK && phase < DAWN) {
      if (c.night !== index) {
        let burning = 0;
        while (burning < c.lamps && this.takeStored("Lamp oil")) burning++;
        c.burned += burning;
        c.lit = burning;
        c.night = index;
      }
    } else c.lit = 0;
  }

  // Morale reason (frontier/morale.js): what each worker has of the camp's comforts. Workers in crew order
  // take the furniture and clothes first, so the founders are looked after before the settlers.
  moraleComforts(worker) {
    if (!this.comfortsOn()) return null;
    const index = this.workers.indexOf(worker);
    const c = this.comforts;
    const have = [];
    let pull = 0;
    if (index < c.furnished) { pull += COMFORT_PULL.furnished; have.push("a bed and a chair"); }
    if (index < c.worn.length) { pull += COMFORT_PULL.clothed; have.push("clean clothes"); }
    if (c.lit > 0 && index < c.lit * 2 || this.ownLampLit(worker)) { pull += COMFORT_PULL.lamplit; have.push("a lamp lit"); }
    return { id: "comforts", delta: have.length * 3, pull, text: have.length ? have.join(", ") : "no comforts yet" };
  }
});
