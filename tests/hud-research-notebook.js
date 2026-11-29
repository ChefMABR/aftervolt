"use strict";

// Frontier Ledger PR 2: the research notebook's layout (research-notebook.js, display only). Every tech gets a seal;
// columns run by tier, left to right, and a tech always sits to the right of every tech it needs; seals in one
// column stay at least a row apart; each tier is one era over its columns. Checked on the research tree and on the
// longer process tree (tier 4).
const assert = require("node:assert/strict");
const { notebookLayout, NOTEBOOK_COL, NOTEBOOK_ROW, NOTEBOOK_ERAS } = require("../research-notebook");
const { Colony, NEW_COLONY, frontierConfig } = require("./helpers");

for (const process of [false, true]) {
  const colony = new Colony(frontierConfig({ version: 8, flags: { ...NEW_COLONY, households: true, research: true, process } }));
  const techs = colony.researchTechs();
  const known = new Set(colony.researchTree().columns.flatMap(column => column.nodes).filter(node => node.state === "known").map(node => node.id));
  for (const shown of [new Set(), known]) {
    const layout = notebookLayout(techs, shown);
    assert.equal(layout.pos.size, techs.length, "every tech has a seal");
    for (const row of techs) {
      const at = layout.pos.get(row.id);
      if (shown.has(row.id)) {
        assert(at.small && at.x < layout.knownRight + 1, `${row.id} sits small in the "Already known" grid`);
        continue;
      }
      for (const need of row.needs) assert(layout.pos.get(need).x < at.x, `${row.id} sits right of ${need}`);
      for (const other of techs) {
        if (other === row || shown.has(other.id)) continue;
        const there = layout.pos.get(other.id);
        if (there.x === at.x) assert(Math.abs(there.y - at.y) >= NOTEBOOK_ROW - 0.01, `${row.id} and ${other.id} keep a row apart`);
        if (other.tier < row.tier) assert(there.x < at.x, `tier ${other.tier} ${other.id} left of tier ${row.tier} ${row.id}`);
      }
    }
    for (const at of layout.pos.values()) assert(at.x > 0 && at.y > 0 && at.x < layout.width && at.y < layout.height, "every seal inside the page");
    const tiers = [...new Set(techs.filter(row => !shown.has(row.id)).map(row => row.tier))].sort((a, b) => a - b);
    assert.deepEqual(layout.eras.map(era => era.tier), [...(shown.size ? ["known"] : []), ...tiers], "an Already known era, then one era per tier left");
    for (const era of layout.eras) if (era.tier !== "known") assert(NOTEBOOK_ERAS[era.tier], `tier ${era.tier} has an era name`);
    assert.equal(layout.width, Math.round(layout.width));
    if (shown.size) {
      assert(known.size >= 10, "a new colony already knows the pre-research techs");
      assert(layout.width < notebookLayout(techs).width, "folding the known techs makes the page narrower");
    }
    console.log(`hud-research-notebook ok (${process ? "process" : "research"}${shown.size ? `, ${shown.size} known folded` : ""}): ${techs.length} seals, ${layout.eras.length} eras, ${layout.width}px wide`);
  }
}
