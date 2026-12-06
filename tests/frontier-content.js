"use strict";

// M5.6 ticket 1: the content registry. Every item is reachable, every recipe and building is
// built from reachable items, every row says why it exists, and the counts are pinned so a new
// chain has to add its rows here. No behaviour change: the registry only reads the rule constants.
const assert = require("node:assert/strict");
const { RELAY_VALVE_OFFER, FRONTIER_ITEMS, FRONTIER_NODES, SAND_BARS, SCRAP_PILES, CONTENT_ITEMS, CONTENT_RECIPES, CONTENT_BUILDINGS, CONTENT_FLUIDS, CONTENT_RELAY, RELAY_STAGES, RESEARCH_PLANNED, RESEARCH_TECHS,
  contentCounts } = require("../frontier");

const unique = (rows, label) => assert.equal(new Set(rows.map(row => row.id)).size, rows.length, `${label} ids repeat`);
unique(CONTENT_ITEMS, "item"); unique(CONTENT_RECIPES, "recipe"); unique(CONTENT_BUILDINGS, "building");
for (const row of [...CONTENT_ITEMS, ...CONTENT_RECIPES, ...CONTENT_BUILDINGS]) assert.ok(row.why && row.why.length > 10, `${row.id} needs a why`);

// The registry and the item list the rules and saves use are the same set.
assert.deepEqual(CONTENT_ITEMS.map(item => item.id).sort(), [...FRONTIER_ITEMS].sort());
const tier = Object.fromEntries(CONTENT_ITEMS.map(item => [item.id, item.tier]));
const known = item => assert.ok(item in tier, `${item} is not a registered item`);

// Reachability: start stock, gathered nodes and farm yields first, then recipes whose inputs are reachable.
const reachable = new Set();
const nodeItems = new Set(FRONTIER_NODES.map(node => node[1]));
const farmYields = new Set(CONTENT_BUILDINGS.filter(building => building.yields).map(building => building.yields));
for (const item of CONTENT_ITEMS) {
  if (item.source === "start") reachable.add(item.id);
  if (item.source === "node") { assert.ok(nodeItems.has(item.id), `${item.id} has no deposit`); reachable.add(item.id); }
  if (item.source === "shore") { assert.ok(SAND_BARS > 0, `${item.id} has no shore bars`); reachable.add(item.id); }
  if (item.source === "ruin") { assert.ok(SCRAP_PILES > 0, `${item.id} has no ruin piles`); reachable.add(item.id); }
  if (item.source === "farm") { assert.ok(farmYields.has(item.id), `${item.id} has no farm`); reachable.add(item.id); }
  // M6.5 Relay ticket 5: a caravan item is one the caravan sells, at its registered price.
  if (item.source === "caravan") { assert.ok(RELAY_VALVE_OFFER.item === item.id && RELAY_VALVE_OFFER.price === item.price, `${item.id} is sold`); reachable.add(item.id); }
  assert.ok(["start", "node", "shore", "ruin", "farm", "recipe", "caravan"].includes(item.source), `${item.id} source`);
}
for (let changed = true; changed;) {
  changed = false;
  for (const recipe of CONTENT_RECIPES) {
    if (!reachable.has(recipe.output) && Object.keys(recipe.inputs).every(item => reachable.has(item))) { reachable.add(recipe.output); changed = true; }
  }
}
for (const item of CONTENT_ITEMS) assert.ok(reachable.has(item.id), `${item.id} is unreachable`);

// Recipes: known items, made at a registered station, and never a tier below an input.
const buildingIds = new Set(CONTENT_BUILDINGS.map(building => building.id));
for (const recipe of CONTENT_RECIPES) {
  known(recipe.output);
  assert.ok(recipe.count > 0, `${recipe.id} count`);
  assert.ok(buildingIds.has(recipe.station), `${recipe.id} station ${recipe.station} is not a building`);
  assert.equal(CONTENT_ITEMS.find(item => item.id === recipe.output).source, "recipe", `${recipe.output} source`);
  for (const [item, count] of Object.entries(recipe.inputs)) { known(item); assert.ok(count > 0); assert.ok(tier[recipe.output] >= tier[item], `${recipe.id} tier`); }
}
for (const item of CONTENT_ITEMS.filter(item => item.source === "recipe")) assert.ok(CONTENT_RECIPES.some(recipe => recipe.output === item.id), `${item.id} has no recipe`);

// Buildings: paid for with reachable items, never cheaper in tier than the parts, and what they say they make matches a recipe.
for (const building of CONTENT_BUILDINGS) {
  for (const item of Object.keys(building.cost)) { known(item); assert.ok(reachable.has(item)); assert.ok(building.tier >= tier[item], `${building.id} tier`); }
  for (const item of building.makes ?? []) assert.ok(CONTENT_RECIPES.some(recipe => recipe.output === item && recipe.station === building.id), `${building.id} cannot make ${item}`);
}
for (const recipe of CONTENT_RECIPES) assert.ok(CONTENT_BUILDINGS.find(building => building.id === recipe.station).makes?.includes(recipe.output), `${recipe.station} does not list ${recipe.output}`);

// I1 Process ticket 2: fluids are flagged, never hand-carried items, and made at a building that exists or is planned.
unique(CONTENT_FLUIDS, "fluid");
const plannedBuildings = RESEARCH_PLANNED.filter(entry => entry.kind === "building").map(entry => entry.id);
for (const fluid of CONTENT_FLUIDS) {
  assert.ok(fluid.fluid === true && fluid.why.length > 10, `${fluid.id} is flagged and says why`);
  assert.ok(!FRONTIER_ITEMS.includes(fluid.id) && !(fluid.id in tier), `${fluid.id} is never a carried item`);
  assert.ok(buildingIds.has(fluid.madeAt) || plannedBuildings.includes(fluid.madeAt), `${fluid.id} is made at a known or planned building`);
}
// Ticket 5: a recipe's `fluids` (what a batch takes from a tank) name registered fluids.
const fluidIds = new Set(CONTENT_FLUIDS.map(fluid => fluid.id));
for (const recipe of CONTENT_RECIPES.filter(row => row.fluids)) {
  assert.ok(Object.entries(recipe.fluids).every(([fluid, count]) => fluidIds.has(fluid) && count > 0), `${recipe.id} fluids`);
}

// M6.5 Relay: the relay's sites and the stage bills (ticket 5 made Signal valves an item).
unique(CONTENT_RELAY, "relay row");
for (const row of CONTENT_RELAY) assert.ok(row.why.length > 10 && row.tier === 5 && row.kind === "site", `${row.id} is a tier 5 site that says why`);
assert.deepEqual(RELAY_STAGES.map(stage => stage.id), ["footing", "power", "parts", "signal"]);
const techIds = new Set(RESEARCH_TECHS.map(row => row.id));
for (const stage of RELAY_STAGES) {
  for (const need of stage.needs) assert.ok(techIds.has(need), `${stage.id} needs a known tech ${need}`);
  for (const item of Object.keys(stage.bill)) assert.ok(FRONTIER_ITEMS.includes(item), `${stage.id} bill item ${item} exists`);
}
assert.equal(RELAY_STAGES[2].bill["Signal valves"], RELAY_VALVE_OFFER.quantity, "the caravan offers the transmitter's valves");

// Counts today (M5.6 ticket 6 adds the carpentry shop; ticket 5 added reeds, furniture, clothing, lamp oil and their three stations). Raise them in the ticket that adds a chain.
assert.deepEqual(contentCounts(), { items: 35, recipes: 24, buildings: 44, fluids: 3, relay: 4, technologies: 33 });
console.log("frontier-content ok", JSON.stringify(contentCounts()));
