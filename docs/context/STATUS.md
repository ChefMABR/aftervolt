# Status, updated 2026-11-27

The one source of truth for state. Replace stale lines; history goes in [LOG.md](LOG.md). Plan and gates: `docs/aftervolt/roadmap.md`.

## Milestones

- Done: M0 to M4, growth pitch, camp growth, forestry, M5 trade, Operator voice, M5.5 Stakes, M5.6 More to build, M5.7 Contracts, map generator v8 (New Colony default), P1 Player tools, Renderer R1 to R6 (WebGL default), Look 2 except the D2 sprite pilot.
- In progress: M5.8 Households, tickets 1 to 9 of 12 done (last: skills #137). [households.md](households.md)
- Then, in order: M6 Research, I1 Process, M6.5 Relay, I2 Freight, I3 Controls, I4 Advanced fab, O1 Off-world, M7 Polish.

## In flight

- Code health lane: behaviour-neutral refactors, ranked tickets in [CODE_HEALTH.md](CODE_HEALTH.md).
- GitHub Actions has not run since 2026-11-27; use the local-check merge rule in `AGENTS.md`.
- Many merged remote branches remain; chef deletes them.

## Known bugs and gaps

- Saves with the pit's wood feed fail to load (`logistics.wood` has no save check), so planted stands stay out of the wood feed. Fix in `frontier/save.js` first.
- Ambition goal never closes with 8 workers (waits for every worker to be jobless). A quick fix broke four suites; needs its own ticket.
- Crew idles about half the time with 8 workers: lack of demand, not machine slots. Nothing wears once Tools and spare kits are stocked.
- v8 maps, 16 days, flags on (stations, cabin, shop built): 197 Standard 8, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4. Clay has no patch beyond the pocket on some seeds.
- Goods are wood-limited on v7 197: about 17 ore unused because charcoal needs wood.
- v5 seed 197 with goods on: a save at tick 58,000 fails with "splitter record" (suites pin goods off).
- Without `households`, an ordered shelter on v7 197 waits a long time (8 stored crops rule). With it: day 7.3.

## Next

Nothing starts without chef.

- M5.8 ticket 10 `settler-candidates` ([households.md](households.md)).
- Clear land for goods wood (approved 2026-11-26, not started).
- Look 2 D2 sprite pilot waits on chef ([art-plan.md](art-plan.md)).
