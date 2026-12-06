"use strict";

// M5.6 More to build, ticket 1: the content registry. One list of every item, recipe and building
// type the colony has, each with a tier and a one-line "why it exists" (the demand that makes the
// crew want it). It changes no rules: costs and amounts are read from the constants the rules
// already use, so the registry cannot drift from play. tests/frontier-content.js checks that
// every item is reachable, every building is built from reachable items, and the counts.
// New content (clay bricks, glass, salvage, goods, upgrades) adds a row here in the ticket that
// adds it, and the test then insists it has a source, a use and a reason.
// Tiers: 0 raw or start stock, 1 first crafts, 2 workshop and drive. Later chains add higher tiers.

// source: how the item enters the colony. "start" (a worker's pack), "node" (gathered from a
// deposit), "shore" (a sand bar on the water's edge, glass runs only), "ruin" (a scrap pile in the foundry ruins, salvage runs only), "farm" (grown), "recipe" (made at a station, named in RECIPES),
// "caravan" (bought only, at `price`).
const CONTENT_ITEMS = Object.freeze([
  { id: "Tools", tier: 0, source: "start", why: "Each worker's tool: needed to cut wood and work ore; wears out." },
  { id: "Rations", tier: 0, source: "start", why: "Starting meals that carry the crew until the farm and berries feed it." },
  { id: "Wood", tier: 0, source: "node", why: "Fuel and timber: boards, pit charcoal, buildings." },
  { id: "Stone", tier: 0, source: "node", why: "Foundations for nearly every building." },
  { id: "Clay", tier: 0, source: "node", why: "Lining for the pit and furnace, and shelter walls." },
  { id: "Ore", tier: 0, source: "node", why: "Smelts to alloy." },
  { id: "Berries", tier: 0, source: "node", why: "Wild food while the farm is young." },
  { id: "Seed", tier: 0, source: "node", why: "Plants the farm and the camp fields." },
  { id: "Crops", tier: 1, source: "farm", why: "Steady food; the store decides when the camp digs a field or shelter." },
  { id: "Boards", tier: 1, source: "recipe", why: "Poles, the generator and the workshop need cut timber." },
  { id: "Charcoal", tier: 1, source: "recipe", why: "Fuels the furnace and the generator." },
  { id: "Alloy", tier: 1, source: "recipe", why: "Makes fittings and tool kits; sells to the caravan." },
  { id: "Fittings", tier: 2, source: "recipe", why: "Fuel belt parts, the workshop and the drive." },
  { id: "Tool kits", tier: 2, source: "recipe", why: "Replace worn Tools, so wear keeps demand alive." },
  { id: "Drive assemblies", tier: 2, source: "recipe", why: "The workshop's goal item: the drive that ends the starter chain." },
  { id: "Bricks", tier: 1, source: "recipe", why: "Fired clay: each cabin upgrade takes a batch, so clay has a use once the shelters are up." },
  { id: "Sand", tier: 0, source: "shore", why: "Dug from sand bars on the shore; melts into glass." },
  { id: "Glass", tier: 1, source: "recipe", why: "Panes for a cabin's windows, so a cabin costs sand as well as clay." },
  { id: "Scrap", tier: 0, source: "ruin", why: "Stripped from piles in the foundry ruins; finite, it never grows back." },
  { id: "Radio parts", tier: 1, source: "recipe", why: "Made from scrap at the salvage bench; the radio mast, research and the relay's transmitter spend them." },
  { id: "Reeds", tier: 0, source: "shore", why: "Cut from reed beds on the shore (they grow back); woven into clothing." },
  { id: "Furniture", tier: 1, source: "recipe", why: "A bed and a chair for each worker, once: furnished workers rest better." },
  { id: "Clothing", tier: 1, source: "recipe", why: "A set lasts three days and wears out, so the loom always has work." },
  { id: "Lamp oil", tier: 1, source: "recipe", why: "Each lamp burns a measure every night, so the press always has work." },
  { id: "Fish", tier: 0, source: "shore", why: "Caught at fishing grounds by the jetty (they refill); the kitchen cooks it." },
  { id: "Stew", tier: 1, source: "recipe", why: "A meal: two crops or two fish make three, so the same fields feed more people." },
  // M6 Research ticket 3: research supplies, made only when the field lab asks (frontier/lab-supplies.js).
  { id: "Paper", tier: 1, source: "recipe", why: "Woven from reeds at the loom; a project's write-up uses it up." },
  { id: "Instruments", tier: 2, source: "recipe", why: "Glass and fittings made at the workshop; the field lab is fitted out with them." },
  // I1 Process ticket 5: tar goods, dipped at the tar tank once Tar works is known (frontier/tar-goods.js).
  { id: "Roofing felt", tier: 2, source: "recipe", why: "Reeds dipped in tar; a cabin or bunkhouse re-roofed with it stays dry far longer." },
  { id: "Insulated wire", tier: 2, source: "recipe", why: "Fittings coated in tar; line poles and pylons carry power on it." },
  // I1 Process ticket 7: leaching, once Leaching is known (frontier/leaching.js).
  { id: "Ash", tier: 1, source: "recipe", why: "What the generator leaves of its charcoal, caught in the ash pan; the leach washes it." },
  { id: "Grit", tier: 1, source: "recipe", why: "Washed ash from the leach; a kiln batch with grit needs a third less clay." },
  // I1 Process ticket 8: soap, boiled and used at the wash house (frontier/wash-house.js).
  { id: "Soap", tier: 2, source: "recipe", why: "Lamp oil boiled with lye; a bar and warm water after a shift lift a worker's spirits." },
  // I1 Process ticket 9: cells, made at the cell bench for the battery bank (frontier/storage-cells.js).
  { id: "Cells", tier: 4, source: "recipe", why: "Alloy plates in lye: four make a battery bank that stores spare watts." },
  // M6.5 Relay ticket 5: bought, never made (frontier/relay-parts.js).
  { id: "Signal valves", tier: 5, source: "caravan", price: SIGNAL_VALVE_PRICE, why: "Sold only by the caravan once Signal work is learned; the relay's transmitter takes two." },
]);

// station: the building or station kind that makes it; `fluids`, what a batch takes from a tank. Amounts come from the
// rule constants.
const CONTENT_RECIPES = Object.freeze([
  { id: "boards", station: "bench", inputs: { Wood: WOOD_PER_BATCH }, output: "Boards", count: BOARDS_PER_BATCH, why: "Timber for poles, generator and workshop." },
  { id: "charcoal", station: "charcoal", inputs: { Wood: PIT_BATCH_WOOD }, output: "Charcoal", count: 2, why: "Fuel for the furnace and the generator." },
  { id: "alloy", station: "furnace", inputs: { Ore: 3, Charcoal: INDUSTRY.furnace.fuel }, output: "Alloy", count: 2, why: "Metal for fittings, kits and trade." },
  { id: "fittings", station: "bench", inputs: FABRICATION.fittings.inputs, output: "Fittings", count: FABRICATION.fittings.count, why: "Parts for the belt, the workshop and the drive." },
  { id: "replacement", station: "bench", inputs: FABRICATION.replacement.inputs, output: "Tool kits", count: FABRICATION.replacement.count, why: "A worn-out worker needs a kit to keep cutting and mining." },
  { id: "shop-kit", station: "workshop", inputs: FABRICATION.replacement.inputs, output: "Tool kits", count: FABRICATION.replacement.count, why: "Powered, slower kits once the workshop stands." },
  { id: "drive", station: "workshop", inputs: FABRICATION.drive.inputs, output: "Drive assemblies", count: FABRICATION.drive.count ?? 1, why: "The starter chain's goal." },
  { id: "bricks", station: "kiln", inputs: { Clay: 3 }, output: "Bricks", count: 2, why: "Clay fired into bricks for the cabin upgrade." },
  { id: "glass", station: "glassworks", inputs: { Sand: 3 }, output: "Glass", count: 2, why: "Sand melted into panes for the cabins' windows." },
  { id: "radio-parts", station: "salvage", inputs: { Scrap: 3 }, output: "Radio parts", count: 2, why: "Scrap stripped down to parts for the relay." },
  { id: "furniture", station: "joinery", inputs: { Wood: 3 }, output: "Furniture", count: 2, why: "Timber cut into beds and chairs for the crew." },
  { id: "clothing", station: "loom", inputs: { Reeds: 3 }, output: "Clothing", count: 2, why: "Reeds woven into clothes that wear out." },
  { id: "lamp-oil", station: "press", inputs: { Wood: 3 }, output: "Lamp oil", count: 2, why: "Resin pressed from wood to burn in the lamps." },
  { id: "stew", station: "kitchen", inputs: { Crops: industryBatchIn("kitchen"), Wood: KITCHEN_WOOD }, output: "Stew", count: industryBatchOut("kitchen"), why: "A pot of crops over a wood fire: more meals from each harvest." },
  { id: "paper", station: "loom", inputs: { Reeds: industryBatchIn("loom") }, output: "Paper", count: industryBatchOut("loom"), why: "The loom's second weave: reed fibre pressed into sheets for the lab." },
  { id: "instruments", station: "workshop", inputs: FABRICATION.instruments.inputs, output: "Instruments", count: FABRICATION.instruments.count, why: "Glass and fittings made into lab instruments." },
  { id: "fish-stew", station: "kitchen", inputs: { Fish: industryBatchIn("kitchen"), Wood: KITCHEN_WOOD }, output: "Stew", count: industryBatchOut("kitchen"), why: "The same pot filled with fish from the jetty." },
  { id: "felt", station: "tar-tank", learned: "tar-works", inputs: { Reeds: TAR_DIP_IN }, fluids: { Tar: TAR_DIPS["Roofing felt"].tar }, output: "Roofing felt", count: TAR_DIP_OUT, why: "Reeds dipped in the tar tank: a roll of felt re-roofs a cabin." },
  { id: "insulated-wire", station: "tar-tank", learned: "tar-works", inputs: { Fittings: TAR_DIP_IN }, fluids: { Tar: TAR_DIPS["Insulated wire"].tar }, output: "Insulated wire", count: TAR_DIP_OUT, why: "Fittings dipped in the tar tank: wire for long power lines." },
  // I1 Process ticket 7 (frontier/leaching.js): the generator's burn fills the pan; the leach takes piped water.
  { id: "ash", station: "ash-pan", learned: "leaching", inputs: { Charcoal: 1 }, output: "Ash", count: ASH_PER_CHARCOAL, why: "The generator's burnt charcoal, caught under its grate." },
  { id: "grit", station: "leach", learned: "leaching", inputs: { Ash: LEACH_ASH }, fluids: { Water: LEACH_WATER }, output: "Grit", count: LEACH_GRIT, why: "Ash washed with water: grit in the bin, lye in the vat." },
  { id: "grit-bricks", station: "kiln", learned: "leaching", inputs: { Clay: GRIT_BRICK_CLAY, Grit: 1 }, output: "Bricks", count: industryBatchOut("kiln"), why: "Grit tempers the clay, so a batch of bricks takes 2 clay, not 3." },
  // I1 Process ticket 8 (frontier/wash-house.js): the lye comes from the leach's vat.
  { id: "soap", station: "wash-house", learned: "wash-house", inputs: { "Lamp oil": SOAP_OIL }, fluids: { Lye: SOAP_LYE }, output: "Soap", count: SOAP_BATCH, why: "Lamp oil boiled with lye from the vat: soap for the wash house shelf." },
  // I1 Process ticket 9 (frontier/storage-cells.js): the lye comes from the leach's vat.
  { id: "cell", station: "cell-bench", learned: "storage-cells", inputs: { Alloy: CELL_ALLOY }, fluids: { Lye: CELL_LYE }, output: "Cells", count: 1, why: "An alloy plate steeped in lye from the vat: one cell for the battery bank." },
]);

// Items grown or planted rather than gathered are listed as crops of the farm; "crops" below says
// what a farm-type building yields. cost is the bill the crew stages before building.
const CONTENT_BUILDINGS = Object.freeze([
  { id: "stockpile", label: "Stockpile", tier: 0, cost: STOCKPILE_COST, why: "Holds what the crew gathers; more when slots run short." },
  { id: "farm", label: "Farm plot", tier: 0, cost: FARM_COST, yields: "Crops", why: "Steady food so the crew stops living on berries." },
  { id: "bench", label: "Carpentry bench", tier: 1, cost: BENCH_COST, makes: ["Boards", "Fittings", "Tool kits"], why: "Boards for poles and the workshop; kits for worn tools." },
  { id: "charcoal", label: INDUSTRY.charcoal.label, tier: 1, cost: INDUSTRY.charcoal.cost, makes: ["Charcoal"], why: "Turns wood into the fuel the power chain burns." },
  { id: "furnace", label: INDUSTRY.furnace.label, tier: 1, cost: INDUSTRY.furnace.cost, makes: ["Alloy"], why: "Turns ore into alloy." },
  { id: "generator", label: "Generator", tier: 2, cost: GENERATOR_COST, why: "Burns charcoal to power the workshop and belt." },
  { id: "pole", label: "Power pole", tier: 2, cost: POLE_COST, why: "Carries power to machines out of the generator's reach." },
  { id: "workshop", label: "Workshop", tier: 2, cost: WORKSHOP_COST, makes: ["Drive assemblies", "Tool kits", "Instruments"], why: "Makes the drive, slow powered tool kits and lab instruments." },
  { id: "fuel-belt", label: "Fuel belt and inserter", tier: 2, cost: LEG_COST, why: "Moves charcoal from the pit to the generator without hauling." },
  { id: "splitter", label: "Splitter", tier: 2, cost: SPLITTER_COST, why: "Shares belt charcoal between the generator and the furnace." },
  { id: "wood-feed", label: "Wood feed", tier: 2, cost: WOOD_FEED_COST, why: "Feeds wood to the pit by belt." },
  { id: "field", label: "Field", tier: 1, cost: FIELD_COST, yields: "Crops", why: "Adds crops to each harvest when the crew eats nearly all it grows." },
  { id: "shelter", label: "Shelter", tier: 1, cost: SHELTER_COST, why: "Lets one more settler join the crew." },
  { id: "waystation", label: "Waystation", tier: 2, cost: WAYSTATION_COST, why: "Opens a district at the map edge when nearby land runs out." },
  { id: "trade-post", label: "Trade post", tier: 2, cost: TRADE_POST_COST, why: "Where the visiting caravan buys and sells." },
  { id: "kiln", label: INDUSTRY.kiln.label, tier: 1, cost: INDUSTRY.kiln.cost, makes: ["Bricks"], why: "Fires clay into bricks once a shelter stands and a cabin is wanted." },
  { id: "glassworks", label: INDUSTRY.glassworks.label, tier: 1, cost: INDUSTRY.glassworks.cost, makes: ["Glass"], why: "Melts shore sand into glass once the kiln fires and a cabin wants windows." },
  { id: "salvage", label: INDUSTRY.salvage.label, tier: 1, cost: INDUSTRY.salvage.cost, makes: ["Radio parts"], why: "Strips ruin scrap into radio parts once the furnace runs." },
  { id: "joinery", label: INDUSTRY.joinery.label, tier: 1, cost: INDUSTRY.joinery.cost, makes: ["Furniture"], why: "Cuts furniture for each worker once the glassworks fires." },
  { id: "loom", label: INDUSTRY.loom.label, tier: 1, cost: INDUSTRY.loom.cost, makes: ["Clothing", "Paper"], why: "Weaves reeds into clothes (a set wears out in three days) and paper for the lab." },
  { id: "press", label: INDUSTRY.press.label, tier: 1, cost: INDUSTRY.press.cost, makes: ["Lamp oil"], why: "Presses oil for the lamps, which burn it every night and need glass." },
  { id: "carpentry-shop", label: "Carpentry shop", tier: 2, cost: SHOP_COST, why: "Upgrades the workbench in place once a station wears out: every repair takes fewer boards." },
  { id: "kitchen", label: INDUSTRY.kitchen.label, tier: 1, cost: INDUSTRY.kitchen.cost, makes: ["Stew"], why: "Cooks stew once every field is dug and the crew still eats more than it grows." },
  { id: "jetty", label: INDUSTRY.jetty.label, tier: 1, cost: INDUSTRY.jetty.cost, yields: "Fish", why: "Opens the fishing grounds once the kitchen cooks, so the pot needs no field." },
  { id: "cabin", label: "Cabin", tier: 2, cost: CABIN_COST, why: "Upgrades a shelter in place: warmer, dry, and lifts its settler's morale." },
  { id: "lab", label: INDUSTRY.lab.label, tier: 2, cost: INDUSTRY.lab.cost, why: "Where the crew studies samples for a research project, once one is picked (research runs only)." },
  { id: "bunkhouse", label: "Bunkhouse", tier: 2, cost: BUNKHOUSE_COST, why: "Four beds once every shelter stands and every bed is taken, so the crew can grow past 8." },
  // `learned`: new content a tier 3 tech unlocks (research runs only); researchProblems checks it is locked behind it.
  { id: "radio-mast", label: INDUSTRY.mast.label, tier: 3, cost: INDUSTRY.mast.cost, learned: "radio-repair", why: "Spends radio parts to call the caravan a day sooner (Radio repair, research runs only)." },
  { id: "scout-post", label: INDUSTRY.scout.label, tier: 3, cost: INDUSTRY.scout.cost, learned: "field-survey", why: "Idle hands walk out from it and reveal unknown ground (Field survey, fog runs only)." },
  // I2 Freight ticket 2 (frontier/roads.js; freight runs only): laid by the crew on the most walked tiles, never placed.
  { id: "road", label: "Gravel road", tier: 3, cost: Object.freeze({ Stone: 1 }), learned: "roads", why: "Walking on it is half again as fast; paid with 2 grit from the leach, or 1 stone past a reserve." },
  // Ticket 3 (frontier/handcarts.js): made at the bench by the crew, parked at the stockpile.
  { id: "handcart", label: "Handcart", tier: 3, cost: Object.freeze({ Boards: 3, Fittings: 1 }), learned: "cartwright", why: "A far gather carries 6 instead of 3; slower off a road; worn after 40 trips, a board mends it." },
  // Ticket 4 (frontier/bridges.js): chosen and built by the crew where a river forces a long walk round.
  { id: "bridge", label: "Timber bridge", tier: 4, cost: Object.freeze({ Boards: 3, Fittings: 1 }), learned: "bridges", why: "A span of 1 to 4 water tiles (cost per tile) where the walk round is 15+ tiles longer; walkable, never built on." },
  // Ticket 5 (frontier/outpost.js): marked by the crew at the best far deposit cluster.
  { id: "outpost", label: "Second camp", tier: 4, cost: Object.freeze({ Boards: 4, Stone: 6 }), learned: "second-camp", why: "A depot 20+ steps out among the far deposits: a hand lives there and fills it, the crew carries it home." },
  // Ticket 6 (frontier/spirit.js): marked by the crew near the camp stockpile; holds the still and the spirit tank.
  { id: "motor-depot", label: "Motor depot", tier: 5, cost: Object.freeze({ Boards: 6, Stone: 4, Fittings: 2 }), learned: "motor-works", why: "By the stockpile: a still turns tar into spirit for the motor wagon, which parks here." },
  // Ticket 7 (frontier/wagon.js): assembled at the motor depot once the second camp is marked.
  // Ticket 10 (frontier/canal.js): planned by the crew where the water beats the walk to the second camp.
  { id: "landing", label: "Barge landings", tier: 6, cost: Object.freeze({ Boards: 6 }), learned: "canal", why: "Plank landings by the depot and the second camp; the crew digs a cut of up to 6 tiles to join two waters." },
  { id: "barge", label: "Barge", tier: 6, cost: Object.freeze({ Boards: 10, Fittings: 4, "Roofing felt": 2 }), learned: "canal", why: "A poled barge with 48 slots that carries the second camp's depot home by water." },
  { id: "wagon", label: "Motor wagon", tier: 5, cost: Object.freeze({ Alloy: 4, Boards: 6, Fittings: 4 }), learned: "motor-works", why: "Drives the roads between the second camp and home with 32 slots, burning spirit." },
  // I1 Process ticket 3 (frontier/water-works.js; process runs only).
  { id: "shore-pump", label: INDUSTRY.pump.label, tier: 4, cost: INDUSTRY.pump.cost, learned: "water-works", why: "Draws water from a pond or lake on 15 W while the tank has room; a pond can run dry." },
  { id: "pipe", label: "Clay pipe", tier: 4, cost: Object.freeze({ Clay: PIPE_CLAY }), learned: "water-works", why: "Buried from the pump to the tank, with spurs to the kitchen and fields; laid with the tank (its clay is in the tank's bill)." },
  { id: "water-tank", label: INDUSTRY.tank.label, tier: 4, cost: TANK_COST, learned: "water-works", why: "Holds the pumped water for fields and the kitchen pot within reach of the pipe." },
  // I1 Process ticket 4 (frontier/retort.js; process runs only).
  { id: "retort", label: INDUSTRY.retort.label, tier: 4, cost: RETORT_COST, learned: "wood-distilling", why: "Beside the pit: 4 wood and 1 water make 3 charcoal and 1 tar; it stops when the tar tank is full." },
  { id: "tar-tank", label: INDUSTRY.tar.label, tier: 4, cost: TAR_TANK_COST, learned: "wood-distilling", makes: TAR_WEAVES,
    why: "Beside the retort, holds 12 tar; with Tar works it dips roofing felt and insulated wire." },
  // I1 Process ticket 6 (frontier/pole-tiers.js; process runs only).
  { id: "line-pole", label: POLE_TIERS.line.label, tier: 4, cost: LINE_POLE_COST, learned: "line-work", why: "A taller pole on insulated wire: a 5 by 5 square and a 12-tile wire, beyond the camp stakes." },
  { id: "pylon", label: POLE_TIERS.pylon.label, tier: 4, cost: PYLON_COST, learned: "line-work", why: "Links poles only, 24 tiles apart, so a line pole can power a pump far out." },
  // I1 Process ticket 7 (frontier/leaching.js; process runs only).
  { id: "ash-pan", label: INDUSTRY.ash.label, tier: 4, cost: ASH_PAN_COST, learned: "leaching", makes: ["Ash"], why: "Beside the generator: catches 6 ash for each charcoal it burns, up to 12." },
  { id: "leach", label: INDUSTRY.leach.label, tier: 4, cost: LEACH_COST, learned: "leaching", makes: ["Grit"], why: "Near the tank: 2 ash and 1 water make 2 grit and 1 lye; it stops when its vat or bin backs up." },
  // I1 Process ticket 8 (frontier/wash-house.js; process runs only).
  { id: "wash-house", label: INDUSTRY.wash.label, tier: 4, cost: WASH_HOUSE_COST, learned: "wash-house", makes: ["Soap"], why: "Near the tank: soap from lye and lamp oil, a warm wash after a shift, and where the crew meets after dark." },
  // I1 Process ticket 9 (frontier/storage-cells.js; process runs only).
  { id: "cell-bench", label: INDUSTRY.cell.label, tier: 4, cost: CELL_BENCH_COST, learned: "storage-cells", makes: ["Cells"], why: "Beside the generator: an alloy plate and 1 lye from the vat make one cell; four are ever needed." },
  { id: "battery-bank", label: INDUSTRY.bank.label, tier: 4, cost: BATTERY_BANK_COST, learned: "storage-cells", why: "Beside the generator: stores spare watts and carries the workshop and pump through a brownout; the generator idles when it is full." },
]);

// I1 Process ticket 2: fluids. Whole units that are never carried by hand, so they are not items (not in CONTENT_ITEMS or
// the save's item list): they move in pipes and tanks (frontier/fluids.js, ticket 3). madeAt is the building that makes
// one, still a RESEARCH_PLANNED id until its ticket builds it; tests/frontier-content.js checks both.
const CONTENT_FLUIDS = Object.freeze([
  { id: "Water", tier: 1, fluid: true, madeAt: "shore-pump", why: "Pumped from a pond or lake; fields beside a pipe end and the stew pot take it." },
  { id: "Tar", tier: 2, fluid: true, madeAt: "retort", why: "The retort's co-product: seals roofing felt and coats wire, or the retort stops when its tank is full." },
  { id: "Lye", tier: 2, fluid: true, madeAt: "leach", why: "Leached from generator ash with water; soap and storage cells use it." },
  { id: "Spirit", tier: 5, fluid: true, madeAt: "motor-depot", why: "Distilled from tar (or wood, when tar is short) at the motor depot's still; the motor wagon burns it." },
]);

// M6.5 Relay: the relay's own sites (relay runs only), built by the crew on its own, not from the build menu. The relay is
// a 3 x 3 site, not a crew building; its Signal valves are an item (CONTENT_ITEMS, source "caravan").
const CONTENT_RELAY = Object.freeze([
  { id: "relay", kind: "site", tier: 5, why: "An old relay tower in the fog that the radio mast hears; the crew restores it in four stages (RELAY_STAGES)." },
  // M6.5 Relay ticket 4 (frontier/relay-grid.js): the crew builds both for stage 2 on its own (not in the build menu).
  { id: "relay-pylon", kind: "site", tier: 5, why: "A pylon on the relay line: wire reach 24 like any pylon, outside the line poles' cap, from the grid out to the relay." },
  { id: "cell-rack", kind: "site", tier: 5, why: "Beside the relay: 4 cells and 2 glass that store the relay's charge from the line; charged, the relay is powered." },
  // Ticket 5 (frontier/relay-parts.js).
  { id: "transmitter", kind: "site", tier: 5, why: "Beside the relay: radio parts, instruments, glass, fittings and two Signal valves; built, the relay can send." },
]);

// technologies come from frontier/research.js (loaded later; read when the counts are asked for).
const contentCounts = () => ({
  items: CONTENT_ITEMS.length, recipes: CONTENT_RECIPES.length, buildings: CONTENT_BUILDINGS.length,
  fluids: CONTENT_FLUIDS.length, relay: CONTENT_RELAY.length, technologies: RESEARCH_TECHS.length,
});
