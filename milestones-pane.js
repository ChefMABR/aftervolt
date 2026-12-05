"use strict";

// M6.5 Relay ticket 1: the Goals panel's Milestones list (display only), newest first, "Day 12 · Field lab"; a
// milestone a loaded older save already met reads "Before records" (frontier/milestones.js). world.js calls
// refreshMilestones(document, colony, dayOf) from refreshColonyGoals(); dayOf(tick) is the clock's day number.
function refreshMilestones(document, colony, dayOf) {
  const section = document.getElementById("frontier-milestones");
  if (!section) return;
  const rows = colony.milestoneList?.() ?? [];
  const reached = rows.filter(row => row.reached).sort((a, b) => (b.tick ?? -1) - (a.tick ?? -1));
  section.hidden = !reached.length;
  document.getElementById("frontier-milestones-count").textContent = `${reached.length} of ${rows.length}`;
  document.getElementById("frontier-milestones-rows").replaceChildren(...reached.map(row => {
    const item = document.createElement("li");
    item.textContent = `${row.tick === null ? "Before records" : `Day ${dayOf(row.tick)}`} · ${row.label}`;
    return item;
  }));
}
