"use strict";

// M6 Research, ticket 1: the tech registry. One row per technology: its tier, the techs it needs,
// the samples a project uses up at the field lab, the lab work in days, what it unlocks and why the
// crew would want it. Ticket 2 (`research-locks`, below the registry): with `research: true`,
// `knows(tech)` and `available(id, kind)` gate the build menu, blueprints, crew proposals and recipes.
// Tiers 0 to 2 sum up everything the crew could build before research. Runs without `earlyResearch` know them all, so
// nothing there is locked; with it (New Colony since 2026-11-29) a colony knows only tier 0 and tries tiers 1 and 2 out
// at camp. Tier 3 and up are learned at the field lab and unlock only new content.
// Plan: docs/context/research.md. tests/frontier-research.js runs researchProblems on this list.

// unlocks: { buildings, recipes, abilities }. Buildings and recipes are CONTENT_BUILDINGS and
// CONTENT_RECIPES ids, or RESEARCH_PLANNED ids until the ticket that builds them adds the row.
// Abilities are new things the crew learns to do on the map, not content rows.
const RESEARCH_ABILITIES = Object.freeze([
  { id: "drain", why: "Drain marsh and level sand beside camp into field ground (v8 5150 stops at 4 people for want of it)." },
  { id: "coppice", why: "Planted stands regrow faster and give more wood for goods (not for the pit: the wood-feed save bug)." },
  { id: "relay-survey", why: "The crew can read the relay's beacon and shore up its footing (M6.5 Relay, `relay-survey`)." },
  { id: "signal-work", why: "The crew can buy Signal valves and build the relay's transmitter (M6.5 Relay, `signal-work`)." },
  { id: "irrigate", why: "A field beside a pipe end yields more (I1 Process, `water-works`)." },
]);

// Content a tech unlocks that no ticket has built yet: { id, kind, label }, kind "building" or "recipe". The ticket that
// adds the content row removes its line here; the test refuses an id that is in both. I1 Process (docs/context/process.md):
const planned = (kind, ...rows) => rows.map(([id, label]) => Object.freeze({ id, kind, label }));
// I2 Freight (docs/context/freight.md): each ticket adds its rows to content.js and drops its lines here.
const RESEARCH_PLANNED = Object.freeze([
  ...planned("building", ["road", "Gravel road"], ["cart-shed", "Cart shed"], ["bridge", "Timber bridge"], ["outpost", "Second camp"],
    ["still", "Spirit still"], ["spirit-tank", "Spirit tank"], ["motor-depot", "Motor depot"], ["landing", "Barge landing"], ["canal-cut", "Canal cut"]),
  ...planned("recipe", ["handcart", "Handcart"], ["spirit", "Spirit"], ["wagon", "Motor wagon"], ["barge", "Barge"]),
]);

const RESEARCH_KNOWN_TIER = 2;

const tech = (id, label, tier, needs, unlocks, why, samples = {}, work = 0) =>
  Object.freeze({ id, label, tier, needs, samples, work, unlocks, why });
// A tech behind the `process` run flag: researchTechs() leaves it out unless the flag is on, so runs without it keep
// today's tree, saves and picks. Its samples are items that exist today until its chain's ticket swaps them, and only
// items the lab can fetch and the save checks count (raw deposits, Boards, Fittings, Glass, Radio parts).
const processTech = (...args) => Object.freeze({ ...tech(...args), flag: "process" });
// M6.5 Relay tier 5 (`relay: true`, which needs `process: true`): a relay tech may need process techs, never the reverse.
const relayTech = (...args) => Object.freeze({ ...tech(...args), flag: "relay" });
// I2 Freight (`freight: true`, which needs `process: true`): tiers 3 to 6, may need process techs, never relay ones.
const freightTech = (...args) => Object.freeze({ ...tech(...args), flag: "freight" });
// The flags each run flag counts only with: a flagged tech may need techs of its own flag or of these.
const RESEARCH_FLAG_NEEDS = Object.freeze({ process: [], relay: ["process"], freight: ["process"] });

const RESEARCH_TECHS = Object.freeze([
  tech("hand-work", "Hand work", 0, [], { buildings: ["stockpile"] }, "Gather by hand and keep it in a stockpile."),
  tech("farming", "Farming", 0, [], { buildings: ["farm", "field"] }, "Plant seed so the crew stops living on berries."),
  // Tiers 1 and 2 carry a camp trial's days: with `earlyResearch: true` (New Colony since 2026-11-29) the crew tries
  // each out at the stockpile (frontier/projects.js); without it they are known, as before. Crew time only, no samples.
  tech("carpentry", "Carpentry", 1, ["hand-work"], { buildings: ["bench"], recipes: ["boards"] }, "Cut wood into boards at a bench.", {}, 0.3),
  tech("charcoal", "Charcoal", 1, ["hand-work"], { buildings: ["charcoal"], recipes: ["charcoal"] }, "Burn wood slowly into fuel.", {}, 0.3),
  tech("smelting", "Smelting", 1, ["charcoal", "carpentry"], { buildings: ["furnace"], recipes: ["alloy", "fittings", "replacement"] }, "Smelt ore into alloy for fittings and tool kits.", {}, 0.4),
  tech("fired-clay", "Fired clay", 1, ["hand-work"], { buildings: ["kiln"], recipes: ["bricks"] }, "Fire clay into bricks.", {}, 0.3),
  tech("glass", "Glass", 1, ["fired-clay"], { buildings: ["glassworks"], recipes: ["glass"] }, "Melt shore sand into panes.", {}, 0.4),
  tech("salvage", "Salvage", 1, ["smelting"], { buildings: ["salvage"], recipes: ["radio-parts"] }, "Strip ruin scrap into radio parts.", {}, 0.3),
  tech("power", "Power", 2, ["smelting"], { buildings: ["generator", "pole"] }, "Burn charcoal for power and carry it on poles.", {}, 0.5),
  tech("belts", "Belts", 2, ["power"], { buildings: ["fuel-belt", "splitter", "wood-feed"] }, "Move fuel by belt instead of by hand.", {}, 0.5),
  tech("workshop", "Workshop", 2, ["power"], { buildings: ["workshop", "carpentry-shop", "lab"], recipes: ["shop-kit", "drive", "instruments"] }, "Powered work: the drive, kits, lab instruments, the field lab and the upgraded bench.", {}, 0.6),
  tech("goods", "Crew goods", 1, ["carpentry", "farming"], { buildings: ["joinery", "loom", "press", "kitchen", "jetty"], recipes: ["furniture", "clothing", "paper", "lamp-oil", "stew", "fish-stew"] }, "Furniture, clothes, paper, lamp oil and stew keep the crew well.", {}, 0.4),
  // Shelters are stone and clay, so Housing needs only Farming: cabins and the bunkhouse wait on bricks and glass anyway.
  tech("housing", "Housing", 2, ["hand-work", "farming"], { buildings: ["shelter", "cabin", "bunkhouse"] }, "Shelters, cabins and the bunkhouse let the crew grow.", {}, 0.4),
  tech("camp", "Frontier camp", 2, ["hand-work", "smelting"], { buildings: ["waystation", "trade-post"] }, "New districts and a post for the caravan.", {}, 0.4),
  tech("drainage", "Drainage", 3, ["farming", "fired-clay"], { abilities: ["drain"] },
    "Marsh and sand beside camp become field ground.", { Clay: 4, Sand: 4, Reeds: 4 }, 1.5),
  tech("coppicing", "Coppicing", 3, ["carpentry", "farming"], { abilities: ["coppice"] },
    "Planted stands regrow faster and give more wood for goods.", { Wood: 6, Boards: 2 }, 1),
  tech("radio-repair", "Radio repair", 3, ["salvage", "power"], { buildings: ["radio-mast"] },
    "A radio mast spends radio parts: caravans are heard a day earlier.", { "Radio parts": 2, Fittings: 2 }, 2),
  tech("field-survey", "Field survey", 3, ["camp"], { buildings: ["scout-post"] },
    "A scout post sends idle hands out to reveal the map.", { Boards: 4, Glass: 2 }, 1.5),
  // I1 Process tier 4 (`process: true`): each about 3 to 5 lab days.
  processTech("water-works", "Water works", 4, ["drainage"], { buildings: ["shore-pump", "pipe", "water-tank"], abilities: ["irrigate"] },
    "A shore pump, pipes and tanks bring water to the fields and the kitchen.", { Clay: 6, Sand: 4 }, 3),
  processTech("wood-distilling", "Wood distilling", 4, ["coppicing", "water-works"], { buildings: ["retort", "tar-tank"] },
    "A retort makes more charcoal from the same wood, with tar on the side.", { Wood: 10, Boards: 4 }, 3.5),
  processTech("tar-works", "Tar works", 4, ["wood-distilling"], { recipes: ["felt", "insulated-wire"] },
    "Tar seals roofing felt for dry roofs and coats wire for long power lines.", { Reeds: 6, Wood: 6 }, 3),
  processTech("line-work", "Line work", 4, ["power", "tar-works"], { buildings: ["line-pole", "pylon"] },
    "Line poles and pylons on insulated wire carry power to a pump the camp stakes cannot reach.", { Fittings: 4, Boards: 4 }, 4),
  processTech("leaching", "Leaching", 4, ["water-works"], { buildings: ["ash-pan", "leach"], recipes: ["ash", "grit", "grit-bricks"] },
    "Generator ash and water make lye and grit: lye for soap, and bricks that need less clay.", { Clay: 4, Glass: 2 }, 3),
  processTech("wash-house", "Wash house", 4, ["leaching"], { buildings: ["wash-house"], recipes: ["soap"] },
    "Warm water and soap after a shift, and a place to meet in the evening.", { Boards: 6, Glass: 2 }, 3),
  processTech("storage-cells", "Storage cells", 4, ["radio-repair", "leaching"], { buildings: ["cell-bench", "battery-bank"], recipes: ["cell"] },
    "Cells store spare watts so the workshop and pump ride out a brownout.", { Glass: 4, "Radio parts": 2, Fittings: 2 }, 5),
  // M6.5 Relay tier 5 (`relay: true`): the lab fetches only raw deposits and stockpiled crafts, so Signal work's wire sample is Fittings.
  relayTech("relay-survey", "Relay survey", 5, ["radio-repair", "field-survey"], { abilities: ["relay-survey"] },
    "Read the relay's beacon and shore up its footing.", { "Radio parts": 2, Boards: 4 }, 3),
  relayTech("signal-work", "Signal work", 5, ["relay-survey", "storage-cells", "line-work"], { abilities: ["signal-work"] },
    "Buy Signal valves from the caravan and build the relay's transmitter.", { "Radio parts": 4, Glass: 4, Fittings: 2 }, 6),
  // I2 Freight (`freight: true`): roads and carts early, the wagon late, canals after the relay (docs/context/freight.md).
  freightTech("roads", "Roads", 3, ["fired-clay", "camp"], { buildings: ["road"] },
    "Gravel on the most walked tiles: the crew walks half again as fast there.", { Stone: 6, Clay: 2 }, 1),
  freightTech("cartwright", "Cartwright", 3, ["carpentry", "smelting"], { buildings: ["cart-shed"], recipes: ["handcart"] },
    "Handcarts carry twice a load on long hauls.", { Boards: 4, Fittings: 2 }, 1.5),
  freightTech("bridges", "Bridges", 4, ["roads", "coppicing"], { buildings: ["bridge"] },
    "Timber bridges cut long walks round rivers and lakes.", { Boards: 6, Fittings: 2 }, 3),
  freightTech("second-camp", "Second camp", 4, ["roads", "housing", "field-survey"], { buildings: ["outpost"] },
    "A depot, shelter and campfire at a far deposit, where some of the crew live and work.", { Boards: 4, Stone: 6 }, 3),
  freightTech("motor-works", "Motor works", 5, ["tar-works", "workshop", "roads"],
    { buildings: ["still", "spirit-tank", "motor-depot"], recipes: ["spirit", "wagon"] },
    "Spirit distilled from tar runs a motor wagon on the roads.", { Fittings: 4, "Radio parts": 2, Glass: 2 }, 6),
  freightTech("canal", "Canal freight", 6, ["bridges", "motor-works", "water-works"], { buildings: ["landing", "canal-cut"], recipes: ["barge"] },
    "Barges carry big loads across water between landings.", { Boards: 6, Fittings: 2 }, 5),
]);

// The tree for a set of run flags, one frozen list per set (so a run hands out the same list each call).
const RESEARCH_TREES = new Map();
const researchTreeFor = flags => {
  const key = flags.join(" ");
  if (!RESEARCH_TREES.has(key)) RESEARCH_TREES.set(key, Object.freeze(RESEARCH_TECHS.filter(row => !row.flag || flags.includes(row.flag))));
  return RESEARCH_TREES.get(key);
};

const researchKnownTech = row => row.tier <= RESEARCH_KNOWN_TIER;
// A tier 1 or 2 tech: known in runs without `earlyResearch`, tried out at camp in runs with it.
const researchTrialTech = row => row.tier > 0 && row.tier <= RESEARCH_KNOWN_TIER;

// Every problem with a tech list, as plain sentences (empty when the registry is sound). Read only:
// the defaults check the live registry; the test passes forged rows to prove each check fires.
function researchProblems(techs = RESEARCH_TECHS, content = {}) {
  const items = new Set((content.items ?? CONTENT_ITEMS).map(row => row.id));
  const recipeRows = content.recipes ?? CONTENT_RECIPES;
  const recipes = new Set(recipeRows.map(row => row.id));
  const buildingRows = content.buildings ?? CONTENT_BUILDINGS;
  const buildings = new Set(buildingRows.map(row => row.id));
  // Content a tier 3 tech teaches (ticket 8 on; recipes from I1 Process ticket 5): it must be locked behind that very tech.
  const learned = new Map([...buildingRows.filter(row => row.learned).map(row => ["building " + row.id, row.learned]),
    ...recipeRows.filter(row => row.learned).map(row => ["recipe " + row.id, row.learned])]);
  const abilities = new Set((content.abilities ?? RESEARCH_ABILITIES).map(row => row.id));
  const planned = content.planned ?? RESEARCH_PLANNED;
  const plannedIds = kind => new Set(planned.filter(entry => entry.kind === kind).map(entry => entry.id));
  const plannedBuildings = plannedIds("building");
  const plannedRecipes = plannedIds("recipe");
  const problems = [];
  const byId = new Map();
  for (const row of techs) {
    if (byId.has(row.id)) problems.push(`${row.id}: id repeats`);
    byId.set(row.id, row);
  }
  const lockedBy = new Map();
  const unlockedBy = new Map();
  for (const row of techs) {
    if (!(row.why?.length > 10)) problems.push(`${row.id}: needs a why`);
    for (const need of row.needs) {
      const other = byId.get(need);
      if (!other) problems.push(`${row.id}: needs unknown tech ${need}`);
      else if (other.tier > row.tier) problems.push(`${row.id}: needs ${need} of a higher tier`);
    }
    for (const item of Object.keys(row.samples)) if (!items.has(item)) problems.push(`${row.id}: unknown sample item ${item}`);
    const known = researchKnownTech(row);
    if (row.tier === 0 && (Object.keys(row.samples).length || row.work)) problems.push(`${row.id}: a tier 0 tech takes no samples or lab work`);
    if (row.tier > 0 && !(row.work > 0)) problems.push(`${row.id}: a project needs lab work`);
    if (researchTrialTech(row) && Object.keys(row.samples).length) problems.push(`${row.id}: a camp trial takes no samples`);
    if (row.tier > RESEARCH_KNOWN_TIER && !Object.keys(row.samples).length) problems.push(`${row.id}: a lab project needs samples`);
    const { buildings: b = [], recipes: r = [], abilities: a = [] } = row.unlocks;
    if (!b.length && !r.length && !a.length) problems.push(`${row.id}: unlocks nothing`);
    for (const id of b) if (!buildings.has(id) && !plannedBuildings.has(id)) problems.push(`${row.id}: unknown building ${id}`);
    for (const id of r) if (!recipes.has(id) && !plannedRecipes.has(id)) problems.push(`${row.id}: unknown recipe ${id}`);
    // A flagged tech is left out of runs without its flag, so nothing else may need it, and known tiers are never flagged.
    if (row.flag !== undefined && (known || !(row.flag in RESEARCH_FLAG_NEEDS))) problems.push(`${row.id}: only a tier 3+ tech takes a run flag, and only process, relay or freight`);
    for (const need of row.needs) {
      const flag = byId.get(need)?.flag;
      if (flag && flag !== row.flag && !RESEARCH_FLAG_NEEDS[row.flag]?.includes(flag)) problems.push(`${row.id}: needs ${need}, which only ${flag} runs have`);
    }
    for (const id of a) if (!abilities.has(id)) problems.push(`${row.id}: unknown ability ${id}`);
    // Keys carry the kind: the charcoal pit and the charcoal recipe share an id.
    for (const id of [...b.map(id => "building " + id), ...r.map(id => "recipe " + id), ...a.map(id => "ability " + id)]) {
      if (unlockedBy.has(id)) problems.push(`${id}: unlocked by both ${unlockedBy.get(id)} and ${row.id}`);
      unlockedBy.set(id, row.id);
      if (!known) lockedBy.set(id, row.id);
    }
  }
  // Cycles: a tech may need one of its own tier, so the tier check alone cannot catch them.
  const state = new Map();
  const visit = (id, path) => {
    if (state.get(id) === "done" || !byId.has(id)) return;
    if (state.get(id) === "open") { problems.push(`cycle: ${[...path, id].join(" > ")}`); return; }
    state.set(id, "open");
    for (const need of byId.get(id).needs) visit(need, [...path, id]);
    state.set(id, "done");
  };
  for (const row of techs) visit(row.id, []);
  // Nothing built today is locked: every content building and recipe belongs to a known tech.
  for (const id of [...[...buildings].map(id => "building " + id), ...[...recipes].map(id => "recipe " + id)]) {
    if (!unlockedBy.has(id)) problems.push(`${id}: no tech sums it up`);
    else if (learned.has(id)) { if (lockedBy.get(id) !== learned.get(id)) problems.push(`${id}: should be learned with ${learned.get(id)}`); }
    else if (lockedBy.has(id)) problems.push(`${id}: exists today but is locked behind ${lockedBy.get(id)}`);
  }
  // A lock with no tech: every planned content row and ability waits on a tech that teaches it.
  for (const entry of [...planned, ...[...abilities].map(id => ({ id, kind: "ability" }))]) {
    if ({ building: buildings, recipe: recipes }[entry.kind]?.has(entry.id)) problems.push(`${entry.id}: planned but already built; drop its planned line`);
    if (!lockedBy.has(entry.kind + " " + entry.id)) problems.push(`${entry.id}: locked with no tech to unlock it`);
  }
  return problems;
}

// M6 Research ticket 2 `research-locks`. With `research: true` the colony keeps the techs it knows
// (`research.known`, saved). Without `earlyResearch` the known tiers are always known, so only content a
// tier 3+ tech unlocks waits; with it (New Colony) tier 1 and 2 content waits on its camp trial too. Every gate asks `available(id, kind)`: the build
// menu greys a locked kind with "Needs Drainage.", blueprints refuse it, crew proposals skip it
// (through `buildVetoed`), and a new recipe or ability checks it where the crew would pick it.
const RESEARCH_KINDS = Object.freeze({ building: "buildings", recipe: "recipes", ability: "abilities" });

frontierMixin(FrontierColony, class {
  researchOn() { return this.configuration.research === true; }

  // I1 Process ticket 2: `process: true` adds the tier 4 techs (docs/context/process.md).
  processOn() { return this.configuration.process === true; }

  // M6.5 Relay ticket 2: `relay: true` adds the tier 5 techs; it counts only with process on (they need tier 4 techs).
  relayOn() { return this.processOn() && this.configuration.relay === true; }

  // I2 Freight ticket 1: `freight: true` adds the freight techs; like relay it counts only with process on.
  freightOn() { return this.processOn() && this.configuration.freight === true; }

  // The registry the locks read; one place, so a test can forge a lock on today's content. A flagged tech joins only
  // runs with its flag on (RESEARCH_FLAG_NEEDS, checked by researchProblems).
  researchTechs() {
    return researchTreeFor([this.processOn() && "process", this.relayOn() && "relay", this.freightOn() && "freight"].filter(Boolean));
  }

  // 2026-11-29: `earlyResearch: true` starts a colony with only tier 0 (hand work and farming); tiers 1 and 2 are camp
  // trials (frontier/projects.js). Runs and saves without it know every tier up to 2, as before.
  earlyResearchOn() { return this.researchOn() && this.configuration.earlyResearch === true; }

  // Known from the start in this run.
  researchStartKnown(row) { return this.earlyResearchOn() ? row.tier === 0 : researchKnownTech(row); }

  // A tech this run tries out at camp rather than at the field lab.
  researchTrial(row) { return Boolean(row) && this.earlyResearchOn() && researchTrialTech(row); }

  // The techs known at the start.
  researchStart() { return this.researchTechs().filter(row => this.researchStartKnown(row)).map(row => row.id); }

  // The saved research state, made on first use: the techs known, the project picked (ticket 4), the project under
  // way and what learned projects used up (ticket 5, frontier/projects.js).
  researchState() {
    this.research ??= { known: this.researchStart(), pick: null, project: null, used: {} };
    return this.research;
  }

  // M6 Research ticket 4: the project the operator picked (the Research pane, ticket 6, and the crew's own pick,
  // ticket 7, call this; `by` is who picked, for the crew's question card). A pick is a tech not yet known whose needs are all known. The crew builds the field lab
  // once a project is picked (frontier/field-lab.js). Returns { ok } or { ok: false, reason }.
  pickResearch(techId, by = "operator") {
    if (!this.researchOn()) return { ok: false, reason: "Research is off in this run." };
    const row = this.researchTechs().find(entry => entry.id === techId);
    if (!row) return { ok: false, reason: "There is no such project." };
    if (!this.researchPickable(row)) return { ok: false, reason: this.knows(row.id) ? `${row.label} is known already.`
      : this.researchTrialsLeft() ? `${row.label} waits until the camp trials are done.` : `${row.label} needs ${row.needs.filter(need => !this.knows(need)).join(", ")} first.` };
    const state = this.researchState();
    if (state.project && state.pick !== row.id) return { ok: false, reason: `${this.projectPlace(this.projectRow(state.project), true)} is busy with ${this.projectRow(state.project).label}; it finishes first.` };
    // Ticket 7: a pick closes the crew's open research card (frontier/research-picks.js).
    this.closeResearchQuestion(row, by);
    if (state.pick === row.id) return { ok: true };
    state.pick = row.id;
    this.say("Camp", this.researchTrial(row) ? `Next project: ${row.label}. We will try it out at the stockpile.`
      : this.industry.lab ? `Next project: ${row.label}. ${row.why}` : `Next project: ${row.label}. We will need a field lab to study it.`);
    return { ok: true };
  }

  // Early research: a lab tech waits until every camp trial is learned, since the field lab needs them (a lab pick made
  // sooner would hold the pick slot with no lab to work it, and the trials would stop).
  researchPickable(row) {
    return Boolean(row) && !this.knows(row.id) && row.needs.every(need => this.knows(need)) && (this.researchTrial(row) || !this.researchTrialsLeft());
  }

  researchTrialsLeft() { return this.earlyResearchOn() && this.researchTechs().some(row => this.researchTrial(row) && !this.knows(row.id)); }

  // The picked tech row, or null.
  researchPick() {
    if (!this.researchOn()) return null;
    const id = this.researchState().pick;
    return id ? this.researchTechs().find(row => row.id === id) ?? null : null;
  }

  knows(techId) {
    return !this.researchOn() || this.researchState().known.includes(techId);
  }

  // The tech that unlocks this building, recipe or ability and is not yet known, or null.
  researchLock(id, kind = "building") {
    if (!this.researchOn()) return null;
    const list = RESEARCH_KINDS[kind];
    const row = this.researchTechs().find(entry => entry.unlocks[list]?.includes(id));
    return row && !this.knows(row.id) ? row : null;
  }

  available(id, kind = "building") { return this.researchLock(id, kind) === null; }

  // What the build menu and the queue say about a locked entry, or null.
  researchNeed(id, kind = "building") {
    const row = this.researchLock(id, kind);
    return row ? `Needs ${row.label}.` : null;
  }

  // Does a building of this kind stand (commissioned) on the map? A save loaded with research on
  // counts a tech as known when one of its buildings already stands.
  researchStands(id) {
    const lists = { field: this.fields, shelter: this.shelters, cabin: this.cabins, bunkhouse: this.bunkhouses, pole: this.polesOf("short"),
      "line-pole": this.polesOf("line"), pylon: this.polesOf("pylon") };
    const single = { stockpile: this.project, farm: this.farm, bench: this.bench, workshop: this.workshop, generator: this.power.generator,
      waystation: this.district?.site, "trade-post": this.market?.post, "carpentry-shop": this.upkeep.shop ? this.bench : null, "radio-mast": this.industry.mast, "scout-post": this.industry.scout,
      "shore-pump": this.industry.pump, "water-tank": this.industry.tank, "tar-tank": this.industry.tar, "ash-pan": this.industry.ash, "wash-house": this.industry.wash, "cell-bench": this.industry.cell, "battery-bank": this.industry.bank };
    const sites = lists[id] ?? [Object.hasOwn(single, id) ? single[id] : this.industry[id]];
    return sites.some(site => site?.status === "commissioned");
  }

  // Save check for `save.research` (schema 14, pick from 16, project and used from 17; older blocks gain them in
  // saveLegacy; the project and used are checked in saveProjects): known ids are registry techs, once each, in registry
  // order, with every known tier and every need met; the pick is null or a tech not known whose needs are known.
  validResearch(block) {
    const techs = this.researchTechs();
    const ids = techs.map(row => row.id);
    if (!block || typeof block !== "object" || Array.isArray(block) || Object.keys(block).join() !== "known,pick,project,used" || !Array.isArray(block.known)) return false;
    const known = new Set(block.known);
    const pick = techs.find(row => row.id === block.pick);
    return known.size === block.known.length && block.known.every(id => ids.includes(id))
      && block.known.every((id, index) => index === 0 || ids.indexOf(block.known[index - 1]) < ids.indexOf(id))
      && techs.every(row => !this.researchStartKnown(row) || known.has(row.id))
      && techs.every(row => !known.has(row.id) || row.needs.every(need => known.has(need)))
      && (block.pick === null || Boolean(pick) && !known.has(pick.id) && pick.needs.every(need => known.has(need)));
  }
});

// Load `save.research` after every site is placed (fromSave runs it last). Older saves (schema 13 and
// before) and research-off saves have none: a research run starts with every known tech.
function saveResearch(ctx) {
  const { run, save, valid } = ctx;
  if (!run.researchOn()) {
    valid(save.research === undefined, "research");
    return;
  }
  if (save.schemaVersion >= 14) valid(run.validResearch(save.research), "research");
  else valid(save.research === undefined, "research");
  const known = new Set(save.research?.known ?? run.researchStart());
  for (const row of run.researchTechs()) {
    const { buildings = [] } = row.unlocks;
    if (buildings.some(id => run.researchStands(id))) known.add(row.id);
  }
  // A pick whose tech now counts as known (one of its buildings stands) is done with, and so is its project: what it
  // held counts as used. saveProjects loaded the project and used.
  const pick = save.research?.pick ?? null;
  const project = run.research?.project ?? null;
  const used = { ...run.research?.used };
  if (project && known.has(pick)) for (const [item, count] of Object.entries(project.held)) if (count) used[item] = (used[item] ?? 0) + count;
  run.research = { known: run.researchTechs().map(row => row.id).filter(id => known.has(id)), pick: known.has(pick) ? null : pick,
    project: known.has(pick) ? null : project, used };
}
