"use strict";

// M5.8 Households ticket 8 `traits` (opt-in with `households: true`). Every person has one trait, fixed by their
// name (`FRONTIER_TRAIT_ORDER[index in FRONTIER_NAMES % 4]`, so the four founders have one each, and a grown child
// has their own), and each trait changes one named choice:
// - Homebody: leaves a work trip to a node more than HOMEBODY_REACH tiles from camp to someone else when
//   another worker is free (food runs and the first stockpile's supplies always go).
// - Hardy: shrugs off a cold night: no morale pull from the huts going cold.
// - Tinkerer: prefers station work, so leaves clearing land and planting trees to a free worker.
// - Early riser: on the Lift spirits goal or a rest turn (morale.js), takes a break only below EARLY_RISER_BREAK morale.
// `traits: false` in the configuration keeps households play without traits (the suites from tickets 2 to 7 pin it,
// so their measured days stand). The trait is not saved: a load gives the same name the same trait. The last time a trait changed a choice
// (`traitNotes`, display only, not saved) is the observer's "why" on the Crew pane card (crew-card.js).
// Requests and focus (ticket 11) are at the end of this file.
//
// M5.8 Households ticket 9 `skills`: every worker practises five job families (SKILL_FAMILIES: gather, haul, build,
// craft, farm). Practice is days of that work done (`worker.skills[family]`, saved, capped at SKILL_FULL_DAYS[family]) and
// speeds that work up to +SKILL_BONUS (25%): the work ticks of gathering and clearing, building and roof mending,
// the bench, workshop and stations, the farm and planting, and the walking speed while carrying a delivery. When the
// worker deciding could take station, farm or build work and a free worker later in this tick's order is at least
// SKILL_HANDOFF more skilled at it, the work is left to them (`skilledChoice` in `decide`); only on even ticks, so a
// hand-off never holds work back more than one tick. `skills: false` turns skills off (the older households suites pin it).
const HOMEBODY_REACH = 26;
const EARLY_RISER_BREAK = 45;
// The trips a Homebody may leave to others: stocking, trade and outlying supplies, never food, the farm or a build.
const HOMEBODY_SKIPS = Object.freeze(["storage", "pile-supply", "district-supply", "post-supply", "industry-input"]);
const FRONTIER_TRAITS = Object.freeze({
  homebody: { label: "Homebody", line: `Keeps to near work: leaves trips more than ${HOMEBODY_REACH} tiles from camp to others.` },
  hardy: { label: "Hardy", line: "Shrugs off a cold night: the huts going cold does not lower their morale." },
  tinkerer: { label: "Tinkerer", line: "Prefers station work: leaves clearing land and planting trees to the others." },
  earlyRiser: { label: "Early riser", line: `Takes fewer breaks: on Lift spirits or a turn by the fire they rest only when morale is under ${EARLY_RISER_BREAK}.` },
});
const FRONTIER_TRAIT_ORDER = Object.freeze(["homebody", "hardy", "tinkerer", "earlyRiser"]);
const SKILL_FAMILIES = Object.freeze(["gather", "haul", "build", "craft", "farm"]);
const SKILL_LABELS = Object.freeze({ gather: "Gather", haul: "Haul", build: "Build", craft: "Craft", farm: "Farm" });
const SKILL_BONUS = 0.25;
// Days of practice for the full bonus, set from how much of each a worker does: about a month of a usual mix fills
// hauling, and a worker who takes most of the station, farm or build work fills that sooner.
const SKILL_FULL_DAYS = Object.freeze({ gather: 1, haul: 10, build: 0.25, craft: 2, farm: 0.25 });
const SKILL_HANDOFF = 0.05;
// M5.8 Households ticket 10 `settler-candidates`: when a bed is free, the radio offers two people for it on a crew
// question card (name, trait, best skill): the bed's own entry (`settlerEntry`) and its FRONTIER_CANDIDATES entry, whose
// trait always differs. Unanswered for CANDIDATE_DAYS, the crew picks the one whose best skill it is least practised at
// (then the trait fewest of the crew share). The pick is kept at `continuity.questions.candidate` until they walk in
// (frontier/housing.js `advanceHousing`). A candidate arrives fully practised in their best skill (with skills on).
// Needs traits on; `candidates: false` lets settlers walk in unasked, as before (the older households suites pin it).
const CANDIDATE_DAYS = 0.5;
// The job stages each family's skill speeds up (hauling is the walk with a delivery, see `haulEffort`).
const SKILL_STAGES = Object.freeze({ gather: "gather", clear: "gather", build: "build", roof: "build", craft: "craft",
  fabricate: "craft", process: "craft", plant: "farm", water: "farm", harvest: "farm", replant: "farm" });

frontierMixin(FrontierColony, class {
  // The trait id of a worker (or a name), or null with households off.
  traitOf(worker) {
    if (!this.householdsOn() || this.configuration.traits === false) return null;
    const name = typeof worker === "string" ? worker : worker?.name;
    const index = FRONTIER_NAMES.findIndex(([entry]) => entry === name);
    return index < 0 ? null : FRONTIER_TRAIT_ORDER[index % FRONTIER_TRAIT_ORDER.length];
  }

  hasTrait(worker, trait) {
    return this.traitOf(worker) === trait;
  }

  // Record that a trait changed a choice; `text` reads after "Name, Trait:".
  traitChoice(worker, text) {
    this.traitNotes ??= {};
    const note = this.traitNotes[worker.name];
    if (note?.text === text) { note.tick = this.tick; return; }
    this.traitNotes[worker.name] = { tick: this.tick, text };
  }

  // The observer's "why" for a worker's trait: the trait, what it does, and the last choice it changed.
  traitWhy(worker) {
    const trait = this.traitOf(worker);
    if (!trait) return null;
    const note = this.traitNotes?.[worker.name] ?? null;
    return { trait, label: FRONTIER_TRAITS[trait].label, line: FRONTIER_TRAITS[trait].line, last: note
      ? { tick: note.tick, text: `${worker.name} is ${/^[AEIOU]/.test(FRONTIER_TRAITS[trait].label) ? "an" : "a"} ${FRONTIER_TRAITS[trait].label}, so ${note.text}` } : null };
  }

  // Homebody: a work trip to a node far from camp is left to someone else. Food and the first stockpile always go.
  homebodySkips(worker, node, purpose) {
    if (!node || !HOMEBODY_SKIPS.includes(purpose) || !this.hasTrait(worker, "homebody")) return false;
    const [cx, cy] = this.map.camp;
    const distance = Math.abs(node.tile[0] - cx) + Math.abs(node.tile[1] - cy);
    // Only when someone else is free to go: the trip is left to them, not dropped.
    if (distance <= HOMEBODY_REACH || !this.workers.some(other => other !== worker && this.freeHand(other) && !this.hasTrait(other, "homebody"))) return false;
    this.traitChoice(worker, `they left a trip for ${node.item.toLowerCase()} ${distance} tiles from camp to someone else.`);
    return true;
  }

  // Tinkerer: clearing land and planting trees are left to the others while one of them is free to do it.
  tinkererSkipsField(worker) {
    if (!this.hasTrait(worker, "tinkerer") || !this.workers.some(other => other !== worker && this.freeHand(other) && !this.hasTrait(other, "tinkerer"))) return false;
    if (!["space", "replant"].includes(this.continuity.active?.kind)) return false;
    this.traitChoice(worker, "they left clearing and planting to someone else and kept to station work.");
    return true;
  }

  // Hardy: no morale pull from a cold night. Returns the replacement reason, or null when the trait does not apply.
  hardyColdNight(worker) {
    if (!this.hasTrait(worker, "hardy")) return null;
    this.traitChoice(worker, "a cold night with no charcoal did not lower their morale.");
    return { id: "event", delta: 0, pull: 0, text: "a cold night, but Hardy: shrugs off the cold" };
  }

  // Early riser: on Lift spirits, a break only below EARLY_RISER_BREAK. True when they keep working instead.
  earlyRiserWorks(worker, score) {
    if (!this.hasTrait(worker, "earlyRiser") || score < EARLY_RISER_BREAK) return false;
    this.traitChoice(worker, `they kept working instead of a break at morale ${Math.round(score)}.`);
    return true;
  }

  skillsOn() {
    return this.householdsOn() && this.configuration.skills !== false;
  }

  // Practice days in a family, 0 to SKILL_FULL_DAYS[family].
  skillPractice(worker, family) {
    return worker.skills?.[family] ?? 0;
  }

  // The speed-up from practice, 0 to SKILL_BONUS (0 with skills off).
  skillBonus(worker, family) {
    if (!family || !this.skillsOn()) return 0;
    return SKILL_BONUS * Math.min(this.skillPractice(worker, family) / SKILL_FULL_DAYS[family], 1);
  }

  // Add practice for `effort` ticks of work in a family and return the effort sped up by the skill held before it.
  practise(worker, family, effort) {
    if (!family || !this.skillsOn()) return effort;
    const bonus = this.skillBonus(worker, family);
    worker.skills ??= {};
    worker.skills[family] = Math.min(SKILL_FULL_DAYS[family], this.skillPractice(worker, family) + effort / (this.dayTicks() * 60));
    return effort * (1 + bonus);
  }

  // Work at the job tile: the family comes from the job stage.
  skilledEffort(worker, effort) {
    return this.practise(worker, SKILL_STAGES[worker.job?.stage] ?? null, effort);
  }

  // Walking: a worker carrying a delivery practises and speeds up hauling.
  haulEffort(worker, effort) {
    return worker.job?.stage === "deliver" ? this.practise(worker, "haul", effort) : effort;
  }

  // Households ticket 12: a worker with no job who is not on a break by the fire, so can take work handed to them.
  freeHand(worker) {
    return !worker.job && !this.onBreak(worker);
  }

  // True when a free worker later in this tick's order is SKILL_HANDOFF more skilled at `family`: they take it.
  skillDefers(worker, family) {
    if (!this.skillsOn() || this.tick % 2) return false;
    const own = this.skillBonus(worker, family);
    const later = this.workers.slice(this.workers.indexOf(worker) + 1);
    const other = later.find(next => this.freeHand(next) && next.energy >= 48 && this.skillBonus(next, family) >= own + SKILL_HANDOFF);
    if (!other) return false;
    this.skillHandoffs ??= {};
    this.skillHandoffs[other.name] = { tick: this.tick, family, from: worker.name };
    return true;
  }

  // `choose()` unless the work is left to a more skilled free worker; a hand-off that worker takes is the observer's why.
  // Households ticket 11: a focus comes first (a focused worker never hands their own kind of work on for skill).
  skilledChoice(worker, family, choose) {
    if (this.focusSkips(worker, family) || this.focusDefers(worker, family)) return false;
    if (this.focusOf(worker) !== family && this.skillDefers(worker, family)) return false;
    if (!choose()) return false;
    const handoff = this.skillHandoffs?.[worker.name];
    if (handoff && handoff.tick === this.tick && handoff.family === family) {
      this.skillNotes ??= {};
      this.skillNotes[worker.name] = { tick: this.tick, text: `${handoff.from} left the ${family} work to ${worker.name}, `
        + `who is more practised at it (+${Math.round(this.skillBonus(worker, family) * 100)}%).` };
    }
    return true;
  }

  // The Crew pane's skills line: families with practice, best first, and the last hand-off this worker took.
  skillsCard(worker) {
    if (!this.skillsOn()) return null;
    const skills = SKILL_FAMILIES.map(family => ({ family, label: SKILL_LABELS[family], bonus: Math.round(this.skillBonus(worker, family) * 100) }))
      .filter(entry => entry.bonus > 0).sort((a, b) => b.bonus - a.bonus);
    const text = skills.length ? `Skills: ${skills.map(entry => `${entry.label} +${entry.bonus}%`).join(", ")}` : "Skills: no practice yet";
    return { skills, text, last: this.skillNotes?.[worker.name] ?? null };
  }

  candidatesOn() {
    return this.householdsOn() && this.configuration.traits !== false && this.configuration.candidates !== false;
  }

  // Bed entry number: shelter slot s holds entries k * SHELTER_CAP + s, bunkhouse bed b entries 12 + k * 8 + b.
  candidateIndex(slot, k) {
    return slot < SHELTER_CAP ? k * SHELTER_CAP + slot : SHELTER_CAP * SETTLER_OCCUPANTS + k * BUNK_SETTLERS.length + slot - SHELTER_CAP;
  }

  // The two [name, colour] entries the radio offers for the k-th sleeper of bed `slot`.
  candidateEntries(slot, k) {
    return [this.settlerEntry(slot, k), FRONTIER_CANDIDATES[(this.candidateIndex(slot, k) + 2) % FRONTIER_CANDIDATES.length]];
  }

  // May `name` be the k-th sleeper of bed `slot`? The bed's own entry always; its candidate too with candidates on.
  bedNameFits(slot, k, name) {
    return this.settlerEntry(slot, k)?.[0] === name || this.candidatesOn() && this.candidateEntries(slot, k)[1]?.[0] === name;
  }

  // The [name, colour] entry of a bed's k-th sleeper called `name` (the bed's own entry when it is neither candidate).
  bedEntry(slot, k, name) {
    return (this.candidatesOn() ? this.candidateEntries(slot, k).find(entry => entry?.[0] === name) : null) ?? this.settlerEntry(slot, k);
  }

  // The job family a candidate is best at (null with skills off): fixed by their name, like the trait.
  bestSkill(name) {
    if (!this.skillsOn()) return null;
    return SKILL_FAMILIES[FRONTIER_NAMES.findIndex(([entry]) => entry === name) % SKILL_FAMILIES.length];
  }

  // A newcomer's practice on arrival: full practice in their best skill once candidates are on.
  arrivalSkills(name) {
    const family = this.candidatesOn() ? this.bestSkill(name) : null;
    return family ? { [family]: SKILL_FULL_DAYS[family] } : {};
  }

  // How a candidate reads on the card: "Wren, a Homebody (keeps to near work), best at farm (+25%)."
  candidateLine(name) {
    const trait = FRONTIER_TRAITS[this.traitOf(name)];
    const family = this.bestSkill(name);
    const does = trait.line.split(":")[0];
    return `${name}, ${/^[AEIOU]/.test(trait.label) ? "an" : "a"} ${trait.label} (${does.charAt(0).toLowerCase()}${does.slice(1)})`
      + `${family ? `, best at ${SKILL_LABELS[family].toLowerCase()} (+${Math.round(SKILL_BONUS * 100)}%)` : ""}.`;
  }

  // The crew's pick among candidate names and why: the best skill the crew is least practised at, then the trait
  // fewest of the crew share, then the bed's own entry.
  crewCandidate(names) {
    const practised = family => family ? Math.max(0, ...this.workers.map(worker => this.skillBonus(worker, family))) : 0;
    const sharing = name => this.workers.filter(worker => this.traitOf(worker) === this.traitOf(name)).length;
    const score = name => [practised(this.bestSkill(name)), sharing(name)];
    let best = 0;
    for (let index = 1; index < names.length; index++) {
      const [a, b] = [score(names[index]), score(names[best])];
      if (a[0] < b[0] || a[0] === b[0] && a[1] < b[1]) best = index;
    }
    const [skill, shared] = score(names[best]);
    const other = score(names[1 - best]);
    const family = this.bestSkill(names[best]);
    const why = skill < other[0] ? `the crew is least practised at ${SKILL_LABELS[family].toLowerCase()} (best +${Math.round(skill * 100)}%)`
      : shared < other[1] ? `fewer of the crew share their trait (${FRONTIER_TRAITS[this.traitOf(names[best])].label})` : "they asked first";
    return { index: best, why };
  }

  // The bed the next settler takes: the free one, else the first bed of a home going up (asked ahead, so the
  // pick is ready when it stands), or -1.
  nextBed() {
    const free = this.freeBed();
    if (free >= 0) return free;
    const shelter = this.shelters.findIndex(site => site.status !== "commissioned");
    if (shelter >= 0) return shelter;
    const bunkhouse = this.bunkhouses.findIndex(site => site.status !== "commissioned");
    return bunkhouse >= 0 ? SHELTER_CAP + bunkhouse * BUNK_BEDS : -1;
  }

  // Once a sim minute (from advanceHousing): the next bed with no pick yet puts its two candidates on the radio, once
  // nothing else is asked. A pick for a bed that is no longer the next one is dropped and the new bed asked about.
  offerCandidates() {
    if (!this.candidatesOn() || this.peopleCount() >= HOUSEHOLD_CREW_CAP) return;
    const slot = this.nextBed();
    if (slot < 0) return;
    const k = this.bedRecord(slot)?.occupants ?? 0;
    const questions = this.questionState();
    const pick = questions.candidate;
    if (pick && pick.slot === slot && pick.k === k) return;
    if (questions.open || questions.pending) return;
    questions.candidate = null;
    const names = this.candidateEntries(slot, k).map(([name]) => name);
    const { index, why } = this.crewCandidate(names);
    const from = this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name;
    this.poseQuestion({ goal: null, kind: "candidate", slot, k, from, recommended: index,
      text: `Two people on the radio want the ${this.bedSite(slot)?.status === "commissioned" ? "free" : "new"} bed in ${this.bedLabel(slot)}. ${names.map(name => this.candidateLine(name)).join(" ")} Who should come?`,
      options: names.map(name => ({ action: "pick", name, label: `Take ${name}` })) },
      `We will take ${names[index]} unless you say otherwise: ${why}.`);
    questions.open.deadline = this.tick + Math.round(this.dayTicks() * 60 * CANDIDATE_DAYS);
  }

  // The operator's answer, or the crew's pick at the deadline: they walk in once food and the bed allow.
  takeCandidate(open, choice, by) {
    const name = open.options[choice].name;
    this.continuity.questions.candidate = { slot: open.slot, k: open.k, name };
    this.say(by === "operator" ? "Camp" : open.from, by === "operator" ? `${name} is told on the radio that the bed in ${this.bedLabel(open.slot)} is theirs.`
      : `No answer, so we told ${name} the bed in ${this.bedLabel(open.slot)} is theirs.`);
  }

  // The name that walks in as the k-th sleeper of bed `slot`: the bed's own entry with candidates off, else the pick
  // for that bed (null while the radio still waits for one).
  arrivalName(slot, k) {
    if (!this.candidatesOn()) return this.settlerEntry(slot, k)[0];
    const pick = this.continuity.questions?.candidate;
    return pick && pick.slot === slot && pick.k === k ? pick.name : null;
  }

  // Save check for the candidate question and the pick (with the other question checks, frontier/questions.js).
  validCandidates(questions) {
    const whole = value => Number.isSafeInteger(value) && value >= 0;
    const bed = (slot, k, names) => whole(slot) && slot < SHELTER_CAP + BUNKHOUSE_CAP * BUNK_BEDS && whole(k) && k < SETTLER_OCCUPANTS
      && names.every(name => this.bedNameFits(slot, k, name));
    const open = questions.open;
    const pick = questions.candidate;
    return (open?.kind !== "candidate" || this.candidatesOn() && open.goal === null && open.options.length === 2
        && open.options.every(option => option.action === "pick") && bed(open.slot, open.k, open.options.map(option => option.name))
        && new Set(open.options.map(option => option.name)).size === 2)
      && (open?.kind === "candidate" || !open?.options?.some(option => option.action === "pick"))
      && (pick === undefined || pick === null || this.candidatesOn() && pick !== null && typeof pick === "object" && Object.keys(pick).length === 3
        && bed(pick.slot, pick.k, [pick.name]));
  }
});

// M5.8 Households ticket 11 `requests-focus` (households on).
// Focus: the operator can ask a worker to keep to one kind of work from the Crew pane (FOCUS_FAMILIES: hauling, the
// stations such as the furnace, the farm, building). A focused worker leaves the other station, farm and build work to
// a free worker who has no other focus (so a hauling focus keeps them on the supply runs), and on even ticks a free
// focused worker later in the tick's order takes their kind of work from the one deciding (like a skill hand-off).
// The operator's focus stands until they clear it; it is saved at `continuity.requests.focus`.
// Requests (with stakes on; `requests: false` turns them off, the older households suites pin it): at most once every
// REQUEST_GAP_DAYS a worker asks the operator for something on the radio, when no candidate is waiting for the radio:
// a quarter day off after a long stretch of work, a job they like (a focus on their most practised kind of work for
// REQUEST_FOCUS_DAYS) or, with comforts on and the lamp press built, a lamp of their own (one more lamp in the camp's
// count, so it takes a pane of glass and oil each night). Granting lifts their morale by REQUEST_LIFT, saying no lowers
// it by REQUEST_DECLINE. Unanswered, the crew says yes (no to a day off while half the crew is already resting).
const FOCUS_FAMILIES = Object.freeze(["haul", "craft", "farm", "build"]);
const FOCUS_LABELS = Object.freeze({ haul: "Hauling", craft: "Stations", farm: "Farm", build: "Building" });
const REQUEST_GAP_DAYS = 2;
const REQUEST_LIFT = 10;
const REQUEST_DECLINE = 5;
const REQUEST_REST_DAYS = 0.25;
const REQUEST_STRETCH_DAYS = 0.3;
const REQUEST_FOCUS_DAYS = 0.5;
const REQUEST_LAMPS = 4;
const REQUEST_WANTS = Object.freeze(["dayoff", "job", "lamp"]);

frontierMixin(FrontierColony, class {
  requestsOn() {
    return this.householdsOn() && this.stakesOn() && this.configuration.requests !== false;
  }

  // Saved in continuity: when the next request may come, how many were asked, who asked when, focuses, own lamps.
  requestState() {
    this.continuity.requests ??= { next: this.tick + Math.round(this.dayTicks() * 60 * REQUEST_GAP_DAYS), asked: 0, last: {}, focus: {}, lamps: [] };
    return this.continuity.requests;
  }

  // The kind of work a worker keeps to, or null (none, or a request's focus that has lapsed).
  focusOf(worker) {
    const focus = this.householdsOn() ? this.continuity.requests?.focus[worker.name] : null;
    return focus && (focus.until === null || focus.until > this.tick) ? focus.family : null;
  }

  // Operator command from the Crew pane: keep `name` to `family` (one of FOCUS_FAMILIES), or null to clear it.
  setFocus(name, family) {
    if (!this.householdsOn() || !this.workers.some(worker => worker.name === name) || family !== null && !FOCUS_FAMILIES.includes(family)) return false;
    const focus = this.requestState().focus;
    if (family === null) {
      if (!focus[name]) return false;
      delete focus[name];
      this.say("Operator", `${name}, no focus. Take whatever work comes.`);
      this.say(name, "Back to whatever needs doing.");
    } else {
      focus[name] = { family, until: null, by: "operator" };
      this.say("Operator", `${name}, keep to ${FOCUS_LABELS[family].toLowerCase()}.`);
      this.say(name, `${FOCUS_LABELS[family]} it is. I leave the other work to whoever is free.`);
    }
    this.continuity.dirty = "operator set a focus";
    return true;
  }

  focusChoice(worker, text) {
    this.focusNotes ??= {};
    this.focusNotes[worker.name] = { tick: this.tick, text };
  }

  // A focused worker leaves other station, farm and build work to a free worker with no other focus.
  focusSkips(worker, family) {
    const focus = this.focusOf(worker);
    if (!focus || focus === family) return false;
    if (!this.workers.some(other => other !== worker && this.freeHand(other) && other.energy >= 48 && [null, family].includes(this.focusOf(other)))) return false;
    this.focusChoice(worker, `kept to ${FOCUS_LABELS[focus].toLowerCase()} and left the ${family} work to someone free.`);
    return true;
  }

  // On even ticks, a free worker later in the tick's order who keeps to `family` takes that work.
  focusDefers(worker, family) {
    if (this.tick % 2 || this.focusOf(worker) === family) return false;
    const later = this.workers.slice(this.workers.indexOf(worker) + 1);
    const other = later.find(next => this.freeHand(next) && next.energy >= 48 && this.focusOf(next) === family);
    if (!other) return false;
    this.focusChoice(other, `took the ${family} work from ${worker.name}, as asked.`);
    return true;
  }

  // The Crew pane's focus row: the options, the focus held and why, and what the worker has asked for.
  focusCard(worker) {
    if (!this.householdsOn()) return null;
    const state = this.continuity.requests;
    const held = state?.focus[worker.name];
    const family = this.focusOf(worker);
    const text = family ? `Focus: ${FOCUS_LABELS[family]}${held.by === "request" ? " (their request, for half a day)" : " (operator's order)"}.`
      : "Focus: none. Ask them to keep to one kind of work.";
    const note = this.focusNotes?.[worker.name];
    const lamp = state?.lamps.includes(worker.name) ? " Has a lamp of their own." : "";
    return { family, text: `${text}${note ? ` Last: ${note.text}` : ""}${lamp}`,
      options: FOCUS_FAMILIES.map(id => ({ id, label: FOCUS_LABELS[id] })) };
  }

  // The camp's lamp count includes the lamps granted on request.
  ownLamps() {
    return this.continuity.requests?.lamps.length ?? 0;
  }

  // A worker's own lamp is lit once it is built and has oil: own lamps come after the camp's shared ones in the
  // comforts count, so the i-th own lamp burns when more than the shared cap plus i lamps are lit tonight.
  ownLampLit(worker) {
    const index = this.continuity.requests?.lamps.indexOf(worker.name) ?? -1;
    return index >= 0 && (this.comforts?.lit ?? 0) > Math.ceil(this.workers.length / 2) + index;
  }

  // The family a worker likes best: their most practised focus family (skills on), or null.
  likedWork(worker) {
    if (!this.skillsOn()) return null;
    const best = FOCUS_FAMILIES.map(family => [family, this.skillBonus(worker, family)]).sort((a, b) => b[1] - a[1])[0];
    return best[1] > 0 ? best[0] : null;
  }

  // What `worker` may ask for now, in their turn order, or null.
  requestWant(worker, index, state) {
    const record = this.moraleRecords()[index];
    const fits = {
      // Only while someone else is free to cover: a day off that leaves the rest short overworks them.
      dayoff: () => record.breakUntil === null && record.stretch >= REQUEST_STRETCH_DAYS * this.dayTicks() * 60
        && this.workers.some(other => other !== worker && this.freeHand(other)),
      job: () => !state.focus[worker.name] && this.likedWork(worker) !== null,
      lamp: () => this.comfortsOn() && this.industry.press?.status === "commissioned" && !state.lamps.includes(worker.name) && state.lamps.length < REQUEST_LAMPS,
    };
    const order = REQUEST_WANTS.map((_, k) => REQUEST_WANTS[(k + state.asked) % REQUEST_WANTS.length]);
    return order.find(want => fits[want]()) ?? null;
  }

  // Once a sim minute (from advanceHousing): a worker asks for something when the radio is free and no bed is waiting
  // on a candidate. The one who asked longest ago (never first, then crew order) with something to ask goes.
  advanceRequests() {
    if (!this.requestsOn()) return;
    const state = this.requestState();
    for (const [name, focus] of Object.entries(state.focus)) if (focus.until !== null && focus.until <= this.tick) delete state.focus[name];
    // Read the questions without making them: a run that asks nothing keeps no question state, as before.
    const questions = this.continuity.questions;
    if (this.tick < state.next || questions && (questions.open || questions.pending || this.tick < questions.restUntil)) return;
    if (this.candidatesOn() && this.peopleCount() < HOUSEHOLD_CREW_CAP && this.nextBed() >= 0) {
      const slot = this.nextBed();
      const pick = questions?.candidate;
      if (!pick || pick.slot !== slot || pick.k !== (this.bedRecord(slot)?.occupants ?? 0)) return;
    }
    const order = this.workers.map((worker, index) => ({ worker, index })).filter(({ worker }) => worker.job?.stage !== "arrive")
      .sort((a, b) => (state.last[a.worker.name] ?? -1) - (state.last[b.worker.name] ?? -1) || a.index - b.index);
    for (const { worker, index } of order) {
      const want = this.requestWant(worker, index, state);
      if (want) return this.askRequest(worker, want, state);
    }
  }

  askRequest(worker, want, state) {
    const name = worker.name;
    const family = want === "job" ? this.likedWork(worker) : undefined;
    const resting = this.moraleRecords().filter(record => record.breakUntil > this.tick).length;
    const recommended = want === "dayoff" && resting >= Math.floor(this.workers.length / 2) ? 1 : 0;
    const text = want === "dayoff" ? "I have worked a long stretch without a proper rest. May I take a quarter day off by the fire?"
      : want === "job" ? `I like ${FOCUS_LABELS[family].toLowerCase()} work best (+${Math.round(this.skillBonus(worker, family) * 100)}%). May I keep to it for half a day?`
      : "May I have a lamp of my own by my bed? It takes a pane of glass, and oil from the press each night.";
    const grant = want === "dayoff" ? `Give ${name} the time off` : want === "job" ? `Let ${name} keep to ${FOCUS_LABELS[family].toLowerCase()}` : `Make ${name} a lamp`;
    this.questionState();
    state.asked++;
    state.last[name] = this.tick;
    state.next = this.tick + Math.round(this.dayTicks() * 60 * REQUEST_GAP_DAYS);
    this.poseQuestion({ goal: null, kind: "request", from: name, want, ...(family ? { family } : {}), recommended, text,
      options: [{ action: "grant", label: grant }, { action: "decline", label: "Not now" }] },
      recommended ? "Half the crew is resting, so we will say not now unless you say otherwise." : "We will say yes unless you say otherwise.");
  }

  // The operator's answer, or the crew's at the deadline: a yes lifts morale and gives what was asked, a no lowers it.
  settleRequest(open, choice, by) {
    const index = this.workers.findIndex(worker => worker.name === open.from);
    if (index < 0) return;
    const record = this.moraleRecords()[index];
    const state = this.requestState();
    if (open.options[choice].action === "decline") {
      record.score = Math.max(0, record.score - REQUEST_DECLINE);
      this.say(open.from, by === "operator" ? "All right. Maybe another time." : "No answer. Maybe another time.");
      return;
    }
    record.score = Math.min(100, record.score + REQUEST_LIFT);
    if (open.want === "dayoff") {
      record.stretch = 0;
      record.breakUntil = this.tick + Math.round(REQUEST_REST_DAYS * this.dayTicks() * 60);
    } else if (open.want === "job") {
      // An operator's focus given since they asked stands: it is a standing order, the request only half a day.
      if (state.focus[open.from]?.by !== "operator") state.focus[open.from] = { family: open.family, until: this.tick + Math.round(REQUEST_FOCUS_DAYS * this.dayTicks() * 60), by: "request" };
    } else state.lamps.push(open.from);
    this.say(open.from, open.want === "dayoff" ? "Thank you. I will rest by the fire." : open.want === "job" ? "Thank you. I will keep to it."
      : "Thank you. A lamp of my own.");
    this.continuity.dirty = "a worker's request was granted";
  }

  // A leaver takes their lamp and focus with them.
  dropRequests(worker) {
    const state = this.continuity.requests;
    if (!state) return;
    delete state.focus[worker.name];
    state.lamps = state.lamps.filter(name => name !== worker.name);
  }

  // Save check for continuity.requests (optional: older saves and runs that never asked have none).
  validRequests(state, tick) {
    const whole = value => Number.isSafeInteger(value) && value >= 0;
    const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
    const named = name => FRONTIER_NAMES.some(([entry]) => entry === name);
    return record(state) && Object.keys(state).length === 5 && whole(state.next) && whole(state.asked)
      && record(state.last) && Object.entries(state.last).every(([name, at]) => named(name) && whole(at) && at <= tick)
      && record(state.focus) && Object.entries(state.focus).every(([name, focus]) => named(name) && record(focus)
        && Object.keys(focus).length === 3 && FOCUS_FAMILIES.includes(focus.family)
        && (focus.by === "operator" && focus.until === null || focus.by === "request" && whole(focus.until)))
      && Array.isArray(state.lamps) && state.lamps.length <= REQUEST_LAMPS && new Set(state.lamps).size === state.lamps.length
      && state.lamps.every(named) && (state.asked > 0 || !state.lamps.length && !Object.values(state.focus).some(focus => focus.by === "request"));
  }

  // Save check for an open request question (frontier/questions.js).
  validRequestQuestion(open) {
    if (open?.kind !== "request") return !open?.options?.some(option => ["grant", "decline"].includes(option.action));
    return this.requestsOn() && open.goal === null && REQUEST_WANTS.includes(open.want) && open.options.length === 2
      && open.options[0].action === "grant" && open.options[1].action === "decline"
      && (open.want === "job" ? FOCUS_FAMILIES.includes(open.family) : open.family === undefined);
  }
});
