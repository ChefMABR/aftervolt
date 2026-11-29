# I1 Process industry and power storage (plan)

- **Status:** written 2026-11-28 under chef's standing OK (threads plan, merge and build). One PR per ticket, in order; opt-in with `process: true` until the gate turns it on for New Colony. chef can cut or reorder any ticket.
- **Why:** after M6 the crew runs out of things to learn and do (v7 197 idle 72% on days 21-30), and wood, clay and fuel stay the limits. Process industry gives the crew water, a denser fuel with a co-product to manage, and stored power: more jobs, tier 4 research, and parts for the relay (M6.5).
- **Roadmap gate:** finite sources, fluid capacity and a co-product blockage the crew diagnoses and resolves; a battery carries a brownout.
- **Original design only.** Our own chain, names, numbers and art, nothing from other games (the held pitch's pole sizes cite one, so are not used).

## What we measured (2026-11-28, New Colony flags, households, research, fog, 30 days)

- **v8 research was slow** (fixed by ticket 1): the lab came on day 13.9 (197) and 20.1 (4242), and bench tests waited behind station work.
- **v8 5150 stays at 4 people** and never builds a kiln or lab, so never learns the Drainage that fixes it (taught by hand: 6).
- **v7 197** learns all four by day 25.5, then has nothing to study (idle 53.9% off, 72.4% on).

## How process works

- **Fluids** (`frontier/fluids.js`, `save.fluids`, schema 21): Water, Tar and Lye in whole units, never carried by hand. Pipes are buried land tiles (walked and built over); tiles side by side are one network carrying one fluid (joining two is refused). Flow is capacity-based, not pressure. Every unit is counted: `made` is `held` in tanks or `used` (by use).
- **Finite sources:** a shore pump draws from its water body at a capped rate; a pond (under `POND_TILES` tiles) refills over `POND_REFILL_DAYS` and can run dry, a lake does not. The crew picks a lake when one is in reach.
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

1. Done. `research-pace`: lab shifts rank with station work; v8 5150 builds a lab and passes 4 people.
2. Done. `process-registry`: the table above as tech rows, planned content, fluids in `content.js`.
3. Done. `water-works` (`frontier/water-works.js`): once the workshop has power the crew builds a shore pump on the bank (a camp stake over it if needed), then a water tank near the kitchen and fields; the tank's bill carries the pipe clay. The pipe runs pump door to tank door with spurs to the kitchen and each field (`PIPE_TILES` in all). The pump draws 15 W while the tank has room. A piped field takes water at harvest for +2 crops; a piped pot takes 2 water for +1 stew.
4. Done. `retort` (`frontier/retort.js`): a retort beside the pit (piped) and a tar tank touching it. Wood 4 and Water 1 make Charcoal 3 into the pit's bin and Tar 1 (the pit: 2 from 3 wood). It carries the pit's work; a full tar tank (12) stops it and the pit burns again.
5. Done. `tar-goods` (`frontier/tar-goods.js`): Tar works makes the tar tank a dipping vat. Reeds 2 and Tar 2 dip 2 rolls of roofing felt; a cabin takes 1, a bunkhouse 2, laid by a worker; a felt roof wears 20 days, not 8, and lifts morale 5. Fittings 2 and Tar 1 dip 2 insulated wire, only when owed (ticket 6 owes it). Full tank, decided 2026-11-29: while felt is owed the crew drains it by dipping; when nothing is owed a card asks to dip 4 spare rolls (crew's pick) or let the retort rest. No second tank (it only defers the stop) and no tar sale (no fluid trade yet; BACKLOG).
6. `pole-tiers`: line pole (supply 2, wire reach 12) and pylon (links poles only, reach 24) with insulated wire, built when the pump or retort is out of reach of short poles.
7. `leaching`: with process on the generator leaves ash in a pan a worker empties; the leach makes Lye and Grit from Ash and Water and stops when either backs up. Grit bricks (Clay 2, Grit 1) ease the clay gap.
8. `wash-house`: soap (Lye, Lamp oil) and warm water; the crew washes after shifts and meets there in the evening like the campfire (morale with stakes).
9. `storage-cells`: cells (Lye, Alloy, Glass) at the cell bench; a battery bank charges from spare watts, carries the workshop and pump through a brownout, and the generator idles when the bank is full.
10. `fuel-manifold` (held pitch): one fuel belt feeds the furnace, generator and retort in a row, nearest first; a 60-tick inserter.
11. `process-gate`: v8 197, v8 4242, v7 197, 40 days: a pond or intake limits two water users; a tar or lye blockage is named and resolved by the crew; a battery carries a brownout; a mid-chain save replays the same; people no fewer than with process off; v7 197 idle days 21-30 at most 54%. Then `process` on for New Colony.

Content after I1: about 40 items, 40 building types, 25 techs; need-led, the 60-item target is not chased.

## Scope notes

- Seasons come after I1 (chef, 2026-11-27): winter can then ask for stored water, fuel and charge.
- The pit's wood-feed save bug (STATUS) is not I1's; the retort has its own saves.
- M6.5 Relay uses cells, insulated wire and pylons.

## Gotchas for the builder

- New saved state needs save checks ([saves.md](saves.md)); fluids join item accounting.
- `goals.js` is over budget: rules go in the I1 modules, goal steps in `goals-steps.js`. Keep CRLF files CRLF. Pipes draw in the ground layer; art stays renderer-free.
