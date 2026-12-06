# I2 Freight and vehicles (plan)

- **Status:** plan, written 2026-12-05 under chef's "keep going non-stop". State in [STATUS.md](STATUS.md).
- **Why:** Hands-off New Colony runs (days 11 to 40) spend 60 to 76% of worker time walking, 12 to 25% working: v8 197 at day 30 walks 76% with ore 29 tiles out; v8 4242 68% with ore 25 out. Freight turns that walk into work, and gives the crew a second camp to live in.
- **Roadmap gate:** a fuelled vehicle moves a physical shipment between districts and recovers from a fuel shortage and a closed route.

## How freight works

- **Traffic** (every game, read only, `frontier/freight.js`): each tile counts the steps walked on it, halved each day (roads will save it). `FreightLedger` (observer) gives the walking share.
- **Roads** (`frontier/roads.js`): Grit 2 (the leach's waste) or Stone 1 past a reserve of 4 pays for the busiest known tile with 12+ steps; one hand at a time lays it or fetches stone (while deposits hold 30). Road walking is 1.5x. 80 tiles at most; sites may cover them. Belts never block walkers, no overpass.
- **Handcarts** (`frontier/handcarts.js`): Boards 3, Fittings 1, built at the bench (1 per 3 people, 4 at most), parked at the stockpile. A far gather (12+ tiles) for storage or a station carries 6, not 3; 0.85 pace off road. 40 trips wear one; a board mends it.
- **Bridges** (`frontier/bridges.js`): a straight span of 1 to 4 water tiles between known banks the crew walks near, where the walk round is 15+ tiles longer (3 at most). Boards 3 and Fittings 1 a tile; set aside piece by piece. Walkable, never built on; a closed tile reroutes.
- **Second camp (outpost):** at a deposit cluster 20 or more tiles out, the crew builds a depot, a shelter and a campfire. Workers assigned there gather into the depot and sleep there; a household may move out. Food goes out and ore, stone and wood come in by cart and later by wagon.
- **Spirit:** a still turns Tar 2 into Spirit 1 (a fluid, like water and tar) into a spirit tank at the motor depot.
- **Motor wagon:** built at the workshop (Alloy 6, Drive assemblies 2, Fittings 4, Boards 6), parked at the motor depot at camp. It drives roads and bridges only, 3 times walking speed, 32 slots, burns spirit per tile and a little idling. Before it leaves it budgets the trip there and back plus a reserve; short of that it waits and says so.
- **Recovery:** short of spirit, the wagon waits and carts cover its loads; a wagon stranded mid-route keeps its cargo and a worker walks a can of spirit to it. A closed road or bridge makes it reroute on roads, or wait while the crew lays a bypass. Loads survive a reload.
- **Canal freight:** landings on two shores of one water body, a barge (Boards 10, Fittings 4, Roofing felt 2) with 48 slots, poled or burning spirit; a short canal cut (up to 6 tiles, crew-days of digging) joins two waters. Built only where the water route beats the road.

## Techs (flag `freight`, which counts only with `process`)

| Tech | Tier | Needs | Unlocks | Samples, lab days |
| --- | --- | --- | --- | --- |
| Roads | 3 | Fired clay, Frontier camp | gravel road | Stone 6, Clay 2; 1 |
| Cartwright | 3 | Carpentry, Smelting | handcart | Boards 4, Fittings 2; 1.5 |
| Bridges | 4 | Roads, Coppicing | timber bridge | Boards 6, Fittings 2; 3 |
| Second camp | 4 | Roads, Housing, Field survey | outpost depot, shelter | Boards 4, Stone 6; 3 |
| Motor works | 5 | Tar works, Workshop, Roads | still, spirit tank, motor depot, motor wagon | Fittings 4, Radio parts 2, Glass 2; 6 |
| Canal freight | 6 | Bridges, Motor works, Water works | landing, barge, canal cut | Boards 6, Roofing felt 2; 5 |

**Pace targets (v8 197 hands-off):** roads and carts about day 15 to 25, a bridge (where a river detour exists) 28 to 38, the second camp 40 to 55, the wagon running 50 to 65, canal after the relay (endless play). The relay still answers by day 90.

## Tickets (one PR each; each building, vehicle and road draws its own art in its ticket)

1. Done. `freight-registry`: flag, the six techs (planned content in `RESEARCH_PLANNED`), traffic count, `FreightLedger`.
2. Done. `roads`: `save.roads` (tiles, paid, stone, grit, traffic), job stage `road`, gravel art under the pipes.
3. Done. `handcarts`: `save.carts`, job stage `cart`, cart art ahead of the worker.
4. Done. `bridges`: `save.bridges`, job stage `bridge`, plank art; v8 197 builds two by day 24 once known.
5. `second-camp` (`frontier/outpost.js`): site at a far cluster, depot, shelter, campfire; assigned workers live and gather there.
6. `spirit` (`frontier/spirit.js`): Spirit fluid row, still and spirit tank on the fluids network.
7. `motor-wagon` (`frontier/wagon.js`): depot, wagon, road-only drive, fuel budget, dispatch between the camp and the outpost depots.
8. `freight-recovery`: fuel shortage, stranded wagon and can, closed route reroute or bypass, reload checks.
9. `freight-panel` (display): Freight tab (wagon, carts, loads, waits with Locate), route overlay, fuel gauge on the wagon.
10. `canal` (`frontier/canal.js`): landings, barge, canal cut.
11. `freight-gate`: `freight: true` for New Colony; gate tests below.

## Gate (ticket 11)

- v8 197, New Colony with freight, hands-off 60 days: roads laid, the second camp lived in, the wagon moves at least 10 loads between the depots; walking share on days 31 to 60 at least 10 points below the same run without freight; nobody leaves.
- Recovery: from a saved day-60 state, drain the spirit (the wagon waits, carts cover, it resumes after the still refills) and close a road tile on its route (it reroutes or waits for a bypass); cargo is never lost; saves round-trip mid-trip.
- The relay gate still answers by day 90 with freight on.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need `content.js` rows. Spirit is a fluid: never carried, counted in `save.fluids`.
- Road speed is a walk multiplier in `crew.js`, never a map change. Never call `campFieldSite()` per tick.
- `goals.js` is over budget: goal steps go in `goals-steps.js`, rules in the freight modules. Keep CRLF files CRLF.
