# Frontier power (shipped)

These are new Frontier numbers for the charcoal the crew already makes. They are not a restore of the deleted Relay Nine chain (18 kJ briquette, 150 W generator, 90 W grow light, 60 sim-seconds per briquette). There is no grow lamp in this pass. Farm growth stays 10,800 ticks (180 sim-seconds) for 6 crops. The furnace and the farm stay manual when the generator is out. A worker can still make charcoal by hand when the pit is unpowered or unfed. The workshop is the first electrical load. The fuel belt is the second, and only while it moves charcoal. The pit is the third.

Tick rate is 60. One sim-second is 60 ticks. The workshop is the first electrical load, the fuel belt is the second, and the charcoal pit is the third.

## Charcoal and the generator

| Quantity | Value | Why it fits this colony |
| --- | --- | --- |
| Chemical energy | 12,000 J per charcoal | One pit batch is 240 ticks and yields 2 charcoal. This is the item's stored energy, not a briquette. |
| Generator efficiency | 50% | Half of the chemical energy becomes electricity. 12,000 × 0.5 = 6,000 J. |
| Usable electricity | 6,000 J per charcoal | 6,000 × 60 = 360,000 watt-ticks. The burn remainder is stored in watt-ticks so every tick stays a whole number. |
| Rated output | 100 W | 6,000 J / 100 W = 60 sim-seconds (3,600 ticks) at full rated load. |
| Idle draw | 0 W | Nothing burns while the workshop is not running a batch. |
| Fuel buffer | 4 charcoal | Same hand-off size as the furnace buffer. Fuel sits in the generator, not in a global pool. |
| Low-fuel warning | under 6,000 J remaining | Less than one charcoal of electricity left in the burner plus the buffer. |

The workshop asks for 60 W only while a worker is at the workshop entrance running a fabrication batch. Otherwise its demand is 0. The fuel belt asks for 20 W while it is moving charcoal. The charcoal pit asks for 40 W while an unattended batch can run. Those two draws are not part of the 40 W workshop spare figure below. The workshop is allocated first, the fuel belt second, and the pit last. The generator stays 100 W.

| Workshop power | Value |
| --- | --- |
| Request | 60 W during a batch, else 0 |
| Spare at that request | 100 − 60 = 40 W |
| Full workshop burn | 6,000 J / 60 W = 100 sim-seconds per charcoal |
| Minimum | 30 W, which is 50% of the 60 W request |
| At 60 W | Batch progress uses the full manual effort (the drive recipe stays 360 work) |
| From 30 W up to 60 W | Progress scales by allocated ÷ 60 |
| Below 30 W | That batch does not progress. It keeps its place and its paid inputs. |

A workshop that is not inside a live pole square is still the old manual bench: full effort, no watts, no burn. Pole coverage is what switches it onto electricity. Smelting and farming never check the grid. A worker can still make charcoal by hand when the pit is unpowered or unfed.

## Charcoal pit (third load)

The pit is the load that pauses first. It asks for power only after the fuel leg is already commissioned, and only when the pit sits fully inside a live camp-stake square, the charcoal recipe is the one already on the station, the output can take 2 charcoal, and either 3 wood is already in (or a batch has already paid that wood) or the wood belt is ready to feed it. A full output, or a full generator buffer that has backed charcoal up into that output, asks for 0 W. The batch waits, and any charcoal already on the fuel belt stays visible.

| Pit power | Value |
| --- | --- |
| Request | 40 W while that unattended batch can run, else 0 |
| Place in line | After the workshop (60 W) and the fuel belt (20 W) |
| Overlap | 100 − 60 − 20 = 20 W left, which is under the floor, so the pit pauses |
| Workshop and belt | Keep their full 60 W and 20 W while the pit waits |
| Minimum | 30 W |
| At 40 W | One unattended batch finishes in the same 240 ticks as a hand batch |
| From 30 W up to 40 W | Progress scales by allocated ÷ 40 |
| Below 30 W | That batch does not progress. It keeps its paid wood and its partial work |
| Pit alone, or with only the belt, or with only the workshop | 40 W is free, so the batch runs |
| Spare figure | Stays 40 W, the workshop spare. The pit’s share is its own allocation |

The short wood belt and its one inserter do not add a fourth draw. They move only while the pit is at or above 30 W, and they hold their cargo when the draw is under that floor. Cutting power pauses the batch. It does not dump the wood already paid or the charcoal already on a belt.

While the furnace holds ore or has a process job open, it keeps 2 charcoal (on hand plus an incoming haul) before any charcoal is carried to the generator.

## Splitter (diverter plate on the fuel belt)

The splitter is not a new belt. It is a plate on the rollers the fuel leg already paid for, so it costs no fittings. It asks for power only when the furnace has room and the fuel belt is carrying charcoal. It draws after the workshop, the fuel belt and the pit, so it is the last load to be served.

| Splitter power | Value |
| --- | --- |
| Request | 5 W while the furnace has room and the belt carries charcoal, else 0 |
| Place in line | After the workshop (60 W), the fuel belt (20 W) and the pit (40 W) |
| Minimum | 0 W, so it never withholds a batch from a heavier load |
| Divert time | 30 ticks of work per charcoal moved from the belt tile into the furnace buffer |
| Build cost | None. A diverter plate on the existing belt |

A commissioned splitter also raises the charcoal pit's batch target by four batches, so the belt keeps being fed while the furnace draws from it.

## Camp stakes (tier 1 only)

Connection is poles, not a wire that powers every building on a list. Distance is king steps (Chebyshev): max(|dx|, |dy|) between tiles. It is not Euclidean.

| | Tier 1 camp stake (built) | Tier 2 (not built) | Tier 3 (not built) |
| --- | --- | --- | --- |
| Supply square | 5×5, the stake tile in the center, two king steps each way | 7×7 | 15×15 |
| Wire reach | 7 king steps | 9 | 15 |
| Build cost | 2 Wood + 1 Board | 2 Boards + 1 Alloy | 1 Drive assembly + 4 Boards |

The generator has no supply square. It feeds a stake only when one of its footprint tiles lies in that stake's 5×5 and the stake is within wire reach (the 5×5 already implies the reach). Stakes connect to each other at 7 king steps or fewer. A building is powered only when one of its tiles lies in the supply square of a stake on that same network. One 5×5 cannot cover both a furnace tile and a farm tile on the generated camp: those footprints sit more than four king steps apart, and a 5×5 only reaches two.

The crew places up to four camp stakes, enough to put the generator and the workshop on one network. No other pole tier is constructed.

## What the crew builds

Generator, from stock the workshop line already makes. It does not spend fittings or a drive assembly, so it does not take the drive recipe's 2 alloy and 2 fittings:

- 2 Alloy
- 2 Boards
- 2 Stone

Each camp stake:

- 2 Wood
- 1 Board

No new ore, clay, or mining chain. Workers carry charcoal from the pit output into the generator buffer. The furnace's reserved charcoal is left behind.

The first drive assembly waits until a camp stake on the generator's network covers the workshop, so that single batch is the electrical load. The drive recipe stays 360 work and is not repeated. If no generator footprint can be placed, the crew marks the grid skipped and builds the drive by hand. On the live seed 197 camp the placed furnace and farm footprints are more than four king steps apart, so one stake cannot cover both. Older fixed offsets are not this map.

## Save

Schema 8 stores the generator, the stakes, the burn remainder in watt-ticks, and how many charcoal items have been accepted into the burner. A schema 7 save loads with no generator and an empty stake list. The workshop keeps its manual rate until a stake network covers it.
