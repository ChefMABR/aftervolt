# 03 Agent autonomy, goals, planning, and learning

**Start in M2. Depends on 01, 02, 05, 07.** Agents choose their own work from world observations and obligations. Give each persistent preferences, skills, goals, memories, current intent, and commitments. Existing specialty and practice provide starter traits.

## Decision loop

1. Observe known inventory, needs, travel options, planned jobs, previous outcomes and communicated facts. Store source and observation tick for facts that can go stale.
2. Generate goals from needs and opportunities. Examples include eat, help a hungry worker, reduce projected food deficit, keep a promise, remove a production bottleneck, earn credits or propose a workshop.
3. Rank by urgency, expected benefit, preference, commitment and learning value, less time, effort, risk and switching cost. Normalize components to comparable ranges. Critical needs override ordinary work. Score operator priorities as bounded preferences.
4. Choose a bounded plan from known actions with preconditions and effects. For example, acquire ration → walk to safe access tile → eat. Begin with templates and a small candidate set. Claim immediate resources and reserve project inputs only when required.
5. Execute through engine jobs. On failure, record the cause, release resources and retry after a cooldown or choose another route. Re-evaluate on meaningful changes or scheduled intervals. Apply hysteresis so the worker does not bounce between near-equal choices.

## Purposeful downtime

Workers with no executable task should check for useful work at their next planning interval. Prioritize safe needs, existing commitments, and tasks that remove a known blocker. When worthwhile, prepare a forecasted delivery, survey a reachable resource, or offer help. Tie these tasks to demand, available capacity and safe routes. Rest, meals and stationary work are intentional activities.

When useful, safe work is unavailable, enter an explicit waiting state with a reason and a wake condition, such as harvest readiness, freed space or a reopened route. Show the reason in the worker inspector. Reconsider on relevant changes and at a bounded interval. Avoid aimless walking, redundant gathering, and repeated reassignment. Animation can show idle gestures while a worker stays in place.

**M3A.3 check:** While crops grow, an available worker with useful, reachable work takes it. A worker waiting for a harvest or other blocker resumes once the relevant condition changes.

## Learning and model integration

Update skill practice from completed jobs, estimated task duration from outcomes, and preference for policies that improve needs or work outcomes. Keep learning bounded, persisted and explainable. Explore low-risk alternatives when reserves are healthy. Track prediction errors and retain an unskilled fallback for essential work.

An optional local language model can propose goals, summarize observations, voice dialogue and suggest plans from permitted actions. Give it structured observations and require structured proposals with source tick and entity IDs. Run outside the tick loop. Validated, recorded proposals enter as commands. Missing, timed-out or invalid responses use deterministic behavior. Models have no direct state, filesystem or command authority.

**Accept when** agents facing identical opportunities can choose distinct actions based on traits or commitments, recover from invalid plans, improve at a practiced activity, and expose a short reason with observed inputs.

