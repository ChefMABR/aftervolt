# Status, updated 2026-12-07

The one source of truth for state. Replace stale lines; history goes in [LOG.md](LOG.md). Plan and gates: `docs/aftervolt/roadmap.md`.

## Milestones

- Done: M0 to M4, growth pitch, camp growth, forestry, M5 trade, Operator voice, M5.5 Stakes, M5.6 More to build, M5.7 Contracts, map generator v8 (New Colony default), P1 Player tools, Renderer R1 to R6 (WebGL default), M5.8 Households (New Colony plays with `households: true`), Look 2 except the D2 sprite pilot.
- M6 Research done (gate 2026-11-28): New Colony plays with research and fog (schema 20): field lab, four-stage projects, fog, scouts, finds. [research.md](research.md)
- Early research (2026-11-29): New Colony knows only Hand work and Farming and tries tiers 1 and 2 out at camp by day 4 to 7. [research.md](research.md)
- I1 Process done (gate 2026-12-05): New Colony plays with process (schema 27); Water works about day 26 to 36. [process.md](process.md)
- M6.5 Relay done (gate 2026-12-05): New Colony plays with the relay (schema 32); hands-off v8 197 answers it on day 84. [relay.md](relay.md)
- I2 Freight done (gate 2026-12-06): New Colony plays with freight: roads by about day 23 (walking 46% vs 57%); carts, second camp, wagon and canal research after Signal work. [freight.md](freight.md)
- Then, in order: I3 Controls, I4 Advanced fab, O1 Off-world, M7 Polish. Seasons come after I1.

## In flight

- Steward (chef's pick 2026-12-07): player goal, orders, feedback, hands-on start; 4 tickets in [steward.md](steward.md). Ticket 1 `next-goal` built (the plaque shows the player's goal by chapter). Ticket 2 `clean-screen` built (stats behind a View switch, off by default). Next: ticket 3 `orders`.
- Web UI rehaul (Frontier Ledger): HUD, menus, research tree, hands-on first play and a phone pass done. Next: chef's look on a real iPhone.
- Camp reach: the build radius grows with the camp; crew station sites (kiln, water works) still use the campfire box.
- Code health lane: [CODE_HEALTH.md](CODE_HEALTH.md). Live co-op (two players, PeerJS, no TURN): [coop.md](coop.md).
- Play on iPhone: https://aftervolt-5ma3.vercel.app (Vercel, auto-deploys main).
- Public-ready (2026-12-07): history scanned clean (no secrets); README landing page with Frontier Ledger banner and hero, source-available LICENSE, CONTRIBUTING and issue templates added. chef flips visibility.
- GitHub Actions `run-all` hits its 30 min limit; use the local-check merge rule in `AGENTS.md`.

## Known bugs and gaps

- v7 197 spends its one stone patch by about day 20; caravan stone (part loads) now covers its bank and the relay footing, slowly. Process chains taught on day 10 cost people by day 40 (v8 4242 7).
- Saves with the pit's wood feed fail to load (`logistics.wood` has no save check). Fix in `frontier/save.js` first.
- Ambition goal never closes with 8 workers (waits for every worker to be jobless); needs its own ticket.
- Crew idles often: lack of demand, not machine slots.
- Households: v7 197 idle rises with 12 people (40 to 65%). Waiting on chef: gate idle on v8 only, or clear land for goods wood. Growth stops at 4 on v8 5150 and 8 on 4242 and v7 9001. [households.md](households.md)
- v8 maps, 16 days: 197 Standard 8 people, Rich 8, Islands 7, Sparse 3, 9001 5, 4242 4. Goods are wood-limited on v7 197.
- v5 197 with goods on: a save at tick 58,000 fails ("splitter record"). Lye is ash-limited.
- Relay (gate, 90 days): v8 4242 and v7 197 stop after stage 1. Tool wear eats the ore (about 95 replacement kits by day 95 on v8 197); the caravan covers the relay's ore and stone.
- With fog, v8 197's tank search can take minutes; a v8 197 fog save on day 12 (water techs taught day 10) fails to load ("camp field entrance").
- Co-op: strict networks on both ends cannot connect (no TURN); the host's tab must stay visible.

## Next

Steward ticket 3 `orders` ([steward.md](steward.md)). Anything else waits for chef.

- I3 Controls needs a plan chef approves (`docs/aftervolt/roadmap.md`).
- Open for chef: households idle gate (above); clear land for goods wood (approved 2026-11-26, not started).
- Native iOS game (approved 2026-11-28): state lives in the `ChefMABR/aftervolt-ios` repo's STATUS; milestones N0 to N9 in [ios-plan.md](../aftervolt/ios-plan.md).
