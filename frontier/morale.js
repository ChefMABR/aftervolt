"use strict";

// M5.5 Stakes: morale. Ticket 1 added the read-only ledger; ticket 2 makes it real when a
// configuration has `stakes: true`: each worker's morale is saved, moves with what happens to
// them (meals, hunger, long stretches without a break, rest, shelter), slows a low worker a
// little, and opens the "Lift spirits" goal. With stakes off (every older suite, and the page
// until the Stakes gate) nothing here changes ticks or saves, and the ledger stays a preview.
//   Content 60+   Low 30 to 59   Miserable under 30
const MORALE_START = 70;
const MORALE_STATES = Object.freeze({ content: "Content", low: "Low", miserable: "Miserable" });
// Pull on a worker's morale per sim day while a fact holds (stakes on).
const MORALE_PULL = Object.freeze({ exhausted: -40, hungry: -20, emptyStore: -10, fed: 4,
  overworked: -45, resting: 25, unsheltered: -15, cabin: 8, felt: 8, washed: 6 });
const MORALE_MEAL = 3; // a meal lifts morale at once
const MORALE_BREAK_LIFT = 8; // so does a whole break by the fire (Lift spirits)
// Work stretch: each tick on a job adds one, each tick off a job takes MORALE_REST_RECOVERY
// away. A stretch past MORALE_STRETCH_DAYS of work without enough rest is "no break".
const MORALE_STRETCH_DAYS = 0.6;
const MORALE_REST_RECOVERY = 3;
// Low morale slows work, down to this share of effort at 0 (on top of the energy floor).
const MORALE_EFFORT_FLOOR = 0.85;
// Lift spirits: a worker taking a break rests this share of a day; the goal gives up after
// SPIRITS_MAX_DAYS and then rests SPIRITS_REST_DAYS before it may open again.
const SPIRITS_BREAK_DAYS = 0.08;
const SPIRITS_MAX_DAYS = 1;
const SPIRITS_REST_DAYS = 0.5;
// Households ticket 12 (households on): the crew rests in turns. A worker whose stretch reaches MORALE_STRETCH_DAYS
// takes a break of SPIRITS_BREAK_DAYS by the fire before the next job (while fewer than half the crew rest), a
// finished break starts a new stretch, and a stretch counts at most MORALE_STRETCH_CAP_DAYS. Without this the stretch
// grew without end (half the crew past 2 days of owed rest by day 30), so "no break" pulled settlers until they left.
const MORALE_STRETCH_CAP_DAYS = 1;
// Leaving (ticket 3): a settler who stays Miserable for LEAVE_WARN_DAYS asks the operator; if still
// Miserable LEAVE_NOTICE_DAYS after asking they leave (founders never do). A day off from the operator
// lifts them by LEAVE_REST_LIFT and rests them LEAVE_DAY_OFF of a day. An empty shelter takes a newcomer
// after REFILL_DAYS once food is plentiful again. A shelter takes at most SETTLER_OCCUPANTS people over time.
const LEAVE_WARN_DAYS = 1;
const LEAVE_NOTICE_DAYS = 1;
const LEAVE_REST_LIFT = 25;
const LEAVE_DAY_OFF = 0.5;
const REFILL_DAYS = 1;
const SETTLER_OCCUPANTS = 3;
const LEAVE_BELOW = 30;

frontierMixin(FrontierColony, class {
  stakesOn() { return this.configuration.stakes === true; }

  moraleState(score) {
    return score >= 60 ? "content" : score >= 30 ? "low" : "miserable";
  }

  // One saved record per worker, in crew order: score, work stretch (ticks), and the tick a
  // break ends (null when not on one). Settlers get theirs when they arrive.
  moraleRecords() {
    if (!this.morale) this.morale = [];
    while (this.morale.length < this.workers.length) this.morale.push(this.newMoraleRecord());
    return this.morale;
  }

  newMoraleRecord() {
    return { score: MORALE_START, stretch: 0, breakUntil: null, miserableSince: null, warnedAt: null };
  }

  // The name and colour of the k-th person (0-based) a shelter has housed: the settler, then newcomers.
  // Households ticket 4: a bunkhouse bed (slot SHELTER_CAP and up, frontier/housing.js) has its own names.
  settlerEntry(index, k) {
    if (index >= SHELTER_CAP) {
      const bed = index - SHELTER_CAP;
      return k === 0 ? BUNK_SETTLERS[bed] : BUNK_NEWCOMERS[(k - 1) * BUNK_SETTLERS.length + bed];
    }
    return k === 0 ? FRONTIER_SETTLERS[index] : FRONTIER_NEWCOMERS[(k - 1) * FRONTIER_SETTLERS.length + index];
  }

  // Who lives in shelter `index` now: null when it is empty (a settler left) or not built.
  shelterSettler(index) {
    const shelter = this.shelters[index];
    if (shelter?.status !== "commissioned") return null;
    return shelter.settler !== undefined ? shelter.settler : FRONTIER_SETTLERS[index][0];
  }

  // The shelter a worker lives in, or -1 for a founder.
  shelterOf(worker) {
    return this.shelters.findIndex((shelter, index) => this.shelterSettler(index) === worker.name);
  }

  // A commissioned shelter nobody lives in.
  vacantShelter() {
    return this.shelters.find(shelter => shelter.status === "commissioned" && shelter.settler === null) ?? null;
  }

  moraleStore(worker) {
    const carried = FOOD_ITEMS.reduce((sum, item) => sum + worker.cargo[item], 0);
    return carried === 0 && FOOD_ITEMS.every(item => this.stored(item) === 0);
  }

  // Food: a worker running on empty is miserable, an empty store makes everyone uneasy.
  moraleFood(worker) {
    const energy = Math.round(worker.energy);
    if (worker.energy < 24) return { id: "food", delta: -25, pull: MORALE_PULL.exhausted, text: `exhausted (${energy}% energy)` };
    if (worker.energy < 48) return { id: "food", delta: -15, pull: MORALE_PULL.hungry, text: `running low (${energy}% energy)` };
    if (this.moraleStore(worker)) return { id: "food", delta: -10, pull: MORALE_PULL.emptyStore, text: "no food in the store or in hand" };
    if (worker.energy >= 60) return { id: "food", delta: 10, pull: MORALE_PULL.fed, text: "well fed" };
    return { id: "food", delta: 0, pull: 0, text: "fed enough" };
  }

  // Rest: an idle worker is resting. With stakes on, a long stretch of jobs without a break
  // wears morale down until the worker rests.
  moraleRest(worker, record) {
    if (!worker.job) return { id: "rest", delta: 5, pull: MORALE_PULL.resting,
      text: record?.breakUntil > this.tick ? "taking a break" : "resting" };
    if (record && record.stretch >= MORALE_STRETCH_DAYS * this.dayTicks() * 60)
      return { id: "rest", delta: 0, pull: MORALE_PULL.overworked, text: "no break for a long stretch" };
    return { id: "rest", delta: 0, pull: 0, text: "working" };
  }

  // Shelter: founders count as housed (their huts are only drawn). A settler needs a
  // commissioned shelter, which is how they arrive today.
  moraleShelter(worker) {
    if (FRONTIER_CREW.some(([name]) => name === worker.name)) return { id: "shelter", delta: 0, pull: 0, text: "housed in the camp huts" };
    // Households ticket 7: a leaking roof sends its people to sleep at the campfire (frontier/rehousing.js).
    const leaking = this.campfireSleeper(worker);
    if (leaking) return { id: "shelter", delta: -10, pull: MORALE_PULL.unsheltered, text: `sleeping at the campfire: the roof of ${this.homeLabel(leaking)} leaks` };
    const settler = this.bedOf(worker);
    // I1 Process ticket 5: a felt roof keeps its people dry and happier (frontier/tar-goods.js).
    const felted = settler >= 0 && this.feltRoof(this.bedSite(settler));
    const felt = felted ? FELT_MORALE : 0;
    const feltPull = felted ? MORALE_PULL.felt : 0;
    const under = felted ? " under a felt roof" : "";
    if (settler >= SHELTER_CAP) return { id: "shelter", delta: felt, pull: feltPull, text: `a bunk in ${this.bedLabel(settler)}${under}` };
    if (settler >= 0 && this.cabins[settler]?.status === "commissioned") {
      return { id: "shelter", delta: 5 + felt, pull: MORALE_PULL.cabin + feltPull, text: `housed in cabin ${settler + 1}${under}` };
    }
    return settler >= 0
      ? { id: "shelter", delta: 0, pull: 0, text: `housed in shelter ${settler + 1}` }
      : { id: "shelter", delta: -10, pull: MORALE_PULL.unsheltered, text: "no shelter yet" };
  }

  moraleReasons(worker, record) {
    return [this.moraleFood(worker), this.moraleRest(worker, record), this.moraleShelter(worker), this.moraleComforts(worker), this.moraleEvent(worker),
      this.moraleWash(worker)].filter(Boolean);
  }

  // Stakes on: move each worker's morale by the pulls that hold this tick. Called once a tick.
  advanceMorale() {
    if (!this.stakesOn()) return;
    const records = this.moraleRecords();
    const day = this.dayTicks() * 60;
    const turns = this.householdsOn();
    const cap = Math.round(MORALE_STRETCH_CAP_DAYS * day);
    this.workers.forEach((worker, index) => {
      const record = records[index];
      if (worker.job) record.stretch = Math.min(record.stretch + 1, turns ? cap : Infinity);
      else record.stretch = Math.max(0, record.stretch - MORALE_REST_RECOVERY);
      let lift = 0;
      if (record.breakUntil !== null && this.tick >= record.breakUntil) {
        record.breakUntil = null;
        if (!worker.job) lift = MORALE_BREAK_LIFT;
        if (turns) record.stretch = 0;
      }
      const pull = this.moraleReasons(worker, record).reduce((sum, reason) => sum + reason.pull, 0);
      record.score = Math.round(Math.max(0, Math.min(100, record.score + lift + pull / day)) * 1e4) / 1e4;
    });
    this.advanceLeaving();
  }

  // Ticket 3. A settler (never a founder) who stays Miserable for a day asks the operator, and leaves a
  // day later if still Miserable, once idle with nothing but Tools in hand (so every item stays counted).
  // An empty shelter takes a newcomer once food is plentiful again.
  advanceLeaving() {
    const records = this.moraleRecords();
    const day = this.dayTicks() * 60;
    const questions = this.continuity.questions;
    const leaving = questions?.open?.kind === "leaving" ? questions.open : null;
    for (const [index, worker] of [...this.workers.entries()].reverse()) {
      if (this.bedOf(worker) < 0) continue;
      const record = records[index];
      if (record.score >= LEAVE_BELOW) {
        record.miserableSince = null;
        if (record.warnedAt !== null) {
          record.warnedAt = null;
          this.say(worker.name, "I feel better. I will stay.");
          if (leaving?.from === worker.name) this.closeQuestion(leaving, 0, "crew");
        }
        continue;
      }
      record.miserableSince ??= this.tick;
      if (record.warnedAt === null) {
        if (this.tick - record.miserableSince >= LEAVE_WARN_DAYS * day && !questions?.open && !questions?.pending) this.askLeaving(worker, record);
      } else if (this.tick - record.warnedAt >= LEAVE_NOTICE_DAYS * day && !worker.job && !worker.nextTile
        && worker.cargo.Tools === 1 && FRONTIER_ITEMS.every(item => ["Tools", "Berries", "Crops", "Stew"].includes(item) || worker.cargo[item] === 0)) this.settlerLeaves(worker, index);
    }
    if (this.tick % 60 === 0) this.refillShelter();
  }

  askLeaving(worker, record) {
    const reason = this.moraleReasons(worker, record).filter(entry => entry.pull < 0).sort((a, b) => a.pull - b.pull)[0];
    record.warnedAt = this.tick;
    this.poseQuestion({ goal: null, kind: "leaving", from: worker.name, recommended: 0,
      text: `I am thinking of leaving. I have been miserable for a day${reason ? ` (${reason.text})` : ""}. If nothing changes I will go in a day.`,
      options: [{ action: "wait", label: `Let ${worker.name} decide` }, { action: "rest", label: `Give ${worker.name} half a day off` }] },
      "Give me some time off, or I go.");
    this.continuity.dirty = "settler thinking of leaving";
  }

  // The operator gave a settler time off: a lift now, and a break by the fire.
  giveDayOff(name) {
    const index = this.workers.findIndex(worker => worker.name === name);
    if (index < 0) return;
    const record = this.moraleRecords()[index];
    record.score = Math.min(100, record.score + LEAVE_REST_LIFT);
    record.stretch = 0;
    record.breakUntil = this.tick + Math.round(LEAVE_DAY_OFF * this.dayTicks() * 60);
    this.say(name, "Thank you. I will take the time.");
  }

  settlerLeaves(worker, index) {
    const slot = this.bedOf(worker);
    const shelter = this.bedSite(slot);
    // Food in their hands is eaten on the way out, so berries and crops stay counted, and their meals stay in the tally.
    this.berryMeals += worker.cargo.Berries;
    this.cropMeals += worker.cargo.Crops;
    this.stewMeals += worker.cargo.Stew;
    this.departedMeals = (this.departedMeals ?? 0) + worker.meals + worker.cargo.Berries + worker.cargo.Crops + worker.cargo.Stew;
    this.note("settler-left", worker, { site: shelter.id });
    this.workers.splice(index, 1);
    this.morale.splice(index, 1);
    this.householdLoses(worker);
    // I2 Freight ticket 5: a second-camp hand who leaves is off its roll at once (a save between would name a stranger).
    if (this.outpost) this.outpost.hands = this.outpost.hands.filter(name => name !== worker.name);
    this.dropRequests(worker);
    this.washerLeaves(worker);
    // Their clothes go with them: no more people clothed than the crew (found in households ticket 5; a save refused it).
    if (this.comforts?.worn.length > this.workers.length) this.comforts.worn.pop();
    const bed = this.bedRecord(slot);
    Object.assign(bed, { occupants: bed.occupants ?? 1, settler: null, vacantSince: this.tick });
    this.cache.clear();
    this.say("Camp", `${worker.name} packed up and left ${slot < SHELTER_CAP ? `shelter ${slot + 1}` : this.bedLabel(slot)}. The crew is ${this.workers.length}.`);
    this.continuity.dirty = "settler left";
  }

  // A newcomer for an empty shelter, when it has stood empty a day, food is plentiful and no kit is owed.
  // With households on, settlers walk in to any free bed instead (frontier/housing.js).
  refillShelter() {
    if (this.householdsOn()) return;
    const shelter = this.vacantShelter();
    if (!shelter || this.tick - shelter.vacantSince < REFILL_DAYS * this.dayTicks() * 60 || shelter.occupants >= SETTLER_OCCUPANTS
      || this.farm?.status !== "commissioned" || this.kitDemand()) return;
    const food = this.foodReserve();
    if (!food.ready || food.stock + food.farmFood < this.workers.length * SHELTER_CROPS_PER_WORKER) return;
    const slot = this.shelters.indexOf(shelter);
    Object.assign(shelter, { occupants: shelter.occupants + 1, settler: this.settlerEntry(slot, shelter.occupants)[0], vacantSince: null });
    const settler = this.addSettler(shelter);
    this.note("settler-arrived", settler, { site: shelter.id });
    this.say("Camp", `${settler.name} arrived with a set of hand tools and moved into shelter ${slot + 1}.`);
    this.continuity.dirty = "settler arrived";
  }

  // Called from eatCarried: a meal lifts the eater's morale.
  moraleMeal(worker) {
    if (!this.stakesOn()) return;
    const record = this.moraleRecords()[this.workers.indexOf(worker)];
    record.score = Math.min(100, record.score + MORALE_MEAL);
  }

  // Share of effort a worker's morale allows: 1 when Content, down to MORALE_EFFORT_FLOOR at 0.
  moraleEffort(worker) {
    if (!this.stakesOn()) return 1;
    const score = this.moraleRecords()[this.workers.indexOf(worker)].score;
    return score >= 60 ? 1 : MORALE_EFFORT_FLOOR + (1 - MORALE_EFFORT_FLOOR) * score / 60;
  }

  // With stakes off, a preview built from what is true right now (ticket 1). With stakes on,
  // the saved score, and each reason's pull per day.
  moraleLedger() {
    const records = this.stakesOn() ? this.moraleRecords() : null;
    return this.workers.map((worker, index) => {
      const record = records?.[index];
      const reasons = this.moraleReasons(worker, record);
      const score = record ? Math.round(record.score)
        : Math.max(0, Math.min(100, MORALE_START + reasons.reduce((sum, reason) => sum + reason.delta, 0)));
      const state = this.moraleState(score);
      return { name: worker.name, score, state, stateLabel: MORALE_STATES[state], reasons };
    });
  }

  // Lift spirits: the low workers and the cause that pulls hardest on them, or null.
  spiritsPlan() {
    if (!this.stakesOn()) return null;
    const ledger = this.moraleLedger();
    const low = ledger.filter(entry => entry.state !== "content");
    if (!low.length) return null;
    const causes = low.map(entry => entry.reasons.filter(reason => reason.pull < 0).sort((a, b) => a.pull - b.pull)[0]?.id ?? "rest");
    const cause = ["rest", "food", "shelter"].sort((a, b) => causes.filter(id => id === b).length - causes.filter(id => id === a).length)[0];
    const names = low.map(entry => entry.name);
    const who = names.length === 1 ? `${names[0]} is` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are`;
    const fix = cause === "food" ? "Eat and keep food in the store." : cause === "shelter" ? "Get the newcomers under a roof."
      : "Take turns to rest by the fire.";
    return { names, cause, why: `${who} low on morale (mostly ${cause}). ${fix}` };
  }

  // Lift spirits work, from decide(): a low worker on the goal eats if they can, or takes a
  // short break by the fire. Returns true when the worker should take no other job now.
  liftSpirits(worker) {
    if (!this.stakesOn()) return false;
    const record = this.moraleRecords()[this.workers.indexOf(worker)];
    // A break ends early for a hungry worker, who goes to eat.
    if (record.breakUntil !== null && this.tick < record.breakUntil && worker.energy >= 48) return true;
    if (this.restTurn(worker, record)) return true;
    if (this.continuity.active?.kind !== "spirits" || record.score >= 60) return false;
    // Households ticket 8: an Early riser keeps working unless morale is well down (frontier/people.js).
    if (this.earlyRiserWorks(worker, record.score)) return false;
    if (worker.energy < 60 && this.eatCarried(worker)) return true;
    if (this.othersResting(worker) >= Math.floor(this.workers.length / 2)) return false;
    this.startBreak(worker, record);
    return true;
  }

  // A break by the fire begins; I1 Process ticket 8: a wash first, when the wash house can give one (frontier/wash-house.js).
  startBreak(worker, record) {
    record.breakUntil = this.tick + Math.round(SPIRITS_BREAK_DAYS * this.dayTicks() * 60);
    this.washAfterShift(worker, record);
  }

  // A worker on a break now (stakes on).
  onBreak(worker) {
    return this.stakesOn() && this.moraleRecords()[this.workers.indexOf(worker)].breakUntil > this.tick;
  }

  // Workers other than `worker` on a break now. At least half the crew keeps working while others rest.
  othersResting(worker) {
    return this.workers.filter((other, index) => other !== worker && this.morale[index].breakUntil > this.tick).length;
  }

  // Households ticket 12: a fed worker at the end of a long stretch takes their turn by the fire before the next job.
  restTurn(worker, record) {
    if (!this.householdsOn() || worker.energy < 48 || record.stretch < MORALE_STRETCH_DAYS * this.dayTicks() * 60
      || this.othersResting(worker) >= Math.floor(this.workers.length / 2) || this.earlyRiserWorks(worker, record.score)) return false;
    this.startBreak(worker, record);
    return true;
  }
});
