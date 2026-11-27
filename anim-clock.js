"use strict";

// Look 2 B1 `art-anim-clock`: one animation clock for everything that moves on the map. Display
// only: it reads nothing from the colony and the rules never see it, so saves and ticks are
// untouched. Every later motion ticket asks it for a frame instead of keeping its own timer.
//
//   animFrame(kind, fps, frames, offset = 0)  -> whole frame number 0..frames-1
//   animPhase(kind, seconds, offset = 0)      -> smooth 0..1 that repeats every `seconds`
//
// `kind` names the thing that moves ("furnace-fire"); it also gives each kind its own start
// offset, so two machines of different kinds do not flick in step. Pass `offset` (0..1 of a
// cycle) to separate several machines of the same kind. Under prefers-reduced-motion both
// return a still pose (frame 0, phase 0.5), the same rule the older effects follow.
//
// world.js calls `animClock.tick()` once per drawn frame, so every call in that frame sees the
// same instant and a pose never tears between two draws.
const animClock = (() => {
  let seconds = 0;
  let reducedMotion = false;
  let calls = 0;
  let callsLastFrame = 0;
  const offsets = new Map();

  const query = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  if (query) {
    reducedMotion = Boolean(query.matches);
    // The player can flip the system setting while the page is open.
    if (typeof query.addEventListener === "function") query.addEventListener("change", event => { reducedMotion = Boolean(event.matches); });
  }

  // A fixed 0..1 per kind from its name (FNV-1a), so the offset is the same on every run.
  const offsetOf = kind => {
    let offset = offsets.get(kind);
    if (offset === undefined) {
      let hash = 2166136261;
      for (let i = 0; i < kind.length; i++) hash = Math.imul(hash ^ kind.charCodeAt(i), 16777619);
      offset = (hash >>> 0) / 4294967296;
      offsets.set(kind, offset);
    }
    return offset;
  };

  return {
    // Called once at the top of render(); `nowMs` defaults to the page clock. Tests pass their own.
    tick(nowMs) {
      seconds = (nowMs ?? (typeof performance === "object" ? performance.now() : 0)) / 1000;
      callsLastFrame = calls;
      calls = 0;
    },
    get seconds() { return seconds; },
    get reduced() { return reducedMotion; },
    set reduced(value) { reducedMotion = Boolean(value); },
    // How many animFrame/animPhase calls the last drawn frame made (the perf scenario reports it).
    get callsLastFrame() { return callsLastFrame; },
    frame(kind, fps, frames, offset = 0) {
      calls++;
      if (reducedMotion || frames <= 1) return 0;
      return Math.floor((seconds * fps + (offsetOf(kind) + offset) * frames) % frames);
    },
    phase(kind, period, offset = 0) {
      calls++;
      if (reducedMotion) return 0.5;
      return (seconds / period + offsetOf(kind) + offset) % 1;
    },
  };
})();
const animFrame = animClock.frame;
const animPhase = animClock.phase;
