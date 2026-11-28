# I1 Process industry and power storage (plan)

- **Status:** written 2026-11-28 under chef's standing OK (threads plan, merge and build). One PR per ticket, in order; opt-in with `process: true` until the gate turns it on for New Colony. chef can cut or reorder any ticket.
- **Why:** after M6 the crew runs out of things to learn and do (v7 197 idle 72% on days 21-30), and wood, clay and fuel stay the limits. Process industry gives the crew water, a denser fuel with a co-product to manage, and stored power: more jobs, tier 4 research, and parts for the relay (M6.5).
- **Roadmap gate:** finite sources, fluid capacity and a co-product blockage the crew diagnoses and resolves; a battery carries a brownout.
- **Original design only.** Our own chain, names, numbers and art, nothing from other games (the held pitch's pole sizes cite one, so they are not used).

## What we measured (2026-11-28, New Colony flags, households, research, fog, 30 days)

- **v8 research is slow:** v8 197 builds the field lab on day 13.9 and v8 4242 on day 20.1 (the kiln comes on day 9 to 13; the lab waits 2.5 to 4 days for its bill). Radio repair's bench test then takes 7.2 days of the clock for 2 days of work: lab shifts rank after station and build work, one worker at a time. Tier 4 needs tier 3 techs, so this is fixed first.
- **v8 5150 stays at 4 people** and never builds a kiln or lab, so never learns the Drainage that fixes it (taught by hand: 6).
- **v7 197** learns all four techs by day 25.5, then has nothing to study (idle 53.9% research off, 72.4% on).

## How process works

- **Fluids** (`frontier/fluids.js`): Water, Tar and Lye in whole units, never carried by hand. Pipes are tiles; a connected run is one network that carries one fluid (joining two fluids is refused). Flow is capacity-based (units a tick per network), not pressure. Tanks hold one fluid each. Every unit is counted: made at a port, used at a port, or spilled (logged).
- **Finite sources:** a shore pump draws from its water body at a capped rate; a small pond refills slowly and can run dry, a lake does not.
- **Co-products stop machines:** a machine with two outputs stops when either has nowhere to go, says why with Locate, and the crew picks a fix (another tank, a use, or sell it to the caravan).
- **People first:** each chain ends in something the crew lives with: irrigated fields, a wash house, dry roofs, light in a brownout.

## Tier 4 techs (each about 3 to 5 days of lab work, samples from I1 chains where possible)

| Tech | Needs | Unlocks |
| --- | --- | --- |
| Water works | Drainage | shore pump, pipe, water tank; irrigated fields |
| Wood distilling | Coppicing, Water works | retort, tar tank |
| Tar works | Wood distilling | roofing felt, insulated wire |
| Line work | Power, Tar works | line pole (tier 2), pylon (tier 3) |
| Leaching | Water works | ash pan, leach, soap, grit bricks |
| Wash house | Leaching | wash house |
| Storage cells | Radio repair, Leaching | cell bench, battery bank |

## Tickets (one PR each; each building and item gets its art in its own ticket)

1. `research-pace`: lab shifts rank with station work and the bench takes its two testers at once; find why v8 5150 never fires a kiln at 4 people and make the smallest fix (for example the caravan sells the lab's glass). Target: v8 197 and 4242 learn 3 of the 4 tier 3 techs by day 30; v8 5150 builds a lab, learns Drainage unattended and passes 4 people.
2. `process-registry` (read only): the table above as tech rows, every I1 building in `RESEARCH_PLANNED`, fluid items flagged in `content.js`. No behaviour change.
3. `water-works`: fluids core, shore pump (15 W), pipes, water tank; save section and save checks (schema bump). A field beside a pipe end yields more; the kitchen's stew takes water.
4. `retort`: Wood 4 and Water 1 make Charcoal 3 and Tar 1 (the pit makes 2 from 3 wood) for the wood-limited maps. A full tar tank stops the retort.
5. `tar-goods`: roofing felt (Tar, Reeds) re-roofs cabins and the bunkhouse (fewer repairs; morale with stakes); insulated wire (Tar, Fittings). The full-tank question card: build a tank, make felt, or sell tar.
6. `pole-tiers`: line pole (supply 2, wire reach 12) and pylon (links poles only, reach 24) with insulated wire, built when the pump or retort is out of reach of short poles.
7. `leaching`: with process on the generator leaves ash in a pan a worker empties; the leach makes Lye and Grit from Ash and Water and stops when either backs up. Grit bricks (Clay 2, Grit 1) ease the clay gap.
8. `wash-house`: soap (Lye, Lamp oil) and warm water; the crew washes after shifts and meets there in the evening like the campfire (morale with stakes).
9. `storage-cells`: cells (Lye, Alloy, Glass) at the cell bench; a battery bank charges from spare watts, carries the workshop and pump through a brownout, and the generator idles when the bank is full.
10. `fuel-manifold` (held pitch): one fuel belt feeds the furnace, generator and retort in a row, nearest first; a 60-tick inserter.
11. `process-gate`: v8 197, v8 4242, v7 197, 40 days: a pond or intake limits two water users; a tar or lye blockage is named and resolved by the crew; a battery carries a brownout; a mid-chain save replays the same; people no fewer than with process off; v7 197 idle days 21-30 at most 54%. Then `process` on for New Colony.

Content after I1: about 40 items, 40 building types, 25 techs; need-led, so the 60-item target is not chased.

## Scope notes

- Seasons come after I1 (chef, 2026-11-27): winter can then ask for stored water, fuel and charge.
- The pit's wood-feed save bug (STATUS) is not I1's; the retort has its own saves.
- M6.5 Relay uses cells, insulated wire and pylons.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); fluids join item accounting.
- `goals.js` is over budget: rules go in the I1 modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF. Pipes draw in the ground layer; art stays renderer-free.
