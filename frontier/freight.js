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
