"use strict";

// M6.5 Relay ticket 9: scenarios on screen (display only; the rules are in frontier/scenarios.js).
// - The New Colony dialog's Scenario list (`wireScenarioPicker`): Free play, then SCENARIOS. Picking one with a map
//   preset shows that world in the setup controls and locks them; world.js passes the pick through scenarioConfiguration.
// - The result screen (`refreshScenarioResult`, from refreshColonyGoals like the relay's finish screen): passed or out
//   of time, the day, the target and the colony charts (charts-pane.js). Keep playing (or Escape) closes it for good
//   (`closeScenario`, a co-op command).

// An open finish or result screen holds the map still, but only playing alone: in co-op the host keeps the shared
// colony going and a guest must keep taking the host's ticks and commands (Keep playing among them).
function finishScreenHolds(document) {
  return ["relay-ending", "scenario-result"].some(id => document.getElementById(id)?.open)
    && (typeof coopHook === "undefined" || coopHook === null);
}

// A scenario with its own world fixes the map: its generator, presets, sliders, map code and patch controls are
// locked to it (seed and size stay free), so what the dialog shows is the world that starts.
function lockScenarioWorld(document, locked) {
  document.getElementById("setup-generator").disabled = locked;
  document.getElementById("setup-code").readOnly = locked;
  for (const control of document.querySelectorAll("#setup-world button, #setup-world input, #setup-generated input, #setup-generated select")) {
    if (control.id !== "setup-code" && control.id !== "setup-code-copy") control.disabled = locked;
  }
}

// The pick's onchange runs again when the dialog opens (world.js openSetup), which resets the world controls.
function wireScenarioPicker(document, changed) {
  const picker = document.getElementById("colony-scenario");
  if (!picker) return;
  const option = (value, text) => Object.assign(document.createElement("option"), { value, textContent: text });
  picker.replaceChildren(option("", "Free play"), ...SCENARIOS.map(row => option(row.id, row.label)));
  picker.onchange = () => {
    const row = SCENARIOS.find(entry => entry.id === picker.value);
    lockScenarioWorld(document, false);
    if (row?.map) {
      // Show the scenario's world: the New world generator and its preset (which refreshes the setup itself).
      const generator = document.getElementById("setup-generator");
      if (generator.value !== "8") {
        generator.value = "8";
        generator.onchange();
      }
      document.querySelector(`#setup-presets [data-preset="${row.map}"]`)?.click();
      lockScenarioWorld(document, true);
    }
    changed();
  };
}

function refreshScenarioResult(document, colony, dayOf) {
  const dialog = document.getElementById("scenario-result");
  if (!dialog) return;
  const state = colony.scenario() ? colony.scenarioState() : null;
  if (!colony.scenarioResultDue() || dialog.closedFor === state) {
    if (dialog.open) dialog.close();
    return;
  }
  if (dialog.open) return;
  const result = colony.scenarioResult();
  dialog.classList.toggle("scenario-missed", !result.passed);
  document.getElementById("scenario-result-day").textContent = `Day ${dayOf(result.tick)}`;
  document.getElementById("scenario-result-title").textContent = result.passed ? `${result.label} passed` : "Out of time";
  document.getElementById("scenario-result-target").textContent = `${result.target} by day ${result.days}`;
  const stats = [["Result", result.passed ? "Passed" : "Missed"], ["People", colony.peopleCount()],
    result.progress ? ["Contracts", result.progress] : ["Limit", `Day ${result.days}`]];
  fillFinishStats(document, "scenario-result-stats", stats);
  drawColonyCharts(document, document.getElementById("scenario-result-charts"), result.chronicle);
  // Closed once per colony: a co-op guest's copy hears of Keep playing a moment later.
  const keep = () => {
    dialog.closedFor = state;
    if (dialog.open) dialog.close();
    colony.closeScenario();
  };
  document.getElementById("scenario-result-keep").onclick = keep;
  dialog.oncancel = event => {
    event.preventDefault();
    keep();
  };
  dialog.showModal();
}
