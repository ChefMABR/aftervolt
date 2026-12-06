# I2 Freight and vehicles (plan)

- **Status:** done (gate 2026-12-06): New Colony plays with `freight: true`. State in [STATUS.md](STATUS.md).
- **Why:** hands-off New Colony crews spent 60 to 76% of their time walking (ore 25 to 30 tiles out). Freight turns that walk into work, and gives the crew a second camp to live in.
- **Roadmap gate:** a fuelled vehicle moves a physical shipment between districts and recovers from a fuel shortage and a closed route.

## How freight works

- **Traffic** (every game, read only, `frontier/freight.js`): each tile counts the steps walked on it, halved each day (roads will save it). `FreightLedger` (observer) gives the walking share.
- **Roads** (`frontier/roads.js`): the busiest known tile with 12+ steps gets Grit 2 (the leach's waste) or else is a packed-earth track; never stone (paving ate v8 197's stone and stalled the relay). One hand at a time lays it. Road walking is 1.5x. 80 tiles at most; sites may cover them. Belts never block walkers, no overpass.
- **Handcarts** (`frontier/handcarts.js`): Boards 3, Fittings 1, built at the bench (1 per 3 people, 4 at most), parked at the stockpile. A far gather (12+ tiles) for storage or a station carries 6, not 3; 0.85 pace off road. 40 trips wear one; a board mends it.
- **Bridges** (`frontier/bridges.js`): a straight span of 1 to 4 water tiles between known banks the crew walks near, where the walk round is 15+ tiles longer (3 at most). Boards 3 and Fittings 1 a tile; set aside piece by piece. Walkable, never built on; a closed tile reroutes.
- **Second camp** (`frontier/outpost.js`): at the best far cluster (20+ steps, ore weighs most) a 2 x 2 yard with a lean-to depot (24) and a fire ring; Boards 4, Stone 6. One hand (two from 9 people), the newest arrivals, fill the depot; free hands carry it home (a cart doubles it), later the wagon. It moves only to a cluster holding 48+ and never before a canal for it is built; worked out with nowhere to go, its hands come home.
- **Spirit** (`frontier/spirit.js`): a 2 x 2 motor depot by the stockpile holds a still (Tar 2 to Spirit 1, a fluid; leaves 2 tar) and a spirit tank (16); the wagon parks there. Tar short and the tank under half: the still burns Wood 4 instead (a hand fetches it).
- **Motor wagon** (`frontier/wagon.js`): Alloy 4, Boards 6, Fittings 4, assembled at the depot. The haul road to the second camp is laid first (packed tracks if no grit; no site covers it). Roads and bridges only, 3x walking, 32 slots, 1 spirit per 100 tiles, filled for the round trip plus 10 tiles; it leaves at 12 in the depot or after half a day, not while storage is full.
- **Recovery:** short of spirit, the wagon waits and carts cover its loads; a wagon stranded mid-route keeps its cargo and a worker walks a can of spirit to it. A closed road or bridge makes it reroute on roads, or wait while the crew lays a bypass. A worked-out second camp moves.
- **Canal freight** (`frontier/canal.js`): landings within 12 steps of the motor depot and the second camp, joined by water and a cut of up to 6 dug tiles (footbridged), only where a poled barge (2x walking, 48 slots) beats the walk; Boards 16, Fittings 4, Roofing felt 2. v8 197 standard gets none.

## Techs (flag `freight`, which counts only with `process`)

| Tech | Tier | Needs | Unlocks | Samples, lab days |
| --- | --- | --- | --- | --- |
| Roads | 3 | Fired clay, Frontier camp | gravel road | Stone 6, Clay 2; 1 |
| Cartwright | 3 | Carpentry, Smelting | handcart | Boards 4, Fittings 2; 1.5 |
| Bridges | 4 | Roads, Coppicing | timber bridge | Boards 6, Fittings 2; 3 |
| Second camp | 4 | Roads, Housing, Field survey | outpost | Boards 4, Stone 6; 3 |
| Motor works | 5 | Tar works, Workshop, Roads | motor depot (still, spirit tank), motor wagon | Fittings 4, Radio parts 2, Glass 2; 6 |
| Canal freight | 6 | Bridges, Motor works, Water works | landings and cut, barge | Boards 6, Roofing felt 2; 5 |

**Pace (v8 197 hands-off, measured at the gate):** Roads about day 23 and 80 tiles by day 30; the other freight techs wait for Signal work (research picks, `freightResearchNeed`), so carts come about day 66 and the second camp and wagon after the relay. The relay answers about day 82.

## Tickets (one PR each; each building, vehicle and road draws its own art in its ticket)

1 to 10 done: `freight-registry`, `roads` (`save.roads`), `handcarts` (`save.carts`), `bridges`, `second-camp` (`save.outpost`), `spirit` (`save.motorDepot`), `motor-wagon` (`save.wagon`), `freight-recovery` (job `can`, `outpost.moves`), `freight-panel` (`freight-pane.js`; no route overlay, the haul road shows as gravel), `canal` (`save.canal`). FILE_MAP has each module.
11. `freight-gate` done: `freight: true` for New Colony.

## Gate (ticket 11, passed 2026-12-06)

- `freight-gate.js`: v8 197 hands-off 60 days, 80 road tiles; walking on days 31 to 60 46% against 57% without freight; nobody leaves. The second camp and wagon wait for the relay's techs (chef's card, recommended option).
- `freight-gate-taught.js`: freight techs taught on day 12: the second camp lives, moves 3 times, the wagon brings 3+ loads home by day 60 (then the camp store is full and it waits; plan said 10). Recovery (a can to a stranded wagon, a closed road, a camp moving) is `freight-recovery.js`.
- `relay-gate*.js` play with freight on; v8 197 answers about day 82. Fixes it took: sites keep stone, clay and ore deposits reachable (`chooseFootprint`), bought stone goes to the relay footing first, water spurs may run twice SPUR_RUN.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); new items, recipes and buildings need `content.js` rows. Spirit is a fluid: never carried, counted in `save.fluids`.
- Road speed is a walk multiplier in `crew.js`, never a map change. Never call `campFieldSite()` per tick.
- `goals.js` is over budget: goal steps go in `goals-steps.js`, rules in the freight modules. Keep CRLF files CRLF.
