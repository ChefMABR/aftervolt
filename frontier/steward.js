"use strict";

// Steward ticket 1 `next-goal` (docs/context/steward.md): the player's goal. The milestones (frontier/milestones.js)
// grouped into chapters, in the order a camp usually meets them, plus one goal only the player can meet ("Order a
// build": any blueprint ever placed, read from blueprintNext, which saves already carry). Read-only: nothing here is
// saved or changes play. The plaque and the Goals panel's Chapters list draw it (steward-pane.js).
// Order measured on v8 197 hands-off (New Colony flags): workshop day 2, power 2.5, harvest 3.2, trade post 6.8, first
// trade 8.1, shelter 10.2, 8 people 14.5, lab 18.2, lab tech 20.9, 12 people 30.9, child 31.7, water 36.8; no contract or
// battery bank by day 60, so they close the last chapter before the relay. A goal met early just shows as done.
const STEWARD_CHAPTERS = Object.freeze([
  { id: "landfall", label: "Landfall", goals: [["order", "Order a build"], ["workshop", "Set up the workshop"], ["power", "Power on"], ["harvest", "Bring in a harvest"]] },
  { id: "settle", label: "Settle", goals: [["trade-post", "Open a trade post"], ["first-trade", "Make a trade"], ["shelter", "Build a shelter"], ["people-8", "Reach 8 people"]] },
  { id: "learn", label: "Learn", goals: [["lab", "Build the field lab"], ["lab-tech", "Learn at the lab"]] },
  { id: "grow", label: "Grow", goals: [["people-12", "Reach 12 people"], ["child", "Welcome a child"], ["water", "Get water flowing"]] },
  { id: "thrive", label: "Thrive", goals: [["contract", "Fill a contract"], ["battery", "Store power"]] },
  { id: "relay", label: "Relay", relay: true, goals: [["relay-heard", "Hear the beacon"], ["relay-footing", "Lay the footing"], ["relay-power", "Power the relay"], ["relay-parts", "Raise the transmitter"], ["relay-signal", "Hold the signal"]] },
].map(chapter => Object.freeze({ ...chapter, goals: Object.freeze(chapter.goals.map(([id, label]) => Object.freeze({ id, label }))) })));

// Goals that count heads show "5/8"; goals with a site show how far the site has got.
const STEWARD_PEOPLE = Object.freeze({ "people-8": 8, "people-12": 12 });
// Goals a run can only meet with its feature on; an older save without the feature never shows them.
const STEWARD_NEEDS = Object.freeze({ lab: "research", "lab-tech": "research", child: "households", "people-12": "households", water: "process", battery: "process", contract: "contracts" });
const STEWARD_SITES = Object.freeze(["shelter", "workshop", "power", "trade-post", "lab", "water", "battery"]);

frontierMixin(FrontierColony, class {
  // The site a goal is waiting on, or null when none is marked yet.
  stewardSite(id) {
    if (id === "shelter") return this.campSites().find(site => site.kind === "shelter") ?? null;
    if (id === "workshop") return this.workshop ?? null;
    if (id === "power") return this.power.generator ?? null;
    if (id === "trade-post") return this.market.post ?? null;
    return { lab: this.industry.lab, water: this.industry.pump, battery: this.industry.bank }[id] ?? null;
  }

  // Chapters in order: { id, label, done, goals: [{ id, label, reached, site }] }. `site` is the key the Sites view
  // opens (milestone rows carry it), or null.
  stewardChapters() {
    const milestones = new Map(this.milestoneList().map(row => [row.id, row]));
    return STEWARD_CHAPTERS.filter(chapter => !chapter.relay || this.relayOn()).map(chapter => {
      const goals = chapter.goals.filter(({ id }) => !STEWARD_NEEDS[id] || this.configuration[STEWARD_NEEDS[id]] === true).map(({ id, label }) => {
        const row = milestones.get(id);
        return { id, label, reached: id === "order" ? this.blueprintNext > 1 : Boolean(row?.reached), site: row?.site ?? null };
      });
      return { id: chapter.id, label: chapter.label, done: goals.every(goal => goal.reached), goals };
    }).filter(chapter => chapter.goals.length);
  }

  // The goal on the plaque: the first not reached, in chapter order, or null once every chapter is done.
  // { id, label, chapter, step, steps, site, count, of, stage, tile }. `count`/`of` for head counts. `stage` only for a
  // goal that waits on a building (null otherwise): 0 nothing marked, 1 marked and gathering, 2 building; `tile` is
  // that site's door or tile, for Locate.
  stewardGoal() {
    for (const chapter of this.stewardChapters()) {
      const index = chapter.goals.findIndex(goal => !goal.reached);
      if (index < 0) continue;
      const goal = chapter.goals[index];
      const of = STEWARD_PEOPLE[goal.id] ?? null;
      const site = STEWARD_SITES.includes(goal.id) ? this.stewardSite(goal.id) : undefined;
      return { id: goal.id, label: goal.label, chapter: chapter.label, step: index + 1, steps: chapter.goals.length, site: goal.site,
        count: of === null ? null : Math.min(of, this.peopleCount()), of,
        stage: site === undefined ? null : site ? (site.status === "building" ? 2 : 1) : 0,
        tile: site ? [...(site.entrance ?? site.tile)] : null };
    }
    return null;
  }
});
