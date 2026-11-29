"use strict";

// Operator voice, ticket 1: crew questions. When the crew opens a goal it had a real choice
// about (making tool kits, clearing land, growing the camp, a growth target), it asks the
// operator on the radio and on a card in the Goals pane: go ahead (the crew's own pick, which it
// starts on at once), do another goal first, or hold off. An unanswered question runs out at its
// deadline and the crew keeps its own pick, so a run nobody answers plays exactly as before.
// The answer is kept on the goal (`answer`) beside its `why`, and shows in the goal history.

const QUESTION_KINDS = Object.freeze(["pressure", "space", "camp", "ambition"]);
// Stakes ticket 3: a settler asks about leaving. Not a goal kind, so QUESTION_KINDS (which the goals loop over) stays as is.
// Households ticket 10: a free bed asks which of two settlers should come (frontier/people.js `offerCandidates`).
// Households ticket 11: a worker asks for something (frontier/people.js `advanceRequests`).
// M6 Research ticket 7: the crew asks what to research next (frontier/research-picks.js `advanceResearchPicks`).
// I1 Process ticket 5: a full tar tank nothing drains (frontier/tar-goods.js `askTarFull`).
const QUESTION_ASKED = Object.freeze([...QUESTION_KINDS, "leaving", "candidate", "request", "research", "tar"]);
const QUESTION_DEADLINE_DAYS = 0.25;
// After a question closes the crew waits this long before asking another, so the radio is not
// one question after another.
const QUESTION_GAP_DAYS = 0.25;
const QUESTION_HOLD_DAYS = 0.5;
const QUESTION_STEER_DAYS = 0.5;
const QUESTION_LOG = 12;
// A goal is asked about once it has been open this long: some goals close again within a tick or
// two (no site found, say), and a question about one would be gone before anyone could read it.
const QUESTION_SETTLE = 120;
const QUESTION_COOLDOWNS = Object.freeze({ pressure: "pressureCooldown", camp: "campCooldown", ambition: "ambitionCooldown" });
const QUESTION_GO = Object.freeze({ pressure: "Make the kits now", space: "Clear the land now",
  camp: "Build it", ambition: "Go for the target" });
const QUESTION_FIRST = Object.freeze({ pressure: "Make tool kits first", space: "Clear land first",
  camp: "Grow the camp first", ambition: "Set a growth target first" });
const QUESTION_HOLD = Object.freeze({ pressure: "Hold off half a day", space: "Hold off half a day",
  camp: "No more building today", ambition: "Hold off half a day" });
const QUESTION_GOAL_NAMES = Object.freeze({ pressure: "making tool kits", space: "clearing land",
  camp: "growing the camp", ambition: "a growth target" });

// Ticket 2: pin a priority. The operator names what the camp should put first; it stands for a couple of
// days and then lapses. Each pin opens an existing goal kind (`goal`) ahead of the other growth goals and
// ignores that goal's rest. Food, alloy and power all open the growth-target goal, which buys real batches
// wherever the line still owes work; only its reason differs. It ranks below every shortage goal, and with
// nothing to open it waits instead of starving the other growth goals.
const PIN_DAYS = 2;
// Goal kinds that can carry an answer: the ones the crew asks about, and the two a pin can open besides.
const ANSWER_KINDS = Object.freeze([...QUESTION_KINDS, "trade", "replant"]);
const PIN_OUTRANKED = Object.freeze(["ambition", "camp", "trade", "replant"]);
const PINS = Object.freeze({
  food: { goal: "ambition", label: "Food", why: "Raise food output." },
  alloy: { goal: "ambition", label: "Alloy", why: "Raise alloy output." },
  timber: { goal: "replant", label: "Timber" },
  power: { goal: "ambition", label: "Power", why: "Keep charcoal coming for the generator." },
  growth: { goal: "camp", label: "Growth" },
  trade: { goal: "trade", label: "Trade" },
});

frontierMixin(FrontierColony, class {
  questionState() {
    const state = this.continuity;
    state.questions ??= { open: null, pending: null, nextId: 1, restUntil: 0, lastAsked: null, log: [], holds: {}, steer: null, pin: null };
    return state.questions;
  }

  // The goal kind the operator's pin opens, or null with no pin (or once it has lapsed).
  pinGoalKind() {
    const pin = this.continuity.questions?.pin;
    return pin && pin.until > this.tick ? PINS[pin.id].goal : null;
  }

  // The growth-target goal's reason: a pin on food, alloy or power names it; otherwise as before.
  ambitionWhy() {
    const pin = this.continuity.questions?.pin;
    const own = this.farm?.harvests < 6 ? "Raise food output." : "Raise alloy output.";
    return pin && pin.until > this.tick && PINS[pin.id].goal === "ambition" ? `Pinned by the operator (${PINS[pin.id].label.toLowerCase()}). ${PINS[pin.id].why}` : own;
  }

  // Operator command: pin a priority (food, alloy, timber, power, growth, trade), or pass null to clear it.
  pinPriority(id) {
    const questions = this.questionState();
    if (id !== null && !Object.hasOwn(PINS, id)) return false;
    if (id === null) {
      if (!questions.pin) return false;
      questions.pin = null;
      this.say("Operator", "No pinned priority. Back to your own picks.");
    } else {
      questions.pin = { id, until: this.tick + Math.round(this.dayTicks() * 60 * PIN_DAYS) };
      this.say("Operator", `${PINS[id].label} first.`);
      this.say(this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name,
        `${PINS[id].label} first, understood. Shortages still come before it, and we start on it when there is work for it.`);
    }
    this.continuity.dirty = "operator pinned a priority";
    return true;
  }

  // The card's pin row: every pin, the one that stands, and whether its goal is open now.
  pinCard() {
    const pin = this.continuity.questions?.pin;
    const live = pin && pin.until > this.tick ? pin : null;
    return {
      options: Object.entries(PINS).map(([id, entry]) => ({ id, label: entry.label })),
      pinned: live && { id: live.id, label: PINS[live.id].label, until: live.until,
        working: this.continuity.active?.kind === PINS[live.id].goal },
    };
  }

  // A kind the operator held off, or any other growth kind while the operator asked for one first.
  questionHeld(kind) {
    const questions = this.continuity.questions;
    if (!questions || !QUESTION_KINDS.includes(kind)) return false;
    if ((questions.holds[kind] ?? 0) > this.tick) return true;
    return Boolean(questions.steer && questions.steer.kind !== kind && questions.steer.until > this.tick);
  }

  // A goal the operator asked for opens with that answer already on it, and is not asked about.
  takeSteer(goal) {
    const pin = this.continuity.questions?.pin;
    if (pin && pin.until > this.tick && PINS[pin.id].goal === goal.kind) goal.answer = `Operator pinned ${PINS[pin.id].label.toLowerCase()} first.`;
    const steer = this.continuity.questions?.steer;
    if (!steer || steer.kind !== goal.kind || steer.until <= this.tick) return;
    goal.answer = steer.answer;
    this.continuity.questions.steer = null;
  }

  // Called when a goal opens. The question itself is put once the goal has settled (advanceQuestions).
  askAboutGoal(goal, canOpen) {
    if (!QUESTION_KINDS.includes(goal.kind)) return;
    const questions = this.questionState();
    if (questions.open || questions.pending || this.tick < questions.restUntil) return;
    questions.pending = { goal: goal.id, other: QUESTION_KINDS.find(kind => kind !== goal.kind && canOpen(kind)) ?? null, tick: this.tick };
  }

  poseGoalQuestion(goal, other, checkIn = false) {
    const questions = this.continuity.questions;
    const options = [{ action: "go", label: QUESTION_GO[goal.kind] },
      ...(other ? [{ action: "first", kind: other, label: QUESTION_FIRST[other] }] : []),
      { action: "hold", label: QUESTION_HOLD[goal.kind] }];
    const site = goal.kind === "camp" ? this.campSite(goal.site) : null;
    const from = site?.sponsor ?? this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name;
    const ask = goal.kind === "camp" ? `Shall we build ${goal.site}?` : goal.kind === "pressure" ? "Shall we make them now?"
      : goal.kind === "space" ? "Shall we clear it now?" : "Shall we work toward it now?";
    const text = `${checkIn ? "We are still on this. " : ""}${goal.why} ${ask}${other ? ` Or ${QUESTION_GOAL_NAMES[other]} first?` : ""}`;
    this.poseQuestion({ goal: goal.id, kind: goal.kind, from, text, options, recommended: 0 },
      `We are starting on "${options[0].label}" unless you say otherwise.`);
  }

  poseQuestion(question, note) {
    const questions = this.continuity.questions;
    questions.open = { id: questions.nextId++, ...question, askedTick: this.tick,
      deadline: this.tick + Math.round(this.dayTicks() * 60 * QUESTION_DEADLINE_DAYS) };
    questions.lastAsked = this.tick;
    this.say(question.from, `Question for the operator: ${question.text} ${note}`);
  }

  // Once a day: by midday nothing has been asked yet. If the crew is still on a goal it could
  // be asked about, it checks in on it. If it is on routine upkeep while a goal kind is only
  // resting after it last closed, it asks whether to start that early; its own pick is to keep to
  // routine upkeep, which is what it does unanswered.
  askDaily(canOpen, quiet) {
    const questions = this.questionState();
    const day = Math.round(this.dayTicks() * 60);
    const dayStart = Math.floor(this.tick / day) * day;
    if (questions.open || questions.pending || this.tick < questions.restUntil || this.tick - dayStart < day / 2
      || questions.lastAsked !== null && questions.lastAsked >= dayStart) return;
    const active = this.continuity.active;
    if (active && QUESTION_KINDS.includes(active.kind)) {
      if (this.tick - active.startedTick >= QUESTION_SETTLE && active.why !== undefined) {
        this.poseGoalQuestion(active, QUESTION_KINDS.find(kind => kind !== active.kind && canOpen(kind)) ?? null, true);
      }
      return;
    }
    const kind = quiet && !active ? QUESTION_KINDS.find(option => !canOpen(option) && canOpen(option, true)) : null;
    if (!kind) return;
    const from = this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name;
    this.poseQuestion({ goal: null, kind, from, recommended: 0,
      text: `Things are quiet. We are resting ${QUESTION_GOAL_NAMES[kind]} until later. Keep to routine upkeep, or start ${QUESTION_GOAL_NAMES[kind]} now?`,
      options: [{ action: "routine", label: "Keep to routine upkeep" }, { action: "early", kind, label: `Start ${QUESTION_GOAL_NAMES[kind]} now` }] },
      "We keep to routine upkeep unless you say otherwise.");
  }

  // Every tick: a question runs out at its deadline, or when its goal closed first; a steer or a
  // hold runs out on its own. Nothing here runs while nothing was asked.
  advanceQuestions() {
    const questions = this.continuity.questions;
    if (!questions) return;
    if (questions.pin && questions.pin.until <= this.tick) {
      this.say("Camp", `The pinned priority (${PINS[questions.pin.id].label.toLowerCase()}) has lapsed, so the crew picks its own goals again.`);
      questions.pin = null;
    }
    if (questions.steer && questions.steer.until <= this.tick) {
      this.say("Camp", `Nothing came of ${QUESTION_GOAL_NAMES[questions.steer.kind]} in time, so the crew picks its own goals again.`);
      questions.steer = null;
    }
    const active = this.continuity.active;
    const pending = questions.pending;
    if (pending && active?.id !== pending.goal) questions.pending = null;
    else if (pending && this.tick - pending.tick >= QUESTION_SETTLE) {
      questions.pending = null;
      this.poseGoalQuestion(active, pending.other);
    }
    const open = questions.open;
    if (!open) return;
    if (open.goal === null) {
      if (this.tick < open.deadline) return;
      if (open.kind === "research") {
        this.crewResearchPick(open);
        return;
      }
      if (open.kind === "candidate") this.takeCandidate(open, open.recommended, "crew");
      else if (open.kind === "request") this.settleRequest(open, open.recommended, "crew");
      else if (open.kind === "tar") this.settleTar(open, open.recommended, "crew");
      else this.say(open.from, open.kind === "leaving" ? "No answer. I will see how things go." : "No answer, so we keep to routine upkeep.");
      this.closeQuestion(open, open.recommended, "crew");
      return;
    }
    if (active?.id === open.goal && this.tick < open.deadline) return;
    const pick = open.options[open.recommended];
    const goal = active?.id === open.goal ? active : this.continuity.history.find(entry => entry.id === open.goal);
    const timedOut = active?.id === open.goal;
    // An operator's earlier answer on this goal stands; an unanswered check-in does not replace it.
    if (goal && !goal.answer?.startsWith("Operator")) goal.answer = timedOut ? `No answer in time, so the crew went with its own pick: ${pick.label}.`
      : `The goal closed before an answer; the crew had gone with its own pick: ${pick.label}.`;
    if (timedOut) this.say(open.from, `No answer, so we are going ahead: ${pick.label.toLowerCase()}.`);
    this.closeQuestion(open, open.recommended, "crew");
  }

  // `label` names a choice that is not one of the options (a research pick made in the Research pane).
  closeQuestion(open, choice, by, label = null) {
    const questions = this.continuity.questions;
    questions.log.push({ id: open.id, goal: open.goal, kind: open.kind, askedTick: open.askedTick, answeredTick: this.tick,
      choice: label ?? open.options[choice].label, recommended: choice === open.recommended, by });
    if (questions.log.length > QUESTION_LOG) questions.log.shift();
    questions.open = null;
    questions.restUntil = this.tick + Math.round(this.dayTicks() * 60 * QUESTION_GAP_DAYS);
  }

  // Operator command, like approveDistrict: answer the open question with option `choice`.
  answerQuestion(choice) {
    const questions = this.continuity.questions;
    const open = questions?.open;
    const option = open?.options[choice];
    const goal = this.continuity.active;
    if (!option) return false;
    if (open.kind === "research") return this.answerResearch(open, choice);
    if (open.goal === null) {
      this.say("Operator", `${option.label}.`);
      if (option.action === "rest") this.giveDayOff(open.from);
      if (option.action === "pick") this.takeCandidate(open, choice, "operator");
      if (open.kind === "request") this.settleRequest(open, choice, "operator");
      if (open.kind === "tar") this.settleTar(open, choice, "operator");
      if (option.action === "early") {
        this.continuity[QUESTION_COOLDOWNS[option.kind]] = this.tick;
        questions.steer = { kind: option.kind, until: this.tick + Math.round(this.dayTicks() * 60 * QUESTION_STEER_DAYS),
          answer: "Operator asked to start this early." };
        this.continuity.dirty = "operator started a goal early";
      }
      this.closeQuestion(open, choice, "operator");
      return true;
    }
    if (goal?.id !== open.goal) return false;
    goal.answer = `Operator chose: ${option.label}.${choice === open.recommended ? " (The crew's own pick.)" : ""}`;
    this.say("Operator", `${option.label}.`);
    const days = value => Math.round(this.dayTicks() * 60 * value);
    if (option.action === "hold") {
      questions.holds[goal.kind] = this.tick + days(goal.kind === "camp" ? 1 : QUESTION_HOLD_DAYS);
      this.finishFollowOn(goal.kind === "camp" ? `Held off on the operator's answer. ${goal.site} stays marked and spare hands finish it.`
        : "Held off on the operator's answer.");
      this.continuity.dirty = "operator held off a goal";
    } else if (option.action === "first") {
      questions.steer = { kind: option.kind, until: this.tick + days(QUESTION_STEER_DAYS),
        answer: `Operator chose this over ${QUESTION_GOAL_NAMES[goal.kind]}.` };
      this.finishFollowOn(`Set aside: the operator asked for ${QUESTION_GOAL_NAMES[option.kind]} first.`);
      this.continuity.dirty = "operator steered the crew";
    }
    this.closeQuestion(open, choice, "operator");
    return true;
  }

  // The card the Goals pane shows: the open question, or the steer still waiting to be taken.
  questionCard() {
    const questions = this.continuity.questions;
    if (!questions) return null;
    const open = questions.open;
    const steer = questions.steer;
    return {
      open: open && { id: open.id, from: open.from, text: open.text, kind: open.kind, deadline: open.deadline, recommended: open.recommended,
        options: open.options.map(option => option.label) },
      steer: steer && { kind: steer.kind, goal: QUESTION_GOAL_NAMES[steer.kind], until: steer.until },
      last: questions.log.at(-1) ?? null,
    };
  }

  // Save check for continuity.questions (optional: older saves and runs that asked nothing have none).
  validQuestions(questions, state, tick) {
    const whole = value => Number.isSafeInteger(value) && value >= 0;
    const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
    const label = value => typeof value === "string" && value.length > 0 && value.length <= 80;
    const goalId = value => value === null || whole(value) && value > 0 && value < state.nextId;
    const option = value => record(value) && label(value.label) && (["go", "hold", "routine", "wait", "rest", "grant", "decline", "later", "felt", "idle"].includes(value.action) && value.kind === undefined
      || value.action === "pick" && value.kind === undefined && typeof value.name === "string"
      || value.action === "research" && value.kind === undefined && typeof value.tech === "string" && typeof value.why === "string" && value.why.length <= 400
      || ["first", "early"].includes(value.action) && QUESTION_KINDS.includes(value.kind));
    const open = questions.open;
    const pending = questions.pending;
    return record(questions) && (questions.pin === undefined || questions.pin === null || record(questions.pin)
        && Object.hasOwn(PINS, questions.pin.id) && whole(questions.pin.until)) && whole(questions.nextId) && questions.nextId > 0 && whole(questions.restUntil)
      && (questions.lastAsked === null || whole(questions.lastAsked) && questions.lastAsked <= tick)
      && record(questions.holds) && Object.entries(questions.holds).every(([kind, until]) => (QUESTION_KINDS.includes(kind) || kind === "research" || kind === "tar") && whole(until))
      && (questions.steer === null || record(questions.steer) && QUESTION_KINDS.includes(questions.steer.kind)
        && whole(questions.steer.until) && typeof questions.steer.answer === "string" && questions.steer.answer.length <= 300)
      && (pending === null || record(pending) && goalId(pending.goal) && pending.goal !== null
        && (pending.other === null || QUESTION_KINDS.includes(pending.other)) && whole(pending.tick) && pending.tick <= tick)
      && (open === null || record(open) && whole(open.id) && open.id < questions.nextId && goalId(open.goal)
        && QUESTION_ASKED.includes(open.kind) && (open.kind === "leaving") === (open.goal === null && open.options?.[0]?.action === "wait")
        && FRONTIER_NAMES.some(([name]) => name === open.from) && typeof open.text === "string" && open.text.length <= 1200
        && Array.isArray(open.options) && open.options.length >= 2 && open.options.length <= 3 && open.options.every(option)
        && whole(open.recommended) && open.recommended < open.options.length
        && whole(open.askedTick) && open.askedTick <= tick && whole(open.deadline) && open.deadline > open.askedTick)
      && Array.isArray(questions.log) && questions.log.length <= QUESTION_LOG && questions.log.every((entry, index) => record(entry)
        && whole(entry.id) && entry.id < questions.nextId && entry.id > (questions.log[index - 1]?.id ?? 0) && goalId(entry.goal)
        && QUESTION_ASKED.includes(entry.kind) && whole(entry.askedTick) && whole(entry.answeredTick)
        && entry.askedTick <= entry.answeredTick && entry.answeredTick <= tick && label(entry.choice)
        && typeof entry.recommended === "boolean" && ["operator", "crew"].includes(entry.by))
      && this.validCandidates(questions) && this.validRequestQuestion(open) && this.validResearchQuestion(open)
      && this.validTarQuestion(open);
  }
});
