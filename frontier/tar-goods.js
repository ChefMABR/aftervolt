"use strict";

// I1 Process ticket 5 `tar-goods` (with `process: true`; plan in docs/context/process.md). Once Tar works is known the
// tar tank doubles as a dipping vat: its operator dips reeds into roofing felt or fittings into insulated wire
// (TAR_DIPS), each batch taking its tar from the tank as it goes on (tar is never carried). Like the loom, the tank
// keeps what its next batch makes in `site.weave` and counts batches by product in `site.woven`; the product changes
// only while the tank's input and output are empty.
// - Roofing felt: each cabin and bunkhouse owes its rolls (feltRolls) until its roof is under felt. The rolls come out
//   of a stockpile at once (like a roof mend's boards, frontier/rehousing.js) and one worker walks to the door and lays
//   them (job stage `roof`, purpose `felt`, ROOF_MEND_WORK). A felt roof wears FELT_WEAR_DAYS, not ROOF_WEAR_DAYS, and
//   with stakes on its people are happier (FELT_MORALE). A felt roof that leaks takes felt before boards when the
//   store has it; one mended with boards owes felt again.
// - Insulated wire: made only when owed: the bills of line poles and pylons (`wireOwed`, frontier/pole-tiers.js).
// - The full tank (the plan's open question, decided in this ticket): while felt is owed the crew resolves it itself,
//   since dipping drains the tank. Once every roof is under felt and the tank fills, the crew asks on a card: dip
//   FELT_SPARE spare rolls (its own pick: spare rolls re-felt worn roofs later), or let the retort rest (the pit burns,
//   as before) and not ask again for TAR_HOLD_DAYS. A second tank only puts the stop off, and the caravan has no
//   fluid trade, so neither is offered (BACKLOG has selling tar).
// State `colony.tarGoods`, saved as `save.tarGoods` only with process on: `felted` (home id to the tick its felt went
// on), `felting` (home ids whose rolls are paid and wait for a worker), `laid` (rolls taken for roofs) and `spare`
// (rolls the crew keeps in store beyond what roofs owe). Everything here reads saved state, so a load decides the same.
const FELT_WEAR_DAYS = 20;
const FELT_MORALE = 5;
const FELT_SPARE = 4;
const FELT_SPARE_CAP = 8;
const TAR_HOLD_DAYS = 1;

frontierMixin(FrontierColony, class {
  tarWorksOn() { return this.processOn() && this.researchOn() && this.available("felt", "recipe"); }

  // A new tar tank dips felt first (every tank stands in a research run).
  tarRecord() { return { weave: TAR_WEAVES[0], woven: Object.fromEntries(TAR_WEAVES.map(weave => [weave, 0])) }; }

  // Cabins and bunkhouses take felt; a plain shelter's roof stays as it is.
  feltHome(site) {
    if (site?.status !== "commissioned") return false;
    return site.kind === "bunkhouse" || this.cabins[this.shelters.indexOf(site)]?.status === "commissioned";
  }

  feltRolls(site) { return site.kind === "bunkhouse" ? 2 : 1; }

  // The roof's last mend was felt (it may have worn since).
  feltRoof(site) {
    const at = site ? this.tarGoods.felted[site.id] : undefined;
    return at !== undefined && at >= (this.rehousing.roofs[site.id] ?? 0);
  }

  // Homes that owe felt: not under sound felt, and nothing paid for them yet (felt or boards).
  feltOwedHomes() {
    if (!this.tarWorksOn()) return [];
    return this.homeSites().filter(site => this.feltHome(site) && !(this.feltRoof(site) && !this.roofLeaks(site))
      && !this.tarGoods.felting.includes(site.id) && !this.rehousing.mending.includes(site.id));
  }

  dipping(weave) {
    const tar = this.industry.tar;
    return Number(tar?.weave === weave && this.industryOperator("tar")?.job.started === true);
  }

  // Rolls or coils in hand: stored, carried, in the tank's output or being dipped.
  tarGoodsHeld(weave) {
    const tar = this.industry.tar;
    return this.stored(weave) + this.carriedItem(weave) + (tar?.weave === weave ? tar.output : 0) + this.dipping(weave) * TAR_DIP_OUT;
  }

  // Felt the roofs still owe, plus the spare rolls kept, less what is in hand.
  feltOwed() {
    if (!this.tarWorksOn()) return 0;
    // I2 Freight ticket 10: the barge's felt too (frontier/canal.js).
    const rolls = this.feltOwedHomes().reduce((sum, site) => sum + this.feltRolls(site), 0) + this.tarGoods.spare + this.canalOwed("Roofing felt");
    return Math.max(0, rolls - this.tarGoodsHeld("Roofing felt"));
  }

  tarOwes(weave) {
    return Math.ceil((weave === "Roofing felt" ? this.feltOwed() : this.tarWorksOn() ? this.wireOwed() : 0) / TAR_DIP_OUT);
  }

  // The item the tank is fed with for its current dip.
  dipInput() { return TAR_DIPS[this.industry.tar?.weave ?? TAR_WEAVES[0]].input; }

  tarDue() { return TAR_WEAVES.reduce((sum, weave) => sum + this.tarOwes(weave), 0); }

  // Batches the tank has dipped and is owed, of either product (plannedBatchTarget).
  tarBatchTarget() {
    const tar = this.industry.tar;
    if (!tar?.woven) return 0;
    return tar.batches + this.dipping(tar.weave) + this.tarDue();
  }

  // Before a dip (chooseIndustryWork): switch the product while the tank is empty (felt first), and say whether the
  // product is owed and the tank holds its tar. Input left for a product nobody owes now is made up into one more
  // batch, so the tank empties and can switch.
  tarReady() {
    const tar = this.industry.tar;
    if (!this.tarWorksOn() || !tar?.woven) return false;
    const running = this.industryOperator("tar")?.job.started === true;
    if (!running && !tar.input && !tar.output && !this.industryClaims("tar", "industry-input") && !this.industryClaims("tar", "industry-store")) {
      // I2 Freight ticket 11: while a relay pylon waits for wire, wire goes before felt (roofs on v8 197 took every drop
      // and the relay line stayed down past day 90).
      const relayWire = this.relayPylons?.().some(pole => pole.status === "supplying") && this.tarOwes(POLE_WIRE) > 0;
      const weave = (relayWire ? [POLE_WIRE, ...TAR_WEAVES.filter(entry => entry !== POLE_WIRE)] : TAR_WEAVES).find(entry => this.tarOwes(entry) > 0) ?? tar.weave;
      if (weave !== tar.weave) {
        tar.weave = weave;
        this.say("Camp", `The tar tank is set to dip ${weave.toLowerCase()}.`);
      }
    }
    const leftover = tar.input > 0 || this.industryClaims("tar", "industry-input") > 0;
    const owed = this.tarOwes(tar.weave) > 0 || leftover && this.tarDue() > 0;
    return owed && (running || this.fluidHeld("Tar") >= TAR_DIPS[tar.weave].tar);
  }

  // The dip goes on (crew.js): its tar is taken, or the job is dropped before any input is spent.
  startDip() {
    const dip = TAR_DIPS[this.industry.tar.weave];
    return this.tarReady() && this.fluidUse("Tar", dip.tar, dip.use);
  }

  // The tank's line in the industry view.
  tarTankStatus() {
    const held = `Holds ${this.fluidHeld("Tar")} of ${TAR_CAPACITY} tar.`;
    const tar = this.industry.tar;
    if (!this.tarWorksOn() || !tar?.woven) return held;
    const operator = this.industryOperator("tar");
    const product = tar.weave.toLowerCase();
    if (operator?.job.started) return `${held} ${operator.name} is dipping ${product}.`;
    if (!this.tarDue()) return `${held} No felt or wire is owed.`;
    if (this.fluidHeld("Tar") < TAR_DIPS[tar.weave].tar) return `${held} Waiting for tar to dip ${product}.`;
    return tar.input < TAR_DIP_IN ? `${held} Waiting for ${this.dipInput().toLowerCase()} to dip.` : `${held} Waiting for an available operator.`;
  }

  // Said when the retort fills the tank (frontier/retort.js).
  tarFullLine() {
    return this.tarWorksOn() ? "The tar tank is full. The retort stops until felt is dipped from it, and the pit burns meanwhile."
      : "The tar tank is full. The retort stops and the pit burns the charcoal again.";
  }

  // Every half minute, before the roof mends: pay the felt for each home the store stretches to (a leaking one first),
  // then ask about a full tank nothing drains.
  advanceTarGoods() {
    if (!this.tarWorksOn() || this.tick % 30 !== 0) return;
    const homes = this.feltOwedHomes().sort((a, b) => Number(this.roofLeaks(b)) - Number(this.roofLeaks(a)));
    for (const site of homes) {
      const rolls = this.feltRolls(site);
      if (this.freeStock("Roofing felt") < rolls) continue;
      for (let index = 0; index < rolls; index++) this.takeStored("Roofing felt");
      this.tarGoods.felting.push(site.id);
      this.tarGoods.laid += rolls;
      this.say("Camp", `Felt is set aside for the roof of ${this.homeLabel(site)}.`);
    }
    this.askTarFull();
  }

  // The tank is full and nothing owes felt or wire: ask whether to dip spare felt or let the retort rest.
  askTarFull() {
    const questions = this.questionState();
    const tar = this.industry.tar;
    if (this.fluidHeld("Tar") < TAR_CAPACITY || tar?.status !== "commissioned" || this.tarDue() > 0
      || this.tarGoods.spare + FELT_SPARE > FELT_SPARE_CAP || questions.open || questions.pending
      || this.tick < questions.restUntil || (questions.holds.tar ?? 0) > this.tick) return;
    const from = this.industryOperator("retort")?.name ?? this.workers.find(worker => !worker.job)?.name ?? this.workers[0].name;
    this.poseQuestion({ goal: null, kind: "tar", from, recommended: 0,
      text: "The tar tank is full and no roof needs felt, so the retort has stopped. Dip spare felt for when the roofs wear, or let the retort rest while the pit burns?",
      options: [{ action: "felt", label: `Dip ${FELT_SPARE} spare rolls` }, { action: "idle", label: "Let the retort rest" }] },
    "We dip the spare felt unless you say otherwise.");
  }

  // The card's answer, the operator's or (unanswered) the crew's own pick. The caller closes the card.
  settleTar(open, choice, by) {
    if (open.options[choice].action === "felt") {
      this.tarGoods.spare += FELT_SPARE;
      if (by === "crew") this.say(open.from, `No answer, so we dip ${FELT_SPARE} spare rolls of felt and the retort runs again.`);
    } else {
      this.questionState().holds.tar = this.tick + Math.round(this.dayTicks() * 60 * TAR_HOLD_DAYS);
    }
    this.continuity.dirty = "tar tank full answered";
  }

  // Save check for a tar card (with the other question checks, frontier/questions.js).
  validTarQuestion(open) {
    const actions = open?.options?.map(option => option.action) ?? [];
    if (open?.kind !== "tar") return !actions.some(action => ["felt", "idle"].includes(action));
    return this.processOn() && open.goal === null && actions.join() === "felt,idle";
  }

  // One worker walks to a home whose felt is paid and lays it.
  chooseFeltWork(worker) {
    if (!this.tarGoods.felting.length) return false;
    const site = this.homeSites().find(entry => this.tarGoods.felting.includes(entry.id)
      && !this.workers.some(other => other.job?.stage === "roof" && other.job.site === entry.id));
    if (!site || this.route(worker.tile, site.entrance) === null) return false;
    worker.job = { stage: "roof", purpose: "felt", tile: [...site.entrance], site: site.id, work: 0 };
    return true;
  }

  finishFelt(worker) {
    const id = worker.job.site;
    worker.job = null;
    const index = this.tarGoods.felting.indexOf(id);
    if (index < 0) return;
    this.tarGoods.felting.splice(index, 1);
    this.tarGoods.felted[id] = this.tick;
    const site = this.homeSites().find(entry => entry.id === id);
    this.note("felt-laid", worker, { site: id });
    this.say(worker.name, `The roof of ${this.homeLabel(site)} is under felt now. It will stay dry a long while.`);
  }

  // Save check, after the retort: felt roofs and paid felt name built cabins and bunkhouses, each felt job a home whose
  // felt is paid; every roll and coil dipped is in the tank, a stockpile, a cart, on a roof or in a pole's bill; every
  // unit of tar a dip took went on a batch; the tank's dips are counted by product.
  loadTarGoods(ctx) {
    const { harvested, record, save, tick, valid, whole } = ctx;
    if (!this.processOn()) {
      valid(save.tarGoods === undefined, "tar goods record");
      return;
    }
    // A save from before ticket 5 has no record: no felt yet.
    const saved = save.tarGoods ?? { felted: {}, felting: [], laid: 0, spare: 0 };
    const homes = new Map(this.homeSites().filter(site => this.feltHome(site)).map(site => [site.id, site]));
    valid(record(saved) && Object.keys(saved).join() === "felted,felting,laid,spare" && record(saved.felted) && Array.isArray(saved.felting)
      && Object.entries(saved.felted).every(([id, at]) => homes.has(id) && whole(at) && at <= tick)
      && saved.felting.every(id => homes.has(id)) && new Set(saved.felting).size === saved.felting.length
      && whole(saved.laid) && whole(saved.spare) && saved.spare <= FELT_SPARE_CAP && saved.spare % FELT_SPARE === 0
      && (this.tarWorksOn() || !saved.laid && !saved.spare && !saved.felting.length && !Object.keys(saved.felted).length), "tar goods");
    this.tarGoods = { felted: { ...saved.felted }, felting: [...saved.felting], laid: saved.laid, spare: saved.spare };
    const jobs = this.workers.map(worker => worker.job).filter(job => job?.stage === "roof" && job.purpose === "felt");
    valid(jobs.every(job => this.tarGoods.felting.includes(job.site) && frontierSameTile(homes.get(job.site).entrance, job.tile))
      && new Set(jobs.map(job => job.site)).size === jobs.length, "felt job");
    const tar = this.industry.tar;
    const used = weave => (tar?.woven[weave] ?? 0) + this.dipping(weave);
    valid(TAR_WEAVES.every(weave => !harvested[weave]
      && (tar?.woven[weave] ?? 0) * TAR_DIP_OUT === (tar?.weave === weave ? tar.output : 0) + this.stored(weave) + this.carriedItem(weave)
        + (weave === "Roofing felt" ? this.tarGoods.laid + (this.canal?.felt ?? 0) : this.powerStaged(weave))
      && (this.fluids.used[TAR_DIPS[weave].use] ?? 0) === used(weave) * TAR_DIPS[weave].tar), "tar goods accounting");
  }

  // What the dips took of an item (saveMaterials): the current dip's input in the tank, and every batch's.
  dipInputs(item) {
    const tar = this.industry.tar;
    if (!tar?.woven) return 0;
    return TAR_WEAVES.reduce((sum, weave) => TAR_DIPS[weave].input !== item ? sum
      : sum + (tar.weave === weave ? tar.input : 0) + (tar.woven[weave] + this.dipping(weave)) * TAR_DIP_IN, 0);
  }

  // Save check for the tank's dip record (saveIndustry): every tank has one, and its batches add up by product.
  validTarDip(site) {
    const { woven } = site;
    return TAR_WEAVES.includes(site.weave) && woven && typeof woven === "object" && Object.keys(woven).join() === TAR_WEAVES.join()
      && TAR_WEAVES.every(weave => Number.isSafeInteger(woven[weave]) && woven[weave] >= 0)
      && TAR_WEAVES.reduce((sum, weave) => sum + woven[weave], 0) === site.batches;
  }
});

function saveTarGoods(ctx) {
  ctx.run.loadTarGoods(ctx);
}
