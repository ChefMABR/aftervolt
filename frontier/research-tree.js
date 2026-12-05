"use strict";

// M6 Research ticket 6 `research-pane`: what the Research pane shows, read only. `researchTree()` lays the registry
// out by tier (one column each) and gives every tech a state: known, can start ("open") or locked (a need is not
// known yet). An unknown tech also shows its cost (each sample and the paper, have and need), the lab days, who is
// working on it, what blocks it (with a tile or a tech for Locate) and its benefit in one sentence. The pane
// (research-pane.js) draws this and its Pick button calls `pickResearch`. Nothing here changes state.
const RESEARCH_STATE_LABEL = Object.freeze({ known: "Known", open: "Can start", locked: "Locked" });
const RESEARCH_STAGE_LABEL = Object.freeze({ samples: "Samples", bench: "Bench test", "write-up": "Write-up", review: "Review" });

frontierMixin(FrontierColony, class {
  // { on, note, columns: [{ tier, label, nodes }] }. `note` says where the lab stands (Sites pane wording).
  researchTree() {
    if (!this.researchOn()) return { on: false, note: "Research is off in this run.", columns: [] };
    const tiers = [...new Set(this.researchTechs().map(row => row.tier))].sort((a, b) => a - b);
    const columns = tiers.map(tier => ({
      tier,
      label: tier === 0 || tier <= RESEARCH_KNOWN_TIER && !this.earlyResearchOn() ? `Tier ${tier}: known`
        : tier <= RESEARCH_KNOWN_TIER ? `Tier ${tier}: try out at camp` : `Tier ${tier}: learn at the lab`,
      nodes: this.researchTechs().filter(row => row.tier === tier).map(row => this.researchNode(row)),
    }));
    const note = this.industry.lab?.status === "commissioned" || this.labProject() || this.researchTrial(this.researchPick()) ? this.projectWaiting() : this.labWaiting();
    return { on: true, note, columns };
  }

  researchNode(row) {
    const known = this.knows(row.id);
    const state = known ? "known" : this.researchPickable(row) ? "open" : "locked";
    const project = this.labProject();
    const active = project?.tech === row.id;
    const picked = this.researchState().pick === row.id;
    const node = { id: row.id, label: row.label, tier: row.tier, state, stateLabel: RESEARCH_STATE_LABEL[state], benefit: row.why,
      unlocks: this.researchUnlocks(row), picked, active, stage: active ? RESEARCH_STAGE_LABEL[project.stage] : null,
      cost: [], days: row.work, contributors: [], blocks: [], pickable: false, pickWhy: null };
    if (known) return node;
    const have = item => active ? project.held[item] : Math.max(0, this.freeStock(item));
    node.cost = [...Object.entries(row.samples), ...(this.researchTrial(row) ? [] : [["Paper", LAB_PAPER]])].map(([item, need]) => ({ item, have: Math.min(need, have(item)), need }));
    node.contributors = active ? this.researchContributors(project) : [];
    node.blocks = this.researchBlocks(row, state, active, picked);
    const busy = project && !active ? this.projectRow(project) : null;
    node.pickable = state === "open" && !picked && !busy;
    node.pickWhy = picked ? (active ? `${this.projectPlace(row, true)} is working on it.` : "Picked. The crew works on it next.")
      : state === "locked" ? `Needs ${this.researchMissing(row).map(entry => entry.label).join(" and ")} first.`
      : busy ? `${this.projectPlace(busy, true)} is busy with ${busy.label}; it finishes first.` : null;
    return node;
  }

  // What a tech unlocks, as one plain line: "Unlocks: Radio mast." or "Unlocks: drain marsh and sand."
  researchUnlocks(row) {
    const { buildings = [], recipes = [], abilities = [] } = row.unlocks;
    const names = [
      ...buildings.map(id => CONTENT_BUILDINGS.find(entry => entry.id === id)?.label ?? researchPlannedLabel(id, "building")),
      ...recipes.map(id => CONTENT_RECIPES.find(entry => entry.id === id)?.output ?? researchPlannedLabel(id, "recipe")),
      ...abilities.map(id => RESEARCH_ABILITY_LABEL[id] ?? id),
    ];
    return names.length ? `Unlocks: ${names.join(", ")}.` : "";
  }

  researchMissing(row) { return row.needs.filter(need => !this.knows(need)).map(need => this.researchTechs().find(entry => entry.id === need)); }

  // Who is on the project: bench testers, writers and anyone hauling a sample or paper to the lab now.
  researchContributors(project) {
    const roles = new Map();
    const add = (name, role) => { if (!roles.has(name)) roles.set(name, []); if (!roles.get(name).includes(role)) roles.get(name).push(role); };
    for (const worker of this.workers) if (worker.job?.purpose === "industry-sample") add(worker.name, worker.job.item === "Paper" ? "paper" : "samples");
    for (const name of project.testers) add(name, "bench test");
    for (const name of project.writers) add(name, "write-up");
    return [...roles].map(([name, list]) => ({ name, role: list.join(", ") }));
  }

  // What stands in the way, each { text, tile } (Locate on the map) or { text, tech } (Locate in the tree).
  researchBlocks(row, state, active, picked) {
    if (state === "locked") return this.researchMissing(row).map(need => ({ text: `Needs ${need.label}.`, tech: need.id, tile: null }));
    const lab = this.industry.lab;
    if (active) {
      const card = this.projectCard();
      return card ? [{ text: card.text, tile: card.tile, tech: null }] : [];
    }
    const blocks = [];
    if (picked && !this.researchTrial(row) && lab?.status !== "commissioned") {
      blocks.push(lab ? { text: "The field lab is going up.", tile: [...lab.entrance], tech: null }
        : { text: this.labWaiting(), tile: null, tech: null });
    }
    // Samples the camp cannot reach enough of yet: none in storage and no deposit with any left.
    for (const [item, need] of Object.entries(row.samples)) {
      if (this.campStock(item) >= need) continue;
      const kind = SAMPLE_MAKERS[item];
      const maker = kind === "bench" ? this.bench : kind ? this.industry[kind] : null;
      const deposit = this.nodes.find(entry => entry.item === item && entry.remaining > 0);
      const tile = deposit?.tile ?? maker?.entrance ?? null;
      const count = `Only ${Math.max(0, Math.floor(this.campStock(item)))} of ${need} ${item.toLowerCase()}`;
      const name = kind === "bench" ? "workbench" : kind ? INDUSTRY[kind].label.toLowerCase() : null;
      const text = !kind ? `${count} in camp or in reach.` : maker ? `${count} in storage yet; the ${name} makes more.` : `${count} in storage; a ${name} makes them.`;
      blocks.push({ text, tile: tile ? [...tile] : null, tech: null });
    }
    return blocks;
  }
});

const RESEARCH_ABILITY_LABEL = Object.freeze({ drain: "drain marsh and level sand", coppice: "coppice planted stands", irrigate: "irrigate fields", "relay-survey": "read the relay beacon", "signal-work": "build the relay transmitter" });
const researchPlannedLabel = (id, kind) => RESEARCH_PLANNED.find(entry => entry.id === id && entry.kind === kind)?.label ?? id;
