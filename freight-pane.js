"use strict";

// I2 Freight ticket 9: the Goals panel's Freight list (display only): roads, handcarts, bridges, the second camp, the
// motor depot and the wagon, one row each with a Locate button where there is something to see (frontier/freight.js
// freightRows). world.js calls refreshFreight(document, colony, locate) from refreshColonyGoals(); locate({ tile }).
function refreshFreight(document, colony, locate) {
  const section = document.getElementById("frontier-freight");
  if (!section) return;
  const rows = colony.freightRows?.() ?? [];
  section.hidden = !rows.length;
  const list = document.getElementById("frontier-freight-rows");
  const sig = JSON.stringify(rows);
  if (list.dataset.sig === sig) return;
  list.dataset.sig = sig;
  list.replaceChildren(...rows.map(row => {
    const item = document.createElement("li");
    item.className = "freight-row";
    item.dataset.freight = row.id;
    const name = document.createElement("b");
    name.textContent = row.label;
    const text = document.createElement("span");
    text.textContent = row.text;
    item.append(name, text);
    if (row.tile) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Locate";
      button.setAttribute("aria-label", `Locate ${row.label.toLowerCase()}`);
      button.addEventListener("click", () => locate({ tile: row.tile }));
      item.append(button);
    }
    return item;
  }));
}
