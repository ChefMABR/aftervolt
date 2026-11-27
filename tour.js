"use strict";

// First-run tour: a few small cards that point at the parts of the page an observer needs. It is
// skippable, shows once (the choice is kept in this browser under TOUR_KEY) and can be replayed
// from the Colony session menu. Display only: it never touches the colony or a save.
const TOUR_KEY = "aftervolt:tour";

// Each step points at the first of its targets that is on the page and visible. A step whose
// targets are all missing is skipped, so the tour never points at nothing.
const TOUR_STEPS = [
  {
    targets: ["#dock-goals"],
    title: "Goals",
    text: "Open Goals to see what the colony is working on and why. Its reason and the resources behind it are written out there.",
  },
  {
    targets: ["#frontier-question", "#dock-goals"],
    title: "Crew questions",
    text: "At big moments the crew asks you a question at the top of Goals. Answer it, or leave it: the crew carries on by itself when the time runs out.",
  },
  {
    targets: ["#frontier-pin", "#dock-goals"],
    title: "Pin a priority",
    text: "Goals also lets you pin a priority such as food, power or timber. The crew puts it first for two days, but never ahead of a shortage.",
  },
  {
    targets: ["#map-view"],
    title: "View panel",
    text: "These switches show or hide names, power, machine states, routes and the grid. Each has a key, shown beside it.",
  },
  {
    // The Build menu under the map shows once the crew knows a building you can order; until
    // then the step points at the Build tab, where the queue lives.
    targets: ["#build-menu", "#dock-build"],
    title: "Build menu",
    text: "Pick a building under the map and place its ghost: green fits, red says why not. The crew builds your orders when it can. The Build tab lists them in line; move, cancel or veto there.",
  },
  {
    targets: ["#map-tip", "#map"],
    needs: "#map-tip",
    title: "Hover cards",
    text: "Point at a building or a power pole on the map for a small card on what it is and what it is doing. Click it to inspect it.",
  },
  {
    targets: ["#session-menu"],
    title: "Replay and sound",
    text: "Replay this tour from Colony session, and turn the game sound on or off with the Sound button.",
  },
];

const onScreen = element => {
  if (!element || element.hidden) return false;
  const box = element.getBoundingClientRect?.();
  return Boolean(box) && box.width > 0 && box.height > 0;
};

// Which steps can show on this page, each with the element it points at.
function tourPlan(find) {
  const plan = [];
  for (const step of TOUR_STEPS) {
    if (step.needs && !find(step.needs)) continue;
    const target = step.targets.map(find).find(onScreen);
    if (target) plan.push({ ...step, target });
  }
  return plan;
}

// Where the card goes: below its target when it fits, otherwise above, kept inside the window.
function placeTour(box, card, view, gap = 10, margin = 12) {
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

  const remember = () => {
    try { storage?.setItem(TOUR_KEY, "done"); } catch { /* not remembered: the tour may show again */ }
  };
  const seen = () => {
    try { return storage?.getItem(TOUR_KEY) === "done"; } catch { return false; }
  };

  function build() {
    const root = document.createElement("div");
    root.id = "tour";
    root.className = "tour";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Quick tour");
    const count = document.createElement("small");
    count.className = "tour-count";
    const title = document.createElement("h3");
    const text = document.createElement("p");
    const actions = document.createElement("div");
    actions.className = "tour-actions";
    const skip = document.createElement("button");
    skip.type = "button";
    skip.textContent = "Skip tour";
    const back = document.createElement("button");
    back.type = "button";
    back.textContent = "Back";
    const next = document.createElement("button");
    next.type = "button";
    actions.append(skip, back, next);
    root.append(count, title, text, actions);
    skip.addEventListener("click", finish);
    back.addEventListener("click", () => show(index - 1));
    next.addEventListener("click", () => (index === plan.length - 1 ? finish() : show(index + 1)));
    root.addEventListener("keydown", event => { if (event.key === "Escape") finish(); });
    document.body.append(root);
    return { root, count, title, text, back, next };
  }

  function clearMark() {
    marked?.classList?.remove("tour-focus");
    marked = null;
  }

  function show(at) {
    index = Math.min(Math.max(0, at), plan.length - 1);
    const step = plan[index];
    clearMark();
    marked = step.target;
    marked.classList.add("tour-focus");
    card.count.textContent = `${index + 1} of ${plan.length}`;
    card.title.textContent = step.title;
    card.text.textContent = step.text;
    card.back.hidden = index === 0;
    card.next.textContent = index === plan.length - 1 ? "Done" : "Next";
    card.root.hidden = false;
    const box = step.target.getBoundingClientRect();
    const own = card.root.getBoundingClientRect();
    const place = placeTour(box, { width: own.width || 300, height: own.height || 150 }, view());
    card.root.style.left = `${place.left}px`;
    card.root.style.top = `${place.top}px`;
    card.next.focus();
  }

  function finish() {
    remember();
    clearMark();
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
    return true;
  }

  const api = {
    replay: () => open(true),
    get active() { return Boolean(card) && !card.root.hidden; },
    seen,
  };
  // Give the first paint a moment before the first card appears.
  setTimer(() => open(false), 800);
  return api;
}

if (typeof module !== "undefined") module.exports = { TOUR_KEY, TOUR_STEPS, tourPlan, placeTour, startTour };
