"use strict";

// M5.8 Households ticket 5 `households` (with `households: true`). Two adults who sleep in a cabin or a bunkhouse
// bed form a household ("Wren and Corin"), saved with a stable id. A household with both members home, a free bed
// and a food forecast that holds for one more person expects a child: the bed is kept for the baby (no settler walks
// in to it), the birth is forecast on the radio and saved with its due tick, and it is applied exactly once when that
// tick comes. Children and pending births count as people for beds, the cap and the food forecast.
//
// Ticket 6 `children`: a child is a dependent who holds their bed, eats half rations (one meal every CHILD_MEAL_DAYS)
// and is fed and minded at home by a parent (a short `care` job; the meal comes from the parent's hands, so food is
// counted like any other meal). After CHILD_GROW_DAYS they grow into a worker with their own name: their bed record
// names them, `addSettler` puts them at its door with hand tools, and the household keeps the child's `grownTick`.
// A pending birth is never dropped when food or beds run short; it is born on its day, and the camp's food and housing
// rules already count it as one of the people to feed and house.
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
// Ticket 6: a child grows into a worker this many sim days after they are born.
const CHILD_GROW_DAYS = 6;
// Half rations: a working adult eats about 2.4 meals a sim day, a child one meal every this many days.
const CHILD_MEAL_DAYS = 0.8;
// Work ticks a parent spends at home feeding and minding a child (a short job).
const CHILD_CARE_WORK = 40;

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
      for (const child of household.children) if (child.grownTick === null) held.add(child.slot);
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
    for (const household of this.householdList()) {
      for (const child of household.children) if (child.grownTick === null && this.tick - child.bornTick >= this.childGrowTicks()) this.childGrows(household, child);
      if (household.birth && this.tick >= household.birth.dueTick) this.childBorn(household);
    }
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
    household.children.push({ child, slot, bornTick: this.tick, fedTick: this.tick, meals: 0, grownTick: null });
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
    const kids = household.children.map(entry => this.childName(entry.child) + (entry.grownTick === null ? ` (${this.childAgeLabel(entry)})` : " (grown)"));
    const parts = [partner ? `household with ${partner}` : `${household.id}`];
    if (kids.length) parts.push(`child${kids.length === 1 ? "" : "ren"} ${kids.join(" and ")}`);
    if (household.birth) parts.push(`expecting, due day ${Math.floor(household.birth.dueTick / 60 / this.dayTicks()) + 1}`);
    return parts.join(", ");
  }

  // Ticket 6 `children`.
  childGrowTicks() {
    return Math.round(CHILD_GROW_DAYS * this.dayTicks() * 60);
  }

  isChildName(name) {
    return FRONTIER_CHILDREN.some(([entry]) => entry === name);
  }

  // Children still at home (not grown), with their household.
  homeChildren() {
    return this.householdList().flatMap(household => household.children.filter(child => child.grownTick === null).map(child => ({ household, child })));
  }

  childHungry(child) {
    return this.tick - child.fedTick >= Math.round(CHILD_MEAL_DAYS * this.dayTicks() * 60);
  }

  childAgeLabel(child) {
    const day = Math.floor((this.tick - child.bornTick) / 60 / this.dayTicks()) + 1;
    return `day ${Math.min(day, CHILD_GROW_DAYS)} of ${CHILD_GROW_DAYS}${this.childHungry(child) ? ", hungry" : ""}`;
  }

  // A parent minds a hungry child at home: with food in hand they walk home to feed them; without, they fetch food first.
  chooseCare(worker) {
    if (!this.householdsOn()) return false;
    const household = this.householdOf(worker.name);
    const child = household?.children.find(entry => entry.grownTick === null && this.childHungry(entry)
      && !this.workers.some(other => other.job?.stage === "care" && other.job.child === entry.child));
    if (!child) return false;
    const door = this.bedSite(child.slot).entrance;
    if (this.route(worker.tile, door) === null) return false;
    if (frontierFood(worker) === 0) return this.chooseFoodPickup(worker);
    worker.job = { stage: "care", purpose: "care", tile: [...door], child: child.child, work: 0 };
    return true;
  }

  // The care job's end: the child eats one meal from the parent's hands, counted like any other meal.
  finishCare(worker) {
    const number = worker.job.child;
    worker.job = null;
    const child = this.householdList().flatMap(household => household.children).find(entry => entry.child === number);
    const item = FOOD_ITEMS.find(food => worker.cargo[food] > 0);
    if (!child || child.grownTick !== null || !item) return;
    worker.cargo[item]--;
    if (item === "Crops") this.cropMeals++;
    else if (item === "Stew") this.stewMeals++;
    else if (item === "Berries") this.berryMeals++;
    else this.rationMeals++;
    child.meals++;
    child.fedTick = this.tick;
    this.note("child-fed", worker, { child: this.childName(number), item });
  }

  careLabel(job) {
    return `At home feeding and minding ${this.childName(job.child)}`;
  }

  // A child grows into a worker with their own name, at the door of the bed they grew up in.
  childGrows(household, child) {
    child.grownTick = this.tick;
    // A parent on the way home to mind them stops: the care job only minds a child at home (Codex review on #131).
    for (const worker of this.workers) if (worker.job?.stage === "care" && worker.job.child === child.child) worker.job = null;
    const name = this.childName(child.child);
    Object.assign(this.bedRecord(child.slot), { settler: name, vacantSince: null });
    const worker = this.addSettler(this.bedSite(child.slot), child.slot);
    this.note("child-grown", worker, { household: household.id });
    this.say("Camp", `${name}, child of ${this.householdName(household)}, is grown and takes up a set of hand tools. The crew is ${this.workers.length}.`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "child grown";
  }

  // Save check: households in order, members still in the crew, every child and pending birth numbered once and holding
  // its own empty bed. Run after the crew, beds and morale are rebuilt.
  loadHouseholds(ctx) {
    const { record, save, tick, valid, whole } = ctx;
    const list = save.households;
    if (list === undefined) return;
    valid(this.householdsOn() && Array.isArray(list) && list.length > 0, "households");
    const longest = BIRTH_DAYS * 151 * 3 * 60;
    // Growing up follows the day length at the time, and the operator may change it later (Codex review on #131), so a
    // child is checked against the shortest and longest days the pace control allows (0.25 to 3).
    const growShortest = Math.round(CHILD_GROW_DAYS * 151 * 0.25 * 60), growLongest = Math.round(CHILD_GROW_DAYS * 151 * 3 * 60);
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
        // A child born before ticket 6 was saved as { child, slot, bornTick }: they have just been fed and are still at home.
        // One already 6 days old loads at home and grows up on the next tick (Codex review on #131).
        const legacy = record(child) && Object.keys(child).length === 3;
        if (legacy) Object.assign(child, { fedTick: child.bornTick, meals: 0, grownTick: null });
        valid(record(child) && Object.keys(child).length === 6 && whole(child.child) && child.child < FRONTIER_CHILDREN.length
          && whole(child.bornTick) && child.bornTick > since && child.bornTick <= tick && whole(child.meals)
          && (child.grownTick === null ? bedOk(child.slot) && (legacy || tick - child.bornTick < growLongest)
            : whole(child.grownTick) && child.grownTick - child.bornTick >= growShortest && child.grownTick <= tick
              && whole(child.slot) && child.slot < this.bedSlots())
          && whole(child.fedTick) && child.fedTick >= child.bornTick && child.fedTick <= (child.grownTick ?? tick), "household child");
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
    // Ticket 6: a worker with a child's name grew up in the bed they sleep in; a parent minding a child is at that child's door.
    const children = list.flatMap(household => household.children.map(child => ({ household, child })));
    const minded = new Set();
    for (const worker of this.workers) {
      if (this.isChildName(worker.name)) {
        valid(children.some(({ child }) => child.grownTick !== null && this.childName(child.child) === worker.name && child.slot === this.bedOf(worker)), "grown child");
      }
      const job = worker.job;
      if (job?.stage !== "care") continue;
      const found = children.find(({ child }) => child.child === job.child);
      valid(found && found.child.grownTick === null && found.household.members.includes(worker.name) && !minded.has(job.child)
        && minded.add(job.child) && frontierSameTile(this.bedSite(found.child.slot).entrance, job.tile), "care job");
    }
    this.households = list;
  }
});

// fromSave section (frontier/save.js): households, after the crew and stakes are rebuilt.
function saveHouseholds(ctx) {
  ctx.run.loadHouseholds(ctx);
}

// Meals children have eaten (ticket 6), for the meal accounting check; read from the save before households load,
// so an unchecked entry counts 0 here and loadHouseholds refuses it later.
function childMeals(save) {
  if (!Array.isArray(save.households)) return 0;
  return save.households.reduce((sum, household) => sum + (Array.isArray(household?.children)
    ? household.children.reduce((total, child) => total + (Number.isInteger(child?.meals) && child.meals >= 0 ? child.meals : 0), 0) : 0), 0);
}
