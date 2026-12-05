"use strict";

// M6.5 Relay ticket 9 `scenarios` (docs/context/relay.md). New Colony offers a short list of scenarios: a start
// (map and flags), a target and a day limit. The run's pick is `configuration.scenarioId` (`configuration.scenario`
// is the ruleset, always "frontier"). advanceScenario checks the target with the milestones (every MILESTONE_EVERY
// ticks and when the last day ends, reads only): met, the run has passed; still unmet once the limit's day is over, it has not. Either way the
// result screen (scenario-pane.js) shows once, until Keep playing (`closeScenario`), and play goes on.
// The Relay run has no limit: its result is the relay's ending and its finish screen (relay-ending.js).
// No starting kit beyond the map and flags: free goods or credits would break the meal and market books.
// Limits are set so a hands-off crew just misses (v8 197, 4242, 9001: water day 36 to 37 on the dry world, a third
// contract filled day 31 to 32 on the rich start, every offer accepted): the player's picks and pins make the difference.
// Saved as `save.scenarioRun` `{ filled, result: null | { passed, tick }, closed: null | tick }` only in a scenario
// run (a save from before this ticket has no scenario). Days follow the current Day length, as the charts do.
const SCENARIOS = Object.freeze([
  { id: "relay", label: "Relay run", target: "The relay answers", days: null, flags: { relay: true },
    met: c => c.relayStage() >= 4 },
  { id: "dry-valley", label: "Dry valley", target: "Water flows", days: 35, map: "dry",
    met: c => (c.fluids.made.Water ?? 0) > 0 },
  { id: "caravan-camp", label: "Caravan camp", target: "3 contracts filled", days: 30, map: "rich", contracts: 3,
    met: c => c.scenarioState().filled >= 3 },
].map(Object.freeze));

const scenarioRow = id => SCENARIOS.find(row => row.id === id) ?? null;

// The New Colony configuration for a scenario pick ("" or unknown: free play, unchanged). A scenario's map preset
// replaces the world settings, keeping the seed and size.
function scenarioConfiguration(configuration, id) {
  const row = scenarioRow(id);
  if (!row) return configuration;
  const out = { ...configuration, ...row.flags, scenarioId: row.id };
  if (row.map) {
    const mapSettings = mapgenSettings({ ...mapgenPreset(row.map, configuration.seed), size: configuration.size });
    Object.assign(out, { generatorVersion: 8, size: mapSettings.size, mapSettings, patchSettings: mapSettings.patchSettings });
  }
  return out;
}

frontierMixin(FrontierColony, class {
  scenario() { return scenarioRow(this.configuration.scenarioId); }

  scenarioState() {
    this.scenarioRun ??= { filled: 0, result: null, closed: null };
    return this.scenarioRun;
  }

  // From step(), right after the milestones: the result once the target is met or the last day is over. Checked every
  // MILESTONE_EVERY ticks and on the tick the last day ends, so a target met after the deadline never passes.
  advanceScenario() {
    const row = this.scenario();
    if (!row || this.scenarioState().result) return;
    const end = row.days === null ? null : Math.ceil(row.days * this.dayTicks() * 60);
    if (this.tick % MILESTONE_EVERY !== 0 && this.tick !== end) return;
    // Past the end without a result (a longer Day length moved the end behind the clock): out of time.
    const passed = (end === null || this.tick <= end) && row.met(this);
    if (passed || end !== null && this.tick >= end) this.scenarioState().result = { passed, tick: this.tick };
  }

  // The result screen is due: a result in a run with a limit (the Relay run's screen is the finish screen), not yet closed.
  scenarioResultDue() {
    const row = this.scenario();
    return Boolean(row && row.days !== null && this.scenarioState().result && this.scenarioState().closed === null);
  }

  // Keep playing on the result screen (a player command): it is done with for good.
  closeScenario() {
    if (!this.scenarioResultDue()) return false;
    this.scenarioState().closed = this.tick;
    return true;
  }

  // The result screen's numbers: { label, target, passed, tick, progress, chronicle }.
  scenarioResult() {
    const row = this.scenario();
    const result = row && this.scenarioState().result;
    if (!result) return null;
    return { label: row.label, target: row.target, days: row.days, passed: result.passed, tick: result.tick,
      progress: row.contracts ? `${Math.min(row.contracts, this.scenarioState().filled)} of ${row.contracts}` : null,
      chronicle: this.chronicleDays() };
  }

  // A contract is filled (contracts.js).
  scenarioContractFilled() {
    if (this.scenario()) this.scenarioState().filled++;
  }
});

// After the market and the milestones: the scenario block agrees with the contracts and the run's clock.
function saveScenario(ctx) {
  const { run, save, tick, valid, whole, record } = ctx;
  if (!run.scenario()) {
    valid(save.scenarioRun === undefined, "scenario");
    return;
  }
  const block = save.scenarioRun;
  const contracts = run.market.contracts;
  const stamp = value => whole(value) && value > 0 && value <= tick;
  valid(record(block) && whole(block.filled) && block.filled < (contracts?.nextId ?? 1)
    && block.filled >= (contracts?.log ?? []).filter(entry => entry.status === "filled").length
    && (block.result === null || record(block.result) && typeof block.result.passed === "boolean" && stamp(block.result.tick))
    && (block.closed === null || block.result !== null && whole(block.closed) && block.closed >= block.result.tick && block.closed <= tick), "scenario");
  run.scenarioRun = { filled: block.filled, result: block.result && { passed: block.result.passed, tick: block.result.tick }, closed: block.closed };
}
