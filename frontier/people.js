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
// Skills, candidates and requests (tickets 9 to 11) go in this file too.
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
});
