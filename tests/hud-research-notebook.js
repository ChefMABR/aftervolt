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
  const layout = notebookLayout(techs);
  assert.equal(layout.pos.size, techs.length, "every tech has a seal");
  for (const row of techs) {
    const at = layout.pos.get(row.id);
    for (const need of row.needs) assert(layout.pos.get(need).x < at.x, `${row.id} sits right of ${need}`);
    for (const other of techs) {
      if (other === row) continue;
      const there = layout.pos.get(other.id);
      if (there.x === at.x) assert(Math.abs(there.y - at.y) >= NOTEBOOK_ROW - 0.01, `${row.id} and ${other.id} keep a row apart`);
      if (other.tier < row.tier) assert(there.x < at.x, `tier ${other.tier} ${other.id} left of tier ${row.tier} ${row.id}`);
    }
    assert(at.x > 0 && at.y > 0 && at.x < layout.width && at.y < layout.height, `${row.id} inside the page`);
  }
  const tiers = [...new Set(techs.map(row => row.tier))];
  assert.deepEqual(layout.eras.map(era => era.tier), tiers.sort((a, b) => a - b), "one era per tier");
  for (const era of layout.eras) assert(NOTEBOOK_ERAS[era.tier], `tier ${era.tier} has an era name`);
  const columns = layout.eras.reduce((sum, era) => sum + era.width, 0);
  assert.equal(layout.width, Math.round(layout.width));
  assert(layout.width >= (columns - 1) * NOTEBOOK_COL, "the page is wide enough for every column");
  console.log(`hud-research-notebook ok (${process ? "process" : "research"}): ${techs.length} seals, ${columns} columns, ${layout.eras.length} eras`);
}
