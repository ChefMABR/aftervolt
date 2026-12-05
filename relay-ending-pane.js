"use strict";

// M6.5 Relay ticket 8: the relay's finish screen (display only; the rules are in frontier/relay-ending.js). Once stage 4
// holds it opens over the map (paused when playing alone, `relayEndingHolds`): the day the relay answered, people, techs, contracts filled, what the lit relay
// gives from now on, and the colony charts (charts-pane.js). Keep playing (or Escape) closes it for good
// (`keepPlaying`, a co-op command). world.js calls refreshRelayEnding(document, colony, dayOf) from refreshColonyGoals().
function relayEndingPerks() {
  const [up, down] = RELAY_ENDING.bonus;
  return [`Caravan ${RELAY_ENDING.sooner} days sooner`, `Contracts +${Math.round(100 * (up - down) / down)}%`, "1 keeper a day"];
}

// The open finish screen holds the map still, but only playing alone: in co-op the host keeps the shared colony going
// and a guest must keep taking the host's ticks and commands (Keep playing among them).
function relayEndingHolds(document) {
  return Boolean(document.getElementById("relay-ending")?.open) && (typeof coopHook === "undefined" || coopHook === null);
}

function refreshRelayEnding(document, colony, dayOf) {
  const dialog = document.getElementById("relay-ending");
  if (!dialog || !colony.relayFinishDue) return;
  const state = colony.relayOn() ? colony.relayState() : null;
  if (!colony.relayFinishDue() || dialog.closedFor === state) {
    if (dialog.open) dialog.close();
    return;
  }
  if (dialog.open) return;
  const finish = colony.relayFinish();
  document.getElementById("relay-ending-day").textContent = `Day ${dayOf(finish.tick)}`;
  const stats = [["People", finish.people], ["Techs", finish.techs], ["Contracts", finish.contracts]];
  document.getElementById("relay-ending-stats").replaceChildren(...stats.map(([label, value]) => {
    const row = document.createElement("div");
    const name = document.createElement("dt");
    name.textContent = label;
    const number = document.createElement("dd");
    number.textContent = String(value);
    row.append(name, number);
    return row;
  }));
  document.getElementById("relay-ending-perks").replaceChildren(...relayEndingPerks().map(text => {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }));
  drawColonyCharts(document, document.getElementById("relay-ending-charts"), finish.chronicle);
  // Closed once per colony: a co-op guest's copy hears of Keep playing a moment later.
  const keep = () => {
    dialog.closedFor = state;
    if (dialog.open) dialog.close();
    colony.keepPlaying();
  };
  document.getElementById("relay-ending-keep").onclick = keep;
  dialog.oncancel = event => {
    event.preventDefault();
    keep();
  };
  dialog.showModal();
}
