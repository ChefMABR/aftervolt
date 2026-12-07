# docs/context: index

Always read [../../CLAUDE.md](../../CLAUDE.md) and [STATUS.md](STATUS.md). Read any other file here only when your task needs it: grep first, then read the range. Rules are in [../../AGENTS.md](../../AGENTS.md).

| File | What it holds |
| --- | --- |
| [STATUS.md](STATUS.md) | The one source of state: milestones, work in flight, known bugs, next step (always read) |
| [DECISIONS.md](DECISIONS.md) | What chef chose, in date order (grep before changing direction) |
| [map-generation.md](map-generation.md) | Terrain generators v1 to v8 (v8 the default), ground art |
| [offworld.md](offworld.md) | O1 Off-world milestone plan (approved) |
| [goals-ai.md](goals-ai.md) | Goal choice, pressure ledger, space survey, idle labels |
| [camp-growth.md](camp-growth.md) | `camp` goal: fields, stockpiles, shelters, settlers |
| [trade-m5.md](trade-m5.md) | Market, trade post, caravan, trade goal, goods |
| [operator-voice.md](operator-voice.md) | Crew questions and the quick wins after them |
| [forestry.md](forestry.md) | Tree seeds and replanting |
| [visuals.md](visuals.md) | Art direction, hover and view-panel rule, the Look step's ticket order |
| [renderer.md](renderer.md) | PixiJS renderer (WebGL default since R6): spike, real-GPU numbers, file:// limits, R1 to R6 tickets, GSAP and Howler slots |
| [art-plan.md](art-plan.md) | Look 2: visual audit, item art, animation and effects tickets, AI sprite generator choice |
| [stakes.md](stakes.md) | M5.5 Stakes: morale (built), settlers leaving, seeded events |
| [expansion.md](expansion.md) | Every dropped plan back as milestones M5.6 to M7 and I1 to I4, content targets (approved 2026-11-26; M5.6 ticket notes in the archive) |
| [player-tools.md](player-tools.md) | P1 Player tools: resource HUD, alerts, blueprints and the build queue (done 2026-11-27) |
| [households.md](households.md) | M5.8 Households and people: food gap measured, beds, households, children, traits, ticket order (approved 2026-11-27) |
| [research.md](research.md) | M6 Research and the wider world: what the crew has spare, tech tree, lab, fog and scouts, ticket order (approved 2026-11-27) |
| [process.md](process.md) | I1 Process industry and power storage: measured research pace, fluids, tier 4 techs, ticket order (2026-11-28) |
| [relay.md](relay.md) | M6.5 The relay: four restore stages, tier 5 techs, milestones, charts, scenarios, ending, ticket order (2026-12-05) |
| [freight.md](freight.md) | I2 Freight and vehicles: walking share measured, roads, carts, bridges, second camp, wagon, canal, ticket order (2026-12-05) |
| [coop.md](coop.md) | Live co-op: host and join, lockstep sync, the free WebRTC link, cursors (2026-11-29) |
| [steward.md](steward.md) | Steward: player goals, orders, feedback and first play; what a fresh play found, ticket order (approved 2026-12-07) |
| [contracts.md](contracts.md) | M5.7 Contracts: caravan contract offers, the operator's answer, ticket order |
| [../aftervolt/ios-plan.md](../aftervolt/ios-plan.md) | Native iOS game plan: Swift stack, visuals, in-app purchases, milestones N0 to N8, Mac and Apple account work (approved 2026-11-28) |
| [CODE_HEALTH.md](CODE_HEALTH.md) | Code audit and the behaviour-neutral refactor ticket list |
| [saves.md](saves.md) | Save format rules and the traps that keep biting |
| [FILE_MAP.md](FILE_MAP.md) | Per-file function map (grep only) |
| [TESTING.md](TESTING.md) | Test commands, slow suites, suite sets, baselines (grep only) |
| [LOG.md](LOG.md) | One line per merged PR (grep only) |
| [BACKLOG.md](BACKLOG.md) | Ideas that are not tickets, the growth pitch and the triage table (grep only) |

## Rules for these notes

1. Update the notes your change touches in the same PR. Replace stale lines; do not append history. State (done, in flight, broken, next) goes only in STATUS.md; a note may point to it.
2. Put the *why* and the *gotcha* here. The code and `git log` already hold the what.
3. Size budget: under 6 KB per note (grep-only files exempt). Detailed write-ups go in `docs/aftervolt/roadmap-archive.md`.
4. Add a row here for every new file.
