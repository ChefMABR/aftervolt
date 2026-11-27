"use strict";

// M5.8 Households ticket 5 `households` (with `households: true`). Two adults who sleep in a cabin or a bunkhouse
// bed form a household ("Wren and Corin"), saved with a stable id. A household with both members home, a free bed
// and a food forecast that holds for one more person expects a child: the bed is kept for the baby (no settler walks
// in to it), the birth is forecast on the radio and saved with its due tick, and it is applied exactly once when that
// tick comes. A child is a name on its household and holds its bed; ticket 6 `children` makes them a dependent on the
// map who grows into a worker. Children and pending births count as people for beds, the cap and the food forecast.
//
// Everything here reads saved state (the households list, beds, the crew), so a load decides the same. Which two
// adults pair up comes from the seed and the household's number, not from the colony's random stream.

// A household waits this many sim days after it forms, and after each birth, before it expects a child.
const HOUSEHOLD_SETTLE_DAYS = 0.5;
// A forecast birth is due this many sim days later.
const BIRTH_DAYS = 2;
// Children a household may have in this milestone.
const HOUSEHOLD_CHILDREN = 2;
const HOUSEHOLD_SALT = 0x6b1d2f37;

frontierMixin(FrontierColony, class {
  householdList() {
    this.households ??= [];
    return this.households;
  }

  // An adult who may join a household: a settler who sleeps in a cabin or a bunkhouse bed.
  householdHome(worker) {
    const slot = this.bedOf(worker);
    return slot >= SHELTER_CAP || slot >= 0 && this.cabins[slot]?.status === "commissioned";
  }

  householdOf(name) {
    return this.householdList().find(household => household.members.includes(name)) ?? null;
  }

  householdName(household) {
    return household.names.join(" and ");
  }

  // Beds kept for a pending birth or held by a child: no settler walks in to them.
  heldBeds() {
    const held = new Set();
    for (const household of this.householdList()) {
      for (const child of household.children) held.add(child.slot);
      if (household.birth) held.add(household.birth.slot);
    }
    return held;
  }

  // Everyone the camp houses and feeds: the crew, children, and births on the way.
  peopleCount() {
    return this.workers.length + this.heldBeds().size;
  }

  // Children born or on the way so far, which is also the next child's number (FRONTIER_CHILDREN).
  childrenSoFar() {
    return this.householdList().reduce((sum, household) => sum + household.children.length + Number(Boolean(household.birth)), 0);
  }

  childName(index) {
    return FRONTIER_CHILDREN[index][0];
  }

  // Once a sim minute: due births first (each applied once), then a new household, then a household that may expect.
  advanceHouseholds() {
    if (!this.householdsOn()) return;
    for (const household of this.householdList()) if (household.birth && this.tick >= household.birth.dueTick) this.childBorn(household);
    if (this.tick % 60 !== 0) return;
    this.formHousehold();
    const ready = this.householdList().find(household => this.householdExpectWait(household) === null);
    if (ready) this.expectChild(ready);
  }

  // Two adults at home and in no household pair up; the seed and the household's number pick which two.
  formHousehold() {
    const free = this.workers.filter(worker => this.householdHome(worker) && !this.householdList().some(household => household.names.includes(worker.name)));
    if (free.length < 2) return;
    const list = this.householdList();
    const random = frontierRandom((this.configuration.seed ^ HOUSEHOLD_SALT ^ Math.imul(list.length + 1, 0x9e3779b1)) >>> 0);
    const first = free.splice(random(free.length), 1)[0];
    const second = free[random(free.length)];
    const names = [first.name, second.name];
    const household = { id: `household-${list.length + 1}`, names, members: [...names], formedTick: this.tick, birth: null, children: [] };
    list.push(household);
    this.note("household-formed", first, { household: household.id, with: second.name });
    this.say("Camp", `${this.householdName(household)} have made a home together (${household.id}).`);
  }

  // Why a household cannot expect a child now, or null when it can.
  householdExpectWait(household) {
    if (household.members.length < 2) return "Only one of them is still at the camp.";
    if (household.birth) return "A child is already on the way.";
    if (household.children.length >= HOUSEHOLD_CHILDREN) return `They have ${HOUSEHOLD_CHILDREN} children, the most for now.`;
    const since = household.children.at(-1)?.bornTick ?? household.formedTick;
    if (this.tick - since < HOUSEHOLD_SETTLE_DAYS * this.dayTicks() * 60) return "They are still settling in.";
    if (this.childrenSoFar() >= FRONTIER_CHILDREN.length) return "The camp has no more names for children.";
    if (this.peopleCount() >= HOUSEHOLD_CREW_CAP) return `The camp is full: ${HOUSEHOLD_CREW_CAP} people is the most it can house for now.`;
    if (this.farm?.status !== "commissioned") return "Waiting for the farm.";
    if (this.freeBed() < 0) return "Waiting for a free bed for the baby.";
    return this.householdShelterWait();
  }

  // The household keeps the free bed for the baby and the birth is forecast.
  expectChild(household) {
    const slot = this.freeBed();
    const child = this.childrenSoFar();
    const dueTick = this.tick + Math.round(BIRTH_DAYS * this.dayTicks() * 60);
    household.birth = { child, slot, forecastTick: this.tick, dueTick };
    const day = Math.floor(dueTick / 60 / this.dayTicks()) + 1;
    const [speaker, partner] = household.members;
    this.note("birth-expected", { name: speaker }, { household: household.id, due: dueTick });
    this.say(speaker, `${partner} and I are expecting a child, due on day ${day}. We are keeping the free bed in ${this.bedLabel(slot)} for the baby.`);
  }

  // A birth applied exactly once: the pending record becomes a child holding the kept bed.
  childBorn(household) {
    const { child, slot } = household.birth;
    household.birth = null;
    household.children.push({ child, slot, bornTick: this.tick });
    const name = this.childName(child);
    this.note("child-born", { name: household.names[0] }, { household: household.id, child: name });
    const children = this.childrenSoFar();
    this.say("Camp", `${this.householdName(household)} had a baby, ${name}, in ${this.bedLabel(slot)}. The camp is ${this.workers.length} workers `
      + `and ${children} child${children === 1 ? "" : "ren"}.`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "child born";
  }

  // A member who leaves the camp leaves their household; the other stays, with any child and any birth on the way.
  householdLoses(worker) {
    const household = this.householdOf(worker.name);
    if (household) household.members = household.members.filter(name => name !== worker.name);
  }

  // The Crew pane's line for a worker, or "" when they are in no household.
  householdLabel(worker) {
    const household = this.householdOf(worker.name);
    if (!household) return "";
    const partner = household.members.find(name => name !== worker.name);
    const kids = household.children.map(entry => this.childName(entry.child));
    const parts = [partner ? `household with ${partner}` : `${household.id}`];
    if (kids.length) parts.push(`child${kids.length === 1 ? "" : "ren"} ${kids.join(" and ")}`);
    if (household.birth) parts.push(`expecting, due day ${Math.floor(household.birth.dueTick / 60 / this.dayTicks()) + 1}`);
    return parts.join(", ");
  }

  // Save check: households in order, members still in the crew, every child and pending birth numbered once and holding
  // its own empty bed. Run after the crew, beds and morale are rebuilt.
  loadHouseholds(ctx) {
    const { record, save, tick, valid, whole } = ctx;
    const list = save.households;
    if (list === undefined) return;
    valid(this.householdsOn() && Array.isArray(list) && list.length > 0, "households");
    const longest = BIRTH_DAYS * 151 * 3 * 60;
    const named = new Set();
    const numbers = [];
    const slots = new Set();
    const bedOk = slot => whole(slot) && slot < this.bedSlots() && this.bedSite(slot)?.status === "commissioned" && this.bedRecord(slot).settler === null
      && !slots.has(slot) && slots.add(slot);
    for (const [index, household] of list.entries()) {
      valid(record(household) && Object.keys(household).length === 6 && household.id === `household-${index + 1}`
        && Array.isArray(household.names) && household.names.length === 2 && household.names[0] !== household.names[1]
        && household.names.every(name => FRONTIER_NAMES.some(([entry]) => entry === name) && !named.has(name))
        && Array.isArray(household.members) && household.members.every((name, at) => household.names.includes(name)
          && household.members.indexOf(name) === at && this.workers.some(worker => worker.name === name && this.bedOf(worker) >= 0))
        && whole(household.formedTick) && household.formedTick <= tick && household.formedTick >= (list[index - 1]?.formedTick ?? 0)
        && Array.isArray(household.children) && household.children.length + Number(Boolean(household.birth)) <= HOUSEHOLD_CHILDREN, "household");
      household.names.forEach(name => named.add(name));
      let since = household.formedTick;
      for (const child of household.children) {
        valid(record(child) && Object.keys(child).length === 3 && whole(child.child) && child.child < FRONTIER_CHILDREN.length && bedOk(child.slot)
          && whole(child.bornTick) && child.bornTick > since && child.bornTick <= tick, "household child");
        numbers.push(child.child);
        since = child.bornTick;
      }
      const birth = household.birth;
      valid(birth === null || record(birth) && Object.keys(birth).length === 4 && whole(birth.child) && birth.child < FRONTIER_CHILDREN.length
        && bedOk(birth.slot) && whole(birth.forecastTick) && birth.forecastTick >= since && birth.forecastTick <= tick
        && whole(birth.dueTick) && birth.dueTick > tick && birth.dueTick - birth.forecastTick <= longest, "pending birth");
      if (birth) numbers.push(birth.child);
    }
    valid(numbers.sort((a, b) => a - b).every((number, at) => number === at) && this.workers.length + slots.size <= HOUSEHOLD_CREW_CAP, "household children");
    this.households = list;
  }
});

// fromSave section (frontier/save.js): households, after the crew and stakes are rebuilt.
function saveHouseholds(ctx) {
  ctx.run.loadHouseholds(ctx);
}
