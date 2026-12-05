"use strict";

// M6.5 Relay ticket 1 `milestones` (docs/context/relay.md). Every game keeps a fixed list of firsts and the tick each
// was reached. advanceMilestones checks the list from state every MILESTONE_EVERY ticks (all checks are cheap reads),
// so a run and its reloaded copy record the same ticks. A milestone once reached stays reached (8 people stays met
// after someone leaves). Saved as `save.milestones` `{ id: tick }` in every save; a save from before this block marks
// the milestones it already meets as `null` ("before records"). Changes no play. The Goals panel lists them
// (world.js `refreshMilestones`) and alerts.js raises a toast for each new one. Later relay tickets add rows.
const MILESTONE_EVERY = 600;

const commissioned = site => site?.status === "commissioned";

const MILESTONES = Object.freeze([
  { id: "shelter", label: "First shelter", met: c => c.shelters.some(commissioned) },
  { id: "harvest", site: "farm", label: "First harvest", met: c => (c.farm?.harvests ?? 0) > 0 || c.fields.some(field => field.harvests > 0) },
  { id: "workshop", label: "Workshop", met: c => commissioned(c.workshop) },
  { id: "power", site: "generator", label: "Power on", met: c => commissioned(c.power.generator) },
  { id: "trade-post", label: "Trade post", met: c => commissioned(c.market.post) },
  // Credits move only when goods change hands (a fill settled, or a shipment picked up or delivered at the post).
  { id: "first-trade", label: "First trade", met: c => c.market.earned + c.market.spent > 0 },
  { id: "contract", label: "First contract", met: c => (c.market.contracts?.log ?? []).some(entry => entry.status === "filled") },
  { id: "lab", site: "lab", label: "Field lab", met: c => commissioned(c.industry.lab) },
  { id: "lab-tech", site: "lab", label: "First lab tech", met: c => c.labTechsKnown() > 0 },
  { id: "people-8", label: "8 people", met: c => c.peopleCount() >= 8 },
  { id: "child", label: "First child", met: c => c.householdList().some(household => household.children.length > 0) },
  { id: "water", site: "pump", label: "Water flows", met: c => (c.fluids.made.Water ?? 0) > 0 },
  { id: "people-12", label: "12 people", met: c => c.peopleCount() >= 12 },
  { id: "battery", site: "bank", label: "Battery bank", met: c => commissioned(c.industry.bank) },
  // M6.5 Relay ticket 3: listed only in relay runs (frontier/relay.js).
  { id: "relay-heard", relay: true, label: "Relay beacon heard", met: c => c.relayHeard() },
  { id: "relay-footing", site: "relay", relay: true, label: "Relay footing", met: c => c.relayStage() >= 1 },
  // M6.5 Relay ticket 4 (frontier/relay-grid.js).
  { id: "relay-power", site: "rack", relay: true, label: "Relay powered", met: c => c.relayStage() >= 2 },
  // Ticket 5 (frontier/relay-parts.js).
  { id: "relay-parts", site: "transmitter", relay: true, label: "Relay transmitter", met: c => c.relayStage() >= 3 },
  // Ticket 6 (frontier/relay-signal.js).
  { id: "relay-signal", site: "transmitter", relay: true, label: "Relay signal held", met: c => c.relayStage() >= 4 },
].map(Object.freeze));

frontierMixin(FrontierColony, class {
  milestoneState() {
    this.milestones ??= {};
    return this.milestones;
  }

  // Techs learned at the field lab (tier 3 and up), whatever the run's flags.
  labTechsKnown() {
    if (!this.researchOn()) return 0;
    const tiers = new Map(this.researchTechs().map(row => [row.id, row.tier]));
    return this.research.known.filter(id => (tiers.get(id) ?? 0) >= 3).length;
  }

  // From step(): record each milestone the colony meets for the first time.
  advanceMilestones() {
    if (this.tick % MILESTONE_EVERY !== 0) return;
    const state = this.milestoneState();
    for (const row of MILESTONES) if (!Object.hasOwn(state, row.id) && row.met(this)) state[row.id] = this.tick;
  }

  // Display rows in list order: { id, label, site (to locate, or null), reached, tick } (tick null: reached before records), and the ones still ahead.
  milestoneList() {
    const state = this.milestoneState();
    return MILESTONES.filter(row => !row.relay || this.relayOn()).map(row => ({ id: row.id, label: row.label, site: row.site ?? null, reached: Object.hasOwn(state, row.id), tick: state[row.id] ?? null }));
  }
});

// Save section, after research (its checks read the techs known). Every save from this ticket on carries the block.
function saveMilestones(ctx) {
  const { run, save, tick, valid } = ctx;
  const block = save.milestones;
  if (block === undefined) {
    // An older save: what it already meets was reached before records began.
    run.milestones = Object.fromEntries(MILESTONES.filter(row => row.met(run)).map(row => [row.id, null]));
    return;
  }
  const ids = new Set(MILESTONES.map(row => row.id));
  valid(block !== null && typeof block === "object" && !Array.isArray(block)
    && Object.entries(block).every(([id, at]) => ids.has(id)
      && (at === null || Number.isSafeInteger(at) && at > 0 && at <= tick && at % MILESTONE_EVERY === 0)), "milestones");
  run.milestones = { ...block };
}
