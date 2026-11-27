"use strict";

// M5.8 Households ticket 11 `requests-focus`. v8 seed 197, Rich preset, New Colony flags and `households: true`.
// Focus: the operator asks a worker to keep to one kind of work from the Crew pane; they leave other station, farm and
// build work to free hands. Requests: now and then a worker asks the radio for a quarter day off, a job they like (a
// half-day focus on their most practised work) or a lamp of their own; a yes lifts their morale, a no lowers it, and
// unanswered the crew says yes. Saves keep focuses, own lamps and the open request.
const assert = require("node:assert/strict");
const { Colony, NEW_COLONY, frontierConfig, dayTicks, runUntil, runTo, roundTrip, forge } = require("./helpers");
const { refreshCrewFocus } = require("../crew-card");
const { FOCUS_FAMILIES, FOCUS_LABELS, REQUEST_LIFT, REQUEST_DECLINE, REQUEST_FOCUS_DAYS, SKILL_FAMILIES } = require("../frontier");

const config = frontierConfig({ version: 8, preset: "rich", flags: { ...NEW_COLONY, households: true } });
const colony = new Colony(config);
const day = dayTicks(colony);

// On with households and stakes; off without either, or with requests false (kept in the configuration).
assert.equal(colony.requestsOn(), true);
assert.equal(new Colony(frontierConfig({ version: 8, preset: "rich", flags: NEW_COLONY })).requestsOn(), false, "households off: no requests");
assert.equal(new Colony({ ...config, stakes: false }).requestsOn(), false, "stakes off: no requests");
const pinned = new Colony({ ...config, requests: false });
assert.equal(pinned.requestsOn(), false);
assert.equal(pinned.configuration.requests, false, "requests false is kept in the configuration");
assert.deepEqual(FOCUS_FAMILIES, ["haul", "craft", "farm", "build"]);
assert.ok(FOCUS_FAMILIES.every(family => SKILL_FAMILIES.includes(family)));

// Focus: only a crew member and a known kind of work; the card shows it; pressing it again clears it.
const name = colony.workers[0].name;
assert.equal(colony.setFocus("Nobody", "haul"), false);
assert.equal(colony.setFocus(name, "swim"), false);
assert.equal(colony.setFocus(name, null), false, "nothing to clear");
assert.equal(colony.focusOf(colony.workers[0]), null);
assert.equal(colony.setFocus(name, "craft"), true);
assert.equal(colony.focusOf(colony.workers[0]), "craft");
assert.match(colony.focusCard(colony.workers[0]).text, /^Focus: Stations \(operator's order\)\./);
assert.equal(colony.setFocus(name, null), true);
assert.equal(colony.focusOf(colony.workers[0]), null);
assert.equal(new Colony(frontierConfig({ version: 8, preset: "rich", flags: NEW_COLONY })).focusCard(colony.workers[0]), null, "no focus row with households off");

// The Crew pane row: one button per kind of work, the held one pressed, a press calls the page's hook.
const button = () => ({ setAttribute(key, value) { this[key] = value; } });
const nodes = { "crew-focus": { hidden: true }, "crew-focus-text": {}, "crew-focus-options": { dataset: {}, replaceChildren(...children) { this.children = children; } } };
const doc = { getElementById: id => nodes[id] ?? null, createElement: button };
const pressed = [];
colony.setFocus(name, "haul");
refreshCrewFocus(doc, colony, 0, true, (who, family) => pressed.push([who, family]));
assert.equal(nodes["crew-focus"].hidden, false);
assert.equal(nodes["crew-focus-text"].textContent, colony.focusCard(colony.workers[0]).text);
assert.deepEqual(nodes["crew-focus-options"].children.map(entry => entry.textContent), FOCUS_FAMILIES.map(family => FOCUS_LABELS[family]));
assert.deepEqual(nodes["crew-focus-options"].children.map(entry => entry["aria-pressed"]), ["true", "false", "false", "false"]);
nodes["crew-focus-options"].children[0].onclick();
nodes["crew-focus-options"].children[2].onclick();
assert.deepEqual(pressed, [[name, null], [name, "farm"]]);
refreshCrewFocus(doc, colony, 0, false);
assert.equal(nodes["crew-focus"].hidden, true, "no row with nobody selected");

// A hauling focus keeps that worker off station, farm and build work while others are free: compare a run without it.
// Replanting felled stands is goal work outside the focus families, so it is not counted (households ticket 12).
const stationTicks = (run, until) => {
  let ticks = 0;
  runTo(run, until, step => {
    const stage = step.workers.find(worker => worker.name === name)?.job?.stage;
    if (["build", "roof", "craft", "fabricate", "process", "plant", "water", "harvest"].includes(stage)) ticks++;
  });
  return ticks;
};
const plain = new Colony({ ...config, requests: false });
const hauler = new Colony({ ...config, requests: false });
hauler.setFocus(name, "haul");
const [plainTicks, haulTicks] = [stationTicks(plain, 4 * day), stationTicks(hauler, 4 * day)];
assert.ok(haulTicks < plainTicks * 0.7, `the hauling focus cuts ${name}'s station, farm and build ticks (${haulTicks} vs ${plainTicks})`);
assert.match(hauler.focusCard(hauler.workers[0]).text, /Last: kept to hauling and left the (craft|farm|build) work to someone free\./);

// The focus is saved, plays on to the same state, and a forged focus is refused.
const loaded = roundTrip(hauler, "a focus round-trips");
runTo(loaded, hauler.tick + day / 4);
runTo(hauler, hauler.tick + day / 4);
assert.equal(loaded.exportSave(), hauler.exportSave(), "the loaded focus plays on to the same state");
assert.throws(forge(hauler, save => { save.continuity.requests.focus[name].family = "swim"; }), /crew requests/);
assert.throws(forge(hauler, save => { save.continuity.requests.focus[name].until = 5; }), /crew requests/);
assert.throws(forge(hauler, save => { save.continuity.requests.lamps = ["Nobody"]; }), /crew requests/);

// Requests: the first comes after two days, asked on the radio with a yes and a no.
const requestOpen = run => run.continuity.questions?.open?.kind === "request" ? run.continuity.questions.open : null;
colony.setFocus(name, null);
assert.ok(runUntil(colony, run => requestOpen(run), 12 * day), "a request comes within 12 days");
const first = requestOpen(colony);
assert.ok(first.askedTick >= 2 * day, "not before day 2");
assert.deepEqual(first.options.map(option => option.action), ["grant", "decline"]);
assert.equal(colony.questionCard().open.options[1], "Not now");
assert.ok(colony.messages.some(message => message.message.startsWith(`Question for the operator: ${first.text}`)));
roundTrip(colony, "an open request round-trips");
assert.throws(forge(colony, save => { save.continuity.questions.open.want = "pony"; }), /crew questions/);
assert.throws(forge(colony, save => { save.continuity.questions.open.options.reverse(); }), /crew questions/);

// The operator says yes: their morale lifts by REQUEST_LIFT and they get what they asked for.
const recordOf = (run, who) => run.morale[run.workers.findIndex(worker => worker.name === who)];
const before = recordOf(colony, first.from).score;
assert.equal(colony.answerQuestion(0), true);
assert.equal(recordOf(colony, first.from).score, Math.min(100, before + REQUEST_LIFT));
const asker = colony.workers.find(worker => worker.name === first.from);
if (first.want === "dayoff") assert.ok(recordOf(colony, first.from).breakUntil > colony.tick, "a day off is a break by the fire");
if (first.want === "job") {
  assert.equal(colony.focusOf(asker), first.family);
  assert.equal(colony.continuity.requests.focus[first.from].until, colony.tick + Math.round(REQUEST_FOCUS_DAYS * day));
  assert.match(colony.focusCard(asker).text, /their request, for half a day/);
}
if (first.want === "lamp") assert.ok(colony.continuity.requests.lamps.includes(first.from));
const granted = roundTrip(colony, "a granted request round-trips");
runTo(granted, colony.tick + day / 4);
runTo(colony, colony.tick + day / 4);
assert.equal(granted.exportSave(), colony.exportSave(), "the loaded grant plays on to the same state");

// The next request is left unanswered: the crew gives its own answer at the deadline.
assert.ok(runUntil(colony, run => requestOpen(run), colony.tick + 6 * day), "a second request comes");
const second = requestOpen(colony);
runTo(colony, second.deadline + 60);
const crewAnswer = colony.continuity.questions.log.find(entry => entry.id === second.id);
assert.equal(crewAnswer.by, "crew");
assert.equal(crewAnswer.choice, second.options[second.recommended].label);

// A third: the operator says no, and their morale drops by REQUEST_DECLINE.
assert.ok(runUntil(colony, run => requestOpen(run), colony.tick + 6 * day), "a third request comes");
const third = requestOpen(colony);
const low = recordOf(colony, third.from).score;
assert.equal(colony.answerQuestion(1), true);
assert.equal(recordOf(colony, third.from).score, Math.max(0, low - REQUEST_DECLINE));
assert.ok(colony.messages.some(message => message.message === "All right. Maybe another time."));

// A lamp of their own: one more lamp in the camp's count, lit only once more lamps burn than the shared ones; a leaver
// takes it with them.
const lampFor = colony.workers.at(-1).name;
const cap = colony.lampCap();
colony.settleRequest({ from: lampFor, want: "lamp", options: [{ action: "grant" }, { action: "decline" }] }, 0, "operator");
assert.equal(colony.lampCap(), cap + 1);
colony.comforts.lit = cap;
assert.equal(colony.ownLampLit(colony.workers.at(-1)), false, "not lit while only the shared lamps burn");
colony.comforts.lit = cap + 1;
assert.equal(colony.ownLampLit(colony.workers.at(-1)), true);
assert.ok(colony.moraleComforts(colony.workers.at(-1)).text.includes("a lamp lit"));
colony.dropRequests(colony.workers.at(-1));
assert.equal(colony.lampCap(), cap);

// An operator focus given while a job request waits is kept when the request is granted.
colony.setFocus(lampFor, "haul");
colony.settleRequest({ from: lampFor, want: "job", family: "craft", options: [{ action: "grant" }, { action: "decline" }] }, 0, "crew");
assert.deepEqual(colony.continuity.requests.focus[lampFor], { family: "haul", until: null, by: "operator" });

const asks = colony.continuity.questions.log.filter(entry => entry.kind === "request");
console.log(`households-requests: hauling focus ${haulTicks} vs ${plainTicks} station ticks in 4 days; `
  + `requests ${asks.map(entry => `${entry.choice} (${entry.by})`).join(", ")} by day ${(colony.tick / day).toFixed(2)}`);
console.log("households-requests passed");
