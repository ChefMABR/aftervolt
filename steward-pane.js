"use strict";

// Steward ticket 1 `next-goal` (docs/context/steward.md), display only. The plaque (#hud-goal) shows the player's goal
// from colony.stewardGoal(): the chapter and step, the goal in a few words, and how far it has got (a head count, or
// three pips for a site: marked, building, done). When the goal moves on in play the plaque stamps and `onStamp`
// runs (world.js chimes); a new or loaded colony only records where it stands. The Goals panel opens on Chapters
// (#steward-chapters). world.js calls refreshSteward(document, colony, { onStamp }) from refreshHud().
const stewardPane = { colony: null, goal: null };

function stewardWhere(goal) {
  if (!goal) return "goals";
  if (goal.id === "order" || goal.id === "shelter" && goal.stage === 0) return "build";
  if (goal.of) return "crew";
  if (goal.tile) return "site";
  return "goals";
}

function refreshStewardPlaque(document, colony, onStamp) {
  const plaque = document.getElementById("hud-goal");
  if (!plaque) return;
  const goal = colony.stewardGoal?.() ?? null;
  const key = goal?.id ?? "done";
  if (stewardPane.colony !== colony) Object.assign(stewardPane, { colony, goal: key });
  else if (stewardPane.goal !== key) {
    stewardPane.goal = key;
    plaque.classList.remove("stamped");
    void plaque.offsetWidth; // restart the stamp animation
    plaque.classList.add("stamped");
    onStamp?.(goal);
  }
  document.getElementById("hud-goal-chapter").textContent = goal ? `${goal.chapter} ${goal.step}/${goal.steps}` : "Every chapter";
  document.getElementById("hud-goal-value").textContent = goal ? goal.label : "Grow the colony";
  const progress = document.getElementById("hud-goal-progress");
  if (goal?.of) progress.textContent = `${goal.count}/${goal.of}`;
  else progress.replaceChildren(...(goal && goal.stage !== null
    ? [1, 2, 3].map(pip => Object.assign(document.createElement("i"), { className: pip <= goal.stage ? "on" : "" })) : []));
  plaque.dataset.where = stewardWhere(goal);
  plaque.title = goal ? `${goal.chapter}: ${goal.label}` : "Every chapter done";
}

function refreshStewardChapters(document, colony) {
  const list = document.getElementById("steward-chapters-rows");
  if (!list) return;
  const chapters = colony.stewardChapters?.() ?? [];
  const now = colony.stewardGoal?.()?.id ?? null;
  list.replaceChildren(...chapters.map(chapter => {
    const item = document.createElement("li");
    item.dataset.done = String(chapter.done);
    const title = document.createElement("b");
    title.textContent = chapter.label;
    const goals = document.createElement("ol");
    goals.append(...chapter.goals.map(goal => {
      const row = document.createElement("li");
      row.textContent = goal.label;
      row.dataset.state = goal.reached ? "done" : goal.id === now ? "now" : "ahead";
      return row;
    }));
    item.append(title, goals);
    return item;
  }));
}

// The plaque's tap, from world.js: Build, Crew or Goals, or Locate the goal's site (and open it when it has a Sites view).
function stewardGo(document, colony, { moveCamera, iso, inspectFrontierSite, showInspector }) {
  const where = document.getElementById("hud-goal")?.dataset.where;
  const goal = colony.stewardGoal?.();
  if (where === "site" && goal?.tile) {
    moveCamera(...iso(goal.tile[0] + 0.5, goal.tile[1] + 0.5));
    if (goal.site) inspectFrontierSite(goal.site);
  } else showInspector(where && where !== "site" ? where : "goals");
}

function refreshSteward(document, colony, { onStamp } = {}) {
  refreshStewardPlaque(document, colony, onStamp);
  refreshStewardChapters(document, colony);
}

if (typeof module !== "undefined") module.exports = { refreshSteward, stewardGo, stewardWhere, stewardPane };
