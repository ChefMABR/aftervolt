"use strict";

// Frontier rules: shared constants, recipes, power table and tile geometry helpers.
const FRONTIER_ITEMS = ["Tools", "Rations", "Wood", "Stone", "Clay", "Ore", "Berries", "Boards", "Seed", "Crops", "Charcoal", "Alloy", "Fittings", "Tool kits", "Drive assemblies", "Bricks", "Sand", "Glass", "Scrap", "Radio parts", "Reeds", "Furniture", "Clothing", "Lamp oil", "Fish", "Stew", "Paper", "Instruments", "Roofing felt", "Insulated wire", "Ash", "Grit", "Soap", "Cells", "Signal valves"];
const FRONTIER_CAPACITY = 8;
const STOCKPILE_CAPACITY = 24;
const STOCKPILE_SIZE = 2;
const EXPANSION_WAIT = 600;
const CONTINUITY_RECHECK = 120;
const CONTINUITY_COOLDOWN = 1800;
const CONTINUITY_HISTORY = 12;
// Goal kinds that are growth choices (pitch steps 1-3): their history keeps the resource facts.
const GROWTH_GOALS = Object.freeze(["ambition", "wood-yield", "pressure", "space", "district", "camp", "trade", "replant"]);
// Camp growth: once the drive is stored, spare hands build the next building the camp is short
// of. A field is a 2 x 2 bed beside water that grows with the farm's crop and adds FIELD_YIELD
// crops to each harvest; at most FIELD_CAP of them. After a camp building is finished the goal
// rests CAMP_REST_DAYS sim days so growth is steady, not a rush.
const FIELD_COST = Object.freeze({ Stone: 3 });
const FIELD_YIELD = 4;
const FIELD_CAP = 3;
const FIELD_RADIUS = 6;
// The crop store the crew wants per worker before it digs another field.
const FIELD_CROPS_PER_WORKER = 2;
// ...and only while the crew has eaten at least this share of every crop grown.
const FIELD_EATEN_SHARE = 0.9;
const CAMP_REST_DAYS = 0.5;
// Storage counts as short when fewer than this share of the reachable slots are free.
const CAMP_STORAGE_SHARE = 0.25;
// Once homes and stations cover the map's expansion slots, a stockpile goes on clear land within SHELTER_RADIUS
// of camp instead, up to this many more than the map has slots (frontier/construction.js stockpileSite).
const CAMP_PILE_EXTRA = 3;
// Camp growth part 2: a shelter (2 x 2 near camp) lets one more worker join, at most
// SHELTER_CAP. The crew builds one only while food is plentiful: at least
// SHELTER_CROPS_PER_WORKER crops stored per worker and no tool kit owed.
const SHELTER_COST = Object.freeze({ Stone: 3, Clay: 1 });
const SHELTER_CAP = 4;
const SHELTER_RADIUS = 7;
const SHELTER_CROPS_PER_WORKER = 2;
// Bills for the buildings camp growth stages itself (stockpiles keep EXTRA_COST).
// M5.6 ticket 2: with `bricks: true`, a brick kiln (an industry station beside the camp, Clay in,
// Bricks out) fires 2 bricks per batch, and a cabin upgrades a commissioned shelter in place for
// CABIN_COST bricks. The kiln fires 2 batches per commissioned shelter, one cabin's worth each.
const CABIN_COST = Object.freeze({ Bricks: 4 });
const KILN_RADIUS = 9;
// ...and the clay banks silt back this many ticks after the last of a patch is dug (about 2/3 of a sim day), so
// bricks have a lasting supply. Clay only recovers in a bricks run; every other run keeps its clay finite.
const CLAY_RECOVERY = 6000;
// M5.6 ticket 3: with `glass: true` (and bricks on) shore tiles near camp hold sand bars, a glassworks
// (Sand in, Glass out, no fuel, like the kiln) fires panes, and each cabin is glazed: it costs CABIN_GLASS
// more glass for its windows. Sand bars wash back SAND_RECOVERY ticks after the last of one is dug.
const CABIN_GLASS = 2;
const CABIN_GLAZED_COST = Object.freeze({ Bricks: CABIN_COST.Bricks, Glass: CABIN_GLASS });
const SAND_BARS = 3;
const SAND_CAPACITY = 12;
const SAND_RECOVERY = 4000;
const SAND_RADIUS = 30;
// M5.6 ticket 4: with `salvage: true`, ruin ground (the foundry biome) near camp holds scrap piles. The ruins
// are finite (no recovery). Once the furnace runs, the crew builds a salvage bench (Scrap in, Radio parts out,
// no fuel) and makes SALVAGE_BATCHES batches: radio parts nothing uses yet; the relay arc (M6.5) will.
const SCRAP_PILES = 3;
const SCRAP_CAPACITY = 12;
const SCRAP_RADIUS = 30;
const SALVAGE_BATCHES = 3;
// M5.6 ticket 5: with `comforts: true` (and glass on), once the glassworks fires the crew builds a joinery (Wood in,
// Furniture out), a loom (Reeds in, Clothing out) and a lamp press (Wood in, Lamp oil out), and uses what they make.
// Each worker gets a piece of furniture once. A set of clothes lasts CLOTHES_DAYS sim days, then wears out and a
// new one is wanted. A lamp costs LAMP_GLASS glass, one lamp per two workers (at most), and burns one lamp oil each
// night (from DUSK to DAWN as a share of the day). With stakes on, each comfort lifts morale (COMFORT_PULL a day).
// Reed beds grow on the shore like sand bars and wash back REED_RECOVERY ticks after they are cut.
const COMFORT_KINDS = Object.freeze(["joinery", "loom", "press"]);
// M5.8 Households ticket 3 `kitchen-fishery` (with `households: true`): a camp kitchen cooks a pot of 2 crops or 2 fish over
// KITCHEN_WOOD wood (cut for its fire and kept in its fuel slot) into 3 stew, one meal each, so a harvest feeds half as many
// again. A fishing jetty on the shore opens FISH_GROUNDS fishing grounds near camp that refill FISH_RECOVERY ticks after they are
// fished out (like reed beds); only the kitchen asks for fish. The crew keeps KITCHEN_STEW_PER_WORKER stew a worker in hand.
const KITCHEN_KINDS = Object.freeze(["kitchen", "jetty"]);
const KITCHEN_POT_ITEMS = Object.freeze(["Crops", "Fish"]);
const KITCHEN_WOOD = 1;
const KITCHEN_STEW_PER_WORKER = 2;
const FISH_GROUNDS = 2;
const FISH_CAPACITY = 4;
const FISH_RECOVERY = 9000;
const FISH_RADIUS = 14;
const KITCHEN_REASON = Object.freeze({
  kitchen: "The fields are all dug and the crew still eats more than it grows. A pot of stew makes two crops feed three.",
  jetty: "The kitchen cooks whatever it is given. Fish from the shore fill the pot without a field.",
});
// M6 Research ticket 4 `field-lab` (frontier/field-lab.js): with `research: true` and a project picked, the crew builds a
// field lab near camp from boards, bricks, glass and two instruments. It stands like a station but makes no batch: its
// work is the project (ticket 5), so its batch target is 0, like the jetty's.
const LAB_COST = Object.freeze({ Boards: 4, Bricks: 4, Glass: 2, Instruments: 2 });
// M6 Research ticket 8 `first-techs` (frontier/radio-mast.js): Radio repair's mast, built near camp. Its batch is a call
// to the caravan that spends one radio part and makes nothing.
const MAST_COST = Object.freeze({ Stone: 4, Clay: 2, "Radio parts": 2 });
// M6 Research ticket 9 `fog-scouts` (frontier/scouting.js): Field survey's scout post, built near camp from wood and
// stone. It makes no batch: idle hands walk out from it to reveal unknown ground, so its batch target is 0.
const SCOUT_COST = Object.freeze({ Wood: 6, Stone: 2 });
// I1 Process ticket 3 `water-works` (frontier/water-works.js): Water works' shore pump stands on the bank near camp and
// its water tank near the kitchen and fields; the tank's bill carries the clay for the pipe between them (PIPE_CLAY).
// Neither takes a batch: the pump runs on power and the water flows on its own.
const PUMP_COST = Object.freeze({ Stone: 4, Clay: 4, Wood: 2 });
const PIPE_CLAY = 4;
const TANK_COST = Object.freeze({ Wood: 4, Clay: 2 });
// I1 Process ticket 4 `retort` (frontier/retort.js): Wood distilling's clay-sealed stone retort stands beside the charcoal pit
// (door within RETORT_REACH of the pit's) and pours its charcoal into the pit's bin; its tar drains into the tar tank
// beside it, which holds TAR_CAPACITY. A batch takes RETORT_WOOD wood and RETORT_WATER water.
const RETORT_COST = Object.freeze({ Stone: 6, Clay: 4 });
const TAR_TANK_COST = Object.freeze({ Wood: 4, Clay: 2 });
const RETORT_WOOD = 4;
const RETORT_WATER = 1;
const RETORT_CHARCOAL = 3;
const RETORT_TAR = 1;
const RETORT_REACH = 6;
const TAR_CAPACITY = 12;
// I1 Process ticket 5 `tar-goods` (frontier/tar-goods.js): Tar works makes the tar tank a dipping vat. A dip takes
// TAR_DIP_IN of its input and its `tar` from the tank and gives TAR_DIP_OUT; `use` names the tar it took (fluids.used).
const TAR_DIP_IN = 2;
const TAR_DIP_OUT = 2;
const TAR_DIPS = Object.freeze({
  "Roofing felt": Object.freeze({ input: "Reeds", tar: 2, use: "felt" }),
  "Insulated wire": Object.freeze({ input: "Fittings", tar: 1, use: "wire" }),
});
const TAR_WEAVES = Object.freeze(Object.keys(TAR_DIPS));
// I2 Freight ticket 6: the still takes tar for spirit (frontier/spirit.js).
const TAR_USES = Object.freeze([...TAR_WEAVES.map(weave => TAR_DIPS[weave].use), "spirit"]);
// I1 Process ticket 7 `leaching` (frontier/leaching.js): Leaching's ash pan stands beside the generator (door within
// ASH_REACH of its door) and catches ASH_PER_CHARCOAL ash for each charcoal it burns, up to ASH_PAN (the rest falls under
// the grate). The leach (piped water)
// takes LEACH_ASH ash and LEACH_WATER water and gives LEACH_GRIT grit into its bin and LEACH_LYE lye into its vat, which
// holds LYE_CAPACITY; it stops when either backs up. A kiln batch with grit loaded takes GRIT_BRICK_CLAY clay and 1 grit
// (KILN_GRIT at most loaded). Ash and grit are kept in the stockpiles only up to PROCESS_STOCK, so they never clog them.
const ASH_PAN_COST = Object.freeze({ Stone: 3, Clay: 2 });
const LEACH_COST = Object.freeze({ Wood: 4, Stone: 2, Clay: 2 });
const ASH_PER_CHARCOAL = 6;
const ASH_REACH = 5;
const ASH_PAN = 12;
const LEACH_ASH = 2;
const LEACH_WATER = 1;
const LEACH_GRIT = 2;
const LEACH_LYE = 1;
const LYE_CAPACITY = 8;
const GRIT_BRICK_CLAY = 2;
const KILN_GRIT = 2;
const PROCESS_STOCK = Object.freeze({ Ash: 4, Grit: 6 });
// I1 Process ticket 8 `wash-house` (frontier/wash-house.js): the wash house stands near the water tank (a spur reaches
// it). Its operator boils SOAP_OIL lamp oil with SOAP_LYE lye from the vat into SOAP_BATCH soap, kept on its shelf
// (WASH_SOAP at most; soap is never hauled). A worker starting a rest break washes there when a bar and WASH_WATER
// water wait: morale lifts WASH_LIFT at once and stays pulled up for WASH_FRESH_DAYS.
const WASH_HOUSE_COST = Object.freeze({ Wood: 4, Stone: 4, Clay: 2 });
const SOAP_OIL = 1;
const LYE_USES = Object.freeze(["soap", "cell"]);
const SOAP_LYE = 1;
const SOAP_BATCH = 2;
const WASH_SOAP = 6;
const WASH_WATER = 1;
const WASH_LIFT = 4;
const WASH_FRESH_DAYS = 1;
// I1 Process ticket 9 `storage-cells` (frontier/storage-cells.js): the cell bench (beside the generator) makes one cell of
// CELL_ALLOY alloy and CELL_LYE lye from the vat; BANK_CELLS cells at most are ever made. The battery bank (also beside the
// generator, door within BANK_REACH of its door) takes them with glass and stone, and stores spare watts (BANK_WT).
const CELL_BENCH_COST = Object.freeze({ Wood: 4, Stone: 3, Clay: 2 });
const BATTERY_BANK_COST = Object.freeze({ Cells: 4, Glass: 2, Stone: 2 });
const CELL_ALLOY = 1;
const CELL_LYE = 1;
const BANK_CELLS = 4;
const BANK_REACH = 5;
// Process stations (I1): none has a fixed map site. The tar tank (ticket 5's dips), the ash pan and the leach keep
// output of their own (PROCESS_STORE_KINDS, hauled to storage); the others' goes into fluids or the pit's bin.
const PROCESS_KINDS = Object.freeze(["pump", "tank", "retort", "tar", "ash", "leach", "wash", "cell", "bank"]);
const PROCESS_STORE_KINDS = Object.freeze(["tar", "ash", "leach", "cell"]);
const ROAMING_INDUSTRY = Object.freeze(["kiln", "glassworks", "salvage", ...COMFORT_KINDS, ...KITCHEN_KINDS, "lab", "mast", "scout", ...PROCESS_KINDS, "relay", "rack", "transmitter"]);
// M6.5 Relay: the relay's own stations (frontier/relay.js, relay-grid.js, relay-parts.js): the footing, the cell rack and the transmitter beside it.
const RELAY_KINDS = Object.freeze(["relay", "rack", "transmitter"]);
const REED_BEDS = 3;
const REED_CAPACITY = 12;
const REED_RECOVERY = 4000;
const REED_RADIUS = 30;
const CLOTHES_DAYS = 3;
const LAMP_GLASS = 1;
const LAMP_OIL = 1;
const OIL_NIGHTS_AHEAD = 2;
const DUSK = 14 / 24;
const DAWN = 22 / 24;
const COMFORT_PULL = Object.freeze({ furnished: 6, clothed: 6, lamplit: 24 });
const COMFORT_REASON = Object.freeze({
  joinery: "The glassworks fires. A bed and a chair for each worker take timber.",
  loom: "The reed beds give fibre. Cloth keeps the crew warm, and wears out.",
  press: "Lamps need oil. Pressed from wood resin, it burns through the night.",
});
// M5.6 ticket 6: with `upkeep: true`, the kiln, glassworks, salvage bench, joinery, loom and lamp press wear: after
// WEAR_BATCHES batches a station stops until the crew repairs it (REPAIR_COST boards from a stockpile, then REPAIR_TICKS
// of work). The workbench can be upgraded in place to a carpentry shop (SHOP_COST boards), which cuts a repair to
// SHOP_REPAIR_COST. The charcoal pit and the furnace never wear: the power chain stays as it was.
const SHOP_COST = Object.freeze({ Boards: 6 });
const WEAR_BATCHES = 6;
const REPAIR_COST = Object.freeze({ Boards: 3 });
const SHOP_REPAIR_COST = Object.freeze({ Boards: 1 });
const REPAIR_TICKS = 300;
// M5.8 Households ticket 4 (frontier/housing.js): with `households: true` housing is beds. The founders' huts hold 4,
// a shelter (or its cabin) 1 and a bunkhouse BUNK_BEDS, up to BUNKHOUSE_CAP bunkhouses once every shelter stands, so
// at most HOUSEHOLD_CREW_CAP people. A bunkhouse needs bricks, glass and furniture, so it needs those flags on too.
const BUNKHOUSE_COST = Object.freeze({ Boards: 4, Bricks: 4, Glass: 2, Furniture: 4 });
const BUNKHOUSE_CAP = 2;
const BUNK_BEDS = 4;
const HOUSEHOLD_CREW_CAP = 16;
const CAMP_COST = Object.freeze({ field: FIELD_COST, shelter: SHELTER_COST, cabin: CABIN_COST, bunkhouse: BUNKHOUSE_COST });
const STOCKPILE_COST = Object.freeze({ Wood: 2, Stone: 2 });
const EXTRA_COST = Object.freeze({ Wood: 1, Stone: 3 });
const EXTRA_SITES = [[13, 6], [15, 8], [12, 11], [9, 3], [5, 10]];
const PRIMARY_PILE = "stockpile-1";
const INTO_PILE = ["storage", "cache", "board-store", "farm-stock", "industry-store", "fabrication-store", "trade-in", "trade-return", "outpost-haul"];
const OUT_OF_PILE = ["bench-supply", "bench-input", "farm-supply", "stock-meal", "pile-supply", "industry-supply", "industry-input", "industry-sample", "fabrication-input", "workshop-supply", "tool-kit", "district-supply", "post-supply", "camp-supply"];
// M6.5 Relay ticket 2: the four stages of the relay's restoration (docs/context/relay.md). Ticket 3 builds stage 1 (frontier/relay.js),
// tickets 4 to 6 the rest: `needs` are techs, `bill` is what the site takes (Signal valves come only from the caravan), `work` crew-days, `people`
// the camp size a stage asks for, `hold` days lit.
const RELAY_STAGES = Object.freeze([
  Object.freeze({ id: "footing", label: "Footing", needs: Object.freeze(["relay-survey"]), bill: Object.freeze({ Bricks: 8, Boards: 8, Stone: 6 }), work: 2, scrap: 6 }),
  Object.freeze({ id: "power", label: "Power", needs: Object.freeze(["line-work", "storage-cells"]), bill: Object.freeze({ Cells: 4, Glass: 2 }) }),
  Object.freeze({ id: "parts", label: "Parts", needs: Object.freeze(["signal-work"]), bill: Object.freeze({ "Radio parts": 10, Instruments: 2, Glass: 4, Fittings: 6, "Signal valves": 2 }) }),
  Object.freeze({ id: "signal", label: "Signal", needs: Object.freeze(["signal-work"]), bill: Object.freeze({}), people: 8, watts: 30, hold: 3 }),
]);
// M6.5 Relay ticket 5: the caravan's price for a Signal valve (frontier/relay-parts.js).
const SIGNAL_VALVE_PRICE = 12;
const INDUSTRY = Object.freeze({
  charcoal: { label: "Charcoal pit", cost: { Stone: 4, Clay: 2 }, input: "Wood", output: "Charcoal", fuel: 0, work: 240 },
  furnace: { label: "Stone furnace", cost: { Stone: 6, Clay: 4 }, input: "Ore", output: "Alloy", fuel: 1, work: 240 },
  kiln: { label: "Brick kiln", cost: { Stone: 4, Clay: 2 }, input: "Clay", output: "Bricks", fuel: 0, work: 240 },
  glassworks: { label: "Glassworks", cost: { Stone: 4, Clay: 2 }, input: "Sand", output: "Glass", fuel: 0, work: 240 },
  salvage: { label: "Salvage bench", cost: { Stone: 4, Clay: 2 }, input: "Scrap", output: "Radio parts", fuel: 0, work: 240 },
  joinery: { label: "Joinery", cost: { Wood: 4, Clay: 2 }, input: "Wood", output: "Furniture", fuel: 0, work: 240 },
  loom: { label: "Loom", cost: { Reeds: 4, Clay: 2 }, input: "Reeds", output: "Clothing", fuel: 0, work: 240 },
  press: { label: "Lamp press", cost: { Wood: 3, Clay: 3 }, input: "Wood", output: "Lamp oil", fuel: 0, work: 240 },
  // batch, yield and buffer default to 3 in, 2 out and INDUSTRY_OUTPUT (industryBatchIn and friends below).
  kitchen: { label: "Camp kitchen", cost: { Wood: 3, Clay: 3 }, input: "Crops", output: "Stew", fuel: KITCHEN_WOOD, fuelItem: "Wood", work: 240, batch: 2, yield: 3, buffer: 6 },
  // The jetty makes nothing itself: it opens the fishing grounds (frontier/kitchen.js), so its batch target is always 0.
  jetty: { label: "Fishing jetty", cost: { Wood: 6 }, input: "Fish", output: "Fish", fuel: 0, work: 240 },
  // The field lab makes nothing itself either: its paper is used up by project work (ticket 5).
  lab: { label: "Field lab", cost: LAB_COST, input: "Paper", output: "Paper", fuel: 0, work: 240 },
  mast: { label: "Radio mast", cost: MAST_COST, input: "Radio parts", output: "Radio parts", fuel: 0, work: 120, batch: 1, yield: 0 },
  scout: { label: "Scout post", cost: SCOUT_COST, input: "Wood", output: "Wood", fuel: 0, work: 240 },
  pump: { label: "Shore pump", cost: PUMP_COST, input: "Wood", output: "Wood", fuel: 0, work: 240 },
  tank: { label: "Water tank", cost: Object.freeze({ Wood: TANK_COST.Wood, Clay: TANK_COST.Clay + PIPE_CLAY }), input: "Wood", output: "Wood", fuel: 0, work: 240 },
  retort: { label: "Retort", cost: RETORT_COST, input: "Wood", output: "Charcoal", fuel: 0, work: 240, batch: RETORT_WOOD, yield: RETORT_CHARCOAL },
  tar: { label: "Tar tank", cost: TAR_TANK_COST, input: "Reeds", output: "Roofing felt", fuel: 0, work: 240, batch: TAR_DIP_IN, yield: TAR_DIP_OUT },
  // The ash pan takes no batch: the generator's burn fills it (frontier/leaching.js); `batches` counts the ash it caught.
  ash: { label: "Ash pan", cost: ASH_PAN_COST, input: "Ash", output: "Ash", fuel: 0, work: 240, yield: 1, buffer: ASH_PAN },
  leach: { label: "Leach", cost: LEACH_COST, input: "Ash", output: "Grit", fuel: 0, work: 240, batch: LEACH_ASH, yield: LEACH_GRIT },
  wash: { label: "Wash house", cost: WASH_HOUSE_COST, input: "Lamp oil", output: "Soap", fuel: 0, work: 240, batch: SOAP_OIL, yield: SOAP_BATCH, buffer: WASH_SOAP },
  // The bank takes no batch: it stores power (frontier/storage-cells.js); its cells are its bill.
  cell: { label: "Cell bench", cost: CELL_BENCH_COST, input: "Alloy", output: "Cells", fuel: 0, work: 240, batch: CELL_ALLOY, yield: 1, buffer: BANK_CELLS },
  bank: { label: "Battery bank", cost: BATTERY_BANK_COST, input: "Cells", output: "Cells", fuel: 0, work: 240, yield: 1, buffer: 0 },
  // M6.5 Relay ticket 3: the relay's footing takes no input and makes nothing: each batch is a shift of shoring (frontier/relay.js).
  relay: { label: "Relay tower", cost: RELAY_STAGES[0].bill, input: "Stone", output: "Stone", fuel: 0, work: 480, batch: 0, yield: 0, buffer: 0 },
  // M6.5 Relay ticket 4: the cell rack takes no batch: it stores the relay's charge (frontier/relay-grid.js); stage 2's bill is its bill.
  rack: { label: "Cell rack", cost: RELAY_STAGES[1].bill, input: "Cells", output: "Cells", fuel: 0, work: 240, yield: 1, buffer: 0 },
  // M6.5 Relay ticket 5: the transmitter takes no batch either: built from stage 3's bill, it finishes the stage (frontier/relay-parts.js).
  transmitter: { label: "Transmitter", cost: RELAY_STAGES[2].bill, input: "Radio parts", output: "Radio parts", fuel: 0, work: 360, batch: 0, yield: 0, buffer: 0 },
});
const industryBatchIn = kind => INDUSTRY[kind].batch ?? 3;
const industryBatchOut = kind => INDUSTRY[kind].yield ?? 2;
// The furnace burns charcoal; the kitchen's fire burns wood the crew cuts for it.
const industryFuelItem = kind => INDUSTRY[kind].fuelItem ?? "Charcoal";
const INDUSTRY_INPUT = 8;
const INDUSTRY_OUTPUT = 4;
const industryOutputCap = kind => INDUSTRY[kind].buffer ?? INDUSTRY_OUTPUT;
const FURNACE_FUEL = 4;
const ALLOY_GOAL = 4;
const INDUSTRY_BATCHES = ALLOY_GOAL / 2;
// A growth target that cannot be fed gives up after this many ticks (about 8 sim minutes),
// so a starved crew never parks itself on one goal forever.
const AMBITION_PATIENCE_TICKS = 30000;
// After a growth target closes, the crew returns to plain upkeep for this long instead of
// re-opening the same target every check.
const AMBITION_REST = 1200;
// Tool wear (pressure ticket 2): after the drive is stored, a worker's Tools wear out after this many
// finished tool jobs (cutting wood, working ore, a pit or furnace batch, a bench craft, a fabrication).
// A worn-out worker cannot cut wood or work ore until they fit a stored Tool kit. At 3, the tool jobs
// that make one kit wear out about one more set, so demand lasts until the deposits in reach run dry
// (at 6 it faded out a sim day or two after the drive; pressure ticket 3).
const TOOL_WEAR_USES = 3;
// Pressure goal (pressure ticket 3): growth keeps spare kits in camp. The floor leaves this many
// stockpile slots free for station output.
const KIT_FLOOR_SLACK = 4;
// A tool kit made at the powered workshop after the drive takes this many times the bench recipe's
// work, so each one holds the workshop's 60 W load for longer.
const SHOP_KIT_WORK = 5;
// Before the drive, a worker on a job eats food they carry once energy falls below this. Kept under the
// lowest pre-drive energy on the measured maps (v6 seed 4242 dips to about 9), so their play is unchanged.
const HUNGER_FLOOR = 8;
const PRESSURE_DRY = "No reachable wood or ore for kits. The crew needs new land.";
// The routine-upkeep wait when every station has met its target: idle for want of demand.
const STATIONS_AT_TARGET = "Every station has made what it was asked for.";
const WORKSHOP_COST = Object.freeze({ Boards: 6, Stone: 4, Fittings: 4 });
const FABRICATION = Object.freeze({
  fittings: { station: "bench", inputs: { Alloy: 2 }, output: "Fittings", count: 4, work: 240 },
  replacement: { station: "bench", inputs: { Alloy: 1, Boards: 1 }, output: "Tool kits", count: 1, work: 240 },
  drive: { station: "workshop", inputs: { Alloy: 2, Fittings: 2 }, output: "Drive assemblies", count: 1, work: 360 },
  // M6 Research ticket 3: made only when the field lab asks (frontier/lab-supplies.js).
  instruments: { station: "workshop", inputs: { Glass: 1, Fittings: 1 }, output: "Instruments", count: 1, work: 360 },
});
const FITTINGS_BATCH_TARGET = Math.ceil((WORKSHOP_COST.Fittings + FABRICATION.drive.inputs.Fittings) / FABRICATION.fittings.count);
const WORKSHOP_ALLOY_TARGET = FITTINGS_BATCH_TARGET * FABRICATION.fittings.inputs.Alloy + FABRICATION.drive.inputs.Alloy;
const WORKSHOP_INPUT = 12;
const WORKSHOP_OUTPUT = 8;
const BENCH_COST = Object.freeze({ Wood: 4, Stone: 2 });
const BENCH_WIDTH = 2;
const BENCH_INPUT = 8;
const BENCH_OUTPUT = 4;
const BOARDS_PER_BATCH = 3;
const WOOD_PER_BATCH = 2;
const CRAFT_WORK = 240;
const BOARD_GOAL = 6;
const BENCH_SITES = [[12, 8], [9, 11], [6, 10]];
const FARM_COST = Object.freeze({ Wood: 2 });
const FARM_SITES = [[17, 8], [17, 11], [17, 14]];
const FARM_SIZE = 2;
const FARM_YIELD = 6;
const FARM_GROW_TICKS = 10800;
const CHARCOAL_JOULES = 12000;
const CHARCOAL_USABLE_JOULES = 6000;
const CHARCOAL_WT = CHARCOAL_USABLE_JOULES * 60;
const GENERATOR_WATTS = 100;
const WORKSHOP_WATTS = 60;
const WORKSHOP_MIN_WATTS = 30;
const GENERATOR_FUEL = 4;
// M4 brownout recovery: the pit owes a batch for the generator below this much charcoal in or on the way.
// 1 means only once none is left; 2 changed post-drive play enough to idle the crew on the rich-ore test map.
const GENERATOR_REFILL = 1;
// Wood one charcoal-pit batch takes (it makes two charcoal).
const PIT_BATCH_WOOD = 3;
const FURNACE_CHARCOAL_RESERVE = 2;
const POWER_WARN_JOULES = 6000;
// I1 Process ticket 9: the battery bank holds BANK_WT watt-ticks (BANK_CELLS charcoal's worth), gives at most BANK_WATTS to a
// shortfall and takes at most BANK_CHARGE_WATTS of spare watts, charging only while the generator holds BANK_CHARGE_FUEL charcoal.
const BANK_WT = BANK_CELLS * CHARCOAL_WT;
const BANK_WATTS = 80;
const BANK_CHARGE_WATTS = 40;
const BANK_CHARGE_FUEL = 2;
const POLE_REACH = 7;
const POLE_SUPPLY = 2;
const MAX_POLES = 4;
const GENERATOR_COST = Object.freeze({ Alloy: 2, Boards: 2, Stone: 2 });
const POLE_COST = Object.freeze({ Wood: 2, Boards: 1 });
// I1 Process ticket 6 `pole-tiers` (frontier/pole-tiers.js): a pole's tier sets its square (supply, -1 for none) and
// its wire (reach). Two poles link when either one's wire reaches the other. Line poles and pylons need Line work
// (process runs), carry insulated wire and are capped apart from the camp stakes (MAX_POLES).
const LINE_POLE_COST = Object.freeze({ Wood: 3, "Insulated wire": 2 });
const PYLON_COST = Object.freeze({ Stone: 4, Boards: 2, "Insulated wire": 4 });
const POLE_TIERS = Object.freeze({
  short: Object.freeze({ label: "Power pole", supply: POLE_SUPPLY, reach: POLE_REACH, cost: POLE_COST }),
  line: Object.freeze({ label: "Line pole", supply: POLE_SUPPLY, reach: 12, cost: LINE_POLE_COST }),
  pylon: Object.freeze({ label: "Pylon", supply: -1, reach: 24, cost: PYLON_COST }),
  // M6.5 Relay ticket 4: the relay line's pylons, outside MAX_LINE_POLES (frontier/relay-grid.js).
  relay: Object.freeze({ label: "Relay pylon", supply: -1, reach: 24, cost: PYLON_COST }),
});
const MAX_LINE_POLES = 3;
const LEG_WATTS = 20;
const LEG_MIN_WATTS = 10;
const LEG_BELT_TICKS = 60;
const LEG_ARM_TICKS = 30;
const LEG_COST = Object.freeze({ Fittings: 2 });
const SPLITTER_WATTS = 5;
const SPLITTER_MIN_WATTS = 0;
const SPLITTER_COST = Object.freeze({});
const SPLITTER_DIVERT_TICKS = 30;
// I1 Process ticket 10 `fuel-manifold` (frontier/manifold.js): a second tap on the fuel belt feeds the retort's fire box
// (RETORT_FIRE_CAP charcoal) with a MANIFOLD_ARM_TICKS inserter, only while the generator holds MANIFOLD_GENERATOR_FLOOR; a
// batch that burns one runs RETORT_FIRED_WORK ticks instead of 240.
const MANIFOLD_BUILD_WORK = 120;
const MANIFOLD_ARM_TICKS = 60;
const MANIFOLD_GENERATOR_FLOOR = 2;
const RETORT_FIRE_CAP = 2;
const RETORT_FIRED_WORK = 160;
const PIT_WATTS = 40;
const PIT_MIN_WATTS = 30;
const WOOD_FEED_COST = Object.freeze({ Wood: 2 });
const PIT_BATCH_CAP = 4096;
const FRONTIER_POWER = Object.freeze({
  charcoalJoules: CHARCOAL_JOULES, efficiency: 0.5, usableJoules: CHARCOAL_USABLE_JOULES,
  ratedWatts: GENERATOR_WATTS, workshopWatts: WORKSHOP_WATTS, minimumWatts: WORKSHOP_MIN_WATTS,
  spareWatts: GENERATOR_WATTS - WORKSHOP_WATTS, fullLoadSeconds: CHARCOAL_USABLE_JOULES / GENERATOR_WATTS,
  workshopSeconds: CHARCOAL_USABLE_JOULES / WORKSHOP_WATTS, fuelBuffer: GENERATOR_FUEL, warnJoules: POWER_WARN_JOULES,
  poleSupply: POLE_SUPPLY * 2 + 1, poleReach: POLE_REACH, poleCost: POLE_COST, generatorCost: GENERATOR_COST,
  furnaceReserve: FURNACE_CHARCOAL_RESERVE, refillBelow: GENERATOR_REFILL,
  legWatts: LEG_WATTS, legMinimumWatts: LEG_MIN_WATTS, beltTicks: LEG_BELT_TICKS, inserterTicks: LEG_ARM_TICKS,
  legCost: LEG_COST, beltFittings: 1, inserterFittings: 1,
  splitterWatts: SPLITTER_WATTS, splitterMinimumWatts: SPLITTER_MIN_WATTS, splitterCost: SPLITTER_COST,
  splitterDivertTicks: SPLITTER_DIVERT_TICKS,
  pitWatts: PIT_WATTS, pitMinimumWatts: PIT_MIN_WATTS, woodFeedCost: WOOD_FEED_COST,
});
// Stew first: a worker eats a cooked meal before raw crops (only a households run has any).
const FOOD_ITEMS = ["Stew", "Crops", "Berries", "Rations"];
const FARM_JOBS = ["plant", "water", "harvest"];
const WORKSHOP_SURVEYS = ["Ore", "Clay", "Stone", "Wood"];
const frontierFood = worker => FOOD_ITEMS.reduce((sum, item) => sum + worker.cargo[item], 0);
const FRONTIER_CAMP = [8, 8];
const FRONTIER_SITES = [[9, 8], [6, 9], [11, 8]];
const FRONTIER_NODES = [
  ["timber-near", "Wood", 5, 7, 1], ["timber-west", "Wood", 3, 9, 12],
  ["stone-near", "Stone", 8, 5, 2], ["stone-north", "Stone", 11, 3, 12],
  ["clay-bank", "Clay", 17, 10, 12], ["ore-face", "Ore", 13, 5, 12],
  ["berries-near", "Berries", 7, 12, 3, 900], ["berries-east", "Berries", 14, 10, 5, 1080],
  ["wild-seed", "Seed", 16, 7, 1],
];
const FRONTIER_CREW = [
  ["Morrow", "#77e9d0", 7, 8], ["Vesper", "#f5aa7a", 8, 7],
  ["Iona", "#c5a1fa", 8, 9], ["Kite", "#e0e58c", 7, 9],
];
// Settlers who join as shelters go up (camp growth part 2), in this order.
const FRONTIER_SETTLERS = [["Wren", "#8fd3f4"], ["Tamsin", "#f4a3c4"], ["Oriel", "#a9dc8f"], ["Bram", "#f2c27b"]];
// Everyone who can be in a Frontier crew: the four founders, then the settlers.
const FRONTIER_ROSTER = [...FRONTIER_CREW, ...FRONTIER_SETTLERS];
// Stakes ticket 3: when a settler leaves, their shelter can take a newcomer (up to two per shelter).
// Slot i takes FRONTIER_NEWCOMERS[i] first, then FRONTIER_NEWCOMERS[4 + i]. Every name that can appear in a save.
const FRONTIER_NEWCOMERS = [["Isla", "#7fd6c2"], ["Corin", "#e8a0a0"], ["Maren", "#c3b1f0"], ["Teo", "#e6d27a"],
  ["Linnet", "#9ccfe6"], ["Piers", "#f0b98a"], ["Sable", "#b9d98a"], ["Dov", "#e4a6d8"]];
// M5.8 Households ticket 4: bunkhouse bed b (0 to 7, bunkhouse 1 then 2) takes BUNK_SETTLERS[b] first, then
// BUNK_NEWCOMERS[b] and BUNK_NEWCOMERS[8 + b] if earlier sleepers leave.
const BUNK_SETTLERS = [["Hollis", "#9fc4f0"], ["Juno", "#f3b0a0"], ["Ash", "#b5d99c"], ["Perrin", "#e9cf86"],
  ["Rhea", "#c9a8ec"], ["Odell", "#8fd8c8"], ["Fen", "#efa9c9"], ["Lark", "#d6dd8e"]];
const BUNK_NEWCOMERS = [["Tobin", "#a6cde8"], ["Elska", "#f0bf96"], ["Rook", "#a9d6a0"], ["Mira", "#e3a7d3"],
  ["Calder", "#cfe08f"], ["Ines", "#9fd3e0"], ["Quill", "#f2b48c"], ["Nell", "#bfb3ee"],
  ["Haldor", "#8ed0b6"], ["Sorrel", "#ebc07c"], ["Wynn", "#aac3f2"], ["Pia", "#f0a6b4"],
  ["Ezra", "#b8dc90"], ["Yara", "#dcb0e6"], ["Bastian", "#e0d888"], ["Cleo", "#94d4d0"]];
// M5.8 Households ticket 5: children born to households (frontier/families.js), in birth-forecast order.
const FRONTIER_CHILDREN = [["Pip", "#b3e0f2"], ["Bea", "#f6c1cf"], ["Arlo", "#bfe3a8"], ["Nim", "#f1d79c"],
  ["Clover", "#cdb8f2"], ["Ottie", "#a3e0cf"], ["Rue", "#f2b8b0"], ["Finch", "#d9e3a0"],
  ["Moss", "#a9c9b0"], ["Tilly", "#f0c8a4"], ["Jory", "#b0c6ee"], ["Lumi", "#e9b6e0"],
  ["Ada", "#c2e2b4"], ["Hob", "#e6d3a6"], ["Posy", "#f3bccd"], ["Emrys", "#a8d4e4"]];
// M5.8 Households ticket 10: the second candidate the radio offers for each bed entry (frontier/people.js
// `candidateEntries`). Entry e (shelter slot s, k-th person: k * 4 + s; bunkhouse bed b: 12 + k * 8 + b) offers
// FRONTIER_CANDIDATES[(e + 2) % 36]; the offset of 2 gives the second candidate a trait other than the first's.
const FRONTIER_CANDIDATES = [
  ["Aldo", "#e5b6f4"], ["Briar", "#c3eef4"], ["Cass", "#e9d999"], ["Dax", "#d1b5e9"], ["Edda", "#9caaa4"], ["Falk", "#c5d2b5"],
  ["Greer", "#c6dba3"], ["Hale", "#dfb597"], ["Ivo", "#f3b1ca"], ["Jessa", "#b9adc7"], ["Kell", "#aa9fa7"], ["Lio", "#e5e5ce"],
  ["Mabry", "#a6a696"], ["Noor", "#96b0b1"], ["Orrin", "#ababbb"], ["Petra", "#beafdb"], ["Quinn", "#ece6b0"], ["Rafe", "#adeeaf"],
  ["Saoirse", "#c7bc98"], ["Tamar", "#c4cbab"], ["Ulric", "#a8b79e"], ["Vale", "#c0bce3"], ["Wilda", "#e196e2"], ["Xan", "#ecf0c1"],
  ["Yusuf", "#9ebdc3"], ["Zinnia", "#bdd3ef"], ["Anselm", "#beadd3"], ["Bryn", "#d2f0ac"], ["Cato", "#9db698"], ["Delia", "#f5c3c9"],
  ["Emeric", "#98dccb"], ["Fiora", "#c4c6e0"], ["Gideon", "#97cf9b"], ["Hester", "#f0ade5"], ["Ilse", "#afa5b5"], ["Jasper", "#d1c2d7"]];
const FRONTIER_NAMES = [...FRONTIER_ROSTER, ...FRONTIER_NEWCOMERS, ...BUNK_SETTLERS, ...BUNK_NEWCOMERS, ...FRONTIER_CHILDREN, ...FRONTIER_CANDIDATES];
const frontierCounts = () => Object.fromEntries(FRONTIER_ITEMS.map(item => [item, 0]));
const countSlots = inventory => Object.values(inventory).reduce((sum, count) => sum + count, 0);
const frontierKey = ([x, y]) => x + "," + y;
const frontierSameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
const frontierSteps = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// A building's orientation is the side its entrance faces. 0 south, 1 west, 2 north, 3 east.
// Width runs along +x and depth along +y before rotation. A quarter turn swaps them.
const FRONTIER_ORIENTATIONS = Object.freeze(["south", "west", "north", "east"]);
const frontierOrientation = site => [0, 1, 2, 3].includes(site?.orientation) ? site.orientation : 0;
const frontierTurned = orientation => orientation % 2 === 1;
const frontierFootprint = (tile, width, depth, orientation = 0) => {
  const [w, d] = frontierTurned(orientation) ? [depth, width] : [width, depth];
  return Array.from({ length: w * d }, (_, index) => [tile[0] + index % w, tile[1] + Math.floor(index / w)]);
};
// The entrance sits one tile outside the footprint on the facing side, centred on the short edge.
const frontierEntrance = (tile, width, depth, orientation = 0) => {
  const [w, d] = frontierTurned(orientation) ? [depth, width] : [width, depth];
  const across = Math.floor(w / 2);
  if (orientation === 0) return [tile[0] + across, tile[1] + d];
  if (orientation === 1) return [tile[0] - 1, tile[1] + across];
  if (orientation === 2) return [tile[0] + across, tile[1] - 1];
  return [tile[0] + w, tile[1] + across];
};

const FRONTIER_SIZES = Object.freeze({ compact: [40, 30], standard: [64, 44], expansive: [88, 60], large: [128, 88], huge: [192, 132] });
const FRONTIER_DEFAULTS = Object.freeze({ size: "standard", woodAbundance: "standard", stoneAbundance: "standard" });
const FRONTIER_PACE = Object.freeze({ dayLength: 1, batchDuration: 1, urgency: 1 });
// Two piles, farm, bench, six boards, and one charcoal batch (two furnace batches).
const FRONTIER_WORKSHOP_BUDGET = Object.freeze({
  Wood: STOCKPILE_COST.Wood + EXTRA_COST.Wood + FARM_COST.Wood + BENCH_COST.Wood + 4 + 3,
  Stone: STOCKPILE_COST.Stone + EXTRA_COST.Stone + BENCH_COST.Stone + INDUSTRY.charcoal.cost.Stone + INDUSTRY.furnace.cost.Stone + 4,
  Clay: INDUSTRY.charcoal.cost.Clay + INDUSTRY.furnace.cost.Clay,
  Ore: 6,
});
const FRONTIER_SLIDERS = Object.freeze({
  woodAbundance: ["Wood", 12, 72], stoneAbundance: ["Stone", 18, 94],
  clayAbundance: ["Clay", 3, 25], oreAbundance: ["Ore", 3, 33],
  forageAbundance: ["Forage", 2, 14],
});
const FRONTIER_MAP_DEFAULTS = Object.freeze({ size: "standard",
  ...Object.fromEntries(Object.keys(FRONTIER_SLIDERS).map(key => [key, 50])),
});
const FRONTIER_PATCH_RESOURCES = Object.freeze({ Wood: 4, Stone: 5, Clay: 2, Ore: 3, Forage: 2 });
const FRONTIER_PATCH_AXES = Object.freeze({ frequency: "Patch frequency", size: "Patch size", richness: "Richness" });
const FRONTIER_PATCH_DEFAULTS = Object.freeze(Object.fromEntries(Object.keys(FRONTIER_PATCH_RESOURCES).map(item =>
  [item, Object.freeze({ frequency: 100, size: 100, richness: 100 })])));
const FRONTIER_BIOMES = Object.freeze({
  silt: "Silt gardens", timber: "Timber verge", brine: "Brine flats", foundry: "Foundry ruins",
});
const FRONTIER_BIOME_OF = Object.freeze({
  Wood: "timber", Stone: "brine", Clay: "silt", Ore: "foundry", Berries: "silt", Seed: "silt",
});
const FRONTIER_STARTER_FLOORS = Object.freeze({
  Wood: FRONTIER_WORKSHOP_BUDGET.Wood, Stone: FRONTIER_WORKSHOP_BUDGET.Stone,
  Clay: FRONTIER_WORKSHOP_BUDGET.Clay, Ore: FRONTIER_WORKSHOP_BUDGET.Ore, Forage: 4,
});
