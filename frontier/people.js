"use strict";

// M5.8 Households ticket 8 `traits` (opt-in with `households: true`). Every person has one trait, fixed by their
// name (`FRONTIER_TRAIT_ORDER[index in FRONTIER_NAMES % 4]`, so the four founders have one each, and a grown child
// has their own), and each trait changes one named choice:
// - Homebody: leaves a work trip to a node more than HOMEBODY_REACH tiles from camp to someone else when
//   another worker is free (food runs and the first stockpile's supplies always go).
// - Hardy: shrugs off a cold night: no morale pull from the huts going cold.
// - Tinkerer: prefers station work, so leaves clearing land and planting trees to a free worker.
// - Early riser: on the Lift spirits goal, takes a break only below EARLY_RISER_BREAK morale, not below 60.
// `traits: false` in the configuration keeps households play without traits (the suites from tickets 2 to 7 pin it,
// so their measured days stand). The trait is not saved: a load gives the same name the same trait. The last time a trait changed a choice
// (`traitNotes`, display only, not saved) is the observer's "why" on the Crew pane card (crew-card.js).
// Candidates and requests (tickets 10 and 11) go in this file too.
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
  earlyRiser: { label: "Early riser", line: `Takes fewer breaks: on Lift spirits they rest only when morale is under ${EARLY_RISER_BREAK}.` },
});
const FRONTIER_TRAIT_ORDER = Object.freeze(["homebody", "hardy", "tinkerer", "earlyRiser"]);
const SKILL_FAMILIES = Object.freeze(["gather", "haul", "build", "craft", "farm"]);
const SKILL_LABELS = Object.freeze({ gather: "Gather", haul: "Haul", build: "Build", craft: "Craft", farm: "Farm" });
const SKILL_BONUS = 0.25;
// Days of practice for the full bonus, set from how much of each a worker does: about a month of a usual mix fills
// hauling, and a worker who takes most of the station, farm or build work fills that sooner.
const SKILL_FULL_DAYS = Object.freeze({ gather: 1, haul: 10, build: 0.25, craft: 2, farm: 0.25 });
const SKILL_HANDOFF = 0.05;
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
    if (distance <= HOMEBODY_REACH || !this.workers.some(other => other !== worker && !other.job && !this.hasTrait(other, "homebody"))) return false;
    this.traitChoice(worker, `they left a trip for ${node.item.toLowerCase()} ${distance} tiles from camp to someone else.`);
    return true;
  }

  // Tinkerer: clearing land and planting trees are left to the others while one of them is free to do it.
  tinkererSkipsField(worker) {
    if (!this.hasTrait(worker, "tinkerer") || !this.workers.some(other => other !== worker && !other.job && !this.hasTrait(other, "tinkerer"))) return false;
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

  // True when a free worker later in this tick's order is SKILL_HANDOFF more skilled at `family`: they take it.
  skillDefers(worker, family) {
    if (!this.skillsOn() || this.tick % 2) return false;
    const own = this.skillBonus(worker, family);
    const later = this.workers.slice(this.workers.indexOf(worker) + 1);
    const other = later.find(next => !next.job && next.energy >= 48 && this.skillBonus(next, family) >= own + SKILL_HANDOFF);
    if (!other) return false;
    this.skillHandoffs ??= {};
    this.skillHandoffs[other.name] = { tick: this.tick, family, from: worker.name };
    return true;
  }

  // `choose()` unless the work is left to a more skilled free worker; a hand-off that worker takes is the observer's why.
  skilledChoice(worker, family, choose) {
    if (this.skillDefers(worker, family)) return false;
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
});
