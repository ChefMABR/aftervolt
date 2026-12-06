"use strict";

// I2 Freight ticket 1 (docs/context/freight.md). Read only in every game:
// - Traffic: each tile counts the steps workers walk onto it, halved at each new day, so the count follows where the
//   crew walks now. Roads (ticket 2) plan from it and will save it; until then it is never saved.
// - FreightLedger (observer side, never saved): the share of worker time spent walking, working and idle, by day.
const FREIGHT_TRAFFIC_CAP = 0xffff;

frontierMixin(FrontierColony, class {
  freightTrafficGrid() {
    const day = Math.floor(this.tick / (this.dayTicks() * 60));
    let traffic = this.freightTraffic;
    if (!traffic || traffic.counts.length !== this.map.width * this.map.height) {
      traffic = { day, counts: new Uint16Array(this.map.width * this.map.height) };
      Object.defineProperty(this, "freightTraffic", { value: traffic, writable: true, configurable: true, enumerable: false });
    }
    if (day !== traffic.day) {
      const shift = Math.min(16, Math.max(0, day - traffic.day));
      for (let i = 0; i < traffic.counts.length; i++) traffic.counts[i] >>= shift;
      traffic.day = day;
    }
    return traffic.counts;
  }

  // A worker stepped onto `tile` (crew.js advance).
  countTraffic([x, y]) {
    const counts = this.freightTrafficGrid();
    const index = y * this.map.width + x;
    if (counts[index] < FREIGHT_TRAFFIC_CAP) counts[index]++;
  }

  trafficAt([x, y]) {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return 0;
    return this.freightTrafficGrid()[y * this.map.width + x];
  }

  // The `count` most walked tiles with at least `min` steps, busiest first: { tile, steps }.
  busiestTiles(count = 20, min = 1) {
    const counts = this.freightTrafficGrid();
    const out = [];
    for (let i = 0; i < counts.length; i++) if (counts[i] >= min) out.push({ tile: [i % this.map.width, Math.floor(i / this.map.width)], steps: counts[i] });
    return out.sort((a, b) => b.steps - a.steps || a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]).slice(0, count);
  }
});

// How a worker spends a tick: walking to a job, at the job, or idle (no job, or standing short of a job it cannot reach,
// say behind a closed tile: crew.js works a job only on its tile).
const freightActivity = (worker, colony) => {
  if (!worker.job) return "idle";
  if (worker.nextTile) return "walking";
  const at = colony.jobTile(worker);
  return at && frontierSameTile(worker.tile, at) ? "working" : "idle";
};

class FreightLedger {
  constructor() { this.reset(); }

  reset() {
    this.colony = null;
    this.days = new Map();
  }

  // Call once a step. A new colony starts the count again.
  observe(colony) {
    if (this.colony !== colony) this.reset();
    this.colony = colony;
    const day = Math.floor(colony.tick / 60 / colony.dayTicks()) + 1;
    if (!this.days.has(day)) this.days.set(day, { walking: 0, working: 0, idle: 0 });
    const bucket = this.days.get(day);
    for (const worker of colony.workers) bucket[freightActivity(worker, colony)]++;
  }

  // Shares (0 to 1) over days `from` to `to`, inclusive.
  shares(from = 1, to = Infinity) {
    const sum = { walking: 0, working: 0, idle: 0 };
    for (const [day, bucket] of this.days) if (day >= from && day <= to) for (const key in sum) sum[key] += bucket[key];
    const total = sum.walking + sum.working + sum.idle;
    return Object.fromEntries(Object.entries(sum).map(([key, value]) => [key, total ? value / total : 0]));
  }
}

// I2 Freight ticket 9: one row per freight system the colony has started, for the Goals panel's Freight list
// (freight-pane.js): { id, label, text, tile } where `tile` is what Locate moves to (or null).
frontierMixin(FrontierColony, class {
  freightRows() {
    if (!this.freightOn()) return [];
    const rows = [];
    const { roads, carts, bridges, outpost, motorDepot, wagon } = this;
    if (roads.tiles.length || roads.paid.length) {
      rows.push({ id: "roads", label: "Roads", text: `${roads.tiles.length} laid${roads.paid.length ? `, ${roads.paid.length} to lay` : ""}`, tile: roads.paid[0] ?? null });
    }
    if (carts.list.length) {
      const out = carts.list.filter(cart => cart.holder).length;
      rows.push({ id: "carts", label: "Handcarts", text: `${carts.list.length}${out ? `, ${out} out` : ""}`, tile: null });
    }
    if (bridges.list.length || bridges.plan) {
      const built = bridges.list.filter(bridge => bridge.status === "built");
      const waiting = bridges.list.length - built.length + Number(Boolean(bridges.plan));
      rows.push({ id: "bridges", label: "Bridges", text: `${built.length} built${waiting ? `, ${waiting} under way` : ""}`, tile: (bridges.plan ?? bridges.list.at(-1)).tiles[0] });
    }
    if (outpost) {
      const state = outpost.status === "built" ? `depot ${this.depotTotal()} of ${DEPOT_CAP}` : outpost.status === "paid" ? "ready to build" : "setting aside timber and stone";
      rows.push({ id: "outpost", label: "Second camp", text: state, tile: outpost.tile });
    }
    if (motorDepot) {
      const state = motorDepot.status === "built" ? `spirit ${this.fluidHeld("Spirit")} of ${SPIRIT_CAPACITY}` : motorDepot.status === "paid" ? "ready to build" : "setting aside its bill";
      rows.push({ id: "depot", label: "Motor depot", text: state, tile: motorDepot.tile });
    }
    if (wagon) {
      const legs = { paying: "setting aside its bill", paid: "ready to assemble", home: "at the depot", out: "driving out", loading: "loading", back: "driving home", unloading: "unloading" };
      const wait = this.wagonWaitText();
      rows.push({ id: "wagon", label: "Motor wagon", text: `${wait ?? legs[wagon.leg]}${this.wagonBuilt() ? ` · ${wagon.loads} load${wagon.loads === 1 ? "" : "s"} · spirit ${this.wagonFuel()}` : ""}`, tile: this.wagonTile() });
    }
    return rows;
  }
});

// I2 Freight ticket 11 (the gate): what presses on each freight tech, for the crew's research picks (research-picks.js
// researchNeeds), or null. Roads and carts when the crew walks far; after the relay's techs, the second camp when ore is
// far, the motor works once the second camp stands, bridges when a river detour is worth one. Nothing presses on the canal.
frontierMixin(FrontierColony, class {
  freightResearchNeed(row) {
    if (row.flag !== "freight") return null;
    const busiest = this.busiestTiles(1)[0]?.steps ?? 0;
    const ore = this.nodes.filter(node => node.item === "Ore" && node.remaining > 0 && !node.district && this.tileKnown(node.tile))
      .map(node => this.route(this.project?.entrance ?? this.map.camp, node.tile)?.length ?? Infinity);
    const near = Math.min(Infinity, ...ore);
    if (row.id === "roads" && busiest >= 2 * ROAD_MIN_STEPS) return { score: 2, why: `The crew walks the same paths, ${busiest} steps a day on the busiest tile. Gravel would speed them half again.` };
    // The rest wait for the relay's techs (Signal work known), so the relay still answers by day 90.
    if (this.relayOn() && !this.knows("signal-work")) return null;
    if (row.id === "cartwright" && near >= CART_REACH) return { score: 2, why: `The nearest ore is ${near} steps out. A handcart carries 6 a trip, not 3.` };
    if (row.id === "second-camp" && near >= OUTPOST_MIN) return { score: 2, why: `The nearest ore is ${near} steps out. A second camp out there would gather it where it lies.` };
    if (row.id === "motor-works" && this.outpostLive()) return { score: 2, why: "The second camp's depot fills faster than the crew can walk it home. A motor wagon would fetch it." };
    if (row.id === "bridges" && this.bridgeSite?.()) return { score: 1, why: `${row.why}` };
    return null;
  }
});
