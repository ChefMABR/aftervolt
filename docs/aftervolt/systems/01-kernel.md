# 01 Simulation kernel, time, and persistence

**Start in M0.** The engine owns all durable gameplay state. The browser observes that state and submits commands. Keep Colony as the initial integration point and preserve its Node entry point for scenarios.

## Data and execution

- Use stable IDs and registry definitions for items, buildings, recipes and technologies. State owns entity records for workers, inventories, sites, jobs, projects and world objects.
- Advance in fixed ticks, initially 60 Hz for parity work. Express work duration in ticks or integer progress units. Schedule slower decisions independently on tick boundaries. Display time from tick count. Pause freezes gameplay, and speed changes how many ticks run per real second.
- Commands carry tick, sequence, type, actor and payload. Reducers validate actor authority, preconditions and IDs before mutation. Handle repeated command IDs once. Domain events carry tick, type, actor/entity IDs and reason data. The radio is a presentation of selected events.
- Within a tick, apply commands, update environment and needs, reconcile invalid claims, plan/assign, resolve movement and jobs, then publish read views. Pick one stable ordering for simultaneous outcomes and define it in fixtures. Stage outputs so a producer and consumer resolving in the same tick cannot depend on incidental iteration order.
- Cap browser catch-up work per frame. Preserve determinism for an equivalent count of ticks and submitted commands. Surface time lag. Pause on background tabs initially and reset the accumulator on resume. Interpolate rendering if movement requires it.
- Seed game randomness and serialize RNG state. Keep art randomness isolated. Never consult wall-clock time for in-world effects.

## Save and inspect

Snapshot schema version, content version, tick, seed/RNG state, stable IDs and ID counters, entities, inventories, claims, pending commands, in-progress work and persisted agent knowledge. Rebuild derived caches when loading. Validate on a temporary state before swapping. Export/import JSON as the portable baseline for direct file launches. Evaluate browser autosave later because file-origin storage behavior varies. Define migrations before changing a shipped schema.

Record bounded event history, per-system counters and command outcomes. Headless scenarios can advance exact ticks and hash stable snapshots. Measure tick cost independently of rendering.

**Accept when** replay and save/resume reach identical canonical state, corrupted imports leave the running colony intact, and pause/speed controls still work.

