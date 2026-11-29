"use strict";

// Node entry for the Frontier rules. The rules live in frontier/*.js as plain classic scripts
// that share one global scope, exactly as the browser loads them with <script> tags in
// index.html. Keep FRONTIER_MODULES and the index.html script order the same (tests/m01.js checks).
const FRONTIER_MODULES = Object.freeze(["constants", "map", "terrain", "mapsettings", "climate", "preview", "colony", "gathering", "hauling",
  "construction", "farming", "crafting", "industry", "goals", "goals-steps", "idle", "crew", "power", "belts", "save", "save-sites", "save-camp", "save-market", "save-crew", "save-checks", "save-state", "diagnostics", "pressure", "resource-ledger", "food-ledger", "morale", "stakes", "space", "market", "growth", "forestry", "questions", "content", "bricks", "glass", "salvage", "comforts", "upkeep", "contracts", "blueprints", "blueprint-queue", "households", "kitchen", "housing", "families", "rehousing", "people", "research", "lab-supplies", "field-lab", "projects", "research-tree", "research-picks", "first-techs", "radio-mast", "scouting", "finds", "fluids", "water-works"]
  .map(name => "frontier/" + name + ".js"));

if (typeof module !== "undefined") {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  for (const file of FRONTIER_MODULES) {
    const filename = path.join(__dirname, file);
    vm.runInThisContext(fs.readFileSync(filename, "utf8"), { filename });
  }
  module.exports = vm.runInThisContext(`({ FrontierColony, SHELTER_RADIUS, CAMP_PILE_EXTRA, FRONTIER_CAPACITY, FURNACE_FUEL, STOCKPILE_COST, STOCKPILE_CAPACITY, FRONTIER_CAMP, frontierMap, paintFrontierPreview, FRONTIER_DEFAULTS, FRONTIER_MAP_DEFAULTS, FRONTIER_SLIDERS, FRONTIER_PATCH_AXES, FRONTIER_PATCH_DEFAULTS, FRONTIER_PATCH_RESOURCES, FRONTIER_WORKSHOP_BUDGET, FRONTIER_POWER, FRONTIER_PACE, FRONTIER_BIOMES, FRONTIER_BIOME_OF, FRONTIER_STARTER_FLOORS,
  FRONTIER_ORIENTATIONS, frontierFootprint, frontierEntrance, frontierOrientation, FuelLineLedger, ResourceRateLedger, FoodLedger, FOOD_LEDGER_ITEMS, RESOURCE_GROUPS, RESOURCE_ITEMS, FUEL_LINE_STATES, PRESSURE_STATES, MORALE_STATES, MORALE_PULL, MORALE_STRETCH_DAYS, LEAVE_WARN_DAYS, LEAVE_NOTICE_DAYS, LEAVE_BELOW, COLD_FIRST_DAY, COLD_PER_PEOPLE, COLD_PULL, EVENT_SCHEDULES, FIRE_OUT_WORK, SPACE_VERDICTS, SPACE_CLEAR_YIELD, SPACE_CLEAR_RADIUS,
  BLUEPRINT_COST, BLUEPRINT_LABEL, BLUEPRINT_LIMIT, STATION_KINDS, UPGRADE_KINDS, VETO_KINDS, FRONTIER_ITEMS, FRONTIER_NODES, CABIN_COST, CABIN_GLASS, BUNKHOUSE_COST, BUNKHOUSE_CAP, BUNK_BEDS, HOUSEHOLD_CREW_CAP, BIRTH_DAYS, HOUSEHOLD_SETTLE_DAYS, HOUSEHOLD_CHILDREN, FRONTIER_CHILDREN, FRONTIER_CANDIDATES, FRONTIER_NAMES, SHELTER_CAP, ROOF_WEAR_DAYS, ROOF_MEND_WORK, FRONTIER_TRAITS, FRONTIER_TRAIT_ORDER, HOMEBODY_REACH, EARLY_RISER_BREAK, SKILL_FAMILIES, SKILL_BONUS, SKILL_FULL_DAYS, SKILL_HANDOFF, FOCUS_FAMILIES, FOCUS_LABELS, REQUEST_GAP_DAYS, REQUEST_LIFT, REQUEST_DECLINE, REQUEST_REST_DAYS, REQUEST_FOCUS_DAYS, REQUEST_LAMPS, CHILD_GROW_DAYS, CHILD_MEAL_DAYS, CHILD_CARE_WORK, ARRIVAL_WALK, CABIN_GLAZED_COST, SAND_BARS, SCRAP_PILES, SALVAGE_BATCHES, REED_BEDS, CLOTHES_DAYS, COMFORT_KINDS, KITCHEN_KINDS, KITCHEN_WOOD, FISH_GROUNDS, FISH_CAPACITY, FISH_RECOVERY, industryBatchIn, industryBatchOut, industryOutputCap, industryFuelItem, LAMP_GLASS, SHOP_COST, WEAR_BATCHES, REPAIR_COST, SHOP_REPAIR_COST, REPAIR_TICKS, INDUSTRY, CONTENT_ITEMS, CONTENT_RECIPES, CONTENT_BUILDINGS, CONTENT_FLUIDS, contentCounts, RESEARCH_TECHS, RESEARCH_ABILITIES, RESEARCH_PLANNED, RESEARCH_KNOWN_TIER, researchKnownTech, researchProblems, LAB_SUPPLIES, LAB_COST, LAB_PAPER, MAST_COST, MAST_EARLY_DAYS, SCOUT_COST, FIND_CACHES, FIND_RUINS, CHART_PRICE, CHART_SIGHT, FOG_START, FOG_WALK, SCOUT_SIGHT, SCOUT_POST_SIGHT, SCOUT_CAP, fogEncode, fogDecode, DRAIN_REACH, COPPICE_WOOD, COPPICE_GROW_DAYS, GROVE_WOOD, GROVE_GROW_DAYS, LOOM_WEAVES, FABRICATION, FITTINGS_BATCH_TARGET, PUMP_COST, PIPE_CLAY, TANK_COST, PUMP_WATTS, PUMP_WORK, TANK_CAPACITY, PIPE_RUN, SPUR_RUN, PIPE_TILES, WATER_REACH, IRRIGATE_WATER, IRRIGATED_YIELD, STEW_WATER, POND_TILES, POND_DEPTH, MAPGEN_SIZES, MAPGEN_SLIDERS, MAPGEN_PRESETS, mapgenSettings, mapgenPreset, mapCode, parseMapCode, climateFields, FRONTIER_BIOMES_V8 })`);
  Object.defineProperty(module.exports, "FRONTIER_MODULES", { value: FRONTIER_MODULES });
}
