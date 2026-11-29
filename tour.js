"use strict";

// First play: a short hands-on walk through the Ledger. Each card points at one thing and moves on
// by itself once the player does it (taps a face, drags the map, opens a tab, changes the speed),
// so nobody has to read much. It is skippable, shows once (kept in this browser under TOUR_KEY) and
// can be replayed from the Colony session menu. Display only: it never touches the colony or a save.
const TOUR_KEY = "aftervolt:first-play";

// Each step points at the first of its targets that is on the page and visible; a step whose targets
// are all missing is skipped. `on` lists the events that count as doing it, inside the target or `watch`.
const TOUR_STEPS = [
  {
    targets: ["#map"],
    on: ["wheel", "pointerup"],
    wide: true,
    title: "Look around",
    text: "Drag the map to move. Scroll or pinch to zoom.",
  },
  {
    targets: ["#crew-bar"],
    on: ["click"],
    title: "Your crew",
    text: "They build the colony on their own. Tap a face to follow one.",
  },
  {
    targets: ["#dock-goals"],
    on: ["click"],
    title: "Goals",
    text: "Open Goals to see what the crew is working on, and why.",
  },
  {
    targets: ["#dock-build"],
    on: ["click"],
    title: "Build",
    text: "Open Build, pick a card and tap the map to place it. The crew builds your orders.",
  },
  {
    targets: ["#speed", "#pause"],
    watch: ["#speed", "#pause"],
    on: ["change", "click"],
    title: "Time",
    text: "Pause, or speed the days up.",
  },
  {
    targets: ["#dock-research"],
    on: ["click"],
    title: "Research",
    text: "Open the notebook: pick what the crew learns next.",
  },
];

const onScreen = element => {
  if (!element || element.hidden) return false;
  const box = element.getBoundingClientRect?.();
  return Boolean(box) && box.width > 0 && box.height > 0;
};

// Which steps can show on this page, each with the element it points at and the ones it watches.
function tourPlan(find) {
  const plan = [];
  for (const step of TOUR_STEPS) {
    const target = step.targets.map(find).find(onScreen);
    if (!target) continue;
    const watched = step.watch ? step.watch.map(find).filter(Boolean) : [target];
    plan.push({ ...step, target, watched });
  }
  return plan;
}

// Where the card goes: below its target when it fits, otherwise above, kept inside the window.
// A wide target (the map) gets the card low in the middle, clear of the menu bar.
function placeTour(box, card, view, gap = 10, margin = 12, wide = false) {
  if (wide) return { left: Math.max(margin, (view.width - card.width) / 2), top: Math.max(margin, view.height - card.height - 120) };
  let top = box.bottom + gap;
  if (top + card.height > view.height - margin) top = Math.max(margin, box.top - gap - card.height);
  const left = Math.min(Math.max(margin, box.left), Math.max(margin, view.width - card.width - margin));
  return { left, top };
}

function startTour({ document, storage, view = () => ({ width: 1280, height: 800 }), setTimer = callback => callback() }) {
  let plan = [];
  let index = 0;
  let card = null;
  let marked = null;
  let returnFocus = null;
  let waiting = false;

  const remember = () => {
    try { storage?.setItem(TOUR_KEY, "done"); } catch { /* not remembered: the tour may show again */ }
  };
  const seen = () => {
    try { return storage?.getItem(TOUR_KEY) === "done"; } catch { return false; }
  };
  const active = () => Boolean(card) && !card.root.hidden;
  const inside = (element, node) => {
    for (let at = node; at; at = at.parentNode) if (at === element) return true;
    return false;
  };

  function build() {
    const root = document.createElement("div");
    root.id = "tour";
    root.className = "tour";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "First play");
    const count = document.createElement("small");
    count.className = "tour-count";
    const title = document.createElement("h3");
    const text = document.createElement("p");
    const actions = document.createElement("div");
    actions.className = "tour-actions";
    const skip = document.createElement("button");
    skip.type = "button";
    skip.textContent = "Skip";
    const next = document.createElement("button");
    next.type = "button";
    actions.append(skip, next);
    root.append(count, title, text, actions);
    skip.addEventListener("click", finish);
    next.addEventListener("click", advance);
    root.addEventListener("keydown", event => { if (event.key === "Escape") finish(); });
    document.body.append(root);
    return { root, count, title, text, next };
  }

  function clearMark() {
    marked?.classList?.remove("tour-focus");
    marked = null;
  }

  function advance() {
    waiting = false;
    if (!active()) return;
    if (index >= plan.length - 1) finish();
    else show(index + 1);
  }

  // Doing the step moves on, a moment later so the player sees what their tap did first.
  function done(event) {
    if (!active() || waiting) return;
    const step = plan[index];
    if (!step.on.includes(event.type) || !step.watched.some(element => inside(element, event.target))) return;
    waiting = true;
    // Next, Skip or a replay in the meantime wins: the late timer only moves on from the step it was set for.
    const at = index;
    setTimer(() => { if (waiting && index === at) advance(); }, 600);
  }

  function show(at) {
    index = Math.min(Math.max(0, at), plan.length - 1);
    const step = plan[index];
    clearMark();
    marked = step.target;
    marked.classList.add("tour-focus");
    card.count.textContent = `${index + 1} of ${plan.length}`;
    card.count.style.setProperty?.("--tour-done", String((index + 1) / plan.length));
    card.title.textContent = step.title;
    card.text.textContent = step.text;
    card.next.textContent = index === plan.length - 1 ? "Done" : "Next";
    card.root.hidden = false;
    const box = step.target.getBoundingClientRect();
    const own = card.root.getBoundingClientRect();
    const place = placeTour(box, { width: own.width || 300, height: own.height || 150 }, view(), 10, 12, step.wide);
    card.root.style.left = `${place.left}px`;
    card.root.style.top = `${place.top}px`;
  }

  function finish() {
    remember();
    clearMark();
    waiting = false;
    if (card) card.root.hidden = true;
    returnFocus?.focus?.();
    returnFocus = null;
  }

  // force = replay from the menu; otherwise the tour only starts for a player who has not seen it.
  function open(force = false) {
    if (!force && seen()) return false;
    plan = tourPlan(selector => document.querySelector(selector));
    if (!plan.length) return false;
    returnFocus = document.activeElement ?? null;
    card ??= build();
    show(0);
    card.next.focus();
    return true;
  }

  for (const type of new Set(TOUR_STEPS.flatMap(step => step.on))) document.addEventListener?.(type, done, true);

  const api = {
    replay: () => open(true),
    get active() { return active(); },
    seen,
  };
  // Give the first paint a moment before the first card appears.
  setTimer(() => open(false), 800);
  return api;
}

if (typeof module !== "undefined") module.exports = { TOUR_KEY, TOUR_STEPS, tourPlan, placeTour, startTour };
