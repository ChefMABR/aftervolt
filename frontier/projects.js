"use strict";

// M6 Research ticket 5 `projects`. Once the field lab stands (frontier/field-lab.js) the picked tech becomes a project
// with four stages, each a different job:
// 1. Samples: haulers bring the tech's samples to the lab (job purpose `industry-sample`, from storage or a deposit).
//    They are used up: they stay in `project.held` and, once learned, in `research.used`, so the save's accounting
//    still finds every item. When no free stock or reachable deposit is left for a sample still owed, Samples
//    pause with a named reason and Locate (`projectCard`, alerts.js); they resume when the source returns.
// 2. Bench test: a crafter works the lab in shifts (job stage `lab`, purpose `bench-test`). At most LAB_TESTERS of the
//    crew (and never all of it) take bench shifts on one project; one who leaves frees the place.
// 3. Write-up: a second worker, never one who ran the bench test while anyone else is in the crew, writes it up on
//    LAB_PAPER sheets of paper hauled to the lab (`labAsks` asks the loom for them).
// 4. Review: the write-up goes out on the radio; after LAB_REVIEW_DAYS the tech is learned once, the event
//    `tech-learned` is logged and the radio says what it unlocks. The pick clears and the lab waits for the next.
// Progress is saved per stage (`research.project`, schema 17), so a pause, a load or a new worker carries on.
// Camp trials (2026-11-29, `earlyResearch: true`): a tier 1 or 2 tech is tried out at the main stockpile, since the
// field lab needs the workshop. A trial is crew time only: it starts at its bench test (shifts at the stockpile, the
// same LAB_TESTERS rule) and the tech is known when that ends. No samples, paper or review: on tight maps every early
// wood, stone, ore and clay is spoken for, and samples stalled whole camps for days.
// A stage's work is the tech's lab days: two thirds bench test, the rest write-up. Everything reads saved state.
const LAB_PAPER = 2;
// A shift is long enough that the walk out is a small share of it (M6.5 Relay ticket 10: at 600 ticks, writers spent as
// long walking as writing).
const LAB_SHIFT = 1800;
const LAB_DAY_WORK = 151 * 60;
const LAB_BENCH_SHARE = 2 / 3;
const LAB_REVIEW_DAYS = 0.25;
// Workers in the crew who may run a project's bench test; the rest are free to write it up.
const LAB_TESTERS = 2;
const PROJECT_STAGES = Object.freeze(["samples", "bench", "write-up", "review"]);
const PROJECT_KEYS = "tech,stage,held,bench,write,testers,writers,paused,reviewAt";
// The project stage each lab job works on.
const LAB_JOBS = Object.freeze({ "bench-test": "bench", "write-up": "write-up" });
// Where a made sample comes from, for Locate when none is free in storage.
const SAMPLE_MAKERS = Object.freeze({ Boards: "bench", Fittings: "bench", Glass: "glassworks", "Radio parts": "salvage", Bricks: "kiln" });

const projectRecord = value => value && typeof value === "object" && !Array.isArray(value);

frontierMixin(FrontierColony, class {
  labProject() { return this.researchOn() ? this.researchState().project : null; }

  projectRow(project = this.labProject()) {
    return project ? this.researchTechs().find(row => row.id === project.tech) ?? null : null;
  }

  // Where a tech's project is worked: the main stockpile for a camp trial, else the field lab (either may be missing).
  projectSite(row) { return this.researchTrial(row) ? this.project : this.industry.lab; }

  // "the stockpile" or "the field lab" (capitalised for the start of a sentence).
  projectPlace(row, capital = false) {
    const place = this.researchTrial(row) ? "the stockpile" : "the field lab";
    return capital ? place[0].toUpperCase() + place.slice(1) : place;
  }

  // What the project holds of each item: its samples, then paper (a camp trial has neither).
  projectItems(row) { return this.researchTrial(row) ? [] : [...Object.keys(row.samples), "Paper"]; }

  projectNeed(row, item) { return item === "Paper" ? (this.researchTrial(row) ? 0 : LAB_PAPER) : row.samples[item] ?? 0; }

  // Work a stage takes: two thirds of the tech's lab days for the bench test, the rest for the write-up. Not paced:
  // the pace is not saved, and saved progress is checked against these.
  projectWork(row, stage) {
    const total = Math.round(row.work * LAB_DAY_WORK);
    // A camp trial is all bench test.
    const bench = this.researchTrial(row) ? total : Math.round(total * LAB_BENCH_SHARE);
    return stage === "bench" ? bench : total - bench;
  }

  // Samples and paper held by the project or used up by learned ones (the save's accounting adds these).
  labSamples(item) {
    const state = this.researchOn() ? this.research : null;
    return (state?.project?.held[item] ?? 0) + (state?.used?.[item] ?? 0);
  }

  // Every sample of an item learned projects used plus all the project under way takes (the fittings cap).
  labSampleTotal(item) {
    const state = this.researchOn() ? this.research : null;
    const row = this.projectRow(state?.project ?? null);
    return (state?.used?.[item] ?? 0) + (row ? this.projectNeed(row, item) : 0);
  }

  // What the project still wants hauled of an item: neither held nor on the way. Samples only in their stage; paper
  // until the review.
  projectOwed(item) {
    const project = this.labProject();
    const row = this.projectRow(project);
    if (!project || this.researchTrial(row) || this.industry.lab?.status !== "commissioned") return 0;
    if (item === "Paper" ? project.stage === "review" : project.stage !== "samples") return 0;
    return Math.max(0, this.projectNeed(row, item) - project.held[item] - this.industryClaims("lab", "industry-sample", item));
  }

  sampleList(row) {
    const parts = Object.entries(row.samples).map(([item, count]) => `${count} ${item.toLowerCase()}`);
    return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  }

  // Free stock in a stockpile that reaches the lab, or a deposit with some left that is open and reaches it.
  sampleSource(item, lab) {
    return this.piles().some(pile => pile.inventory && this.freeStock(item, pile.id) > 0 && this.route(pile.entrance, lab.entrance) !== null)
      || this.nodes.some(node => node.item === item && node.remaining > 0 && this.nodeOpen(node) && !(node.district && this.stormOn())
        && this.route(node.tile, lab.entrance) !== null);
  }

  // The samples still owed that have no source, each { item, tile, text } (tile for Locate); `only` picks one item.
  sampleBlocks(only = null) {
    const project = this.labProject();
    const lab = this.industry.lab;
    if (project?.stage !== "samples" || this.researchTrial(this.projectRow(project)) || lab?.status !== "commissioned") return [];
    const blocks = [];
    for (const item of Object.keys(this.projectRow(project).samples)) {
      if (only && item !== only || this.projectOwed(item) <= 0 || this.sampleSource(item, lab)) continue;
      const distance = tile => Math.abs(tile[0] - lab.entrance[0]) + Math.abs(tile[1] - lab.entrance[1]);
      const nodes = this.nodes.filter(node => node.item === item).sort((a, b) => distance(a.tile) - distance(b.tile));
      const maker = SAMPLE_MAKERS[item] === "bench" ? this.bench : this.industry[SAMPLE_MAKERS[item]];
      const tile = nodes[0]?.tile ?? maker?.entrance ?? lab.entrance;
      const text = nodes.length ? `No ${item.toLowerCase()} the crew can reach for the field lab.` : `No spare ${item.toLowerCase()} in storage for the field lab.`;
      blocks.push({ item, tile: [...tile], text });
    }
    return blocks;
  }

  // Every tick with the lab built: start the picked project, close a finished review, and every half minute pause or
  // resume Samples as their sources go and come back. A pause keeps its item while that item stays blocked, so two
  // flickering sources do not take turns on the radio.
  advanceProjects() {
    if (!this.researchOn()) return;
    const state = this.researchState();
    if (!state.project) {
      const row = this.researchPick();
      if (!row || this.projectSite(row)?.status !== "commissioned") return;
      state.project = { tech: row.id, stage: this.researchTrial(row) ? "bench" : "samples", held: Object.fromEntries(this.projectItems(row).map(item => [item, 0])),
        bench: 0, write: 0, testers: [], writers: [], paused: null, reviewAt: null };
      this.say("Camp", this.researchTrial(row) ? `We try out ${row.label} at the stockpile.`
        : `The field lab starts on ${row.label}. Haulers bring ${this.sampleList(row)}.`);
      return;
    }
    const project = state.project;
    if (this.researchTrial(this.projectRow(project)) || this.industry.lab?.status !== "commissioned") return;
    // M6 Research ticket 10: a ruin's field notes do half a write-up (frontier/finds.js).
    if (this.fogOn()) this.useFieldNotes(project);
    if (project.stage === "review") {
      if (this.tick >= project.reviewAt) this.learnProject();
      return;
    }
    if (project.stage !== "samples" || this.tick % 30 !== 0) return;
    const blocks = this.sampleBlocks();
    if (project.paused && blocks.some(entry => entry.item === project.paused)) return;
    const block = blocks[0];
    const item = block?.item ?? null;
    if (item === project.paused) return;
    const was = project.paused;
    project.paused = item;
    const { label } = this.projectRow(project);
    this.say("Camp", item ? `${label}: samples paused. ${block.text}` : `${label}: samples resume. ${was} is in reach again.`);
  }

  // A hauler hands a sample or paper to the lab. Once every sample is in, the bench test can start.
  deliverLabSample(job) {
    const state = this.researchState();
    const project = state.project;
    if (!project) {
      state.used[job.item] = (state.used[job.item] ?? 0) + job.count;
      return;
    }
    project.held[job.item] += job.count;
    const row = this.projectRow(project);
    if (project.stage === "samples" && Object.entries(row.samples).every(([item, count]) => project.held[item] >= count)) {
      project.stage = "bench";
      project.paused = null;
      this.say("Camp", `Every sample for ${row.label} is at the field lab. The bench test can start.`);
    }
  }

  // Lab work, ranked with station work (I1 ticket 1): haul what the project owes, then a bench test or write-up shift.
  chooseLabWork(worker) {
    const project = this.labProject();
    if (this.researchTrial(this.projectRow(project))) return this.chooseTrialWork(worker);
    const lab = this.industry.lab;
    if (!project || lab?.status !== "commissioned" || this.route(worker.tile, lab.entrance) === null) return false;
    for (const item of this.projectItems(this.projectRow(project))) {
      const owed = this.projectOwed(item);
      if (owed > 0 && (this.assignHaul(worker, "industry-sample", item, owed, lab)
        || item !== "Paper" && this.chooseGather(worker, item, owed, "industry-sample", null, lab))) return true;
    }
    if (project.stage !== "samples" && this.labLeftToTinkerer(worker, project.stage)) return false;
    if (project.stage === "bench") return this.mayBenchTest(worker) && this.skilledChoice(worker, "craft", () => this.takeLabShift(worker, "bench-test"));
    return project.stage === "write-up" && project.held.Paper >= LAB_PAPER && this.mayWriteUp(worker) && this.takeLabShift(worker, "write-up");
  }

  // A camp trial: a bench test shift at the main stockpile (ranked with station work, like lab work).
  chooseTrialWork(worker) {
    const project = this.labProject();
    if (!this.researchTrial(this.projectRow(project)) || this.project?.status !== "commissioned" || this.route(worker.tile, this.project.entrance) === null) return false;
    if (this.labLeftToTinkerer(worker, project.stage)) return false;
    return this.mayBenchTest(worker) && this.skilledChoice(worker, "craft", () => this.takeLabShift(worker, "bench-test"));
  }

  // The bench test takes its testers at once (LAB_TESTERS, checked by mayBenchTest); the write-up is one worker's.
  takeLabShift(worker, purpose) {
    const at = this.workers.filter(other => other.job?.stage === "lab");
    if (at.length >= LAB_TESTERS || at.some(other => other.job.purpose !== purpose) || purpose === "write-up" && at.length) return false;
    worker.job = { stage: "lab", purpose, tile: [...this.projectSite(this.projectRow()).entrance], work: 0 };
    return true;
  }

  // A tester already on the project, or a new one while fewer than LAB_TESTERS (and fewer than the whole crew) are or
  // are on their way.
  mayBenchTest(worker) {
    const { testers } = this.labProject();
    // A worker on the way to a first bench shift already holds a place, so two newcomers cannot both take one.
    const present = this.workers.filter(other => testers.includes(other.name) || other.job?.purpose === "bench-test").length;
    return testers.includes(worker.name) || present < Math.min(LAB_TESTERS, this.workers.length - 1);
  }

  // The write-up is a second worker's: not one who ran the bench test, unless everyone in the crew has.
  mayWriteUp(worker) {
    const { testers } = this.labProject();
    return !testers.includes(worker.name) || this.workers.every(other => testers.includes(other.name));
  }

  // A shift at the lab: the work goes straight into the stage, so a shift cut short loses nothing.
  labShift(worker, effort) {
    const { job } = worker;
    const project = this.labProject();
    const stage = LAB_JOBS[job.purpose];
    if (project?.stage !== stage) {
      worker.job = null;
      return;
    }
    const key = stage === "bench" ? "bench" : "write";
    const names = stage === "bench" ? project.testers : project.writers;
    if (!names.includes(worker.name)) names.push(worker.name);
    const row = this.projectRow(project);
    const need = this.projectWork(row, stage);
    project[key] = Math.min(need, project[key] + effort);
    job.work += effort;
    if (project[key] >= need) {
      worker.job = null;
      // The other tester's shift ends with the stage, or a save would hold a bench job with the project at write-up.
      for (const other of this.workers) if (other.job?.stage === "lab") other.job = null;
      if (this.researchTrial(row)) {
        this.say(worker.name, `The trial of ${row.label} worked.`);
        this.learnProject();
      } else if (stage === "bench") {
        project.stage = "write-up";
        this.say(worker.name, `The bench test on ${row.label} is done. Someone else writes it up on paper.`);
      } else {
        project.stage = "review";
        project.reviewAt = this.tick + Math.round(LAB_REVIEW_DAYS * this.dayTicks() * 60);
        this.say(worker.name, `The write-up on ${row.label} is done and out on the radio for review.`);
      }
    } else if (job.work >= this.workTicks(LAB_SHIFT)) worker.job = null;
  }

  // The review is back: the tech is known (in registry order), the samples count as used, and the lab waits.
  learnProject() {
    const state = this.researchState();
    const { project } = state;
    const row = this.projectRow(project);
    for (const [item, count] of Object.entries(project.held)) if (count) state.used[item] = (state.used[item] ?? 0) + count;
    state.known = this.researchTechs().map(entry => entry.id).filter(id => id === row.id || state.known.includes(id));
    state.project = null;
    state.pick = null;
    this.note("tech-learned", null, { tech: row.id });
    this.say("Camp", `Research done: ${row.label}. ${row.why}`);
    if (this.continuity.startedTick !== null) this.continuity.dirty = "tech learned";
  }

  labJobLabel(job) {
    const row = this.projectRow();
    if (this.researchTrial(row)) return `Trying out ${row.label} at the stockpile`;
    return `${job.purpose === "bench-test" ? "Bench testing" : "Writing up"} ${row ? row.label : "a project"} at the field lab`;
  }

  // The lab's line in the Sites pane.
  projectWaiting() {
    const project = this.labProject();
    const pick = this.researchPick();
    if (!project) return pick ? `Ready for project work on ${pick.label}.` : "Waiting for a research project to be picked.";
    const row = this.projectRow(project);
    const at = this.workers.find(worker => worker.job?.stage === "lab");
    const share = (key, stage) => `${Math.floor(100 * project[key] / this.projectWork(row, stage))}%`;
    if (this.researchTrial(row)) {
      return `${row.label}: trial ${share("bench", "bench")} at the stockpile${at ? `, ${at.name} on it` : ""}.`;
    }
    if (project.stage === "samples") {
      if (project.paused) return `${row.label}: samples paused. ${this.sampleBlocks(project.paused)[0]?.text ?? `Waiting for ${project.paused.toLowerCase()}.`}`;
      const held = Object.keys(row.samples).reduce((sum, item) => sum + project.held[item], 0);
      return `${row.label}: samples ${held} of ${Object.values(row.samples).reduce((sum, count) => sum + count, 0)} at the lab.`;
    }
    if (project.stage === "bench") return `${row.label}: bench test ${share("bench", "bench")}${at ? `, ${at.name} at the bench` : ""}.`;
    if (project.stage === "write-up") {
      return project.held.Paper < LAB_PAPER ? `${row.label}: the write-up waits for paper (${project.held.Paper} of ${LAB_PAPER}).`
        : `${row.label}: write-up ${share("write", "write-up")}${at ? `, ${at.name} writing` : ""}.`;
    }
    return `${row.label}: the write-up is out for review on the radio.`;
  }

  // The alert and Sites line while Samples are paused: { item, tile, text }, or null.
  projectCard() {
    const project = this.labProject();
    if (!project?.paused) return null;
    const block = this.sampleBlocks(project.paused)[0];
    const tile = block ? block.tile : [...this.industry.lab.entrance];
    const why = block ? block.text : `Waiting for ${project.paused.toLowerCase()}.`;
    return { item: project.paused, tile, text: `Research: ${this.projectRow(project).label} samples are paused. ${why} They resume when it returns.` };
  }

  // Save checks. A project names the pick, its stage's progress is below that stage's work, and earlier stages are full.
  validProject(project, pick, tick) {
    if (project === null) return true;
    const row = projectRecord(project) ? this.researchTechs().find(entry => entry.id === project.tech) : null;
    if (!row || row.id !== pick || Object.keys(project).join() !== PROJECT_KEYS) return false;
    const at = PROJECT_STAGES.indexOf(project.stage);
    const items = this.projectItems(row);
    const { held } = project;
    const names = list => Array.isArray(list) && list.every(name => typeof name === "string" && name.length > 0) && new Set(list).size === list.length;
    const progress = (value, stage, index) => Number.isFinite(value) && (at === index ? value >= 0 && value < this.projectWork(row, stage)
      : at > index ? value === this.projectWork(row, stage) : value === 0);
    const full = Object.entries(row.samples).every(([item, count]) => held?.[item] === count);
    // A camp trial is its bench test only.
    if (this.researchTrial(row) && at !== 1) return false;
    return at >= 0 && projectRecord(held) && Object.keys(held).join() === items.join()
      && items.every(item => Number.isSafeInteger(held[item]) && held[item] >= 0 && held[item] <= this.projectNeed(row, item))
      && (at === 0 ? !full : full) && progress(project.bench, "bench", 1) && progress(project.write, "write-up", 2)
      && (at < 2 || project.write === 0 && at === 2 || held.Paper === LAB_PAPER)
      && names(project.testers) && (at < 2 ? at === 1 || !project.testers.length : project.testers.length > 0)
      && names(project.writers) && (at < 3 ? at === 2 || !project.writers.length : project.writers.length > 0)
      && (project.paused === null || at === 0 && Object.hasOwn(row.samples, project.paused))
      && (at === 3 ? Number.isSafeInteger(project.reviewAt) && project.reviewAt > tick : project.reviewAt === null);
  }

  // Samples and paper used up by learned projects, by item.
  validUsed(used) {
    return projectRecord(used) && Object.entries(used).every(([item, count]) => FRONTIER_ITEMS.includes(item) && Number.isSafeInteger(count) && count > 0);
  }

  // A sample haul's item is one the project takes now (claims are checked once the crew is loaded).
  sampleJobFits(item) {
    const project = this.labProject();
    const row = this.projectRow(project);
    return Boolean(row) && !this.researchTrial(row) && (item === "Paper" ? project.stage !== "review" : project.stage === "samples" && Object.hasOwn(row.samples, item));
  }

  validLabJob(job) {
    const project = this.labProject();
    const site = this.projectSite(this.projectRow(project));
    return site?.status === "commissioned" && Array.isArray(job.tile) && frontierSameTile(job.tile, site.entrance)
      && Object.hasOwn(LAB_JOBS, job.purpose) && project?.stage === LAB_JOBS[job.purpose]
      && (job.purpose !== "write-up" || project.held.Paper === LAB_PAPER);
  }
});

// Load the project and what learned projects used, after the lab and before the workshop and crew: the fittings cap,
// their jobs and the accounting read it. saveResearch (last) checks the rest of the block, refuses a block of the
// wrong shape (left alone here) and keeps these.
function saveProjects(ctx) {
  const { run, save, tick, valid } = ctx;
  const block = save.research;
  if (!run.researchOn() || !projectRecord(block) || Object.keys(block).join() !== "known,pick,project,used") return;
  valid( run.validProject(block.project, block.pick, tick) && run.validUsed(block.used), "research project");
  run.research = { known: Array.isArray(block.known) ? [...block.known] : run.researchStart(), pick: block.pick,
    project: block.project && JSON.parse(JSON.stringify(block.project)), used: { ...block.used } };
}

// After the crew: what is on the way to the lab fits what the project still takes, and at most LAB_TESTERS bench
// testers (or one writer) are at the lab.
function saveProjectClaims(ctx) {
  const { run, valid } = ctx;
  const project = run.labProject();
  const row = run.projectRow(project);
  const at = run.workers.filter(({ job }) => job?.stage === "lab");
  valid(at.length <= (at.every(({ job }) => job.purpose === "bench-test") ? LAB_TESTERS : 1)
    && (!row || run.projectItems(row).every(item => project.held[item] + run.industryClaims("lab", "industry-sample", item) <= run.projectNeed(row, item))),
  "research project claims");
}
