# Status, updated 2026-11-28

The one source of truth for state. Replace stale lines; history goes in [LOG.md](LOG.md). Plan and gates: `docs/aftervolt/roadmap.md`.

## Milestones

- Done: M0 to M4, growth pitch, camp growth, forestry, M5 trade, Operator voice, M5.5 Stakes, M5.6 More to build, M5.7 Contracts, map generator v8 (New Colony default), P1 Player tools, Renderer R1 to R6 (WebGL default), M5.8 Households (New Colony plays with `households: true`), Look 2 except the D2 sprite pilot.
- M6 Research done (gate 2026-11-28): New Colony plays with research and fog (schema 20). The crew builds a field lab, picks its worst bottleneck and runs four stages (samples, bench test, write-up, radio review) to learn Drainage, Coppicing, Radio repair and Field survey; the fog hides the map, caches and ruins; scouts and survey charts reveal it. [research.md](research.md)
- Then, in order: I1 Process, M6.5 Relay, I2 Freight, I3 Controls, I4 Advanced fab, O1 Off-world, M7 Polish. Seasons move after I1.

## In flight

- Code health lane: behaviour-neutral refactors, ranked tickets in [CODE_HEALTH.md](CODE_HEALTH.md).
- GitHub Actions has not run since 2026-11-27; use the local-check merge rule in `AGENTS.md`.
- Many merged remote branches remain; chef deletes them.

## Known bugs and gaps

- Saves with the pit's wood feed fail to load (`logistics.wood` has no save check), so planted stands stay out of the wood feed. Fix in `frontier/save.js` first.
- Ambition goal never closes with 8 workers (waits for every worker to be jobless). A quick fix broke four suites; needs its own ticket.
- Crew idles often: lack of demand, not machine slots. Nothing wears once Tools and spare kits are stocked.
- Households: v7 197 idle rises with the bigger crew (29.5% to about 40 to 65% with 12 people). Waiting on chef: gate idle on v8 only (current), or build clear land for goods wood now. Growth stops at 4 on v8 5150 (no field ground) and at 8 on 4242 and v7 9001 (bunkhouse bill). [households.md](households.md)
- v8 maps, 16 days, More to build flags on: 197 Standard 8, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4. Clay has no patch beyond the pocket on some seeds.
- Goods are wood-limited on v7 197: about 17 ore unused because charcoal needs wood.
- v5 seed 197 with goods on: a save at tick 58,000 fails with "splitter record" (suites pin goods off).
- Without `households` (older saves), an ordered shelter on v7 197 waits long (8 stored crops rule). With it: day 3.9.
- Research: v8 5150 never builds a field lab unattended (no glassworks at 4 people), so it cannot learn the Drainage that fixes it (taught by hand: 4 to 6 people). v8 maps learn only Radio repair in 30 days (day 23 to 28). v7 197 learns all four by day 25.5, then its idle days 21-30 rise 53.9% (off) to 72.4%: nothing left to research (I1's tier 4 and gate answer it).
- Fog: the pressure ledger still counts deposits in the fog (no measured cost; research and fog keep 12, 8, 12 people on the gate maps).
- View-only figure moves (campfire walk, `campfire-art.js`) follow `colony.route`; crew are never drawn on water or cliff (`tests/frontier-campfire.js`).
- `frontier-sprite-sheets` can fail under `run-all` load (WebGL clip pixel count 36,344 vs 42,921); it passes alone. Not looked into.

## Next

Nothing starts without chef.

- I1 Process: plan written 2026-11-28 ([process.md](process.md)), 11 tickets. Ticket 2 `process-registry` done: `process: true` adds the 7 tier 4 techs (samples are today's items until each chain's ticket), planned buildings and recipes, fluids in `CONTENT_FLUIDS`. Ticket 1 `research-pace` (v8 research pace, v8 5150's missing lab) is in its own thread; ticket 3 `water-works` follows it.
- Open for chef: households idle gate (above); clear land for goods wood (approved 2026-11-26, not started).
- Native iOS game (approved 2026-11-28): state lives in the `kinkyrascal/aftervolt-ios` repo's STATUS; milestones N0 to N9 in [ios-plan.md](../aftervolt/ios-plan.md).
- Look 2 D2 sprite pilot waits on chef ([art-plan.md](art-plan.md)).
