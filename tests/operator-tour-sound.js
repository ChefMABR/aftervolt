"use strict";

// Operator voice 4: the first-run tour and the Web Audio sound. Both are display only, so this
// checks them against fakes: a fake audio context that records what it is asked to play, and a
// tiny fake page.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SOUND_KEY, soundMix, createSound, startSound } = require("../sound");
const { TOUR_KEY, TOUR_STEPS, tourPlan, placeTour, startTour } = require("../tour");

const store = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = String(value); } };
};

// ---- sound mix ----
assert.deepEqual(soundMix({ paused: true, machines: 3, night: true }), { wind: 0, crickets: 0, hum: 0, birds: false });
const day = soundMix({ machines: 0 });
assert.equal(day.crickets, 0);
assert.equal(day.birds, true);
const night = soundMix({ night: true });
assert(night.crickets > 0 && night.birds === false && night.wind < day.wind, "night: crickets, no birds, quieter wind");
assert(soundMix({ machines: 2, powered: true }).hum > soundMix({ machines: 1, powered: true }).hum, "hum grows with running machines");
assert(soundMix({ machines: 9, powered: true }).hum <= 0.12, "hum is capped");

// ---- sound engine against a fake Web Audio ----
function fakeAudio() {
  const log = { oscillators: 0, sources: 0, constructed: 0, resumed: 0, gains: [] };
  class Param {
    constructor() { this.value = 0; this.targets = []; }
    setValueAtTime(value) { this.value = value; }
    exponentialRampToValueAtTime() {}
    setTargetAtTime(value) { this.value = value; this.targets.push(value); }
  }
  const node = extra => ({ connect(next) { return next; }, ...extra });
  class AudioContext {
    constructor() { log.constructed++; this.currentTime = 0; this.sampleRate = 100; this.state = "suspended"; this.destination = node(); }
    resume() { log.resumed++; this.state = "running"; }
    createGain() { const gain = node({ gain: new Param() }); log.gains.push(gain); return gain; }
    createOscillator() { log.oscillators++; return node({ frequency: new Param(), start() {}, stop() {} }); }
    createBiquadFilter() { return node({ frequency: new Param(), Q: new Param() }); }
    createBuffer() { return { getChannelData: () => new Float32Array(200) }; }
    createBufferSource() { log.sources++; return node({ start() {}, loop: false }); }
  }
  return { AudioContext, log };
}

{
  const { AudioContext, log } = fakeAudio();
  const timers = [];
  let clock = 1000;
  const sound = createSound({
    storage: store(), AudioContextClass: AudioContext, now: () => clock,
    setTimer: (callback, ms) => timers.push({ callback, ms }), random: () => 0.5,
  });
  assert.equal(sound.muted, false);
  sound.click();
  sound.blip();
  assert.equal(log.constructed, 0, "nothing plays or is built before a click unlocks audio");
  assert.equal(sound.unlock(), true);
  assert.equal(log.constructed, 1);
  assert.equal(log.resumed, 1, "a suspended context is resumed");
  sound.unlock();
  assert.equal(log.constructed, 1, "unlock twice builds one context");
  assert.equal(log.sources, 3, "wind, machine hum and cricket noise loops");
  const before = log.oscillators;
  sound.click();
  assert.equal(log.oscillators, before + 1, "a click is one short tone");
  sound.blip();
  assert.equal(log.oscillators, before + 3, "a radio blip is two tones");
  sound.blip();
  assert.equal(log.oscillators, before + 3, "blips closer than the gap are dropped");
  clock += 700;
  sound.blip();
  assert.equal(log.oscillators, before + 5);

  sound.update({ night: false, machines: 2, powered: true });
  assert(timers.length === 1 && timers[0].ms >= 4000, "daytime schedules a bird chirp every few seconds");
  const birdsBefore = log.oscillators;
  timers[0].callback();
  assert(log.oscillators > birdsBefore, "the bird timer chirps");
  assert.equal(timers.length, 2, "and schedules the next one");
  sound.update({ night: true, machines: 0 });

  sound.setMuted(true);
  assert.equal(sound.muted, true);
  const muted = log.oscillators;
  sound.click();
  sound.blip();
  sound.chirp();
  assert.equal(log.oscillators, muted, "muted: no tones");
}

{
  // The mute choice is saved and read back; a blocked store does not break the engine.
  const saved = store();
  const first = createSound({ storage: saved });
  first.setMuted(true);
  assert.equal(saved.data[SOUND_KEY], "off");
  assert.equal(createSound({ storage: saved }).muted, true, "a muted player stays muted next visit");
  first.setMuted(false);
  assert.equal(saved.data[SOUND_KEY], "on");
  assert.equal(createSound({ storage: saved }).muted, false);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  const quiet = createSound({ storage: broken });
  quiet.setMuted(true);
  assert.equal(quiet.muted, true);
  assert.equal(createSound({ storage: null }).unlock(), false, "no Web Audio: unlock reports false and nothing throws");
  const refused = createSound({ AudioContextClass: class { constructor() { throw new Error("no device"); } } });
  assert.equal(refused.unlock(), false);
  refused.click();
}

// ---- a tiny fake page ----
function fakeElement(id, box = { left: 40, top: 40, right: 140, bottom: 70, width: 100, height: 30 }) {
  const listeners = {};
  const classes = new Set();
  return {
    id, hidden: false, children: [], style: {}, attributes: {}, textContent: "", disabled: false, focused: 0,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
    append(...items) { this.children.push(...items); },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    addEventListener(type, handler) { (listeners[type] ??= []).push(handler); },
    fire(type, event = {}) { for (const handler of listeners[type] ?? []) handler({ target: this, ...event }); },
    focus() { this.focused++; },
    getBoundingClientRect() { return this.className?.includes("tour") ? { width: 300, height: 150, ...box } : box; },
    closest() { return this; },
  };
}
function fakePage(present) {
  const elements = new Map(present.map(id => [id, fakeElement(id)]));
  const body = fakeElement("body");
  const handlers = {};
  const page = {
    body, elements, activeElement: null,
    createElement: () => fakeElement("new"),
    getElementById: id => elements.get(id) ?? null,
    querySelector: selector => elements.get(selector.replace(/^#/, "")) ?? null,
    addEventListener(type, handler) { (handlers[type] ??= []).push(handler); },
    fire(type, event) { for (const handler of handlers[type] ?? []) handler(event); },
  };
  return page;
}

// ---- startSound wiring ----
{
  const { AudioContext, log } = fakeAudio();
  const page = fakePage(["sound-toggle"]);
  const saved = store();
  const sound = startSound({ document: page, storage: saved, AudioContextClass: AudioContext, setTimer: () => 0 });
  const button = page.elements.get("sound-toggle");
  assert.equal(button.textContent, "Sound on");
  assert.equal(button.attributes["aria-pressed"], "true");
  page.fire("click", { target: fakeElement("a-button") });
  assert.equal(log.constructed, 0, "a click before unlock plays nothing");
  page.fire("pointerdown", {});
  assert.equal(log.constructed, 1, "the first pointer press unlocks audio");
  const tones = log.oscillators;
  page.fire("click", { target: fakeElement("a-button") });
  assert.equal(log.oscillators, tones + 1, "UI clicks tick");
  page.fire("click", { target: button });
  button.fire("click");
  assert.equal(sound.muted, true);
  assert.equal(button.textContent, "Sound off");
  assert.equal(button.attributes["aria-pressed"], "false");
  assert.equal(saved.data[SOUND_KEY], "off");
  const none = startSound({ document: fakePage(["sound-toggle"]), storage: store(), AudioContextClass: null });
  assert.equal(none.supported, false);
}

// ---- the tour plan ----
const fullPage = ["map", "crew-bar", "dock-goals", "dock-build", "speed", "pause", "dock-research"];
const find = page => selector => page.querySelector(selector);
{
  const page = fakePage(fullPage);
  const plan = tourPlan(find(page));
  assert.deepEqual(plan.map(step => step.title), TOUR_STEPS.map(step => step.title), "every step shows when its parts are on the page");
  assert.equal(plan[4].target.id, "speed", "the Time step points at the speed control");
  assert.deepEqual(plan[4].watched.map(element => element.id), ["speed", "pause"], "and either control counts");
  assert(TOUR_STEPS.every(step => step.text.length <= 90), "every card is one short line");

  page.elements.get("dock-research").hidden = true;
  assert.deepEqual(tourPlan(find(page)).map(step => step.title), ["Look around", "Your crew", "Goals", "Build", "Time"],
    "before research is known its step is skipped");
  page.elements.get("speed").hidden = true;
  assert.equal(tourPlan(find(page))[4].target.id, "pause", "a hidden speed control falls back to Pause");
  assert.deepEqual(tourPlan(find(fakePage([]))), [], "an empty page has no tour");
}

// ---- placement ----
{
  const view = { width: 1000, height: 700 };
  const card = { width: 300, height: 150 };
  assert.deepEqual(placeTour({ left: 100, top: 100, bottom: 130 }, card, view), { left: 100, top: 140 }, "below the target");
  assert.equal(placeTour({ left: 100, top: 600, bottom: 630 }, card, view).top, 600 - 10 - 150, "above when there is no room below");
  assert.equal(placeTour({ left: 900, top: 100, bottom: 130 }, card, view).left, 1000 - 300 - 12, "kept inside the right edge");
  assert.equal(placeTour({ left: -50, top: 100, bottom: 130 }, card, view).left, 12, "kept inside the left edge");
  assert.deepEqual(placeTour({ left: 0, top: 0, bottom: 700 }, card, view, 10, 12, true), { left: 350, top: 700 - 150 - 120 }, "the map step sits low in the middle");
}

// ---- the tour run ----
function runTour(storage, ids = fullPage) {
  const page = fakePage(ids);
  const timers = [];
  const tour = startTour({ document: page, storage, setTimer: (callback, ms) => timers.push({ callback, ms }) });
  const card = () => page.body.children.find(child => child.id === "tour");
  return { page, tour, timers, card };
}
{
  const saved = store();
  const { page, tour, timers, card } = runTour(saved);
  assert.equal(card(), undefined, "nothing shows before the first paint delay");
  assert.equal(timers.length, 1);
  timers.shift().callback();
  assert(tour.active, "a new player sees the tour");
  const [count, title, text, actions] = card().children;
  const [skip, next] = actions.children;
  assert.equal(count.textContent, `1 of ${TOUR_STEPS.length}`);
  assert.equal(title.textContent, "Look around");
  assert.equal(next.textContent, "Next");
  assert(page.elements.get("map").classList.contains("tour-focus"), "the target is marked");
  assert(next.focused > 0, "focus goes to Next");
  assert.match(card().style.top, /px$/);

  // Doing the step moves the card on, after a beat; other clicks do not.
  page.fire("click", { type: "click", target: page.elements.get("dock-goals") });
  assert.equal(timers.length, 0, "a click elsewhere does not count");
  page.fire("wheel", { type: "wheel", target: page.elements.get("map") });
  assert.equal(timers.length, 1);
  page.fire("pointerup", { type: "pointerup", target: page.elements.get("map") });
  assert.equal(timers.length, 1, "a second touch does not skip a step");
  assert.equal(title.textContent, "Look around", "the player sees their move land first");
  timers.shift().callback();
  assert.equal(title.textContent, "Your crew");
  assert(!page.elements.get("map").classList.contains("tour-focus"), "the old mark is cleared");
  page.fire("click", { type: "click", target: page.elements.get("crew-bar") });
  timers.shift().callback();
  assert.equal(title.textContent, "Goals");
  next.fire("click");
  assert.equal(title.textContent, "Build", "Next moves on without doing it");
  next.fire("click");
  page.fire("change", { type: "change", target: page.elements.get("speed") });
  timers.shift().callback();
  assert.equal(title.textContent, "Research");
  // Doing a step and then pressing Next before the beat is up moves on once, not twice.
  tour.replay();
  page.fire("wheel", { type: "wheel", target: page.elements.get("map") });
  next.fire("click");
  timers.shift().callback();
  assert.equal(title.textContent, "Your crew", "the late timer does not skip a second card");
  for (let i = 0; i < 4; i++) next.fire("click");
  assert.equal(title.textContent, "Research");
  assert.equal(next.textContent, "Done", "the last card says Done");
  page.fire("click", { type: "click", target: page.elements.get("dock-research") });
  timers.shift().callback();
  assert.equal(tour.active, false, "doing the last step ends the tour");
  assert.equal(saved.data[TOUR_KEY], "done");
  assert(!page.elements.get("dock-research").classList.contains("tour-focus"), "the mark is cleared");
  assert.equal(skip.textContent, "Skip");

  // Seen once: the next visit does not show it, but the menu can replay it.
  const again = runTour(saved);
  again.timers.shift().callback();
  assert.equal(again.tour.active, false, "shown once");
  assert.equal(again.tour.replay(), true, "replay works from the menu");
  assert.equal(again.tour.active, true);
  again.card().fire("keydown", { key: "Escape" });
  assert.equal(again.tour.active, false, "Escape skips");
  again.page.fire("wheel", { type: "wheel", target: again.page.elements.get("map") });
  assert.equal(again.timers.length, 0, "a closed tour ignores the page");
}
{
  const saved = store();
  const { tour, timers, card } = runTour(saved);
  timers[0].callback();
  card().children[3].children[0].fire("click");
  assert.equal(tour.active, false, "Skip closes it");
  assert.equal(saved.data[TOUR_KEY], "done", "and it does not come back");
  const blocked = runTour({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
  blocked.timers[0].callback();
  assert.equal(blocked.tour.active, true, "with storage blocked the tour still works");
  blocked.card().children[3].children[0].fire("click");
  assert.equal(blocked.tour.active, false);
}

// ---- the page wires it up ----
{
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  for (const id of ["sound-toggle", "replay-tour"]) assert(html.includes(`id="${id}"`), `index.html has #${id}`);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
  assert(scripts.indexOf("sound.js") > -1 && scripts.indexOf("tour.js") > -1);
  assert(scripts.indexOf("sound.js") < scripts.indexOf("world.js") && scripts.indexOf("tour.js") < scripts.indexOf("world.js"), "sound and tour load before world.js");
  const world = fs.readFileSync(path.join(__dirname, "..", "world.js"), "utf8");
  assert.match(world, /startSound/);
  assert.match(world, /startTour/);
  // No audio files: everything is synthesised.
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "sound.js"), "utf8"), /\.(mp3|ogg|wav)|new Audio\(/);
}

console.log("Operator voice 4 passed: sound mix, mute saved, first-play steps, done-to-advance, placement, skip, once, replay.");
