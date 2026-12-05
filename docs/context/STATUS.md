# Status, updated 2026-12-05

The one source of truth for state. Replace stale lines; history goes in [LOG.md](LOG.md). Plan and gates: `docs/aftervolt/roadmap.md`.

## Milestones

- Done: M0 to M4, growth pitch, camp growth, forestry, M5 trade, Operator voice, M5.5 Stakes, M5.6 More to build, M5.7 Contracts, map generator v8 (New Colony default), P1 Player tools, Renderer R1 to R6 (WebGL default), M5.8 Households (New Colony plays with `households: true`), Look 2 except the D2 sprite pilot.
- M6 Research done (gate 2026-11-28): New Colony plays with research and fog (schema 20). The crew builds a field lab, picks its worst bottleneck and runs four stages (samples, bench test, write-up, radio review) to learn Drainage, Coppicing, Radio repair and Field survey; the fog hides the map, caches and ruins; scouts and survey charts reveal it. [research.md](research.md)
- Early research (2026-11-29): New Colony starts with Hand work and Farming only; the crew tries the 12 tier 1 and 2 techs out at the stockpile and knows them by day 4 to 7. Old saves keep theirs. [research.md](research.md)
- Then, in order: I1 Process, M6.5 Relay, I2 Freight, I3 Controls, I4 Advanced fab, O1 Off-world, M7 Polish. Seasons move after I1.

## In flight

- Web UI rehaul (Frontier Ledger, DECISIONS): done: HUD, menus, notebook research tree, hands-on first play, and a phone pass (pinch zoom, slim top bar, thumb Build button). Next: chef's look on a real iPhone.
- Camp reach (2026-11-29): the build radius grows with the camp (measured from the campfire or any finished building), fixing "too far from camp" blocking player and crew builds. Crew station sites (kiln, water works) still use the campfire box.
- Code health lane: behaviour-neutral refactors, ranked tickets in [CODE_HEALTH.md](CODE_HEALTH.md).
- Live co-op (2026-11-29): Co-op, Host gives an invite link; a friend who opens it plays the host's colony live, with each player's cursor and selection in their colour. Two players for now; free (PeerJS public broker, STUN, no TURN). [coop.md](coop.md)
- Play on iPhone: https://aftervolt-5ma3.vercel.app (Vercel, auto-deploys main; Safari, Share, Add to Home Screen). Loads at 430 px wide with no overflow; saves live in that browser.
- GitHub Actions has not run since 2026-11-27; use the local-check merge rule in `AGENTS.md`.

## Known bugs and gaps

- Fuel belt on process runs: teaching Wood distilling early (retort beside the pit) leaves the belt no site on the v8 and v5 maps tried (`chooseFuelLeg` null, so the leg is skipped for good), so no manifold there; the belt and splitter stand first only if the retort comes later. Needs its own ticket (the gate must cover it).
- Saves with the pit's wood feed fail to load (`logistics.wood` has no save check), so planted stands stay out of the wood feed. Fix in `frontier/save.js` first.
- Ambition goal never closes with 8 workers (waits for every worker to be jobless). A quick fix broke four suites; needs its own ticket.
- Crew idles often: lack of demand, not machine slots. Nothing wears once Tools and spare kits are stocked.
- Households: v7 197 idle rises with the bigger crew (29.5% to about 40 to 65% with 12 people). Waiting on chef: gate idle on v8 only (current), or build clear land for goods wood now. Growth stops at 4 on v8 5150 (no field ground) and at 8 on 4242 and v7 9001 (bunkhouse bill). [households.md](households.md)
- v8 maps, 16 days, More to build flags on: 197 Standard 8, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4. Clay has no patch beyond the pocket on some seeds.
- Goods are wood-limited on v7 197: about 17 ore unused because charcoal needs wood.
- v5 seed 197 with goods on: a save at tick 58,000 fails with "splitter record" (suites pin goods off).
- Without `households` (older saves), an ordered shelter on v7 197 waits long (8 stored crops rule). With it: day 3.9.
- Early research (30 days, before #170): people match research off on 5 of 8 maps; v8 4242 8 (12), 5150 4 (7), 9001 4 (12: its layout boxes in the field ground). Gate maps keep 12 people and 3 or 4 lab techs; only v8 197 buys survey charts. Runs are chaotic (4242 swings 5 to 12).
- v7 197 has nothing left to research late (idle days 21-30 about 40 to 70%); I1's tier 4 and gate answer it.
- Leaching and the wash house (taught in their suites): grit backs up while the kiln owes no bricks. Soap is lye-limited: on v8 197 (techs taught about day 12, 6 people) the leach and press wait for hands until about day 21, then 5 soap batches and 10 washes by day 28 empty the vat.
- Water works, the retort, tar goods and line poles are tested with techs taught: no 30-day run learns them (Drainage comes about day 20 on v8 197). Fields or a retort past the pipe's 40 tiles get no spur. Felt waits for a cabin or bunkhouse (v8 197: day 22). Line poles and pylons are built only when no camp stake can power the pump, which no measured run hits (the pump's stake comes first).
- Fog: the pressure ledger still counts deposits in the fog (no measured cost; research and fog keep 12, 8, 12 people on the gate maps).
- View-only figure moves (campfire walk, `campfire-art.js`) follow `colony.route`; crew are never drawn on water or cliff (`tests/frontier-campfire.js`).
- Co-op: players both behind strict networks (some mobile carriers) cannot connect (no TURN relay); the host's tab must stay visible or the game pauses for both.
- `frontier-sprite-sheets` can fail under `run-all` load (WebGL clip pixel count 36,344 vs 42,921); it passes alone. Not looked into.

## Next

Nothing starts without chef.

- I1 Process: plan in [process.md](process.md), 11 tickets. Tickets 1 to 9 done (`process: true`: tier 4 techs, water works, retort and tar tank, tar goods, line poles and pylons, ash pan, leach and grit bricks, wash house and soap, cell bench and battery bank, schema 26); ticket 10 `fuel-manifold` done (a belt tap lights the retort's fire box: fired batches run 160 ticks; schema 27); ticket 11 `process-gate` is next.
- Open for chef: households idle gate (above); clear land for goods wood (approved 2026-11-26, not started).
- Native iOS game (approved 2026-11-28): state lives in the `kinkyrascal/aftervolt-ios` repo's STATUS; milestones N0 to N9 in [ios-plan.md](../aftervolt/ios-plan.md).
