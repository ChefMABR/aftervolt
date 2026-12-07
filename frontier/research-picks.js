"use strict";

// M6 Research ticket 7 `crew-picks`. With research on, once the field lab can be built (or stands) and nothing is picked,
// the crew asks on a question card: "Research next: Drainage or Radio repair?", each option with its reason read from
// the pressure ledger and the camp's measured gaps. Unanswered for RESEARCH_PICK_DAYS, the crew picks the one that
// answers its worst bottleneck and says why on the radio. "Not yet" holds the question off for RESEARCH_HOLD_DAYS.
// A pick in the Research pane while the card is open closes it. The card lives in continuity.questions (saved there,
// with the hold at `holds.research`), so no schema bump. `crewPicks: false` turns the card off (older suites pin it).
// Tinkerers prefer lab work: anyone else leaves a bench test or write-up shift to a free Tinkerer later in the order.
const RESEARCH_PICK_DAYS = 0.5;
// 2026-11-29: with early research the crew waits only a quarter day (the trials cost v8 4242 its third tier 3 tech).
const RESEARCH_PICK_DAYS_EARLY = 0.25;
const RESEARCH_HOLD_DAYS = 0.5;
const RESEARCH_OPTIONS = 2;
// Days a camp with no field ground stays short of crops before its crew turns to research (campStalled).
const FIELD_STALL_DAYS = 3;
const FIELD_STALL_EVERY = 600;
// 2026-11-29, `earlyResearch: true`: the order the crew tries the camp trials in, the order today's camp builds them
// (v8 4242: bench, pit, furnace, salvage bench, workshop and generator, then a shelter; kilns and goods later). No
// card: it just says so.
const RESEARCH_TRIAL_ORDER = Object.freeze(["carpentry", "charcoal", "smelting", "salvage", "power", "workshop", "housing", "fired-clay",
  "goods", "glass", "camp", "belts"]);

frontierMixin(FrontierColony, class {
  crewPicksOn() { return this.researchOn() && this.configuration.crewPicks !== false; }

  // The lab can be built or stands: the stations behind its bill are up (the pick is the only thing missing). A camp
  // that cannot grow (v8 5150 at 4 people: short of crops, no field ground, no shelter) asks with only the workshop up,
  // and its pick then calls the kiln and glassworks (labCallsStations, field-lab.js).
  researchPickReady() {
    if (this.industry.lab) return true;
    return this.available("lab") && this.workshop?.status === "commissioned"
      && (["kiln", "glassworks"].every(kind => this.industry[kind]?.status === "commissioned") || this.campStalled());
  }

  // No shelter, and short of crops with no field ground for FIELD_STALL_DAYS since the farm's last field (a site that
  // is missing for a moment while workers stand on it is not a stall). Reads saved state only. Asked only every
  // FIELD_STALL_EVERY ticks: the field ground check is a site search (tens of ms), and workers ask every tick.
  campStalled() {
    if (this.tick % FIELD_STALL_EVERY !== 0 || this.shelters.length || this.farm?.status !== "commissioned" || this.fields.some(field => field.status !== "commissioned")) return false;
    const since = Math.max(this.farm.commissionedTick ?? 0, ...this.fields.map(field => field.commissionedTick ?? 0));
    return this.tick - since >= FIELD_STALL_DAYS * this.dayTicks() * 60 && this.fieldGroundShort() > 0;
  }

  // Crops a day the crew is short while no field ground is left beside the farm (Drainage's bottleneck); 0 otherwise.
  fieldGroundShort() {
    if (this.farm?.status !== "commissioned" || this.fields.length >= FIELD_CAP || this.campFieldSite()) return 0;
    return this.householdsOn() ? this.householdFood().short : 0;
  }

  // How hard each pickable tech answers a bottleneck now: { row, score, why }, worst bottleneck first, then registry order.
  researchNeeds() {
    const rows = this.researchTechs().filter(row => this.researchPickable(row));
    const ledger = Object.fromEntries(this.pressureLedger().map(row => [row.id, row]));
    // Runs dry is a bottleneck; needs gathering is only a mild one (deposits in reach still cover it).
    const stock = (state, high) => state === "dry" ? high : state === "gathering" ? 1 : 0;
    const need = row => {
      if (row.unlocks.abilities?.includes("drain") && this.farm?.status === "commissioned" && this.fields.length < FIELD_CAP && !this.campFieldSite()) {
        const short = this.fieldGroundShort();
        return { score: short > 0 ? 4 : 3, why: `No field ground is left beside the farm${short > 0 ? `, and the crew is ${short} crops a day short` : ""}. Drained marsh and sand would take more fields.` };
      }
      if (row.unlocks.abilities?.includes("coppice") && stock(ledger.wood.state, 3)) {
        return { score: stock(ledger.wood.state, 3), why: `Wood ${ledger.wood.stateLabel}: ${ledger.wood.detail} Coppiced stands give more wood.` };
      }
      if (row.unlocks.buildings?.includes("radio-mast") && this.freeStock("Radio parts") > 0) {
        return { score: 2, why: `${this.freeStock("Radio parts")} radio parts sit unused in storage. A radio mast would spend them on earlier caravans.` };
      }
      if (row.unlocks.buildings?.includes("scout-post") && stock(ledger.ore.state, 3)) {
        return { score: stock(ledger.ore.state, 3), why: `Ore ${ledger.ore.stateLabel}: ${ledger.ore.detail} Scouts would find new ground.` };
      }
      // I1 Process ticket 3: pumped water irrigates fields and stretches the stew (frontier/water-works.js).
      if (row.unlocks.abilities?.includes("irrigate") && this.householdsOn() && this.householdFood().short > 0) {
        return { score: 2, why: `The crew is ${this.householdFood().short} meals a day short. Pumped water would irrigate the fields and stretch the stew.` };
      }
      // I1 Process ticket 4: a retort gets more charcoal from the same wood (frontier/retort.js).
      if (row.unlocks.buildings?.includes("retort") && stock(ledger.wood.state, 2)) {
        return { score: stock(ledger.wood.state, 2), why: `Wood ${ledger.wood.stateLabel}: ${ledger.wood.detail} A retort gets 3 charcoal from 4 wood, not 2 from 3.` };
      }
      // I1 Process ticket 5: a full tar tank stops the retort; Tar works dips the tar into felt (frontier/tar-goods.js).
      if (row.unlocks.recipes?.includes("felt") && this.tarTankLive() && this.fluidHeld("Tar") >= TAR_CAPACITY) {
        return { score: 2, why: "The tar tank is full, so the retort has stopped. Tar works dips the tar into roofing felt for the homes." };
      }
      // I1 Process ticket 7: grit bricks take less clay while the kiln waits for it (frontier/leaching.js).
      const kiln = this.industry.kiln;
      if (row.unlocks.recipes?.includes("grit-bricks") && kiln?.status === "commissioned" && kiln.batches < this.industryBatchTarget("kiln")
        && kiln.input + this.freeStock("Clay") < industryBatchIn("kiln")) {
        return { score: 2, why: "The kiln waits for clay. Leaching turns the generator's ash into grit, so bricks take 2 clay, not 3." };
      }
      // I2 Freight ticket 11: roads, carts, the second camp and the wagon when the walk is long (frontier/freight.js).
      return this.relayResearchNeed(row) ?? this.freightResearchNeed(row) ?? { score: 0, why: `Nothing presses on it yet. ${row.why}` };
    };
    return rows.map((row, index) => ({ row, index, ...need(row) }))
      .sort((a, b) => b.score - a.score || a.index - b.index).map(({ row, score, why }) => ({ row, score, why }));
  }

  // Once a sim minute (from step): ask what to research next while nothing is picked and the radio is free.
  // Camp trials are picked even with `crewPicks: false`: there is no choice to hand the operator.
  advanceResearchPicks() {
    if (!this.researchOn() || this.tick % 60 !== 0) return;
    const state = this.researchState();
    const questions = this.questionState();
    if (state.pick || state.project) return;
    if (this.crewTrialPick() || !this.crewPicksOn()) return;
    if (questions.open || questions.pending || (questions.holds.research ?? 0) > this.tick || !this.researchPickReady()) return;
    const needs = this.researchNeeds().slice(0, RESEARCH_OPTIONS);
    if (!needs.length) return;
    const [best] = needs;
    const from = this.workers.find(worker => this.hasTrait(worker, "tinkerer"))?.name
      ?? this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name;
    const names = needs.map(entry => entry.row.label);
    this.poseQuestion({ goal: null, kind: "research", from, recommended: 0,
      text: `Research next: ${names.join(" or ")}? ${needs.map(entry => `${entry.row.label}: ${entry.why}`).join(" ")}`,
      options: [...needs.map(entry => ({ action: "research", tech: entry.row.id, label: `Research ${entry.row.label}`, why: entry.why })),
        { action: "later", label: "Not yet" }] },
    `We will start on ${best.row.label} unless you say otherwise.`);
    questions.open.deadline = this.tick + Math.round(this.dayTicks() * 60 * (this.earlyResearchOn() ? RESEARCH_PICK_DAYS_EARLY : RESEARCH_PICK_DAYS));
  }

  // A camp trial the crew can start is picked at once, in RESEARCH_TRIAL_ORDER, with a line on the radio (no card:
  // there is nothing to weigh yet). Every trial comes before any lab project. Returns whether it picked.
  crewTrialPick() {
    const id = RESEARCH_TRIAL_ORDER.find(tech => {
      const row = this.researchTechs().find(entry => entry.id === tech);
      return this.researchTrial(row) && this.researchPickable(row);
    });
    if (!id) return false;
    return this.pickResearch(id, "crew").ok;
  }

  // The deadline passed: the crew takes its own pick and says why.
  crewResearchPick(open) {
    const option = open.options[open.recommended];
    this.say(open.from, `No answer, so we start on ${option.label.replace(/^Research /, "")}. ${option.why}`);
    if (!this.pickResearch(option.tech, "crew").ok) this.closeQuestion(open, open.recommended, "crew");
  }

  // The operator answered the card: a project, or not yet (held off half a day).
  answerResearch(open, choice) {
    const option = open.options[choice];
    this.say("Operator", `${option.label}.`);
    if (option.action === "research" && this.pickResearch(option.tech).ok) return true;
    if (option.action === "later") this.questionState().holds.research = this.tick + Math.round(this.dayTicks() * 60 * RESEARCH_HOLD_DAYS);
    this.closeQuestion(open, choice, "operator");
    return true;
  }

  // A pick (from the pane, the card or the crew) closes an open research card, with the tech it took.
  closeResearchQuestion(row, by) {
    const open = this.continuity.questions?.open;
    if (open?.kind !== "research") return;
    this.closeQuestion(open, open.options.findIndex(option => option.tech === row.id), by, `Research ${row.label}`);
  }

  // Tinkerers prefer lab work: a free Tinkerer later in this tick's order who may take the shift takes it instead.
  labLeftToTinkerer(worker, stage) {
    if (this.hasTrait(worker, "tinkerer")) return false;
    const lab = this.projectSite(this.projectRow());
    // A Tinkerer the operator keeps to other work (a focus) would leave the shift too, so it is not left to them.
    const fits = other => this.hasTrait(other, "tinkerer") && this.freeHand(other) && [null, "craft"].includes(this.focusOf(other))
      && this.route(other.tile, lab.entrance) !== null
      && (stage === "bench" ? this.mayBenchTest(other) : this.mayWriteUp(other));
    if (!this.workers.slice(this.workers.indexOf(worker) + 1).some(fits)) return false;
    this.traitChoice(worker, "they left a lab shift to a Tinkerer.");
    return true;
  }

  // Save check for a research card (with the other question checks, frontier/questions.js): only with crew picks on,
  // registry techs, once each, and "Not yet" last.
  validResearchQuestion(open) {
    const techs = open?.options?.filter(option => option.action === "research") ?? [];
    if (open?.kind !== "research") return !techs.length && !open?.options?.some(option => option.action === "later");
    const ids = techs.map(option => option.tech);
    return this.crewPicksOn() && open.goal === null && techs.length >= 1 && techs.length <= RESEARCH_OPTIONS
      && open.options.length === techs.length + 1 && open.options.at(-1).action === "later" && new Set(ids).size === ids.length
      && ids.every(id => this.researchTechs().some(row => row.id === id && !researchKnownTech(row)));
  }
});
