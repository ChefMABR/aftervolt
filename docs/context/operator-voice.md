# Operator voice

- **Why:** the crew plays itself, so the operator has little to do. These are small quick wins from the growth brainstorm (https://claude.ai/artifact/LnZBzyR5H3VPadDYmJJDrN), picked by chef 2026-11-26. One PR each.
- **1. Crew questions** (PR #28, `frontier/questions.js`): asked when a pressure, space, camp or ambition goal opens (+120 ticks), at a daily midday check-in, and on quiet days. Deadline a quarter day; unanswered, the crew keeps its own pick, so unanswered play matches `main`. Answers: go, "X first" (steer, half a day), hold (half a day, camp one day). An operator answer on a goal is never replaced by a later unanswered check-in. Test: `tests/frontier-questions.js`.
- **2. Pin a priority:** next. Reuse the `questionHeld` / `takeSteer` steer hook.
- **3. Idle crew at a campfire.** **4. First-run tour and Web Audio sound with mute.**
- **Gotchas:** most `frontier/*.js` files are CRLF (`growth.js` and `world.js` are LF; `world.js`, the roadmap and the docs README have a BOM), so edit with newline-preserving tools. A goal can be dropped without history, so save checks must not require a question's goal to be active or in history.
- **Later:** M5.5 Stakes (morale, events), caravan contracts, resident role.
