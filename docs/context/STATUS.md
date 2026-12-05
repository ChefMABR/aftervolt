# Status, updated 2026-12-05

The one source of truth for state. Replace stale lines; history goes in [LOG.md](LOG.md). Plan and gates: `docs/aftervolt/roadmap.md`.

## Milestones

- Done: M0 to M4, growth pitch, camp growth, forestry, M5 trade, Operator voice, M5.5 Stakes, M5.6 More to build, M5.7 Contracts, map generator v8 (New Colony default), P1 Player tools, Renderer R1 to R6 (WebGL default), M5.8 Households (New Colony plays with `households: true`), Look 2 except the D2 sprite pilot.
- M6 Research done (gate 2026-11-28): New Colony plays with research and fog (schema 20): field lab, four-stage projects, fog, scouts, finds. [research.md](research.md)
- Early research (2026-11-29): New Colony knows only Hand work and Farming and tries tiers 1 and 2 out at camp by day 4 to 7. [research.md](research.md)
- I1 Process done (gate 2026-12-05): New Colony plays with process (schema 27); Water works about day 26 to 36. [process.md](process.md)
- Then, in order: M6.5 Relay, I2 Freight, I3 Controls, I4 Advanced fab, O1 Off-world, M7 Polish. Seasons come after I1.

## In flight

- Web UI rehaul (Frontier Ledger, DECISIONS): done: HUD, menus, notebook research tree, hands-on first play, and a phone pass (pinch zoom, slim top bar, thumb Build button). Next: chef's look on a real iPhone.
- Camp reach (2026-11-29): the build radius grows with the camp (from the campfire or any finished building). Crew station sites (kiln, water works) still use the campfire box.
- Code health lane: behaviour-neutral refactors, ranked tickets in [CODE_HEALTH.md](CODE_HEALTH.md).
- Live co-op (2026-11-29): Co-op, Host gives an invite link; a friend who opens it plays the host's colony live, with each player's cursor and selection in their colour. Two players for now; free (PeerJS public broker, STUN, no TURN). [coop.md](coop.md)
- Play on iPhone: https://aftervolt-5ma3.vercel.app (Vercel, auto-deploys main; Safari, Share, Add to Home Screen). Loads at 430 px wide with no overflow; saves live in that browser.
- GitHub Actions has not run since 2026-11-27; use the local-check merge rule in `AGENTS.md`.

## Known bugs and gaps

- Process (gate runs): v7 197 spends its one stone patch by about day 20, so its pump (and the bank) wait on stone. Chains taught on day 10 cost people by day 40 (v8 197 8, 4242 5, v7 197 8; 12 untaught). Water never runs short on its own (the pump makes about 100 a day, the camp uses about 10).
- Saves with the pit's wood feed fail to load (`logistics.wood` has no save check), so planted stands stay out of the wood feed. Fix in `frontier/save.js` first.
- Ambition goal never closes with 8 workers (waits for every worker to be jobless). A quick fix broke four suites; needs its own ticket.
- Crew idles often: lack of demand, not machine slots. Nothing wears once Tools and spare kits are stocked.
- Households: v7 197 idle rises with the bigger crew (29.5% to about 40 to 65% with 12 people). Waiting on chef: gate idle on v8 only (current), or build clear land for goods wood now. Growth stops at 4 on v8 5150 (no field ground) and at 8 on 4242 and v7 9001 (bunkhouse bill). [households.md](households.md)
- v8 maps, 16 days, More to build flags on: 197 Standard 8, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4. Clay has no patch beyond the pocket on some seeds.
- Goods are wood-limited on v7 197: about 17 ore unused because charcoal needs wood.
- v5 seed 197 with goods on: a save at tick 58,000 fails with "splitter record" (suites pin goods off).
- Without `households` (older saves), an ordered shelter on v7 197 waits long (8 stored crops rule). With it: day 3.9.
- Early research (30 days, before #170): people match research off on 5 of 8 maps (v8 5150 and 9001 fewer); runs are chaotic.
- v7 197 idle days 21-30 is 20% with process on (36.9% off), measured 2026-12-05.
- Lye is ash-limited: the leach mostly waits for ash (the generator burns slowly); soap leaves owed cells their lye only while the shelf holds soap.
- Relay pace (v8 197 New Colony, `relay: true`, 70 days): beacon day 20, Water works 31, Tar works 42, Line work 49; no Relay survey or Storage cells by day 70. Taught early (fog off) stage 2 is done by day 44.
- Found in ticket 4 (on main too): with fog, v8 197's tank search can take minutes (slow `chooseFootprint`); a v8 197 fog save on day 12 (water techs taught day 10) fails to load ("camp field entrance").
- Relay footing (taught early in `tests/relay-site.js`): the 8 shifts take about 2 to 7 days, since a worker walks 30+ tiles out for most shifts; the rubble cache waits for the field lab like any find. Tune in the gate.
- Line poles and pylons for the pump are built only when no camp stake can reach it (no measured run hits it). Felt waits for a cabin or bunkhouse.
- Fog: the pressure ledger still counts deposits in the fog (no measured cost; research and fog keep 12, 8, 12 people on the gate maps).
- Co-op: players both behind strict networks (some mobile carriers) cannot connect (no TURN relay); the host's tab must stay visible or the game pauses for both.
- `frontier-sprite-sheets` can fail under `run-all` load; it passes alone.

## Next

Nothing starts without chef.

- M6.5 Relay: plan in [relay.md](relay.md) (10 tickets). Tickets 1 to 4 done (milestones, registry, `relay-site` stage 1 Footing, `relay-power` stage 2: relay pylons and a charged cell rack, schema 29). Next: ticket 5 `relay-parts`.
- Open for chef: households idle gate (above); clear land for goods wood (approved 2026-11-26, not started).
- Native iOS game (approved 2026-11-28): state lives in the `kinkyrascal/aftervolt-ios` repo's STATUS; milestones N0 to N9 in [ios-plan.md](../aftervolt/ios-plan.md).
