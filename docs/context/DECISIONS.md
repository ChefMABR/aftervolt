# Decisions: chef's choices

In date order, oldest first; add new lines at the bottom. Grep before changing direction. Do not reopen one without asking chef.

| Date | Decision |
| --- | --- |
| 2026-11-25 | Stay on plain JS and Canvas. A build step is allowed only after the module split. No Godot, Unity or Rust. Revisit only if a performance check fails (it passed). |
| 2026-11-25 | GitHub is the main copy. One squash-merged PR per ticket. No new top-level folders. |
| 2026-11-25 | Growth pitch approved in order: ambition, pressure (tool wear as the sink), space (clear land, then a district chef approves), observer "why". |
| 2026-11-25 | Tech direction, in order: split `frontier.js` into modules (done); keep rules and drawing separate; TypeScript plus a bundler only after the split and only when a ticket names it (the built game must still open offline); PixiJS when visuals become the priority (done, see the renderer lines); M4 performance check (done, passed: no engine change). |
| 2026-11-26 | Camp growth: "do both, bottleneck first". Fields and stockpiles first, then shelters and settlers. |
| 2026-11-26 | Second machines wait for demand: fix idle labels now, revisit after M5 trade. |
| 2026-11-26 | M5: a visiting caravan is the counterparty, the crew trades on its own within a budget (operator can cancel), 0 starting credits. |
| 2026-11-26 | M5 ticket 5: spare hands make boards and alloy to sell while deposits last. |
| 2026-11-26 | Growth brainstorm: Operator voice quick wins go first. |
| 2026-11-26 | Forestry: crew plants trees from seeds felled stands drop. |
| 2026-11-26 | Threads squash-merge their own PRs once checks pass and review is clean, and merge `main` in to fix conflicts. |
| 2026-11-26 | Keep token use low: a fresh thread per ticket, cheaper models for routine work, state kept in `docs/context/`, not in chats. |
| 2026-11-26 | Handoff: chef paused Claude work and gave the project to Paperclip AI. Docs are tool-neutral; the rules in AGENTS.md apply to any agent. |
| 2026-11-26 | Visual overhaul: clean code-drawn diorama in the current Canvas renderer, warm overgrown frontier mood (chef liked the concept renders). Info such as power ranges and names shows on hover, with a small view panel of toggles. Start now, beside Operator voice. See [visuals.md](visuals.md). |
| 2026-11-26 | Stakes morale: settlers can leave when morale stays low (after a warning question); the 4 founders never leave, so there is no game over. See [stakes.md](stakes.md). |
| 2026-11-26 | Stakes events: seeded and forecast half a day ahead in the radio and Goals pane (no difficulty setting for now). Pit fire, an accident, is the one unforecast event in the plan; chef was asked to confirm. |
| 2026-11-26 | Stakes (M5.5) goes next, before caravan contracts and research. |
| 2026-11-26 | M5 follow-up approved: the crew may clear land near camp for goods wood (small ticket reusing land clearing), so the default map's spare ore becomes goods. |
| 2026-11-26 | Roadmap: chef wants every dropped plan back as real milestones (industry tracks, vehicles, controls and blueprints, batteries, households and births, the 150-250 item scale, the backlog), "especially more buildings and items so they can do more". Order proposed in [expansion.md](expansion.md), approved by chef 2026-11-26 as written (v8 lane beside M5.7 and M5.8, done before M6). |
| 2026-11-26 | Expansion order approved as written in [expansion.md](expansion.md): M5.6 More to build starts now as a lane beside Stakes (one ticket at a time), then M5.7, M5.8, M6, I1, M6.5, I2, I3, I4, M7. |
| 2026-11-26 | Progression should be long and grindy, like the big factory games. Pace milestones for that: richer resources far from camp, finite patches that push expansion, off-world as late game. |
| 2026-11-26 | chef asked for a big-factory-game style map generator and an off-world phase. We design both ourselves; no code, data, art or text from another game is used (chef offered to ignore licensing; declined). Plans in [map-generation.md](map-generation.md) and [offworld.md](offworld.md), approved by chef 2026-11-26 as written (v8 lane beside M5.7 and M5.8, done before M6). |
| 2026-11-26 | Off-world is late game (chef: "off world is later"): O1 sits after I4 Advanced fabrication, before M7 Polish. |
| 2026-11-27 | Default map is generator v8, seed 197, Standard preset (the gate passed). v1 to v7 stay frozen so old saves load; Classic v7 stays selectable in New Colony. |
| 2026-11-27 | Paperclip trial ended: chef was unhappy with it. Claude threads take the project back and resume the roadmap. |
| 2026-11-27 | chef wants a better resource HUD ("more of a game rather than a idle sim") and to queue buildings by placing blueprints the crew builds when it can, like other colony sims. Both move forward from I3 into a new milestone, P1 Player tools, right after M5.7 Contracts (chef agreed to the move). I3 keeps the advanced blueprint features (saved layouts, copy and paste, planners, robots). Ticket plan in [player-tools.md](player-tools.md) (approved, see the P1 line below). |
| 2026-11-27 | chef wants items to look like what they are (stone like stone, berries like berries), on the map and in stockpiles, not the same block in different colours. Proposed as a display-only Item art lane beside P1 ([visuals.md](visuals.md)); the visual audit thread writes its tickets. |
| 2026-11-27 | Look 2 plan approved as written ([art-plan.md](art-plan.md)): code-drawn item art, stockpiles, machine, belt and worker animation, effects, coasts, in that order, one display-only PR at a time; an AI sprite pilot (PixelLab recommended) once chef connects a generator, chosen per item side by side. |
| 2026-11-27 | P1 Player tools approved as written ([player-tools.md](player-tools.md)): slot after M5.7, five tickets; an order picks what and where (caps stay, an early shelter waits for food before its settler), the crew keeps building on its own beside orders, the resource bar shows only items the colony has seen. |
| 2026-11-27 | Adopt PixiJS (WebGL) for the map renderer in stages R1 to R6 ([renderer.md](renderer.md)); Canvas stays the fallback. This updates the 2026-11-25 "plain JS and Canvas" choice: one vendored `pixi.min.js`, still no build step or engine. Look 2 A2 onward resumes on Pixi after R3. |
| 2026-11-27 | M5.8 Households plan approved as written ([households.md](households.md)): 12 tickets, opt-in `households: true` until the gate; food counted per day (made vs eaten) replaces the 8-stored-crops shelter rule; births and children included; people tickets (traits, skills, candidates, requests) inside M5.8. |
| 2026-11-27 | WebGL (Pixi) map becomes the default (R6) after chef's real-GPU run (RTX 3070): Pixi 83+ fps in every scene, Canvas 15 to 55. Canvas stays as the switch-off and no-WebGL fallback. Numbers in [renderer.md](renderer.md). |
| 2026-11-27 | M6 Research plan approved as written ([research.md](research.md)): 11 tickets, opt-in `research: true` and `fog: true` until the gate; nothing built today gets locked, only new content. Seasons move out of M6 to after I1. |
| 2026-11-27 | GitHub Actions stopped running. chef: "Can we skip auto checks and do our own? In the same way." Until it runs again: merge `main` in, run the full suite locally, get a clean Codex review, squash-merge one PR at a time, and note "CI skipped" plus the local result in the PR. |
| 2026-11-27 | Codex reviews every PR; wait for its review and fix real findings before merging (#117 merged early and needed #119). |
| 2026-11-27 | Threads use the branch their session assigns (`claude/...`); they cannot delete branches or request reviewers, so chef deletes merged branches. |
| 2026-11-27 | Docs rules (chef): state lives only in STATUS.md; always read CLAUDE.md and STATUS.md only, grep the rest; if two docs disagree, stop and ask; one task per thread; new ideas go as one line in BACKLOG.md; run touched tests, the full suite once before the PR; no screenshots unless layout is the point; cheaper models for routine work; every PR updates STATUS and adds one LOG.md line, and reports anything not run as NOT RUN. |
| 2026-11-28 | iOS app: a separate native iOS game, not a wrap of the web game (chef: "build it native to ios"; Capacitor rejected). Same game at heart but made for iOS players, with its own plan, in-app purchases and better visuals. The web game keeps its roadmap and rules. Plan in [ios-plan.md](../aftervolt/ios-plan.md) (waiting on chef's approval). |
| 2026-11-28 | iOS rules: a fresh Swift sim (`AftervoltCore`), tuned for iOS play; the web game is the design reference only, not shared code (chef picked it on the card over JavaScriptCore and an engine). |
| 2026-11-28 | iOS game design answers (chef, in the D0 doc): the player steers and the crew builds, with no direct worker control; an 8-hour away cap with nothing bad while away; the full-game unlock when the first powered machine runs; later worlds sold as expansions; world 1 much longer ("think like factorio": many items, crafting variations, buildings, unlocks, automation), drafted as about 150 items and 100 to 120 hours; world 1 is called the Valley; story still open. |
