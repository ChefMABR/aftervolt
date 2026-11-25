# Creative director pitches

Proposals only. Nothing here is a build. Frontier's live recipes stay as they are in `frontier.js`. The power bridge (manual fuel, one generator, wiring, fuel exhaustion, hand recovery) is the only slice these numbers are aimed at. Belts, inserters, a farm lamp, and pole tiers 2 and 3 are pitches.

60 ticks = 1 sim second. Watts below mean joules per sim second. A tick debits `watts / 60` joules.

## Live colony, from the code

Four workers, Morrow, Vesper, Iona, and Kite. Carry cap 8. One operator slot on the pit, the furnace, the bench, and the workshop.

| Batch | Recipe | Ticks | Full-uptime rate |
| --- | --- | --- | --- |
| Charcoal | 3 Wood → 2 Charcoal | 240 | 0.50 charcoal/s, 0.75 wood/s |
| Furnace | 3 Ore + 1 Charcoal → 2 Alloy | 240 | 0.25 charcoal/s, 0.50 alloy/s |
| Boards | 2 Wood → 3 Boards | 240 | 0.50 wood/s |
| Fittings | 2 Alloy → 4 Fittings | 240 | 0.50 alloy/s |
| Spare kit | 1 Alloy + 1 Board → 1 tool kit | 240 | one kit per 4 s |
| Drive | 2 Alloy + 2 Fittings → 1 drive | 360 | one drive per 6 s |
| Farm | 2 Wood + seed, once | 10,800 grow | 6 crops, seed returned |

Furnace fuel buffer is 4. That is 4 batches, 16 sim seconds, 960 ticks. One pack can hold 6 ore + 2 charcoal, exactly two furnace batches, or 8 charcoal, exactly two full fuel buffers.

One staffed pit makes charcoal twice as fast as one staffed furnace burns it. The fuel ratio is 1 pit : 2 furnaces. The spare is 0.25 charcoal/s. The starter wood budget in code is 16, and it includes 3 wood for one charcoal batch. The farm's 2 wood is paid once. Charcoal wood does not come back.

Generator version 5 does not place buildings on fixed offsets. `generatePatchFrontier` calls `generateFrontier` at generator version 3, which searches for sites within Manhattan distance 18 of a lake-side camp. Farms must touch water. The offsets stockpile (1,0), bench (1,4), farm (8,0) / (8,4) / (8,8), charcoal (−4,−3), furnace (1,−4), and workshop (5,−5) are the generator version 2 layout still in the file. Camp jitter of up to 4 tiles is also that version 2 branch (`layout(5)` added to camp 8,8). Pole counts below use that layout as the worked example, and say where a version 5 search can break them.

Standard map is 64 × 44 = 2,816 tiles.

## Sources checked

Normal quality only. Higher quality rows exist on the same pages and are not used.

| Game | What was checked | Source |
| --- | --- | --- |
| Factorio | Small pole supply 5×5, wire reach 7.5 | [Small electric pole](https://wiki.factorio.com/Small_electric_pole) |
| Factorio | Medium pole supply 7×7, wire reach 9 | [Medium electric pole infobox](https://wiki.factorio.com/index.php?title=Infobox:Medium_electric_pole&oldid=215617), 2 Sep 2025 |
| Factorio | Big pole supply 4×4, wire reach 32. Reach rose from 30 to 32 in 2.0.7 | [Big electric pole](https://wiki.factorio.com/Big_electric_pole) |
| Factorio | Substation supply 18×18, wire reach 18. Both rose from 16 in 0.15 | [Substation](https://wiki.factorio.com/Substation) |
| Factorio | Different poles connect at the shorter reach. A building is on the network if one tile sits in a supply area | [Electric system](https://wiki.factorio.com/Electric_system) |
| Factorio | Boiler 1.8 MW, 60 steam/s, 100% into the engine. Steam engine 900 kW, 30 steam/s. Ratio 1 boiler : 2 engines. Coal is 4 MJ, so one coal is about 2.2 s (4 / 1.8) | [Power production](https://wiki.factorio.com/Power_production), [Boiler](https://wiki.factorio.com/Boiler) |
| Factorio | Burner mining drill 150 kW, mining speed 0.25, about 7 items per coal | [Burner mining drill](https://wiki.factorio.com/Burner_mining_drill) |
| Factorio | Assembling machine 1: crafting speed 0.5, 75 kW listed consumption, 2.5 kW drain | [Assembling machine 1](https://wiki.factorio.com/Assembling_machine_1) |
| Factorio | Beacon 480 kW, always on, even if the machine is stopped. One beacon transmits at distribution efficiency 1.5. Each beacon's strength is `1.5 / sqrt(n)`. One beacon is 150% of the module. Two are 212.13% | [Beacon](https://wiki.factorio.com/Beacon) |
| Satisfactory | Biomass burner 30 MW. Fuel use scales with demand. Wood is 100 MJ, so 3.33 s at full load. Leaves 15 MJ, 0.50 s. Biomass 180 MJ, 6.00 s. Solid biofuel 450 MJ, 15.00 s | [Biomass Burner](https://satisfactory.wiki.gg/wiki/Biomass_Burner) |
| Satisfactory | A manifold fills machines in series and overflows when a machine is full. A balancer splits equally and grows fast as machines are added. The wiki says to prefer manifolds when the belt can carry the rate | [Manifold](https://satisfactory.wiki.gg/wiki/Manifold), [Balancer](https://satisfactory.wiki.gg/wiki/Balancer) |
| Oxygen Not Included | Coal generator +600 W, coal 1,000 g/s, storage 600 kg, 360 kJ before a refill. It keeps burning if batteries are full unless a smart battery shuts it off. The page's tip uses a 90% standby threshold. Delivery is the dupe's job. The same wiki's power guide lists the manual generator at 400 W and says that output does not change with Athletics | [Coal Generator](https://oxygennotincluded.wiki.gg/wiki/Coal_Generator), [Power circuits](https://oxygennotincluded.wiki.gg/wiki/Guide/Power_Circuits) |
| RimWorld | Wood-fired generator 1,000 W, 22 wood per day, holds 75, runs 3.27 days. Burn does not follow the load. Switching it off stops both fuel and power. Colonists haul the wood | [Wood-fired generator](https://rimworldwiki.com/wiki/Wood-fired_generator) |
| Mindustry | Steam generator base 330 power/s. Coal 0.66/s at 100% efficiency, spore pod 0.66/s at 115%, blast compound 0.66/s at 40%, pyratite 0.22/s at 140%. Water 6/s. Production time 1.5 s. 330 × 1.15 = 379.5 is arithmetic on those two fields, not a separate listed output | [Steam Generator](https://mindustrygame.github.io/wiki/content/blocks/power/310-steam-generator/) |

Not used. The RimWorld global work speed page lists 0% light as ×0.3 and, on the next row, `0.8 + light × 2/3` for 0–30% light. Those lines disagree, so no light-speed percent is taken from it. The Captain of Industry boiler page shows a coal boiler with 4 workers and no electricity draw. Its recipe quantities are images and were not readable. Community claims of 1 boiler : 2 high-pressure turbines are unverified here.

The old Relay Nine figures (150 W generator, 90 W lamp, 128% growth, 6% manual growth) are a removed scenario. They are not a Frontier default.

## Eight ideas

### 1. Demand-following generator

The crew finishes a drive, then stands at a dark workshop while a charcoal stack sits in the stockpile. Someone has to feed a generator by hand. When the workshop is idle, the stack does not shrink. When the drive starts, the stack shrinks at a rate the player can count.

Proposed accounting, not a live stat: one charcoal is 12,000 J chemical. The generator converts at 50%, so 6,000 J electrical. Rated output 100 W. Idle draw 0 W. Burn follows delivered watts, the way a Factorio boiler burns only while it makes steam and a Satisfactory biomass burner slows when the load drops. RimWorld's wood generator does the opposite: 1,000 W and 22 wood per day whether or not the colony is drawing, until a colonist switches it off.

At 100 W, one charcoal lasts 60 sim seconds, 3,600 ticks. A workshop that draws 60 W only while a batch runs costs 1 J per tick. A 240-tick fittings batch costs 240 J. A 360-tick drive costs 360 J. One charcoal is 100 s of workshop time, 16 full drives (6,000 / 360) with 240 J left over. Headroom on the 100 W rating is 40 W, 40%.

One boiler in Factorio is 1.8 MW, which is 12 burner drills at 150 kW, or 24 assembling machine 1s at the listed 75 kW. That ratio is how a megabase is planned. Frontier has four people. The useful ratio is one charcoal : 60 s at full rating, visible in the inspector.

Power bridge now. This is the burn rule. Belts are not required.

Careless version: a constant 100 W burn with the workshop idle eats 1 charcoal per 60 s. A farm grow is 180 s, so that is 3 charcoal, 4.5 wood, every crop cycle, which is 2.25 times the farm's entire 2 wood. Those 4.5 wood are also 6.75 boards, more than the workshop's 6-board bill. The food loop loses if wood that should stay as a farm or as boards is shoveled into an idle generator. A save that stores only item counts will delete or duplicate a half-burned charcoal. Store the remaining joules of the active piece separately.

### 2. Furnace keeps two charcoal

The player sees the furnace buffer at 4, then watches a hauler take charcoal to the generator and the next alloy batch sit with ore and no fuel. The drive waits on fittings. The fittings wait on alloy.

The furnace burns 1 charcoal per 240 ticks. Two charcoal is 8 sim seconds, two alloy batches, 4 alloy, which is the old first alloy goal. The generator may be filled only while the furnace buffer holds at least 2, or while the furnace has no ore and no open batch. Half of 4 is the reserve.

The spare rate, if both stations are staffed, is 0.25 charcoal/s. The generator at 100 W wants 100 / 6,000 = 1/60 charcoal/s. The spare is 15 times the generator's full burn. Wood and the operator are the limit, not the ratio. Stealing the furnace's next charcoal stops alloy for a full 4 s batch.

Factorio's 1 boiler : 2 engines is a build ratio: you place the second engine. Here the second "engine" is the generator, and it must live on the surplus, because the same four people cannot staff a second furnace and still eat.

Power bridge now. It is a haul rule, not a new machine.

Careless version: a shared charcoal pile with no reserve feeds the generator first. The furnace starves, fittings stop, the drive stops, and a player who thinks the colony needs more power burns the fuel that makes the power parts. Food hauling already outranks industry. A fuel reserve that ignores that order will pull a worker off a hungry crew.

### 3. Stall at half power

The workshop's bar slows, then stops cleanly, and the inspector says underpowered. It does not flicker between one tick of progress and one tick of pause.

Workshop request is 60 W while a batch is in progress, and 0 W otherwise. Allocated power at or above 60 W is full speed. Between 30 W and 60 W, progress scales by allocated / 60. At 45 W a 240-tick batch takes 320 ticks. Below 30 W, which is 50% of the request, progress is 0 and inputs already paid stay in the batch. Spec 09 already asks for a minimum. The 50% figure is the proposed minimum.

A second 60 W request on a 100 W generator fair-shares to 50 W each, 83% speed, still above the floor. A third drops each to 33 W, which is 56% and still above 30 W. A fourth drops each to 25 W, under the floor, and every machine stops. That cliff is why the bridge should wire one consumer. Priority comes later: the workshop keeps its 60 W and extras only get the remaining 40 W. One extra then runs at 40/60 = 67%. Two extras get 20 W each and stop, while the workshop stays at full speed. The machine that can still craft a spare kit must not be the one that browns out.

Oxygen Not Included's coal generator is 600 W and wastes fuel if it is left on after the batteries are full. The lesson to copy is the shutoff, not the watt size. The lesson to refuse is a brownout that hits every machine at once, because nobody is watching a thousand drills. They are watching four names.

Power bridge now, for the single workshop load. The priority split is the rule to use if a second load is added in the same pass. It is not a request to add one.

Careless version: proportional slowdown with no floor looks like a stuck worker. The player cannot tell underpowered from "Kite is walking". Fair-share without priority can stall the workshop below 30 W and leave no powered bench to craft the parts that restore power. Hand recovery has to stay on the unpowered pit, furnace, and bench. Do not require watts to make charcoal.

### 4. Show the 1:2 surplus, do not build it

The inspector can say: this pit, if someone stands here, fuels two furnaces, and one operator is free. Nobody lays a second furnace just to match a chart.

Numbers are the live ones. Pit 0.50 charcoal/s, furnace 0.25 charcoal/s, surplus 0.25/s, generator demand 0.0167/s, surplus 15×. A second furnace would consume the surplus and leave the generator the scraps of walking time. With four people, pit + furnace + food + one haul already spends the crew.

Factorio players place 2 engines per boiler because placement is the game. Aftervolt differs because the player does not place the second furnace. The crew would have to staff it, and the player should see the unstaffed half as a sentence, not as a ghost building.

Hold. A sentence in the fuel inspector could ship with the bridge. A second furnace is not part of the bridge.

Careless version: spawning a second furnace to "use the ratio" doubles ore hauling and splits the one operator. Alloy per second does not rise. The food forecast loses a body for the 10,800-tick grow.

### 5. Manifold, not a balancer

When belts exist, charcoal should fill the furnace buffer to 2 and only then overflow to the generator. The player watches the near machine start, then the next one. A balancer that splits 50/50 looks fair and hides who is waiting.

The first inserter pitch, not a build: one item every 60 ticks. The furnace takes 4 inputs (3 ore + 1 charcoal) in 240 ticks, which is 1 item/s. A 60-tick swing matches that batch and does not outrun it. Carry cap 8 is eight of those swings, 480 ticks, one pack.

Satisfactory's manifold page: splitters in a line, closer machines fill first, a full machine overflows, and given enough input the line reaches 100%. A balancer splits 1:n equally and gets large as the machine count grows. The wiki's advice is to use a manifold when one belt can hold the rate. Frontier's rate is tiny. The reason to copy the manifold is readability. The first machine in line should be the furnace, because idea 2 says the furnace holds a reserve of 2.

First belts. Not this bridge. The haul rule in idea 2 is the pre-belt version of the same priority.

Careless version: a 50/50 splitter on the first charcoal sends half the stack to a generator that wants 1/60 per second. The furnace still gets 0.25/s if the pit is fully staffed, so the steady state can look fine, and the startup still delays the first alloy. On a version 5 map the pit is not always staffed. Half of a thin charcoal stream starves the furnace. A fast inserter that moves more than 1 item/s empties the 4-slot output before a hauler arrives, then jams, and the jam is off-screen if the belt graphic is busier than the worker.

### 6. A second person at the bench, with a falling bonus

Two names stand at the furnace. The batch finishes a little early. The third person who walks over helps less than the second. Nobody builds a beacon that drinks power while the crew is eating.

Proposed bonus, not a Factorio module percent: the first extra worker adds 25% craft speed. Each extra worker's share is `25% / sqrt(n)`, where n is the number of extra workers. One extra: 240 ticks become 192 ticks, 48 ticks saved, 20% less time. Two extras: 25% / sqrt(2) = 17.7% each, together 35.4%, 240 ticks become 177 ticks. The cost is the person. Watts added: 0.

A Factorio beacon always draws 480 kW, including when the machine is halted. One normal beacon transmits at 150% of its module. Two transmit at 212.13% together, so the second adds 62 points, not another 150. The falling curve is the part to copy. The always-on 480 kW is the part to refuse. A watched crew pays in attention, not in a building that runs during dinner.

Later. It breaks the one-operator slot the bench, pit, furnace, and workshop use today. Not the power bridge, and not the first belts.

Careless version: a flat +25% per extra body with no curve means all four workers stack on the furnace and food is ignored. Saving the operator slot into a save that only knows one occupant will drop the second worker or duplicate the batch. The observer must show both names or the speed change looks like a bug.

### 7. No idle tax until a machine runs alone

The first generator is silent when nothing is crafting. Later, an unattended cell has a small steady cost so the crew has a reason to switch it off. The player can see that cost next to the farm timer.

Bridge idle draw is 0% of rating. A later unattended machine pays 10% of its request while connected and idle. A 60 W machine idle is 6 W, 6 J/s, 1,080 J over a 180 s grow, 18% of one charcoal. That is visible on a 60 s runway and it does not eat 4.5 wood a crop.

Factorio's assembling machine 1 lists 75 kW and a 2.5 kW drain, 1/30 of the listed consumption. Beacons are the extreme: 100% of 480 kW while the line is stopped. RimWorld burns 100% of the wood whenever the generator is switched on. Mindustry's steam generator lists fuel at 100%, 115%, 40%, and 140% efficiency by item, so the fuel type changes the yield, and a bad fuel (blast compound at 40%) is a real mistake. Frontier's first mistake to avoid is idle burn, not a catalog of fuels.

Hold the 10% for the first unattended cell. The bridge stays at 0%.

Careless version: copying the beacon, or RimWorld's constant burn, onto the bridge is idea 1's failure mode. Copying a 40% "bad fuel" penalty onto charcoal makes the furnace and the generator disagree about the same item. One charcoal has to mean one thing.

### 8. Do not bring the grow lamp back as a food multiplier

A lamp on the farm is a small, named load at the end of a wire. It is not a second growth rate hiding in the crop timer. The seed stays protected. Hunger still outranks the lamp.

If a lamp is ever switched on, cap the growth bonus at +25%. The 10,800-tick grow becomes 8,640 ticks. The harvest comes 2,160 ticks, 36 sim seconds, sooner. Yield stays 6 crops plus the seed. Proposed draw: 40 W, and only while the crop is growing. That 40 W is the headroom left under the 100 W generator when the workshop is at 60 W.

Both on, continuously: 60 + 40 = 100 W. That is 6,000 J per minute, exactly 1 charcoal per minute, 1.5 wood per minute. Over one 180 s grow, 3 charcoal, 4.5 wood. The lamp alone is 40/100 = 0.40 charcoal per minute, 0.72 wood per minute, 2.16 wood per grow. One pit batch of 3 wood is then a bit more than one full-grow of lamp fuel, and it is gone, while the farm's own 2 wood was paid once.

The removed Relay Nine lamp was 90 W and 128% growth against a 6% manual floor. Putting that pair back would outrun the food math the crew already uses. Oxygen Not Included's real early win is different: the coal generator makes 600 W with no dupe on the wheel, against a manual generator at 400 W that occupies someone the whole time. Frontier's generator does not free the workshop operator. The drive still needs a person. There is no labor payback until a machine runs unattended. Do not tune the bridge for a payback that is not there.

Later. Not the bridge. The pole section sizes the wire so a future lamp can be reached. It does not add the lamp.

Careless version: a 128% grow makes food look solved and hides charcoal stealing wood from the next pit batch. A lamp that only runs on power, with no manual watering path, means a fuel outage deletes the harvest. The 10,800-tick schedule has to remain the unpowered baseline.

## Power poles

Same connection rule as Factorio. Wire reach is how far a pole connects to another pole or to a pole that covers the generator. Supply area is the square that powers a building. One tile of the building inside that square is enough. Poles of different tiers connect at the shorter reach. The generator does not power the map by itself. A pole's supply square has to cover one tile of the generator, and the building's pole has to be on that same connected network.

Three states stay separate. Disconnected: no wire path to a fueled generator. Fuel-starved: the path exists, and the generator has no charcoal and no joules left in the active piece. Underpowered: the path exists, fuel is burning, and the building is below its request. Below 50% of its request, progress is 0 (idea 3).

Aftervolt reach is Chebyshev, king steps, so both distances are squares the player can count. Factorio's wire reach is Euclidean, which is why the small pole's 7.5 is not an integer. The half tile is not copied.

Worked example is the version 2 offsets, not a version 5 guarantee. Furnace origin (1,−4), footprint 2×2, nearest farm origin (8,0). Nearest tiles are 6 king steps apart. A 5×5 square spans 4 steps from edge to edge, so it cannot cover a furnace tile and a farm tile at once. A 7×7 can: a pole at (5,−1) covers furnace tile (2,−3) and farm tile (8,0). That is why tier 1 stays 5×5, and why tier 2 is not in the bridge.

| Tier | When | Supply square | Wire reach | Factorio cousin, normal quality | Cost for one pole |
| --- | --- | --- | --- | --- | --- |
| 1 Camp stake | Power bridge now | 5×5 | 7 | Small pole, 5×5 and 7.5 | 2 Wood + 1 Board. Alloy 0. Fittings 0 |
| 2 Line pole | First belts. Hold | 7×7 | 9 | Medium pole, 7×7 and 9 | 2 Boards + 1 Alloy. Wood 0. Fittings 0 |
| 3 Yard mast | Later wide yard. Hold | 15×15 | 15 | Substation is 18×18 and 18. Big pole is the opposite shape, 4×4 and 32, and is not the cousin | 4 Boards + 2 Alloy + 2 Fittings. Wood 0 |

Tier 1 is the only pole in the bridge.

One tier-1 pole covers 25 tiles. That is 25 / 2,816 = 0.89% of a standard map. Tier 2 would be 49 / 2,816 = 1.74%. Tier 3 would be 225 / 2,816 = 7.99%.

Camp, furnace, and the near farm (8,0) take two tier-1 poles on the version 2 offsets. A pole at (1,−2) covers camp (0,0) and the furnace footprint. A pole at (7,0) covers the farm (8,0)–(9,1). The king distance between those poles is 6, inside reach 7. The far farm sites (8,4) and (8,8) are king distance 8 and 12 from the furnace pole. Reach 7 does not touch them. They need a third tier-1 pole in between, or a later mast. Generator version 5 can place the farm anywhere in the Manhattan-18 search, so two poles is the target when the gap is 7 or less, not a promise on every seed.

Two tier-1 poles cost 4 Wood + 2 Boards. The board batch that pays those 2 boards consumes 2 wood and leaves 1 board. No alloy and no fittings, so the bill cannot take the drive's 2 Alloy + 2 Fittings. The drive's fittings are already committed: the workshop building takes 4 fittings and the drive takes 2, which is two fitting batches.

Tier 2's 7×7 is the belt-row pole. It is held because one of them, placed in the gap, can power both the furnace and the near farm, which erases the two-pole lesson. Its 1 alloy is half a furnace batch and does not touch the fitting stack.

Tier 3's 2 Alloy + 2 Fittings is one drive. The crew builds another drive or a mast, not a mast hidden inside the first drive's budget. A 15×15 centered on the starter yard is the wide cover. It is too large for the bridge. One mast would light the furnace and every farm plot on the version 2 offsets and make the wire puzzle disappear.

Charcoal if a future lamp and a future machine both draw: lamp 40 W plus machine 60 W is 100 W, the full rating. At 6,000 J per charcoal that is 1 charcoal per minute, 1.5 wood per minute. See idea 8 for the per-grow split. The lamp is not in the bridge. The pole reach is sized so the second stake can see the farm when the lamp exists.

What a careless pole breaks: a supply square big enough to cover furnace and farm on day one, so the player never sees a disconnected farm. A generator with wireless reach, so poles are decoration. One state called "no power" that merges a cut wire, an empty buffer, and a 45 W brownout. Saving connections without the version 5 site list, or hard-coding the version 2 offsets into version 5 seeds. A pole cost in fittings that steals the drive.

## Recommend now / hold

Recommend now, three number changes for the bridge, plus the one pole tier:

1. One charcoal is 12,000 J chemical at 50%, so 6,000 J electrical. Generator rating 100 W. Burn follows the load. Idle draw 0. One charcoal is 60 s at 100 W.
2. Generator buffer holds 4 charcoal. Warn when less than 6,000 J remains, which is 60 s at the rated 100 W. The workshop is the only bridge load: 60 W during a batch, 0 W otherwise, 40% headroom. Progress scales above 50% of the request and stops below it (30 W for the workshop).
3. The furnace keeps 2 charcoal before any charcoal is hauled to the generator, while it has ore or an open batch.

Pole tier 1 ships with that bridge. Supply 5×5, wire reach 7, cost 2 Wood + 1 Board. Two of them cover camp, furnace, and the near farm on the version 2 offsets. That is 0.89% of the standard map per pole.

Hold:

- Pole tier 2 until the first belts. Supply 7×7, wire reach 9, cost 2 Boards + 1 Alloy.
- Pole tier 3 until a wide yard. Supply 15×15, wire reach 15, cost 4 Boards + 2 Alloy + 2 Fittings.
- The 1:2 surplus as a second furnace. An inspector sentence is enough.
- Belt manifold and a 60-tick inserter.
- The extra-worker bonus, +25% then `25% / sqrt(n)`, 0 W.
- The 10% idle tax. Bridge idle stays 0%.
- The farm lamp. If it returns, 40 W and +25% growth (10,800 ticks to 8,640), never the removed 128%. Both the lamp and a 60 W machine draw 1 charcoal per minute.

Strongest three held, with the ratio to remember:

- Tier 2 line pole: 7×7 supply against a 5×5 stake. One 7×7 can touch furnace and near farm. Reach 9 against reach 7.
- Tier 3 yard mast: 15×15, 7.99% of a 64×44 map, and it costs one drive (2 Alloy + 2 Fittings) plus 4 Boards.
- Extra hands, or the lamp, both at +25%: one helper turns 240 ticks into 192; a lamp turns 10,800 ticks into 8,640 and, with the 60 W machine, burns 1 charcoal per minute.

## Map generation

Pitch for generator version 6 only. Versions 2 through 5 stay as they are, including seed 197. This section does not change power, poles, or the fuel leg. Relay Nine is not a biome in this generator.

### What the other games actually do

Factorio does not roll each tile on its own. A chunk is 32×32 tiles, 1,024 tiles ([Map structure](https://wiki.factorio.com/Map_structure)). Grass versus desert follows a moisture control: higher bias means more grass, lower bias means more desert, and higher scale means larger areas of each ([Map generator](https://wiki.factorio.com/Map_generator), Terrain). A second control, terrain type, does the same for red desert versus sand. Water scale is the gap between lakes. Water coverage is how much water there is.

Ore uses three sliders that do not substitute for each other, from the same page. Frequency is how many patches are in an area. It does not change patch size or richness. A setting of 200% frequency means roughly double the patches. Size at 200% doubles the surface area of a patch. Richness at 200% means about double the ore in each ore tile and each oil field. Richness also increases with distance from the starting area. The Rich resources preset is 200% richness instead of 100%.

The starting area is a separate, fixed-size region. The wiki does not publish its radius in tiles on that page. Inside it, generation always places at least one coal patch, one iron patch, one copper patch, and one stone patch, plus a lake even when water is turned off, and no cliffs. Uranium ore and crude oil do not spawn there ([Map generator](https://wiki.factorio.com/Map_generator), Starting area).

Not verified here: the internal noise wavelength, the ore spot-region size in tiles, and the starting-area radius. Official posts describe basis noise for large landforms and spot noise for ore cones that are richer in the middle. Those posts were not opened for this pass, so no wavelength is taken from them.

Minecraft chunks are 16×16 blocks ([World generation](https://minecraft.wiki/w/World_generation)). Overworld biomes are chosen from six parameters: temperature, humidity (also called vegetation), continentalness (also called continents), erosion, weirdness (also called ridges), and depth. Depth follows height. The other five follow the horizontal position. If a point misses every biome's interval, the closest interval wins.

Temperature and humidity are biome pickers. They do not shape the terrain. Each is split into five levels:

| Level | Temperature | Humidity |
| --- | --- | --- |
| 0 | −1.0 to −0.45 | −1.0 to −0.35 |
| 1 | −0.45 to −0.15 | −0.35 to −0.1 |
| 2 | −0.15 to 0.2 | −0.1 to 0.1 |
| 3 | 0.2 to 0.55 | 0.1 to 0.3 |
| 4 | 0.55 to 1.0 | 0.3 to 1.0 |

Continentalness picks ocean, coast, or inland. The bands on that page: −1.2 to −1.05 mushroom fields, −1.05 to −0.455 deep ocean, −0.455 to −0.19 ocean, −0.19 to −0.11 coast, −0.11 to 0.03 near-inland, 0.03 to 0.3 mid-inland, 0.3 to 1.0 far-inland. Erosion has seven levels, from −1.0 to −0.78 through 0.55 to 1.0. Low erosion is hilly. High erosion is flat. Weirdness above 0 picks the stranger variant of a biome. The page does not say how many blocks wide a plains or a forest is. That width is not verified.

The noise temperature is not the biome's own temperature property. The page only says they roughly agree, for example that level 0 is usually snow and ice. No snowfall threshold is copied from that.

### Version 6 for a 64×44 map

A Factorio chunk is 1,024 tiles. The standard Frontier map is 2,816 tiles, so it holds about 2.75 of those chunks. A Minecraft-sized biome would swallow the camp. Version 6 should copy the method, not the width: coherent fields, then patches inside the winning biome.

Use three fields, as the roadmap ticket asks. Elevation plays the role of continentalness: low is water and bank, high is dry ground. Moisture plays Factorio's grass-versus-desert control and Minecraft's humidity: high is wet, low is dry. The third field is industrial disturbance, from spec 16. It is not Minecraft weirdness. Weirdness is a variant switch with a published sign change at 0. Disturbance is only "how ruined is this ground." No weirdness number is reused.

Sample those fields so a readable region is about 16 tiles across, one Minecraft chunk, not one tile and not a 32-tile Factorio chunk. Across 64 tiles that is 4 regions. Down 44 tiles, 44 / 16 = 2.75, so two or three regions, not a clean grid. A 16×16 block is 256 tiles, 256 / 2,816 = 9.1% of the standard map. The preview paints the winning biome on every tile. The same seed and version 6 rebuild the same fields.

Ship four biomes. Spec 16's canalworks is Relay Nine and stays out. The other three spec biomes are kept, plus a timber biome, because wood has to have a legal home and silt is the wet ground, not the trees.

| Biome | Where it wins | Legal resources | Not legal |
| --- | --- | --- | --- |
| Silt gardens | Low elevation, high moisture | Clay, berries, the farm bank | Wood, stone, ore |
| Timber verge | Middle elevation, high moisture | Wood | Clay, berries, stone, ore |
| Brine flats | Low moisture, and not the farm lake | Stone | Wood, clay, berries, ore |
| Foundry ruins | High disturbance, middle elevation | Ore | Wood, stone, clay, berries |

One resource, one biome. A biome may be empty of the others. Patches sit inside the winning biome. Frequency, size, and richness still mean what Factorio publishes: more patches, more area, more yield per tile. They cannot place ore on silt. Outside the starter ring, richness may rise with distance, the way Factorio's does. The map is only 64 tiles wide, so that rise should be mild. No distance curve is published here, because Factorio's page does not give the curve.

### The camp stays supplied

Factorio's starting area is the pattern: guarantee the first resources and a lake, and keep the later resources out. Frontier's guarantee is the live starter list, not Factorio's coal and iron. Inside Manhattan distance 18 of camp, the same radius the version 3 and 5 site search already uses, version 6 places one reachable patch of wood, stone, clay, ore, and berries, and one water-adjacent farm bank. The live floors those patches must be able to cover are 16 wood, 21 stone, 6 clay, 6 ore, and 4 forage. Those counts are the workshop budget and the forage floor already in the generator, not new targets.

The guarantee is a legal pocket, not a sprinkle on the wrong tile. If the camp sits in timber, the generator still inserts a silt pocket, a brine pocket, and a foundry pocket inside the ring so clay, berries, the bank, stone, and ore have a legal home the crew can walk to. Water for the bank comes from low elevation, including when the rest of the ring is dry. That matches Factorio's lake, which is placed even when water is off. It does not match Factorio's resource list.

Beyond 18 tiles the exclusive rule is strict. A missing biome out there is a reason to walk, not a broken start. If a seed cannot fit the five pockets and the bank inside the ring after a fixed set of tries, reject the seed in the preview. Do not punch resources into the wrong biome to save the seed.

What this would break if done carelessly: painting biomes on versions 2 through 5 and changing seed 197. Using Relay Nine canalworks as the water biome. A 32×32 region, which is more than a third of the map, so the camp sees one biome and the guarantee has nowhere to put the others. Independent tile rolls with a biome name stuck on afterward. Copying Minecraft's ocean bands onto a map that has no ocean. Treating the fuel belt, a lamp, or a longer pole as part of this ticket.
