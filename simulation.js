"use strict";

const SIM_TICKS_PER_SECOND = 60;
const SCENARIO_NAMES = Object.freeze({ frontier: "Frontier" });
const frontierEngine = () => typeof module !== "undefined" ? require("./frontier").FrontierColony : FrontierColony;

function frontierLaunch() {
  const patchSettings = typeof module !== "undefined"
    ? require("./frontier").FRONTIER_PATCH_DEFAULTS : FRONTIER_PATCH_DEFAULTS;
  return {
    scenario: "frontier", terrain: "frontier-generated", generatorVersion: 7,
    seed: 197, size: "standard", patchSettings,
    pace: { dayLength: 1, batchDuration: 1, urgency: 1 },
  };
}

function Colony(configuration = frontierLaunch()) {
  if (configuration?.scenario !== "frontier" || configuration.terrain === "relay-nine") {
    throw new Error("Relay Nine is no longer part of this simulation.");
  }
  return new (frontierEngine())(configuration);
}

Colony.fromSave = function fromSave(text) {
  let save;
  try {
    save = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  if (save?.kind !== "frontier") throw new Error("Relay Nine saves are no longer supported.");
  return frontierEngine().fromSave(save);
};

class ColonyFrameClock {
  ticksDue = 0;
  // Optional read-only observer called after every tick (the fuel-line ledger uses it).
  onStep = null;
  constructor(colony) {
    this.colony = colony;
  }

  advance(elapsedMs, speed) {
    this.ticksDue += elapsedMs * SIM_TICKS_PER_SECOND * speed / 1000;
    // Small tolerance keeps exact second boundaries stable across frame schedules.
    const due = Math.floor(this.ticksDue + 1e-9);
    const maxTicksPerFrame = 30;
    this.ticksDue = Math.max(0, this.ticksDue - due);
    for (let i = 0; i < Math.min(due, maxTicksPerFrame); i++) {
      this.colony.step();
      this.onStep?.(this.colony);
    }
    return due > maxTicksPerFrame;
  }

  reset() {
    this.ticksDue = 0;
  }
}

if (typeof module !== "undefined") {
  module.exports = Colony;
  module.exports.ColonyFrameClock = ColonyFrameClock;
}
