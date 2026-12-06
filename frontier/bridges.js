"use strict";

// I2 Freight ticket 4: timber bridges (docs/context/freight.md). With bridges on (freight, research, Bridges known):
// - Site: every quarter day, while no bridge waits and fewer than BRIDGE_MAX stand, the crew looks for a straight span of
//   1 to BRIDGE_SPAN water tiles between two known land banks the crew walks near (traffic, frontier/freight.js), where the
//   walk round is at least BRIDGE_GAIN tiles longer than across (a bank the crew cannot reach at all counts as
//   BRIDGE_OPENS). The best gain times traffic wins.
// - Paying: Boards 3 and Fittings 1 a span tile, set aside a piece at a time (one of each left in the store); the bench
//   makes the boards and the workshop the fittings (freight owed). One hand then builds it from a bank (stage `bridge`).
// - A built bridge's tiles are walkable (colony.js walkable); nothing is built on them and no road paves them. Closing
//   a bridge tile (the operator's closed tiles) reroutes everyone round it.
// State `colony.bridges`, saved as `save.bridges` only with freight on: `list` of { tiles, from, to, status, work }
// (status "paid" or "built") and `boards`, `fittings` spent.
const BRIDGE_SPAN = 4;
const BRIDGE_GAIN = 15;
const BRIDGE_OPENS = 40;
const BRIDGE_MAX = 3;
const BRIDGE_BOARDS = 3;
const BRIDGE_FITTINGS = 1;
const BRIDGE_WORK = 150;
const BRIDGE_TRAFFIC = 4;

const frontierBridges = () => ({ list: [], boards: 0, fittings: 0, plan: null });

frontierMixin(FrontierColony, class {
  bridgesOn() { return this.freightOn() && this.researchOn() && this.available("bridge"); }

  // Built bridge tiles as a Set of keys, rebuilt when a bridge is finished.
  bridgeKeys() {
    const built = this.bridges.list.filter(bridge => bridge.status === "built");
    const count = built.reduce((sum, bridge) => sum + bridge.tiles.length, 0);
    if (this.bridgeCache?.count !== count) {
      Object.defineProperty(this, "bridgeCache", { value: { count, keys: new Set(built.flatMap(bridge => bridge.tiles.map(frontierKey))) },
        writable: true, configurable: true, enumerable: false });
    }
    return this.bridgeCache.keys;
  }

  bridgeAt(tile) { return this.bridges.list.length > 0 && this.bridgeKeys().has(frontierKey(tile)); }

  // Every straight span of water from a land bank, east and south, as { from, to, tiles } (both banks land, known).
  bridgeSpans() {
    const { width, height } = this.map;
    const land = (x, y) => x >= 0 && y >= 0 && x < width && y < height && this.surface(x, y) === "land" && this.tileKnown([x, y]);
    const spans = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!land(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const tiles = [];
          let at = [x + dx, y + dy];
          while (tiles.length <= BRIDGE_SPAN && at[0] < width && at[1] < height && this.surface(at[0], at[1]) === "water") {
            tiles.push(at);
            at = [at[0] + dx, at[1] + dy];
          }
          if (tiles.length && tiles.length <= BRIDGE_SPAN && land(at[0], at[1])) spans.push({ from: [x, y], to: at, tiles });
        }
      }
    }
    return spans;
  }

  // Traffic on a bank tile and its neighbours.
  bankTraffic([x, y]) {
    return [[0, 0], ...frontierSteps].reduce((sum, [dx, dy]) => sum + this.trafficAt([x + dx, y + dy]), 0);
  }

  // The best span worth building, or null.
  bridgeSite() {
    const taken = new Set(this.bridges.list.flatMap(bridge => bridge.tiles.map(frontierKey)));
    let best = null;
    for (const span of this.bridgeSpans()) {
      if (span.tiles.some(tile => taken.has(frontierKey(tile)))) continue;
      const near = Math.max(this.bankTraffic(span.from), this.bankTraffic(span.to));
      if (near < BRIDGE_TRAFFIC || !this.walkable(span.from) || !this.walkable(span.to)) continue;
      const round = this.route(span.from, span.to);
      if (round === null && this.route(this.map.camp, span.from) === null && this.route(this.map.camp, span.to) === null) continue;
      const gain = round === null ? BRIDGE_OPENS : round.length - (span.tiles.length + 1);
      if (gain < BRIDGE_GAIN) continue;
      const score = gain * near;
      if (!best || score > best.score) best = { ...span, score };
    }
    return best;
  }

  bridgeBill(span) { return { Boards: span.tiles.length * BRIDGE_BOARDS, Fittings: span.tiles.length * BRIDGE_FITTINGS }; }

  // Boards the bridges took plus what the planned span still lacks, for the bench's target.
  bridgeBoardsNeeded() {
    const plan = this.bridges.plan;
    return this.bridges.boards + (plan ? this.bridgeBill(plan).Boards - plan.boards : 0);
  }

  advanceBridges() {
    const bridges = this.bridges;
    if (!this.bridgesOn() || bridges.list.some(bridge => bridge.status === "paid")) return;
    const quarter = Math.max(1, Math.round(this.dayTicks() * 60 / 4));
    if (!bridges.plan && this.tick % quarter === 0 && bridges.list.length < BRIDGE_MAX) {
      const site = this.bridgeSite();
      if (site) bridges.plan = { from: site.from, to: site.to, tiles: site.tiles, boards: 0, fittings: 0 };
    }
    const plan = bridges.plan;
    if (!plan || this.tick % 30 !== 0) return;
    // Timber is set aside a piece at a time, leaving one of each in the store for other work.
    const bill = this.bridgeBill(plan);
    if (plan.boards < bill.Boards && this.freeStock("Boards") >= 2) {
      this.takeStored("Boards");
      plan.boards++;
      bridges.boards++;
    }
    if (plan.fittings < bill.Fittings && this.freeStock("Fittings") >= 2) {
      this.takeStored("Fittings");
      plan.fittings++;
      bridges.fittings++;
    }
    if (plan.boards < bill.Boards || plan.fittings < bill.Fittings) return;
    bridges.list.push({ tiles: plan.tiles.map(tile => [...tile]), from: [...plan.from], to: [...plan.to], status: "paid" });
    bridges.plan = null;
    this.say("Camp", `Timber for a bridge is ready: ${plan.tiles.length} tile${plan.tiles.length === 1 ? "" : "s"} across the water.`);
  }

  // One hand builds a paid bridge from whichever bank it reaches.
  chooseBridgeWork(worker) {
    const bridge = this.bridges.list.find(entry => entry.status === "paid");
    if (!bridge || this.workers.some(({ job }) => job?.stage === "bridge")) return false;
    const bank = [bridge.from, bridge.to].find(tile => this.route(worker.tile, tile) !== null);
    if (!bank) return false;
    worker.job = { stage: "bridge", purpose: "bridge", tile: [...bank], work: 0 };
    return true;
  }

  bridgeWork(bridge) { return this.workTicks(BRIDGE_WORK * bridge.tiles.length); }

  finishBridge(worker) {
    const bridge = this.bridges.list.find(entry => entry.status === "paid");
    bridge.status = "built";
    this.cache.clear();
    this.navigationRevision++;
    if (this.continuity.startedTick !== null) this.continuity.dirty = "bridge built";
    this.note("bridge-built", worker, { tile: [...bridge.tiles[0]] });
    this.say(worker.name, "The bridge is across. No more walking the long way round.");
    worker.job = null;
  }

  bridgeLabel() { return "Building a timber bridge"; }
});

// Load section, early (walkable tiles, bridge jobs and accounting read it): bridges only with freight on; each a straight
// run of 1 to BRIDGE_SPAN water tiles between two land banks; at most one paid; boards and fittings match the spans.
function saveBridgesBlock(ctx) {
  const { pair, record, run, save, valid, whole } = ctx;
  if (!run.freightOn()) {
    valid(save.bridges === undefined, "bridges record");
    return;
  }
  const saved = save.bridges ?? frontierBridges();
  const { width, height } = run.map;
  const surface = tile => pair(tile) && tile[0] >= 0 && tile[1] >= 0 && tile[0] < width && tile[1] < height ? run.surface(tile[0], tile[1]) : null;
  const span = entry => record(entry) && Array.isArray(entry.tiles) && entry.tiles.length >= 1 && entry.tiles.length <= BRIDGE_SPAN
    && surface(entry.from) === "land" && surface(entry.to) === "land" && entry.tiles.every(tile => surface(tile) === "water")
    && [entry.from, ...entry.tiles, entry.to].every((tile, index, all) => index === 0
      || Math.abs(tile[0] - all[index - 1][0]) + Math.abs(tile[1] - all[index - 1][1]) === 1
        && tile[0] - all[index - 1][0] === all[1][0] - all[0][0] && tile[1] - all[index - 1][1] === all[1][1] - all[0][1]);
  const list = Array.isArray(saved.list) ? saved.list : [];
  const tiles = list.flatMap(entry => entry.tiles ?? []);
  valid(record(saved) && Object.keys(saved).join() === "list,boards,fittings,plan" && Array.isArray(saved.list) && saved.list.length <= BRIDGE_MAX
    && saved.list.every(entry => span(entry) && Object.keys(entry).join() === "tiles,from,to,status" && ["paid", "built"].includes(entry.status))
    && saved.list.filter(entry => entry.status === "paid").length <= 1 && new Set(tiles.map(frontierKey)).size === tiles.length
    && (saved.plan === null || span(saved.plan) && Object.keys(saved.plan).join() === "from,to,tiles,boards,fittings"
      && whole(saved.plan.boards) && whole(saved.plan.fittings) && saved.plan.boards <= saved.plan.tiles.length * BRIDGE_BOARDS
      && saved.plan.fittings <= saved.plan.tiles.length * BRIDGE_FITTINGS)
    && whole(saved.boards) && whole(saved.fittings) && saved.boards === tiles.length * BRIDGE_BOARDS + (saved.plan?.boards ?? 0)
    && saved.fittings === tiles.length * BRIDGE_FITTINGS + (saved.plan?.fittings ?? 0), "bridges record");
  run.bridges = { list: saved.list.map(entry => ({ tiles: entry.tiles.map(tile => [...tile]), from: [...entry.from], to: [...entry.to], status: entry.status })),
    boards: saved.boards, fittings: saved.fittings,
    plan: saved.plan && { from: [...saved.plan.from], to: [...saved.plan.to], tiles: saved.plan.tiles.map(tile => [...tile]),
      boards: saved.plan.boards, fittings: saved.plan.fittings } };
}

function validBridgeJob(run, job, ctx) {
  const { between, pair } = ctx;
  const bridge = run.bridges.list.find(entry => entry.status === "paid");
  return run.freightOn() && Boolean(bridge) && job.purpose === "bridge" && pair(job.tile)
    && (frontierSameTile(job.tile, bridge.from) || frontierSameTile(job.tile, bridge.to))
    && between(job.work, 0, run.bridgeWork(bridge)) && job.work < run.bridgeWork(bridge) && Object.keys(job).length === 4;
}

frontierMixin(FrontierColony, class {
  // Boards the freight work has taken or owes next (carts, bridges, the second camp, the motor depot, the wagon and the canal), added to the bench's cumulative target.
  freightBoardsNeeded() {
    if (!this.freightOn()) return 0;
    const cartOwed = this.cartsOn() && !this.carts.paid && this.carts.list.length < this.cartCap() ? CART_BOARDS : 0;
    return this.cartBoards() + cartOwed + this.bridgeBoardsNeeded() + this.outpostBoardsNeeded() + this.depotBoardsNeeded() + (this.wagonOn() ? WAGON_BILL.Boards : 0) + (this.canal ? CANAL_BILL.Boards : 0);
  }

  // Fittings the next cart and the planned bridge still lack beyond the free stock (fittingsShort adds it).
  freightFittingsShort() {
    if (!this.freightOn()) return 0;
    const plan = this.bridges.plan;
    const owed = (this.cartsOn() && !this.carts.paid && this.carts.list.length < this.cartCap() ? CART_FITTINGS : 0)
      + (plan ? this.bridgeBill(plan).Fittings - plan.fittings : 0) + this.depotFittingsOwed() + this.wagonOwed("Fittings") + this.canalOwed("Fittings");
    return Math.max(0, owed + 1 - this.freeStock("Fittings"));
  }

  // Alloy the wagon's bill still lacks beyond the free stock (the furnace target adds it like the cell plates).
  freightAlloyShort() { return this.freightOn() && this.wagonOwed("Alloy") ? Math.max(0, this.wagonOwed("Alloy") + 1 - this.freeStock("Alloy")) : 0; }

  // The save's bound on the fittings batches freight can call for: every cart and every bridge tile.
  freightFittingsCap() {
    return this.freightOn() ? Math.ceil((CART_MAX * CART_FITTINGS + BRIDGE_MAX * BRIDGE_SPAN * BRIDGE_FITTINGS + DEPOT_BILL.Fittings + WAGON_BILL.Fittings + CANAL_BILL.Fittings) / FABRICATION.fittings.count) : 0;
  }
});
